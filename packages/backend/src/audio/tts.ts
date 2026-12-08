// Azure AI Speech (F0) Synthesis Engine & Daily Audio Brief Generator
// Generates broadcast-quality MP3 audio from curated articles using Microsoft Azure Speech (F0).
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import type { DailyBriefItem, DailyBriefResponse, ItemAudioMeta } from "@aihot/contracts/site";

export const AUDIO_STORAGE_DIR = path.join(config.dataDir, "audio/articles");

export const DEFAULT_VOICE = "zh-CN-YunxiNeural"; // 微软 Azure Speech (F0) 首选科技主播音色 (云希)
export const SECONDARY_VOICE = "zh-CN-XiaoxiaoNeural"; // 微软 Azure Speech (F0) 备选主播音色 (晓晓)

/** 资讯语音文件生命周期：仅保留最近 3 天内的资讯语音，到期自动删除 */
export const AUDIO_RETENTION_DAYS = 3;
export const AUDIO_RETENTION_MS = AUDIO_RETENTION_DAYS * 86400_000;


/**
 * Strips markdown symbols, cleans tech terms and adds broadcaster spoken framing.
 */
export function cleanSpokenText(params: {
  title: string;
  summary?: string | null;
  reason?: string | null;
  bodyText?: string | null;
}): string {
  const { title, summary, reason, bodyText } = params;

  const clean = (text: string) => {
    return text
      // Remove code blocks
      .replace(/```[\s\S]*?```/g, "，此处包含技术代码实现，详情可查阅原文。")
      // Remove inline code
      .replace(/`([^`]+)`/g, "$1")
      // Remove images
      .replace(/!\[.*?\]\(.*?\)/g, "")
      // Remove links, keep text
      .replace(/\[([^\]]+)\]\(.*?\)/g, "$1")
      // Remove headers, bold, italics, strikethrough
      .replace(/^[#]{1,6}\s+/gm, "")
      .replace(/[*_~]{1,3}(.*?)[*_~]{1,3}/g, "$1")
      // Remove blockquotes and list bullets
      .replace(/^[>\-\*\+]\s+/gm, "")
      // Normalize percent signs for natural speech
      .replace(/(\d+(?:\.\d+)?)%/g, "百分之$1")
      // Clean multiple spaces and blank lines
      .replace(/\s+/g, " ")
      .trim();
  };

  const cleanTitle = clean(title);
  const cleanSummary = summary ? clean(summary) : "";
  const cleanReason = reason ? clean(reason) : "";

  // Structure spoken transcript
  const parts: string[] = [];
  parts.push(`欢迎收听量子基态今日精选。以下是关于《${cleanTitle}》的科技内参报道。`);

  if (cleanSummary) {
    parts.push(cleanSummary);
  }

  if (cleanReason && cleanReason !== cleanSummary) {
    parts.push(`编辑推荐理由：${cleanReason}`);
  } else if (!cleanSummary && bodyText) {
    // If no summary exists, take first 500 characters of body text
    const snippet = clean(bodyText.slice(0, 500));
    if (snippet) parts.push(snippet);
  }

  parts.push("以上是本期资讯播报，感谢您的收听。");

  return parts.join("\n\n");
}

export function getArticleAudioPath(articleId: string): string {
  return path.join(AUDIO_STORAGE_DIR, `${articleId}.mp3`);
}

export async function ensureAudioDir(): Promise<void> {
  if (!existsSync(AUDIO_STORAGE_DIR)) {
    await mkdir(AUDIO_STORAGE_DIR, { recursive: true });
  }
}

export interface SynthesizeAudioOptions {
  voice?: string;
  rate?: string;
  force?: boolean;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Synthesizes broadcast-quality speech using official Microsoft Azure AI Speech (F0).
 * Free tier provides 500,000 characters/month recurring with neural voices.
 */
async function synthesizeWithAzureSpeech(
  text: string,
  voice = "zh-CN-YunxiNeural",
  rate = "+0%",
): Promise<{ buffer: Buffer; durationSeconds: number } | null> {
  const key = config.azureSpeechKey;
  if (!key) return null;

  const region = config.azureSpeechRegion || "eastasia";
  const endpoint = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;

  const safeVoice = voice.startsWith("MeloTTS") ? "zh-CN-YunxiNeural" : voice;
  const escapedText = escapeXml(text);

  const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>
  <voice name='${safeVoice}'>
    <prosody rate='${rate}'>
      ${escapedText}
    </prosody>
  </voice>
</speak>`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "Quantara-TTS",
      },
      body: ssml,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`[AzureSpeech] Synthesis failed with status ${res.status}: ${errText}`);
      return null;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) return null;

    // 48kbps mono MP3 is 6000 bytes per second
    const durationSeconds = Math.max(3, Math.round(buffer.length / 6000));
    return { buffer, durationSeconds };
  } catch (err: any) {
    clearTimeout(timeout);
    console.warn(`[AzureSpeech] Service error:`, err?.message || err);
    return null;
  }
}

export async function deleteArticleAudio(articleId: string): Promise<boolean> {
  const filePath = getArticleAudioPath(articleId);
  if (existsSync(filePath)) {
    await unlink(filePath).catch(() => {});
    return true;
  }
  return false;
}

/**
 * Synthesizes article audio using Microsoft Azure Speech (F0) and persists MP3 to disk and DB.
 */
export async function synthesizeArticleAudio(
  articleId: string,
  options: SynthesizeAudioOptions = {},
): Promise<{
  audioUrl: string;
  durationSeconds: number;
  filePath: string;
  transcript: string;
}> {
  await ensureAudioDir();
  const filePath = getArticleAudioPath(articleId);
  const voice = options.voice || DEFAULT_VOICE;

  // 1. Fetch article information from database
  const [article] = await sql<{
    id: string;
    title: string;
    summary: string | null;
    reason: string | null;
    body_text: string | null;
    audio_url: string | null;
    audio_duration_seconds: number;
    audio_status: string;
    published_at: Date | null;
    discovered_at: Date | null;
    created_at: Date;
  }[]>`
    SELECT p.article_id AS id, p.title, p.summary, p.reason, a.body_text,
           a.audio_url, a.audio_duration_seconds, a.audio_status,
           a.published_at, a.discovered_at, a.created_at
    FROM publications p
    JOIN articles a ON a.id = p.article_id
    WHERE p.article_id = ${articleId}
    LIMIT 1`;

  if (!article) {
    throw Object.assign(new Error(`文章不存在: ${articleId}`), { statusCode: 404 });
  }

  // 2. Enforce 3-day retention: do not generate audio for articles older than 3 days
  const articleTime = article.published_at || article.discovered_at || article.created_at;
  if (!options.force && articleTime && Date.now() - new Date(articleTime).getTime() > AUDIO_RETENTION_MS) {
    throw Object.assign(new Error("资讯语音仅保留最近 3 天，该内容已过有效期"), { statusCode: 410 });
  }

  // 3. Return existing if already ready, within 3 days, and not forced
  if (!options.force && article.audio_status === "ready" && existsSync(filePath)) {
    const fileStat = await stat(filePath).catch(() => null);
    if (fileStat && Date.now() - fileStat.mtimeMs <= AUDIO_RETENTION_MS) {
      return {
        audioUrl: article.audio_url || `/api/site/articles/${articleId}/audio.mp3`,
        durationSeconds: article.audio_duration_seconds || 10,
        filePath,
        transcript: "",
      };
    }
    // Expired file on disk: purge it
    await unlink(filePath).catch(() => {});
  }

  // 3. Mark pending
  await sql`
    UPDATE articles
    SET audio_status = 'pending'
    WHERE id = ${articleId}`;

  const transcript = cleanSpokenText({
    title: article.title,
    summary: article.summary,
    reason: article.reason,
    bodyText: article.body_text,
  });

  try {
    const safeVoice = voice.startsWith("MeloTTS") ? DEFAULT_VOICE : voice;
    const azureRes = await synthesizeWithAzureSpeech(transcript, safeVoice, options.rate || "+0%");
    if (!azureRes) {
      throw new Error("语音合成失败：请检查 AZURE_SPEECH_KEY 配置或 Azure Speech 额度/网络状态");
    }

    const { buffer: audioBuffer, durationSeconds } = azureRes;
    const usedVoice = safeVoice;

    // Write MP3 file to disk
    await writeFile(filePath, audioBuffer);
    const audioUrl = `/api/site/articles/${articleId}/audio.mp3`;

    // Update database
    await sql`
      UPDATE articles
      SET audio_url = ${audioUrl},
          audio_duration_seconds = ${durationSeconds},
          audio_voice = ${usedVoice},
          audio_status = 'ready',
          audio_transcript = ${transcript},
          audio_generated_at = now()
      WHERE id = ${articleId}`;

    return {
      audioUrl,
      durationSeconds,
      filePath,
      transcript,
    };
  } catch (err) {
    await sql`
      UPDATE articles
      SET audio_status = 'failed'
      WHERE id = ${articleId}`;
    throw err;
  }
}

/**
 * Loads today's playlist for continuous Daily Brief playback.
 */
export async function loadDailyBriefPlaylist(limit = 10): Promise<DailyBriefResponse> {
  const rows = await sql<{
    id: string;
    title: string;
    summary: string | null;
    source_name: string;
    published_at: Date | null;
    audio_url: string | null;
    audio_duration_seconds: number;
    audio_status: string;
  }[]>`
    SELECT p.article_id AS id, p.title, p.summary, s.name AS source_name,
           p.published_at, a.audio_url, a.audio_duration_seconds, a.audio_status
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    JOIN articles a ON a.id = p.article_id
    WHERE p.visibility = 'public'
      AND p.selected = true
      AND a.audio_status = 'ready'
      AND COALESCE(p.published_at, p.timeline_at) >= now() - interval '3 days'
    ORDER BY p.timeline_at DESC
    LIMIT ${limit}`;

  const todayStr = new Date().toISOString().slice(0, 10);
  const items: DailyBriefItem[] = [];
  let totalDurationSeconds = 0;

  for (const r of rows) {
    const audioUrl = r.audio_url || `/api/site/articles/${r.id}/audio.mp3`;
    const dur = r.audio_duration_seconds || 60;
    items.push({
      id: r.id,
      title: r.title,
      summary: r.summary,
      sourceName: r.source_name,
      publishedAt: r.published_at ? r.published_at.toISOString() : null,
      audioUrl,
      durationSeconds: dur,
    });
    totalDurationSeconds += dur;
  }

  return {
    date: todayStr,
    items,
    totalDurationSeconds,
  };
}
