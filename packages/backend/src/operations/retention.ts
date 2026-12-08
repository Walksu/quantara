// Daily housekeeping: expired leases, old run history, files past their life, derived caches,
// and collected news kept for 3 years from the moment it was stored.
import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { sql, type Tx } from "../db.ts";
import { retractSelected } from "../publication/publish.ts";
import { deleteArticleAudio, AUDIO_RETENTION_MS } from "../audio/tts.ts";

/** Rows locked and removed in one transaction. The next pass continues whatever is left. */
const NEWS_BATCH = 200;

/**
 * Receipts of the fetch itself. Judgements travel with the article or the event.
 * Interview, report, monitor and product calls are not in this list.
 */
const COLLECTION_RECEIPT_PURPOSES = ["source_fetch", "source_listing", "source_detail", "mp_history", "mp_article"];

export interface CollectedNewsPrune {
  articles: number;
  stories: number;
  facts: number;
  fetchRuns: number;
  collectionReceipts: number;
}

/** Derived caches (proxied images, share cards and posters) are rebuilt on demand; drop ones older than a month. */
async function pruneCache(dir: string, maxAgeMs: number, now: number): Promise<number> {
  let removed = 0;
  const walk = async (d: string): Promise<void> => {
    const entries = await readdir(d, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        await walk(p);
        continue;
      }
      const info = await stat(p).catch(() => null);
      if (info && now - info.mtimeMs > maxAgeMs) {
        await unlink(p).catch(() => {});
        removed += 1;
      }
    }
  };
  await walk(dir);
  return removed;
}

/**
 * Drops collected news stored more than 3 years ago, and the rows that exist only to serve it.
 * The clock is articles.discovered_at (入库时间), not the source's publication time.
 * Radar drafts, and anything that is not an article, are left alone.
 */
export async function pruneCollectedNews(now = new Date()): Promise<CollectedNewsPrune> {
  let articles = 0;
  for (;;) {
    const n = await pruneNewsBatch(now);
    if (n === 0) break;
    articles += n;
  }
  const facts = await pruneEmptyFacts();
  const stories = await pruneEmptyStories();
  const fetchRuns = await sql`DELETE FROM fetch_runs WHERE started_at < ${now}::timestamptz - interval '3 years'`;
  const collectionReceipts = await sql`
    DELETE FROM receipts
    WHERE created_at < ${now}::timestamptz - interval '3 years'
      AND purpose = ANY(${COLLECTION_RECEIPT_PURPOSES})`;
  return { articles, stories, facts, fetchRuns: fetchRuns.count, collectionReceipts: collectionReceipts.count };
}

async function pruneNewsBatch(now: Date): Promise<number> {
  return sql.begin(async (tx) => {
    // Radar drafts share the articles table and are kept. A missing source is still collected news.
    const rows = await tx<{ id: string }[]>`
      SELECT a.id
      FROM articles a
      LEFT JOIN sources s ON s.id = a.source_id
      WHERE a.discovered_at < ${now}::timestamptz - interval '3 years'
        AND coalesce(s.kind, '') <> 'radar_scout'
      ORDER BY a.discovered_at, a.id
      LIMIT ${NEWS_BATCH}
      FOR UPDATE OF a SKIP LOCKED`;
    if (!rows.length) return 0;
    const ids = rows.map((r) => r.id);
    const selected = await tx<{ article_id: string }[]>`
      SELECT article_id FROM selected_state WHERE article_id = ANY(${ids}) AND in_set`;
    for (const row of selected) await retractSelected(tx, row.article_id, now);
    await tx`DELETE FROM receipts WHERE substring(subject from '^article:([A-Za-z0-9_-]+)') = ANY(${ids})`;
    await tx`DELETE FROM embeddings WHERE kind = 'article' AND ref_id = ANY(${ids})`;
    await tx`
      INSERT INTO article_tombstones (identity_key, article_id, source_id, discovered_at)
      SELECT a.identity_key, a.id, a.source_id, a.discovered_at FROM articles a WHERE a.id = ANY(${ids})
      ON CONFLICT (identity_key) DO NOTHING`;
    const deleted = await tx`
      DELETE FROM articles a
      WHERE a.id = ANY(${ids}) AND a.discovered_at < ${now}::timestamptz - interval '3 years'`;
    for (const id of ids) {
      await deleteArticleAudio(id).catch(() => {});
    }
    return deleted.count;
  });
}

/** Facts with no remaining report. A manual fact stays, and so does the event it belongs to. */
async function pruneEmptyFacts(): Promise<number> {
  return sql.begin(async (tx) => {
    const rows = await tx<{ id: number }[]>`
      DELETE FROM facts f
      WHERE NOT f.manual
        AND NOT EXISTS (SELECT 1 FROM fact_articles fa WHERE fa.fact_id = f.id)
      RETURNING f.id`;
    const ids = rows.map((r) => String(r.id));
    await deleteNumberedReceipts(tx, "fact", ids);
    if (ids.length) await tx`DELETE FROM embeddings WHERE kind = 'fact' AND ref_id = ANY(${ids})`;
    return rows.length;
  });
}

/**
 * Events with no remaining news. A shell that only redirects to a live event stays.
 * A shell whose target is itself empty is removed with that target, so the old address does not
 * point at a page that no longer exists.
 */
async function pruneEmptyStories(): Promise<number> {
  return sql.begin(async (tx) => {
    const roots = await tx<{ id: number }[]>`
      SELECT s.id FROM stories s
      WHERE s.merged_into IS NULL
        AND NOT EXISTS (SELECT 1 FROM story_signals ss WHERE ss.story_id = s.id)
        AND NOT EXISTS (
          SELECT 1 FROM facts f JOIN fact_articles fa ON fa.fact_id = f.id WHERE f.story_id = s.id
        )
        AND NOT EXISTS (SELECT 1 FROM facts f WHERE f.story_id = s.id AND f.manual)`;
    if (!roots.length) return 0;
    const rootIds = roots.map((r) => r.id);
    const shells = await tx<{ id: number }[]>`SELECT id FROM stories WHERE merged_into = ANY(${rootIds})`;
    const ids = [...rootIds, ...shells.map((r) => r.id)];
    const idText = ids.map(String);
    await deleteNumberedReceipts(tx, "story", idText);
    await tx`DELETE FROM embeddings WHERE kind = 'story' AND ref_id = ANY(${idText})`;
    await tx`DELETE FROM story_aliases WHERE story_id = ANY(${ids})`;
    await tx`UPDATE stories SET merged_into = NULL WHERE merged_into = ANY(${ids})`;
    const deleted = await tx`DELETE FROM stories WHERE id = ANY(${ids})`;
    return deleted.count;
  });
}

async function deleteNumberedReceipts(tx: Tx, kind: "story" | "fact", ids: string[]): Promise<void> {
  if (!ids.length) return;
  const first = `^${kind}:([0-9]+)`;
  const second = `^${kind}:[0-9]+:([0-9]+)`;
  await tx`
    DELETE FROM receipts
    WHERE substring(subject from ${first}) = ANY(${ids})
       OR substring(subject from ${second}) = ANY(${ids})`;
}

/**
 * Drops article audio files older than 3 days and resets database audio fields.
 */
export async function pruneExpiredAudio(now = new Date()): Promise<number> {
  const audioDir = path.join(config.dataDir, "audio/articles");
  const threeDaysAgo = new Date(now.getTime() - AUDIO_RETENTION_MS);

  // 1. Delete physical MP3 files older than 3 days
  const prunedFiles = await pruneCache(audioDir, AUDIO_RETENTION_MS, now.getTime());

  // 2. Synchronize database: reset audio records for articles published/discovered/generated > 3 days ago
  await sql`
    UPDATE articles
    SET audio_status = 'none',
        audio_url = NULL,
        audio_transcript = NULL
    WHERE audio_status IS NOT NULL
      AND audio_status != 'none'
      AND (
        COALESCE(published_at, discovered_at, created_at) < ${threeDaysAgo}
        OR audio_generated_at < ${threeDaysAgo}
      )
  `;

  return prunedFiles;
}

export async function dailyRetention(now = new Date()) {
  const leases = await sql`DELETE FROM delivery_leases WHERE expires_at < ${now}`;
  // Scheduled-task history: 30 days (failures 90) is enough for the runs view.
  const runs = await sql`DELETE FROM job_runs WHERE started_at < ${new Date(now.getTime() - 30 * 86400_000)} AND (status IS DISTINCT FROM 'failed' OR started_at < ${new Date(now.getTime() - 90 * 86400_000)})`;
  // Raw files with a bounded life.
  const files = await sql<{ key: string }[]>`DELETE FROM stored_files WHERE expires_at < ${now} RETURNING key`;
  for (const f of files) await unlink(path.join(config.dataDir, f.key)).catch(() => {});
  const collectedNews = await pruneCollectedNews(now);
  const monthMs = 30 * 86400_000;
  const prunedAudio = await pruneExpiredAudio(now);
  const prunedCache =
    (await pruneCache(path.join(config.dataDir, "imgcache"), monthMs, now.getTime())) +
    (await pruneCache(path.join(config.dataDir, "ogcache"), monthMs, now.getTime())) +
    prunedAudio;
  return { deletedLeases: leases.count, deletedJobRuns: runs.count, deletedFiles: files.length, prunedCache, prunedAudio, collectedNews };
}
