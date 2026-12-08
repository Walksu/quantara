// YouTube RSS collection for the interviews module.
import { XMLParser } from "fast-xml-parser";
import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { newArticleId } from "../lib/ids.ts";
import { collapseWhitespace, stripTags } from "../lib/text.ts";
import type { InterviewClassification } from "@aihot/contracts/interviews";
import { classifyInterview } from "./classify.ts";
import { getExistingVideoIds, insertInterview } from "./store.ts";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  cdataPropName: "#cdata",
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
});

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("#cdata" in o) return text(o["#cdata"]);
    if ("#text" in o) return text(o["#text"]);
  }
  return "";
}

function arr<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function parseDate(v: string): Date | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t) : null;
}

function extractThumbnail(mediaGroup: unknown): string {
  if (!mediaGroup || typeof mediaGroup !== "object") return "";
  const group = mediaGroup as Record<string, unknown>;
  const thumbs = arr(group["media:thumbnail"] as Record<string, string> | Array<Record<string, string>>);
  if (thumbs.length > 0 && typeof thumbs[0] === "object") {
    return thumbs[0]["@url"] ?? "";
  }
  return "";
}

function isVideoNoiseFiltered(
  c: { title: string; description: string },
  filter?: Record<string, any>
): boolean {
  if (!filter) return false;
  const hasWord = (text: string, word: string) => {
    const w = word.toLowerCase().trim();
    if (!w) return false;
    if (w.length <= 3 && /^[a-z0-9]+$/i.test(w)) {
      return new RegExp(`(?:^|[^a-zA-Z0-9])${w}(?:$|[^a-zA-Z0-9])`, "i").test(text);
    }
    return text.includes(w);
  };
  const has = (text: string, words: string[] | undefined) => (words ?? []).some((k) => hasWord(text, k));
  const title = c.title.toLowerCase();
  const hay = `${title}\n${(c.description ?? "").toLowerCase()}`;

  if (filter.requireTitleMatches?.length && !has(title, filter.requireTitleMatches)) return true;
  if (filter.requireMatches?.length && !has(hay, filter.requireMatches)) return true;

  if (has(hay, filter.keepIfMatches)) return false;
  return has(title, filter.dropMarkersTitleOnly) || has(hay, filter.dropMarkers);
}

export interface CollectInterviewResult {
  sourceId: string;
  status: "ok" | "failed" | "skipped";
  found: number;
  created: number;
  error?: string;
}

export async function collectYouTubeChannel(sourceId: string, opts: { force?: boolean } = {}): Promise<CollectInterviewResult> {
  const [source] = await sql<Array<{
    id: string;
    name: string;
    kind: string;
    config: Record<string, unknown>;
    enabled: boolean;
    interval_minutes: number;
    fail_count: number;
  }>>`
    SELECT id, name, kind, config, enabled, interval_minutes, fail_count
    FROM sources WHERE id = ${sourceId}`;

  if (!source || source.kind !== "youtube_channel") {
    return { sourceId, status: "skipped", found: 0, created: 0, error: "not_a_youtube_channel" };
  }
  if (!source.enabled && !opts.force) {
    return { sourceId, status: "skipped", found: 0, created: 0, error: "paused" };
  }

  const [run] = await sql<{ id: number }[]>`INSERT INTO fetch_runs (source_id) VALUES (${sourceId}) RETURNING id`;

  const config = source.config ?? {};
  let feedUrl = String(config.feedUrl ?? "").trim();
  if (!feedUrl && config.channelId) {
    feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(String(config.channelId).trim())}`;
  }

  if (!feedUrl) {
    const errorMsg = "channelId 或 feedUrl 缺失";
    await sql`
      UPDATE sources SET last_fetch_at = now(), fail_count = fail_count + 1, last_error = ${errorMsg},
        health = 'failing', updated_at = now() WHERE id = ${sourceId}`;
    await sql`UPDATE fetch_runs SET status = 'failed', finished_at = now(), error = ${errorMsg} WHERE id = ${run!.id}`;
    return { sourceId, status: "failed", found: 0, created: 0, error: errorMsg };
  }

  let found = 0;
  let created = 0;

  try {
    const res = await guardedFetch(feedUrl, {
      headers: { accept: "application/atom+xml, application/xml, text/xml, */*" },
      timeoutMs: 25_000,
    });

    if (res.status !== 200) {
      throw new Error(`HTTP ${res.status}`);
    }

    let doc: Record<string, any>;
    try {
      doc = parser.parse(res.text());
    } catch (e) {
      throw new Error(`feed parse error: ${String(e).slice(0, 200)}`);
    }

    const feed = doc.feed;
    if (!feed) {
      throw new Error("不是合法的 YouTube Atom Feed");
    }

    const channelNameFromFeed = text(feed.title) || text(feed.author?.name) || source.name;
    const entries = arr(feed.entry);
    found = entries.length;

    // Collect candidate video objects
    interface CandidateVideo {
      videoId: string;
      title: string;
      description: string;
      thumbnailUrl: string;
      publishedAt: Date;
    }

    const candidates: CandidateVideo[] = [];
    for (const entry of entries) {
      let videoId = text(entry["yt:videoId"]);
      if (!videoId) {
        const idStr = text(entry.id);
        const match = idStr.match(/yt:video:(.+)/);
        if (match) videoId = match[1];
      }
      if (!videoId) continue;

      const title = collapseWhitespace(stripTags(text(entry.title)));
      if (!title) continue;

      const mediaGroup = entry["media:group"];
      const description = text(mediaGroup?.["media:description"] ?? entry.summary ?? "");
      const thumbnailUrl = extractThumbnail(mediaGroup) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      const publishedAt = parseDate(text(entry.published) || text(entry.updated)) ?? new Date();

      candidates.push({
        videoId,
        title,
        description,
        thumbnailUrl,
        publishedAt,
      });
    }

    // Filter out already recorded videos and noise
    const existingIds = await getExistingVideoIds(sourceId, candidates.map((c) => c.videoId));
    const noiseFilter = config.ingestNoiseFilter as Record<string, any> | undefined;
    const newCandidates = candidates
      .filter((c) => !existingIds.has(c.videoId))
      .filter((c) => !isVideoNoiseFiltered(c, noiseFilter));

    const modelCallsEnabled = process.env.MODEL_CALLS_ENABLED !== "false";

    for (const c of newCandidates) {
      let classification: InterviewClassification = {
        is_interview: true,
        confidence: "medium",
        interviewee: null,
        interviewee_title: null,
        topic: null,
      };

      if (modelCallsEnabled) {
        // Pacing delay to avoid provider 429 rate limits
        await new Promise((resolve) => setTimeout(resolve, 1200));
        try {
          classification = await classifyInterview({
            videoId: c.videoId,
            title: c.title,
            description: c.description,
          });
        } catch (err) {
          console.error(`[interviews.classify] Failed for video ${c.videoId}:`, err);
          // On classification failure, keep as pending for manual review
          classification = {
            is_interview: true,
            confidence: "low",
            interviewee: null,
            interviewee_title: null,
            topic: null,
          };
        }
      }

      // If the model explicitly judged it is not an interview or not relevant, skip it
      if (!classification.is_interview || classification.is_relevant === false) {
        continue;
      }

      // 访谈与视听内容直接自动通过，无需人工审核
      const status = "approved";
      const id = newArticleId();
      const inserted = await insertInterview({
        id,
        sourceId,
        videoId: c.videoId,
        title: c.title,
        titleZh: classification.title_zh || null,
        titleEn: classification.title_en || c.title,
        channelName: String(config.channelName || channelNameFromFeed).trim(),
        category: classification.category || "tech",
        interviewee: classification.interviewee,
        intervieweeTitle: classification.interviewee_title,
        intervieweeTitleZh: classification.interviewee_title_zh || null,
        intervieweeTitleEn: classification.interviewee_title_en || classification.interviewee_title,
        topic: classification.topic,
        topicZh: classification.topic_zh || classification.topic,
        topicEn: classification.topic_en || null,
        description: c.description,
        thumbnailUrl: c.thumbnailUrl,
        publishedAt: c.publishedAt,
        status,
        modelConfidence: classification.confidence,
      });

      if (inserted) {
        created += 1;
        try {
          const { enqueue, QUEUES } = await import("../jobs/queue.ts");
          await enqueue(QUEUES.fetchInterviewTranscript, { interviewId: id }, { singletonKey: `transcript:${id}` });
        } catch (enqueueErr) {
          console.warn(`[interviews.collect] Failed to enqueue transcript fetch for ${id}:`, enqueueErr);
        }
      }
    }

    const intervalMins = (source && source.interval_minutes > 0) ? source.interval_minutes : getInterviewIntervalMinutes();

    // Update source health and timestamp
    await sql`
      UPDATE sources SET last_fetch_at = now(), last_ok_at = now(), fail_count = 0, last_error = NULL,
        health = 'ok', updated_at = now(),
        next_fetch_at = now() + make_interval(mins => ${intervalMins})
      WHERE id = ${sourceId}`;

    await sql`
      UPDATE fetch_runs SET status = 'ok', finished_at = now(), found_count = ${found}, new_count = ${created}
      WHERE id = ${run!.id}`;

    return { sourceId, status: "ok", found, created };
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error).slice(0, 1000);
    const intervalMins = (source && source.interval_minutes > 0) ? source.interval_minutes : getInterviewIntervalMinutes();
    await sql`
      UPDATE sources SET last_fetch_at = now(),
        fail_count = fail_count + 1,
        last_error = ${message},
        health = CASE WHEN fail_count + 1 >= 5 THEN 'failing' ELSE 'degraded' END,
        next_fetch_at = now() + make_interval(mins => LEAST(${intervalMins} * (fail_count + 2), 1440)),
        updated_at = now()
      WHERE id = ${sourceId}`;

    await sql`
      UPDATE fetch_runs SET status = 'failed', finished_at = now(), found_count = ${found}, new_count = ${created}, error = ${message}
      WHERE id = ${run!.id}`;

    return { sourceId, status: "failed", found, created, error: message };
  }
}

export function getInterviewIntervalMinutes(): number {
  const hours = Number(process.env.INTERVIEW_INTERVAL_HOURS || 12);
  const mins = Number(process.env.INTERVIEW_INTERVAL_MINUTES || hours * 60);
  return Number.isFinite(mins) && mins > 0 ? mins : 720;
}

export async function scheduleDueYouTubeChannels(limit = 10): Promise<{ enqueued: number }> {
  const { enqueue, QUEUES } = await import("../jobs/queue.ts");
  const rows = await sql<{ id: string }[]>`
    SELECT id FROM sources
    WHERE enabled AND kind = 'youtube_channel' AND (next_fetch_at IS NULL OR next_fetch_at <= now())
    ORDER BY next_fetch_at NULLS FIRST LIMIT ${limit}`;
  for (const r of rows) {
    await enqueue(QUEUES.fetchYouTubeChannel, { sourceId: r.id }, { singletonKey: r.id });
    await sql`UPDATE sources SET next_fetch_at = now() + interval '10 minutes' WHERE id = ${r.id}`;
  }
  return { enqueued: rows.length };
}

