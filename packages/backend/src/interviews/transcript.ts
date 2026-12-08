// YouTube video transcript extraction engine (Dual-Mode Failover: InnerTube A -> yt-dlp B).
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { XMLParser } from "fast-xml-parser";
import { guardedFetch } from "../lib/http-fetch.ts";
import { config } from "../config.ts";
import type { TranscriptSegment, VideoTranscriptData } from "@aihot/contracts/interviews";

const execFileAsync = promisify(execFile);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
});

export function formatSecondsToLabel(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function parseTimestampToSeconds(ts: string): number {
  const parts = ts.trim().split(":");
  if (parts.length === 3) {
    const h = Number.parseFloat(parts[0]);
    const m = Number.parseFloat(parts[1]);
    const s = Number.parseFloat(parts[2]);
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = Number.parseFloat(parts[0]);
    const s = Number.parseFloat(parts[1]);
    return m * 60 + s;
  }
  return Number.parseFloat(ts) || 0;
}

function cleanCaptionText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/<[^>]+>/g, "") // strip VTT/HTML tags like <c.color> or </c>
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

interface InnerTubeCaptionTrack {
  baseUrl: string;
  name?: { runs?: Array<{ text?: string }> };
  vssId?: string;
  languageCode: string;
  kind?: string;
  isTranslatable?: boolean;
}

/**
 * Strategy A: Fetch caption track directly via YouTube InnerTube Web Player API.
 */
async function fetchViaInnerTube(videoId: string): Promise<VideoTranscriptData | null> {
  const playerUrl = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";
  const payload = {
    context: {
      client: {
        clientName: "WEB",
        clientVersion: "2.20240210.08.00",
        hl: "en",
        gl: "US",
      },
    },
    videoId,
  };

  const res = await guardedFetch(playerUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    },
    body: JSON.stringify(payload),
    timeoutMs: 15_000,
  });

  if (res.status !== 200) {
    throw new Error(`InnerTube API returned status ${res.status}`);
  }

  let data: Record<string, any>;
  try {
    data = JSON.parse(res.text());
  } catch (err) {
    throw new Error(`Failed to parse InnerTube JSON response: ${err}`);
  }

  const tracks: InnerTubeCaptionTrack[] = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  if (!tracks.length) {
    // Try fallback: parse watch page HTML to find captionTracks
    return await fetchViaWatchPage(videoId);
  }

  return await downloadCaptionTrack(videoId, tracks);
}

/**
 * Fallback within Strategy A: scrape watch page HTML for ytInitialPlayerResponse.
 */
async function fetchViaWatchPage(videoId: string): Promise<VideoTranscriptData | null> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const res = await guardedFetch(watchUrl, {
    headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7",
    },
    timeoutMs: 15_000,
  });

  if (res.status !== 200) {
    throw new Error(`Watch page returned status ${res.status}`);
  }

  const html = res.text();
  const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:var\s+meta|<\/script|\n)/s);
  if (!match) return null;

  try {
    const parsed = JSON.parse(match[1]);
    const tracks: InnerTubeCaptionTrack[] = parsed?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    if (!tracks.length) return null;
    return await downloadCaptionTrack(videoId, tracks);
  } catch {
    return null;
  }
}

/**
 * Select the highest quality caption track and parse segments.
 */
async function downloadCaptionTrack(
  videoId: string,
  tracks: InnerTubeCaptionTrack[]
): Promise<VideoTranscriptData | null> {
  // Sort tracks: prioritize manual en/zh > any manual > asr en/zh > any asr
  const scored = tracks.map((track) => {
    const isAsr = track.kind === "asr" || (track.vssId && track.vssId.startsWith("a."));
    const lang = (track.languageCode || "").toLowerCase();
    let score = 0;
    if (!isAsr) score += 100; // manual subtitle has priority
    if (lang.startsWith("en")) score += 30;
    else if (lang.startsWith("zh")) score += 25;
    return { track, score, isAsr, lang };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || !best.track.baseUrl) return null;

  const targetUrl = best.track.baseUrl;
  // Try fetching JSON3 format first
  const jsonUrl = targetUrl.includes("fmt=") ? targetUrl : `${targetUrl}&fmt=json3`;

  try {
    const res = await guardedFetch(jsonUrl, { timeoutMs: 12_000 });
    if (res.status === 200) {
      const text = res.text();
      if (text.startsWith("{")) {
        const json = JSON.parse(text);
        const events: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }> = json.events || [];
        const segments: TranscriptSegment[] = [];

        for (const ev of events) {
          const segs = ev.segs || [];
          const raw = segs.map((s) => s.utf8 || "").join("");
          const clean = cleanCaptionText(raw);
          if (!clean || clean === "\n") continue;

          const startSec = Math.max(0, (ev.tStartMs || 0) / 1000);
          const durSec = Math.max(0, (ev.dDurationMs || 0) / 1000);

          segments.push({
            start: Math.round(startSec * 100) / 100,
            duration: Math.round(durSec * 100) / 100,
            label: formatSecondsToLabel(startSec),
            text: clean,
          });
        }

        if (segments.length > 0) {
          return {
            videoId,
            language: best.lang,
            isAutoGenerated: !!best.isAsr,
            fullText: segments.map((s) => s.text).join(" "),
            segments,
            fetchedAt: new Date().toISOString(),
          };
        }
      }
    }
  } catch (err) {
    console.warn(`[transcript.innerTube] json3 format failed for ${videoId}, falling back to xml:`, err);
  }

  // XML format fallback
  try {
    const xmlRes = await guardedFetch(targetUrl, { timeoutMs: 12_000 });
    if (xmlRes.status === 200) {
      const xmlDoc = xmlParser.parse(xmlRes.text());
      const transcriptNode = xmlDoc.transcript || xmlDoc.timedtext;
      if (transcriptNode) {
        const textNodes = Array.isArray(transcriptNode.text) ? transcriptNode.text : [transcriptNode.text].filter(Boolean);
        const segments: TranscriptSegment[] = [];

        for (const item of textNodes) {
          const raw = typeof item === "string" ? item : (item["#text"] ?? "");
          const clean = cleanCaptionText(String(raw));
          if (!clean) continue;

          const startSec = Number.parseFloat(item["@start"] ?? "0") || 0;
          const durSec = Number.parseFloat(item["@dur"] ?? "0") || 0;

          segments.push({
            start: Math.round(startSec * 100) / 100,
            duration: Math.round(durSec * 100) / 100,
            label: formatSecondsToLabel(startSec),
            text: clean,
          });
        }

        if (segments.length > 0) {
          return {
            videoId,
            language: best.lang,
            isAutoGenerated: !!best.isAsr,
            fullText: segments.map((s) => s.text).join(" "),
            segments,
            fetchedAt: new Date().toISOString(),
          };
        }
      }
    }
  } catch (xmlErr) {
    console.warn(`[transcript.innerTube] xml format failed for ${videoId}:`, xmlErr);
  }

  return null;
}

/**
 * Strategy B: Fallback via yt-dlp CLI tool.
 */
async function fetchViaYtDlp(videoId: string, proxyUrl?: string | null): Promise<VideoTranscriptData | null> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "quantara-sub-"));
  const outputTemplate = path.join(tempDir, `${videoId}.%(ext)s`);

  const effectiveProxy = proxyUrl || config.egressProxyUrl || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || "http://127.0.0.1:7897";

  const args = [
    "--skip-download",
    "--write-sub",
    "--write-auto-sub",
    "--sub-lang",
    "en,en-US,en-GB,zh-Hans,zh,en-orig",
    "--sub-format",
    "vtt",
    "--ignore-errors",
    "--no-warnings",
    "-o",
    outputTemplate,
  ];

  if (effectiveProxy) {
    args.push("--proxy", effectiveProxy);
  }

  args.push(`https://www.youtube.com/watch?v=${videoId}`);

  try {
    try {
      await execFileAsync("yt-dlp", args, { timeout: 45_000 });
    } catch (execErr) {
      // yt-dlp may return non-zero if one track failed (e.g. 429 on auto-translate),
      // but other valid subtitle tracks might already have been written to tempDir.
      console.warn(`[transcript.ytdlp] yt-dlp finished with exit code for ${videoId}, inspecting downloaded files:`, execErr);
    }

    const files = await fs.readdir(tempDir);
    const vttFiles = files.filter((f) => f.startsWith(videoId) && f.endsWith(".vtt"));
    if (vttFiles.length === 0) {
      return null;
    }

    // Sort tracks: prioritize manual/direct languages (zh-Hans, zh, en) over auto variants
    vttFiles.sort((a, b) => {
      const getScore = (name: string) => {
        if (name.includes(".zh-Hans.")) return 100;
        if (name.includes(".zh.")) return 90;
        if (name.includes(".en.")) return 80;
        if (name.includes(".en-US.") || name.includes(".en-GB.")) return 75;
        if (name.includes(".en-orig.")) return 70;
        return 50;
      };
      return getScore(b) - getScore(a);
    });

    const chosenFile = vttFiles[0];
    const fullPath = path.join(tempDir, chosenFile);
    const vttContent = await fs.readFile(fullPath, "utf-8");

    // Detect language and auto-generated flag from filename, e.g. "videoId.en.vtt"
    const langMatch = chosenFile.match(new RegExp(`^${videoId}\\.([^.]+)\\.vtt$`));
    const lang = langMatch ? langMatch[1] : "en";
    const isAutoGenerated = chosenFile.includes(".auto.") || vttContent.includes("Kind: captions");

    const segments = parseWebVTT(vttContent);
    if (!segments.length) return null;

    return {
      videoId,
      language: lang,
      isAutoGenerated,
      fullText: segments.map((s) => s.text).join(" "),
      segments,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn(`[transcript.ytdlp] yt-dlp execution failed for ${videoId}:`, err);
    return null;
  } finally {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

/**
 * WebVTT parser: extracts timestamped cues and cleans formatting.
 */
export function parseWebVTT(vttContent: string): TranscriptSegment[] {
  const lines = vttContent.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const segments: TranscriptSegment[] = [];

  const timeRegex = /^((?:\d{2}:)?\d{2}:\d{2}\.\d{3})\s+-->\s+((?:\d{2}:)?\d{2}:\d{2}\.\d{3})/;

  let currentStart = 0;
  let currentDuration = 0;
  let currentLabel = "";
  let textBuffer: string[] = [];
  let inCue = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (inCue && textBuffer.length > 0) {
        const clean = cleanCaptionText(textBuffer.join(" "));
        if (clean) {
          segments.push({
            start: currentStart,
            duration: currentDuration,
            label: currentLabel,
            text: clean,
          });
        }
        textBuffer = [];
        inCue = false;
      }
      continue;
    }

    if (trimmed === "WEBVTT" || trimmed.startsWith("NOTE") || trimmed.startsWith("STYLE") || (!trimmed.includes("-->") && !inCue)) {
      // Header or metadata before cue (e.g. "Kind: ...", "Language: ...", cue ID numbers)
      const match = trimmed.match(timeRegex);
      if (!match) {
        continue;
      }
    }

    const match = trimmed.match(timeRegex);
    if (match) {
      if (inCue && textBuffer.length > 0) {
        const clean = cleanCaptionText(textBuffer.join(" "));
        if (clean) {
          segments.push({
            start: currentStart,
            duration: currentDuration,
            label: currentLabel,
            text: clean,
          });
        }
        textBuffer = [];
      }

      const startSec = parseTimestampToSeconds(match[1]);
      const endSec = parseTimestampToSeconds(match[2]);
      currentStart = Math.round(startSec * 100) / 100;
      currentDuration = Math.round(Math.max(0, endSec - startSec) * 100) / 100;
      currentLabel = formatSecondsToLabel(startSec);
      inCue = true;
      continue;
    }

    if (inCue) {
      textBuffer.push(trimmed);
    }
  }

  if (inCue && textBuffer.length > 0) {
    const clean = cleanCaptionText(textBuffer.join(" "));
    if (clean) {
      segments.push({
        start: currentStart,
        duration: currentDuration,
        label: currentLabel,
        text: clean,
      });
    }
  }

  return segments;
}

/**
 * Unified high-level transcript fetcher.
 * Automatically tries Strategy A (InnerTube API) and fails over to Strategy B (yt-dlp).
 */
export async function fetchVideoTranscript(
  videoId: string,
  opts: { proxyUrl?: string | null; forceStrategy?: "innertube" | "ytdlp" } = {}
): Promise<VideoTranscriptData | null> {
  const cleanId = videoId.trim();
  if (!cleanId) return null;

  if (opts.forceStrategy !== "ytdlp") {
    try {
      const res = await fetchViaInnerTube(cleanId);
      if (res && res.segments.length > 0) {
        return res;
      }
    } catch (err) {
      console.warn(`[transcript] Strategy A (InnerTube) failed for ${cleanId}, failing over to Strategy B (yt-dlp):`, err);
    }
  }

  if (opts.forceStrategy !== "innertube") {
    try {
      const res = await fetchViaYtDlp(cleanId, opts.proxyUrl);
      if (res && res.segments.length > 0) {
        return res;
      }
    } catch (err) {
      console.warn(`[transcript] Strategy B (yt-dlp) failed for ${cleanId}:`, err);
    }
  }

  return null;
}
