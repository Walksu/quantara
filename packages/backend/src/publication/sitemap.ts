// Sitemap from the same public metadata as pages: reports, topics and their pages,
// the latest 500 stories, leaderboard pages and indexable items. Cached ~5 minutes and rebuilt in the
// background after that (crawlers get the previous copy meanwhile); if the database fails, the last
// successful sitemap is served (never an empty one). Bounded.
import { FEATURES } from "@aihot/industry/features";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import { cached } from "../lib/cache.ts";
import { escapeXml } from "../lib/text.ts";
import { siteUrl } from "./links.ts";
import { leaderboardUrls } from "../leaderboard/read.ts";
import { topicPageCounts } from "./topics.ts";
import { librarySitemap } from "../library/store.ts";

async function leaderboardDetailUrls(): Promise<string[]> {
  const fixed = new Set(["/leaderboard", "/leaderboard/sources", "/leaderboard/rules"]);
  return (await leaderboardUrls()).filter((u) => !fixed.has(u) && !u.startsWith("/leaderboard/category/"));
}

const MAX_URLS = 45_000;
const TTL_MS = 5 * 60 * 1000;
const CACHE_FILE = path.join(config.dataDir, "sitemap-last.xml");

let lastGood: string | null = null;

interface Entry {
  loc: string;
  lastmod?: Date | null;
  changefreq?: string;
  priority?: number;
}

async function build(): Promise<string> {
  const entries: Entry[] = [];
  const [latestItem] = await sql<{ t: Date | null }[]>`SELECT max(timeline_at) AS t FROM publications WHERE visibility = 'public' AND selected`;
  const [latestDaily] = await sql<{ key: string | null; t: Date | null }[]>`SELECT max(key) AS key, max(generated_at) AS t FROM reports WHERE kind = 'daily'`;
  const now = latestItem?.t ?? new Date();
  entries.push(
    { loc: "/", lastmod: now, changefreq: "hourly", priority: 1 },
    { loc: "/watch", lastmod: now, changefreq: "hourly", priority: 0.9 },
    { loc: "/interviews", lastmod: now, changefreq: "daily", priority: 0.8 },
    { loc: "/frontier", lastmod: now, changefreq: "daily", priority: 0.9 },
    { loc: "/frontier/collections/harness-engineering", changefreq: "daily", priority: 0.85 },
    { loc: "/frontier/collections/self-improving-agents", changefreq: "daily", priority: 0.85 },
    { loc: "/frontier/collections/hacker-papers", changefreq: "daily", priority: 0.85 },
    { loc: "/all", lastmod: now, changefreq: "hourly", priority: 0.9 },
    { loc: "/daily", lastmod: latestDaily?.t, changefreq: "daily", priority: 0.9 },
    { loc: "/hot", lastmod: now, changefreq: "hourly", priority: 0.9 },
    { loc: "/daily/archive", lastmod: latestDaily?.t, changefreq: "daily", priority: 0.7 },
    { loc: "/weekly", changefreq: "weekly", priority: 0.7 },
    { loc: "/monthly", changefreq: "monthly", priority: 0.6 },
    { loc: "/topics", changefreq: "daily", priority: 0.7 },
    { loc: "/agent", lastmod: now, changefreq: "weekly", priority: 0.7 },
    { loc: "/about", changefreq: "monthly", priority: 0.5 },
    { loc: "/terms", changefreq: "monthly", priority: 0.4 },
    { loc: "/privacy", changefreq: "monthly", priority: 0.4 },
    { loc: "/changelog", lastmod: now, changefreq: "weekly", priority: 0.5 },
  );
  for (const entry of await librarySitemap()) {
    entries.push({ loc: entry.loc, lastmod: entry.lastmod, changefreq: entry.loc === "/library" ? "weekly" : "monthly", priority: 0.6 });
  }
  if (FEATURES.leaderboard) {
    entries.push(
      { loc: "/leaderboard", changefreq: "daily", priority: 0.8 },
      { loc: "/leaderboard/sources", changefreq: "weekly", priority: 0.5 },
      { loc: "/leaderboard/rules", changefreq: "monthly", priority: 0.4 },
    );
    for (const board of ["coding", "reasoning", "knowledge", "professional"]) entries.push({ loc: `/leaderboard/category/${board}`, changefreq: "daily", priority: 0.6 });
  }
  if (FEATURES.codexResetMonitor) entries.push({ loc: "/codex-reset", changefreq: "hourly", priority: 0.6 });
  const reports = await sql<{ kind: string; key: string; generated_at: Date }[]>`SELECT kind, key, generated_at FROM reports ORDER BY kind, key DESC`;
  for (const r of reports) entries.push({ loc: `/${r.kind}/${r.key}`, lastmod: r.generated_at, changefreq: r.kind === "daily" ? "never" : "monthly", priority: r.kind === "daily" ? 0.6 : 0.6 });
  for (const t of await topicPageCounts()) {
    if (!t.indexable) continue;
    entries.push({ loc: `/topics/${t.slug}`, lastmod: t.latest, changefreq: "daily", priority: 0.6 });
    for (let p = 2; p <= t.pages; p++) entries.push({ loc: `/topics/${t.slug}/page/${p}`, lastmod: t.latest, changefreq: "weekly", priority: 0.3 });
  }
  // Stories with reports of their own; pages that only gather reports grouped elsewhere (imported story
  // levels, regrouped history) are reachable but not listed.
  const stories = await sql<{ public_id: string; latest_at: Date | null }[]>`
    SELECT public_id::text, latest_at FROM stories WHERE merged_into IS NULL AND EXISTS (
      SELECT 1 FROM facts f JOIN fact_articles fa ON fa.fact_id = f.id JOIN publications p ON p.article_id = fa.article_id
      WHERE f.story_id = stories.id AND fa.role IN ('primary', 'report') AND p.visibility = 'public' AND p.eligible)
    ORDER BY latest_at DESC NULLS LAST LIMIT 500`;
  for (const s of stories) entries.push({ loc: `/story/${s.public_id}`, lastmod: s.latest_at, changefreq: "daily", priority: 0.5 });
  // Model pages exist only for models on a public top-30 board; source pages for every registered source.
  if (FEATURES.leaderboard) for (const loc of await leaderboardDetailUrls()) entries.push({ loc, changefreq: "weekly", priority: 0.4 });

  // In-depth interviews and watch feeds
  try {
    const interviews = await sql<{ id: string; t: Date }[]>`
      SELECT id, COALESCE(updated_at, published_at, created_at) AS t
      FROM interviews
      WHERE status = 'approved'
      ORDER BY published_at DESC
      LIMIT 2000`;
    for (const it of interviews) {
      entries.push({ loc: `/interviews/${it.id}`, lastmod: it.t, changefreq: "weekly", priority: 0.7 });
    }
  } catch {
    // Non-blocking fallback
  }

  // Frontier AI Research daily curated papers
  try {
    const papers = await sql<{ slug: string; t: Date }[]>`
      SELECT slug, COALESCE(updated_at, published_at, created_at) AS t
      FROM frontier_papers
      WHERE status = 'published'
      ORDER BY issue_date DESC, featured DESC
      LIMIT 5000`;
    for (const p of papers) {
      entries.push({ loc: `/frontier/${p.slug}`, lastmod: p.t, changefreq: "weekly", priority: 0.8 });
    }
  } catch {
    // Non-blocking fallback
  }

  const remaining = Math.max(1000, Math.floor(MAX_URLS / 2 - entries.length));
  const items = await sql<{ id: string; t: Date }[]>`
    SELECT article_id AS id, updated_at AS t FROM publications WHERE visibility = 'public' AND indexable ORDER BY timeline_at DESC LIMIT ${remaining}`;
  for (const it of items) entries.push({ loc: `/items/${it.id}`, lastmod: it.t, changefreq: "monthly", priority: 0.5 });

  function toEn(path: string): string {
    if (path === "/") return "/en";
    return `/en${path}`;
  }

  const urls: string[] = [];
  for (const e of entries) {
    const zhLoc = siteUrl(e.loc);
    const enLoc = siteUrl(toEn(e.loc));
    const lastmodTag = e.lastmod ? `<lastmod>${e.lastmod.toISOString()}</lastmod>` : "";
    const changefreqTag = e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : "";

    // Primary / Chinese entry with cross-language alternates
    const zhParts = [
      `<loc>${escapeXml(zhLoc)}</loc>`,
      `<xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeXml(zhLoc)}"/>`,
      `<xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enLoc)}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(zhLoc)}"/>`,
    ];
    if (lastmodTag) zhParts.push(lastmodTag);
    if (changefreqTag) zhParts.push(changefreqTag);
    if (e.priority !== undefined) zhParts.push(`<priority>${e.priority}</priority>`);
    urls.push(`<url>\n${zhParts.join("\n")}\n</url>`);

    // English localized mirror
    const enPriority = e.priority !== undefined ? Math.max(0.1, Number((e.priority - 0.05).toFixed(2))) : undefined;
    const enParts = [
      `<loc>${escapeXml(enLoc)}</loc>`,
      `<xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeXml(zhLoc)}"/>`,
      `<xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enLoc)}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(zhLoc)}"/>`,
    ];
    if (lastmodTag) enParts.push(lastmodTag);
    if (changefreqTag) enParts.push(changefreqTag);
    if (enPriority !== undefined) enParts.push(`<priority>${enPriority}</priority>`);
    urls.push(`<url>\n${enParts.join("\n")}\n</url>`);
  }

  const body = urls.slice(0, MAX_URLS).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body}\n</urlset>\n`;
}

const sitemap = cached(refreshSitemap, { freshMs: TTL_MS, maxStaleMs: 60 * 60_000 });

export function sitemapXml(): Promise<string> {
  return sitemap.get();
}

async function refreshSitemap(): Promise<string> {
  try {
    const xml = await build();
    lastGood = xml;
    await mkdir(path.dirname(CACHE_FILE), { recursive: true });
    await writeFile(CACHE_FILE, xml).catch(() => {});
    return xml;
  } catch (error) {
    if (lastGood) return lastGood;
    const last = await readFile(CACHE_FILE, "utf8").catch(() => null);
    if (last) return last;
    throw error;
  }
}
