// Collected news is kept for 3 years from articles.discovered_at. Publication time does not
// shorten that. Radar drafts, library pieces, interviews and reports stay. A removed identity
// is not collected again.
import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import { upsertMaterial } from "@aihot/backend/content/materials";
import { pruneCollectedNews } from "@aihot/backend/operations/retention";

const NOW = new Date("2026-10-13T04:00:00Z");
const OLD = new Date("2023-04-01T00:00:00Z");
const KEPT = new Date("2024-04-01T00:00:00Z");
const SOURCE = `ret-${tag()}`;
const YT = `ret-yt-${tag()}`;
const RADAR = `ret-radar-${tag()}`;

const articleIds: string[] = [];
const storyIds: number[] = [];
let libraryId = "";
let reportKey = "";

before(async () => {
  await sql`INSERT INTO sources (id, name, kind, next_fetch_at) VALUES
    (${SOURCE}, 'Retention news', 'rss', '2100-01-01'),
    (${YT}, 'Retention interviews', 'youtube_channel', '2100-01-01'),
    (${RADAR}, 'Retention radar', 'radar_scout', '2100-01-01')`;
});

after(async () => {
  if (articleIds.length) {
    await sql`DELETE FROM selected_ledger WHERE article_id = ANY(${articleIds})`;
    await sql`DELETE FROM selected_state WHERE article_id = ANY(${articleIds})`;
    await sql`DELETE FROM articles WHERE id = ANY(${articleIds})`;
  }
  await sql`DELETE FROM article_tombstones WHERE source_id = ANY(${[SOURCE, YT, RADAR]})`;
  if (storyIds.length) {
    await sql`DELETE FROM story_aliases WHERE story_id = ANY(${storyIds})`;
    await sql`UPDATE stories SET merged_into = NULL WHERE id = ANY(${storyIds}) OR merged_into = ANY(${storyIds})`;
    await sql`DELETE FROM facts WHERE story_id = ANY(${storyIds})`;
    await sql`DELETE FROM stories WHERE id = ANY(${storyIds})`;
  }
  if (libraryId) await sql`DELETE FROM library_articles WHERE id = ${libraryId}`;
  if (reportKey) await sql`DELETE FROM reports WHERE kind = 'daily' AND key = ${reportKey}`;
  await sql`DELETE FROM receipts WHERE logical_key LIKE ${`ret-${SOURCE}-%`}`;
  await sql`DELETE FROM sources WHERE id = ANY(${[SOURCE, YT, RADAR]})`;
  await closeDb();
});

async function article(id: string, sourceId: string, discoveredAt: Date, publishedAt: Date | null = null) {
  articleIds.push(id);
  await sql`
    INSERT INTO articles (id, source_id, identity_key, url, title, published_at, discovered_at, timeline_at, body_text, body_status)
    VALUES (${id}, ${sourceId}, ${`id:${id}`}, ${`https://example.com/${id}`}, ${id}, ${publishedAt}, ${discoveredAt}, ${discoveredAt}, 'body', 'ok')`;
  await sql`INSERT INTO article_revisions (article_id, revision, title, body_text) VALUES (${id}, 1, ${id}, 'body')`;
  await sql`
    INSERT INTO publications (article_id, title, source_id, channel, url, discovered_at, timeline_at, sort_at)
    VALUES (${id}, ${id}, ${sourceId}, 'news', ${`https://example.com/${id}`}, ${discoveredAt}, ${discoveredAt}, ${discoveredAt})`;
  await sql`INSERT INTO analyses (article_id, input_revision, origin, summary_zh) VALUES (${id}, 1, 'rule', 'sum')`;
  await sql`INSERT INTO pool_search (article_id, direct) VALUES (${id}, ${id})`;
  await sql`INSERT INTO embeddings (kind, ref_id, model, text_hash, vector) VALUES ('article', ${id}, 'test', 'h', ${[0.1, 0.2]})`;
}

async function receipt(purpose: string, subject: string, createdAt: Date) {
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO receipts (logical_key, service, purpose, subject, status, request, response, created_at)
    VALUES (${`ret-${SOURCE}-${purpose}-${subject}-${createdAt.getTime()}`}, 'test', ${purpose}, ${subject}, 'completed', ${sql.json({ n: 1 })}, ${sql.json({ n: 2 })}, ${createdAt})
    RETURNING id`;
  await sql`
    INSERT INTO receipt_attempts (receipt_id, attempt, service, status, started_at)
    VALUES (${row!.id}, 1, 'test', 'received', ${createdAt})`;
  return row!.id;
}

test("news stored more than 3 years ago is removed and not collected again", async () => {
  const oldId = `old${tag()}`;
  const freshId = `new${tag()}`;
  const datedId = `dated${tag()}`;
  const radarId = `radar${tag()}`;
  await article(oldId, SOURCE, OLD);
  await article(freshId, SOURCE, KEPT);
  await article(datedId, SOURCE, KEPT, new Date("2015-06-01T00:00:00Z"));
  await article(radarId, RADAR, OLD);
  const score = await receipt("score_article", `article:${oldId}@1#0`, OLD);
  await receipt("score_article", `article:${freshId}@1`, KEPT);
  const [seq] = await sql<{ next: number }[]>`SELECT coalesce(max(seq), 0) + 1 AS next FROM selected_ledger`;
  await sql`
    INSERT INTO selected_ledger (seq, article_id, op, payload)
    VALUES (${seq!.next}, ${oldId}, 'upsert', ${sql.json({ id: oldId, title: oldId })})`;
  await sql`
    INSERT INTO selected_state (article_id, in_set, payload_hash, last_seq)
    VALUES (${oldId}, true, 'h', ${seq!.next})`;

  const result = await pruneCollectedNews(NOW);

  assert.ok(result.articles >= 1);
  assert.equal((await sql`SELECT 1 FROM articles WHERE id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM article_revisions WHERE article_id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM publications WHERE article_id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM analyses WHERE article_id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM pool_search WHERE article_id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM embeddings WHERE kind = 'article' AND ref_id = ${oldId}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE id = ${score}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM receipt_attempts WHERE receipt_id = ${score}`).length, 0);
  const [state] = await sql<{ in_set: boolean }[]>`SELECT in_set FROM selected_state WHERE article_id = ${oldId}`;
  assert.equal(state!.in_set, false);
  const [removed] = await sql<{ op: string }[]>`
    SELECT op FROM selected_ledger WHERE article_id = ${oldId} ORDER BY seq DESC LIMIT 1`;
  assert.equal(removed!.op, "remove");
  const [stone] = await sql<{ article_id: string }[]>`SELECT article_id FROM article_tombstones WHERE identity_key = ${`id:${oldId}`}`;
  assert.equal(stone!.article_id, oldId);

  for (const id of [freshId, datedId, radarId]) {
    assert.equal((await sql`SELECT 1 FROM articles WHERE id = ${id}`).length, 1, id);
  }

  const again = await upsertMaterial({
    sourceId: SOURCE,
    url: `https://example.com/${oldId}`,
    title: "back again",
    identityKey: `id:${oldId}`,
    via: "fetch",
    discoveredAt: NOW,
  });
  assert.equal(again.created, false);
  assert.equal(again.revised, false);
  assert.equal((await sql`SELECT 1 FROM articles WHERE identity_key = ${`id:${oldId}`}`).length, 0);
});

test("an event stays while it still has a newer report, and goes when it does not", async () => {
  const goneId = `gone${tag()}`;
  const stayOld = `stayold${tag()}`;
  const stayNew = `staynew${tag()}`;
  await article(goneId, SOURCE, OLD);
  await article(stayOld, SOURCE, OLD);
  await article(stayNew, SOURCE, KEPT);
  const [emptyStory] = await sql<{ id: number }[]>`
    INSERT INTO stories (public_id, title, latest_at) VALUES (gen_random_uuid(), 'empty event', ${OLD}) RETURNING id`;
  const [liveStory] = await sql<{ id: number }[]>`
    INSERT INTO stories (public_id, title, latest_at) VALUES (gen_random_uuid(), 'live event', ${KEPT}) RETURNING id`;
  const [manualStory] = await sql<{ id: number }[]>`
    INSERT INTO stories (public_id, title, latest_at) VALUES (gen_random_uuid(), 'manual event', ${OLD}) RETURNING id`;
  storyIds.push(emptyStory!.id, liveStory!.id, manualStory!.id);
  const [shell] = await sql<{ id: number }[]>`
    INSERT INTO stories (public_id, title, merged_into) VALUES (gen_random_uuid(), 'old address', ${emptyStory!.id}) RETURNING id`;
  storyIds.push(shell!.id);
  await sql`INSERT INTO story_aliases (public_id, story_id) VALUES (gen_random_uuid(), ${emptyStory!.id})`;
  const [emptyFact] = await sql<{ id: number }[]>`
    INSERT INTO facts (public_id, story_id, title) VALUES (${`f${tag()}`}, ${emptyStory!.id}, 'old fact') RETURNING id`;
  const [liveFact] = await sql<{ id: number }[]>`
    INSERT INTO facts (public_id, story_id, title) VALUES (${`f${tag()}b`}, ${liveStory!.id}, 'live fact') RETURNING id`;
  await sql`
    INSERT INTO facts (public_id, story_id, title, manual)
    VALUES (${`f${tag()}m`}, ${manualStory!.id}, 'kept fact', true)`;
  await sql`INSERT INTO fact_articles (fact_id, article_id) VALUES (${emptyFact!.id}, ${goneId}), (${liveFact!.id}, ${stayOld}), (${liveFact!.id}, ${stayNew})`;
  await sql`
    INSERT INTO story_signals (story_id, article_id, participant_key, source_id, kind, observed_at)
    VALUES (${emptyStory!.id}, ${goneId}, 'p', ${SOURCE}, 'editorial', ${OLD}),
           (${liveStory!.id}, ${stayNew}, 'p', ${SOURCE}, 'editorial', ${KEPT})`;
  await sql`INSERT INTO embeddings (kind, ref_id, model, text_hash, vector) VALUES ('story', ${String(emptyStory!.id)}, 'test', 's', ${[0.1]})`;
  await receipt("story_digest", `story:${emptyStory!.id}@1`, OLD);
  await receipt("story_digest", `story:${liveStory!.id}@2`, KEPT);

  await pruneCollectedNews(NOW);

  assert.equal((await sql`SELECT 1 FROM stories WHERE id = ${emptyStory!.id}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM stories WHERE id = ${shell!.id}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM stories WHERE id = ${liveStory!.id}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM stories WHERE id = ${manualStory!.id}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM articles WHERE id = ${stayNew}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM articles WHERE id = ${stayOld}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM fact_articles WHERE article_id = ${stayNew}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE subject = ${`story:${emptyStory!.id}@1`}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE subject = ${`story:${liveStory!.id}@2`}`).length, 1);
});

test("library, interviews, reports and their calls are kept; old fetch logs are not", async () => {
  libraryId = `lib${tag()}`;
  reportKey = `ret-${tag()}`;
  const interviewId = `iv${tag()}`;
  await sql`
    INSERT INTO library_articles (id, slug, kind, status, title, markdown, html, content_sha, created_by, created_at)
    VALUES (${libraryId}, ${`ret-${tag()}`}, 'markdown', 'draft', 'Library', 'md', '<p>md</p>', 'abc', 'test', ${OLD})`;
  await sql`
    INSERT INTO interviews (id, source_id, video_id, title, published_at, created_at)
    VALUES (${interviewId}, ${YT}, ${`v${tag()}`}, 'Interview', ${OLD}, ${OLD})`;
  await sql`
    INSERT INTO reports (kind, key, window_start, window_end, content, generated_at, created_at)
    VALUES ('daily', ${reportKey}, ${OLD}, ${NOW}, ${sql.json({ entries: [] })}, ${OLD}, ${OLD})`;
  const interviewReceipt = await receipt("interview_classify", `interview:${interviewId}`, OLD);
  const reportReceipt = await receipt("report_lead", `report:daily:${reportKey}`, OLD);
  const fetchReceipt = await receipt("source_fetch", `source:${SOURCE}`, OLD);
  const freshFetch = await receipt("source_fetch", `source:${SOURCE}:fresh`, KEPT);
  await sql`INSERT INTO fetch_runs (source_id, started_at, status) VALUES (${SOURCE}, ${OLD}, 'ok'), (${SOURCE}, ${KEPT}, 'ok')`;

  await pruneCollectedNews(NOW);

  assert.equal((await sql`SELECT 1 FROM library_articles WHERE id = ${libraryId}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM interviews WHERE id = ${interviewId}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM reports WHERE kind = 'daily' AND key = ${reportKey}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE id = ${interviewReceipt}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE id = ${reportReceipt}`).length, 1);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE id = ${fetchReceipt}`).length, 0);
  assert.equal((await sql`SELECT 1 FROM receipts WHERE id = ${freshFetch}`).length, 1);
  const runs = await sql<{ started_at: Date }[]>`SELECT started_at FROM fetch_runs WHERE source_id = ${SOURCE} ORDER BY started_at`;
  assert.equal(runs.length, 1);
  assert.equal(runs[0]!.started_at.toISOString(), KEPT.toISOString());
});
