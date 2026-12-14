// Daily IndexNow submission of newly indexable URLs. INDEXNOW_SUBMIT_ENABLED is the safety valve: off
// (the default) the list is computed and recorded but nothing is sent. Needs INDEXNOW_KEY.
import { config } from "../config.ts";
import { sql } from "../db.ts";
import { siteUrl } from "../publication/links.ts";

const MAX_URLS = 10_000;
const FRONTIER_COLLECTION_IDS = [
  "harness-engineering",
  "self-improving-agents",
  "hacker-papers",
] as const;

export interface IndexNowSubmitResult {
  status: "sent" | "disabled" | "empty" | "failed";
  httpStatus: number | null;
  urls: number;
  sample: string[];
}

/**
 * Submits URLs to IndexNow non-blockingly when INDEXNOW_SUBMIT_ENABLED and INDEXNOW_KEY are configured.
 * Accepts absolute URLs or site-relative paths.
 */
export async function submitUrlsToIndexNow(urls: string[]): Promise<IndexNowSubmitResult> {
  const normalized = Array.from(
    new Set(
      urls
        .map((u) => u.trim())
        .filter(Boolean)
        .map((u) => (/^https?:\/\//i.test(u) ? u : siteUrl(u.startsWith("/") ? u : `/${u}`))),
    ),
  ).slice(0, MAX_URLS);

  let status: IndexNowSubmitResult["status"] = normalized.length ? "disabled" : "empty";
  let httpStatus: number | null = null;
  const key = config.indexNowKey;

  if (normalized.length && config.indexNowSubmitEnabled && key) {
    try {
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: new URL(config.siteUrl).host,
          key,
          keyLocation: siteUrl(`/${key}.txt`),
          urlList: normalized,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      httpStatus = res.status;
      status = res.ok ? "sent" : "failed";
    } catch {
      status = "failed";
    }
  }

  return { status, httpStatus, urls: normalized.length, sample: normalized.slice(0, 3) };
}

export async function submitIndexNow(now = new Date()) {
  const [state] = await sql<{ value: { since: string } }[]>`SELECT value FROM settings WHERE key = 'indexnow.watermark'`;
  const since = state ? new Date(state.value.since) : new Date(now.getTime() - 86400_000);
  const items = await sql<{ id: string }[]>`
    SELECT article_id AS id FROM publications WHERE visibility = 'public' AND indexable AND updated_at > ${since} AND updated_at <= ${now}
    ORDER BY updated_at LIMIT ${MAX_URLS}`;
  const reports = await sql<{ kind: string; key: string }[]>`SELECT kind, key FROM reports WHERE generated_at > ${since} AND generated_at <= ${now}`;
  const stories = await sql<{ public_id: string }[]>`SELECT public_id::text FROM stories WHERE merged_into IS NULL AND created_at > ${since} AND created_at <= ${now} LIMIT 500`;
  let frontierPapers: Array<{ slug: string }> = [];
  try {
    frontierPapers = await sql<{ slug: string }[]>`
      SELECT slug
      FROM frontier_papers
      WHERE status = 'published'
        AND COALESCE(updated_at, published_at, created_at) > ${since}
        AND COALESCE(updated_at, published_at, created_at) <= ${now}
      ORDER BY COALESCE(updated_at, published_at, created_at) ASC
      LIMIT 5000`;
  } catch {
    frontierPapers = [];
  }

  const frontierUrls = frontierPapers.length
    ? [
        siteUrl("/frontier"),
        siteUrl("/en/frontier"),
        ...FRONTIER_COLLECTION_IDS.flatMap((id) => [
          siteUrl(`/frontier/collections/${id}`),
          siteUrl(`/en/frontier/collections/${id}`),
        ]),
        ...frontierPapers.flatMap((p) => [
          siteUrl(`/frontier/${p.slug}`),
          siteUrl(`/en/frontier/${p.slug}`),
        ]),
      ]
    : [];

  const urls = [
    ...items.map((i) => siteUrl(`/items/${i.id}`)),
    ...reports.map((r) => siteUrl(`/${r.kind}/${r.key}`)),
    ...stories.map((s) => siteUrl(`/story/${s.public_id}`)),
    ...frontierUrls,
  ].slice(0, MAX_URLS);

  const result = await submitUrlsToIndexNow(urls);
  if (result.status !== "failed") {
    await sql`INSERT INTO settings (key, value, updated_by) VALUES ('indexnow.watermark', ${sql.json({ since: now.toISOString() })}, 'worker')
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  }
  return result;
}
