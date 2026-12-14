import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { collapseWhitespace, stripTags } from "../lib/text.ts";
import { searchTweets, tweetText, type SdTweet } from "../providers/socialdata.ts";
import {
  detectTopLabs,
  ensureScholarWatchlist,
  extractArxivIdsFromText,
  FRONTIER_X_SOURCE_GROUPS,
  isAffiliationAuthorDuplicate,
} from "./taxonomy.ts";

export interface RecalledSignal {
  arxivId: string;
  title?: string;
  authors?: string;
  affiliations?: string;
  publishedAt?: Date | null;
  arxivUrl?: string;
  pdfUrl?: string;
  githubUrl?: string | null;
  abstract?: string;
  sourceTag: string;
  primaryCategory?: string | null;
  hfUpvotes?: number;
  hfComments?: number;
  hfRank?: number | null;
  alphaxivScore?: number;
  xHandles?: string[];
  xWeightedScore?: number;
  xSTierHits?: number;
  topicHints?: string[];
  readingListHints?: string[];
  xTweets?: Array<{ handle: string; tweetId: string; text: string; url: string; likes?: number }>;
  githubStars?: number;
  hasCode?: boolean;
  isTopLab?: boolean;
  matchedLabs?: string[];
  venueHint?: string | null;
}

interface MergedCandidate {
  arxivId: string;
  title: string;
  authors: string | null;
  affiliations: string | null;
  publishedAt: Date | null;
  arxivUrl: string;
  pdfUrl: string;
  githubUrl: string | null;
  abstract: string | null;
  sourceTags: Set<string>;
  primaryCategory: string | null;
  hfUpvotes: number;
  hfComments: number;
  hfRank: number | null;
  alphaxivScore: number;
  xHandles: Set<string>;
  xWeightedScore: number;
  xSTierHits: number;
  topicHints: Set<string>;
  readingListHints: Set<string>;
  xTweets: Array<{ handle: string; tweetId: string; text: string; url: string; likes?: number }>;
  githubStars: number;
  hasCode: boolean;
  isTopLab: boolean;
  matchedLabs: Set<string>;
  venueHint: string | null;
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractGithubUrl(text: string): string | null {
  const m = /https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i.exec(text);
  return m ? m[0].replace(/[.,;)\]]+$/, "") : null;
}

async function recallHuggingFaceDaily(issueDate: string): Promise<RecalledSignal[]> {
  const out: RecalledSignal[] = [];
  const urls = [
    "https://huggingface.co/api/daily_papers",
    `https://huggingface.co/api/daily_papers?date=${encodeURIComponent(issueDate)}`,
  ];
  const seen = new Set<string>();

  for (const url of urls) {
    try {
      const res = await guardedFetch(url, { timeoutMs: 12_000 });
      if (res.status !== 200) continue;
      const items = JSON.parse(res.text()) as Array<Record<string, any>>;
      if (!Array.isArray(items)) continue;
      const sorted = [...items].sort((a, b) => {
        const ua = Number((a.paper?.upvotes ?? a.upvotes) || 0);
        const ub = Number((b.paper?.upvotes ?? b.upvotes) || 0);
        return ub - ua;
      });
      for (let rankIdx = 0; rankIdx < sorted.length; rankIdx++) {
        const item = sorted[rankIdx]!;
        const p = (item.paper && typeof item.paper === "object" ? item.paper : item) as Record<string, any>;
        const rawId = String(p.id ?? item.id ?? "");
        const m = /(\d{4}\.\d{4,5})/.exec(rawId);
        if (!m) continue;
        const arxivId = m[1]!;
        if (seen.has(arxivId)) continue;
        seen.add(arxivId);

        const authors = Array.isArray(p.authors)
          ? p.authors.map((a: any) => a?.name).filter(Boolean).slice(0, 10).join(", ")
          : undefined;
        const githubRepo = typeof p.githubRepo === "string" && p.githubRepo.startsWith("http")
          ? p.githubRepo
          : typeof item.githubRepo === "string" && item.githubRepo.startsWith("http")
            ? item.githubRepo
            : extractGithubUrl(`${p.summary ?? ""} ${item.summary ?? ""}`);
        const pubMs = p.publishedAt ? Date.parse(String(p.publishedAt)) : NaN;
        const affRaw = Array.isArray(p.authors)
          ? p.authors.map((a: any) => a?.affiliation || "").filter(Boolean).join(", ")
          : "";
        const affClean = isAffiliationAuthorDuplicate(affRaw, authors) ? "" : affRaw;
        // Strict: NEVER run detectTopLabs on abstract/summary text
        const lab = affClean ? detectTopLabs(affClean) : { isTopLab: false, matchedLabs: [] };

        out.push({
          arxivId,
          title: collapseWhitespace(String(p.title ?? item.title ?? "")),
          authors,
          affiliations: affClean || undefined,
          publishedAt: Number.isFinite(pubMs) ? new Date(pubMs) : null,
          arxivUrl: `https://arxiv.org/abs/${arxivId}`,
          pdfUrl: `https://arxiv.org/pdf/${arxivId}`,
          githubUrl: githubRepo,
          abstract: collapseWhitespace(String(p.summary ?? item.summary ?? "")),
          sourceTag: "hf_daily",
          hfUpvotes: Number(p.upvotes ?? item.upvotes ?? 0) || 0,
          hfComments: Number(item.numComments ?? p.numComments ?? 0) || 0,
          hfRank: rankIdx + 1,
          githubStars: Number(p.githubStars ?? item.githubStars ?? 0) || 0,
          hasCode: Boolean(githubRepo),
          isTopLab: lab.isTopLab,
          matchedLabs: lab.matchedLabs,
        });
      }
    } catch {
      // Continue cleanly
    }
  }
  return out;
}

async function recallAlphaXiv(): Promise<RecalledSignal[]> {
  const out: RecalledSignal[] = [];
  const seen = new Set<string>();
  const endpoints = [
    "https://api.alphaxiv.org/papers/v3/feed?sort=Hot&interval=3%20Days&pageNum=0&pageSize=30",
    "https://www.alphaxiv.org/?sort=Hot",
  ];
  for (const url of endpoints) {
    try {
      const res = await guardedFetch(url, { timeoutMs: 12_000 });
      if (res.status !== 200) continue;
      const body = res.text();
      if (body.trim().startsWith("{") || body.trim().startsWith("[")) {
        const parsed = JSON.parse(body) as any;
        const rows = Array.isArray(parsed) ? parsed : (parsed.papers ?? parsed.data ?? parsed.items ?? []);
        if (Array.isArray(rows)) {
          for (const r of rows) {
            const rawId = String(r.universal_paper_id ?? r.canonical_id ?? r.arxiv_id ?? r.id ?? "");
            const m = /(\d{4}\.\d{4,5})/.exec(rawId);
            if (!m || seen.has(m[1]!)) continue;
            seen.add(m[1]!);
            const githubUrl = typeof r.github_url === "string" && r.github_url.startsWith("http")
              ? r.github_url
              : null;
            const pubStr = r.first_publication_date ?? r.publication_date;
            const pubMs = pubStr ? Date.parse(String(pubStr)) : NaN;
            const authors = Array.isArray(r.full_authors)
              ? r.full_authors.map((a: any) => (typeof a === "string" ? a : a?.name)).filter(Boolean).slice(0, 10).join(", ")
              : Array.isArray(r.authors)
                ? r.authors.map((a: any) => (typeof a === "string" ? a : a?.name)).filter(Boolean).slice(0, 10).join(", ")
                : undefined;
            out.push({
              arxivId: m[1]!,
              title: typeof r.title === "string" ? collapseWhitespace(r.title) : undefined,
              abstract: typeof r.abstract === "string" ? collapseWhitespace(r.abstract) : undefined,
              authors: authors || undefined,
              publishedAt: Number.isFinite(pubMs) ? new Date(pubMs) : null,
              githubUrl,
              hasCode: Boolean(githubUrl),
              githubStars: Number(r.github_stars ?? 0) || 0,
              sourceTag: "alphaxiv",
              alphaxivScore: Number(r.metrics?.total_votes ?? r.vote_count ?? r.votes ?? r.score ?? r.metrics?.visits_count?.all ?? 1) || 1,
            });
          }
          if (out.length > 0) return out;
        }
      }
      for (const id of extractArxivIdsFromText(body).slice(0, 30)) {
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ arxivId: id, sourceTag: "alphaxiv", alphaxivScore: 1 });
      }
    } catch {
      // Best effort
    }
  }
  return out;
}

async function recallPapersWithCodeAndScholarInbox(): Promise<RecalledSignal[]> {
  const out: RecalledSignal[] = [];
  const targets = [
    { url: "https://paperswithcode.com/api/v1/papers/?ordering=-published&items_per_page=30", tag: "pwc" },
    { url: "https://paperswithcode.co/", tag: "pwc" },
    { url: "https://www.scholar-inbox.com/", tag: "scholar_inbox" },
  ];
  for (const t of targets) {
    try {
      const res = await guardedFetch(t.url, { timeoutMs: 10_000 });
      if (res.status !== 200) continue;
      const body = res.text();
      if (body.trim().startsWith("{")) {
        const json = JSON.parse(body) as any;
        const list = Array.isArray(json.results) ? json.results : [];
        for (const item of list) {
          const arxivId = /(\d{4}\.\d{4,5})/.exec(String(item.arxiv_id ?? item.url_abs ?? ""))?.[1];
          if (!arxivId || arxivId < "2609.00000") continue;
          const repoUrl = typeof item.official?.url === "string" ? item.official.url : extractGithubUrl(JSON.stringify(item));
          out.push({
            arxivId,
            title: typeof item.title === "string" ? collapseWhitespace(item.title) : undefined,
            abstract: typeof item.abstract === "string" ? collapseWhitespace(item.abstract) : undefined,
            githubUrl: repoUrl,
            hasCode: Boolean(repoUrl),
            sourceTag: t.tag,
          });
        }
      } else {
        for (const id of extractArxivIdsFromText(body).filter((x) => x >= "2609.00000").slice(0, 25)) {
          out.push({
            arxivId: id,
            sourceTag: t.tag,
            hasCode: t.tag === "pwc",
          });
        }
      }
    } catch {
      // Non-blocking external source
    }
  }
  return out;
}

async function recallQuantaraPaperSources(): Promise<RecalledSignal[]> {
  const out: RecalledSignal[] = [];
  try {
    const rows = await sql<{ id: string; source_id: string; url: string; title: string; author: string | null; excerpt: string | null; body_text: string | null; published_at: Date | null }[]>`
      SELECT a.id, a.source_id, a.url, a.title, a.author, a.excerpt, a.body_text, a.published_at
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      WHERE a.discovered_at >= now() - interval '72 hours'
        AND (s.feed_rules->>'force_category' = 'paper' OR a.url ~* 'arxiv\.org|huggingface\.co/papers|alphaxiv\.org')
      ORDER BY a.discovered_at DESC
      LIMIT 150
    `;
    for (const r of rows) {
      const ids = extractArxivIdsFromText(`${r.url}\n${r.excerpt ?? ""}\n${(r.body_text ?? "").slice(0, 3000)}`)
        .filter((id) => id >= "2610.00000");
      for (const id of ids) {
        const gh = extractGithubUrl(`${r.excerpt ?? ""}\n${(r.body_text ?? "").slice(0, 3000)}`);
        const lowerSrc = `${r.source_id} ${r.url} ${r.author ?? ""} ${r.title}`.toLowerCase();
        const tag = r.source_id.includes("hf")
          ? "hf_daily"
          : r.source_id.includes("pwc")
            ? "pwc"
            : lowerSrc.includes("dair") || lowerSrc.includes("omarsar0")
              ? "dair_ai"
              : "quantara_sources";
        // Only carry article title/date when the article is specifically about this single arXiv paper;
        // multi-paper digests/roundups must resolve each paper's true title & publishedAt from arXiv API.
        const isSingleDirectArticle = ids.length === 1 && r.url.includes(id);
        out.push({
          arxivId: id,
          title: isSingleDirectArticle ? r.title : undefined,
          authors: isSingleDirectArticle ? (r.author ?? undefined) : undefined,
          publishedAt: isSingleDirectArticle ? r.published_at : undefined,
          githubUrl: gh,
          hasCode: Boolean(gh),
          sourceTag: tag,
        });
      }
    }
  } catch {
    // Non-blocking DB fallback
  }
  return out;
}

async function recallXScholarRadar(issueDate: string): Promise<{ signals: RecalledSignal[]; shardsQueried: number; tweetsScanned: number; liveStatus: string }> {
  await ensureScholarWatchlist();

  const scholars = await sql<{
    handle: string;
    display_name: string;
    affiliation: string | null;
    tier: "S" | "A" | "B";
    weight: number;
    topic_hint: string | null;
    reading_list_hint: string | null;
  }[]>`
    SELECT handle, display_name, affiliation, tier, weight, topic_hint, reading_list_hint
    FROM frontier_scholar_watchlist
    WHERE enabled = true
    ORDER BY weight DESC, handle ASC
  `;

  const scholarByHandle = new Map(scholars.map((s) => [s.handle.toLowerCase(), s]));
  const byArxiv = new Map<
    string,
    {
      handles: Set<string>;
      tweets: NonNullable<RecalledSignal["xTweets"]>;
      githubUrl: string | null;
      matchedLabs: Set<string>;
      topicHints: Set<string>;
      readingListHints: Set<string>;
    }
  >();
  let shardsQueried = 0;
  let tweetsScanned = 0;
  let liveStatus = scholars.length === 0 ? "no_watchlist" : "ok";

  const resolveIdsWithGithubFallback = async (hay: string, gh: string | null): Promise<string[]> => {
    const direct = extractArxivIdsFromText(hay);
    if (direct.length > 0) return direct;
    if (!gh) return [];
    const repoMatch = /github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i.exec(gh);
    if (!repoMatch?.[1]) return [];
    try {
      const readme = await guardedFetch(`https://raw.githubusercontent.com/${repoMatch[1]}/HEAD/README.md`, { timeoutMs: 5_000 });
      if (readme.status === 200) {
        return extractArxivIdsFromText(readme.text().slice(0, 4096)).filter((id) => id >= "2611.00000");
      }
    } catch {
      // Best-effort README lookup
    }
    return [];
  };

  const recordMention = (
    arxivId: string,
    handle: string,
    tweetId: string,
    text: string,
    url: string,
    likes: number | undefined,
    gh: string | null,
    sourceTopicHint?: string | null,
  ) => {
    const info = scholarByHandle.get(handle);
    // Strict: ONLY match top lab from known scholar affiliation, never tweet prose
    const labMatch = info?.affiliation ? detectTopLabs(info.affiliation) : { isTopLab: false, matchedLabs: [] };
    let entry = byArxiv.get(arxivId);
    if (!entry) {
      entry = {
        handles: new Set(),
        tweets: [],
        githubUrl: null,
        matchedLabs: new Set(),
        topicHints: new Set(),
        readingListHints: new Set(),
      };
      byArxiv.set(arxivId, entry);
    }
    entry.handles.add(handle);
    if (info?.topic_hint && info.topic_hint !== "cross-topic") entry.topicHints.add(info.topic_hint);
    if (sourceTopicHint && sourceTopicHint !== "cross-topic") entry.topicHints.add(sourceTopicHint);
    if (info?.reading_list_hint) entry.readingListHints.add(info.reading_list_hint);
    if (entry.tweets.length < 5 && !entry.tweets.some((e) => e.tweetId === tweetId)) {
      entry.tweets.push({ handle, tweetId, text: text.slice(0, 280), url, likes });
    }
    if (!entry.githubUrl && gh) entry.githubUrl = gh;
    for (const lab of labMatch.matchedLabs) entry.matchedLabs.add(lab);
  };

  // Channel B1: Read-only scan of existing dynamic X articles that happen to link arXiv (does NOT write to articles/sources)
  try {
    const dbTweets = await sql<{ source_id: string; url: string; author: string | null; title: string; excerpt: string | null; body_text: string | null; x_post: Record<string, any> | null }[]>`
      SELECT source_id, url, author, title, excerpt, body_text, x_post
      FROM articles
      WHERE discovered_at >= now() - interval '7 days'
        AND (x_post IS NOT NULL OR source_id LIKE 'x%')
        AND (url ~* 'arxiv\.org|huggingface\.co/papers|alphaxiv\.org' OR COALESCE(body_text, '') ~* 'arxiv\.org|huggingface\.co/papers|alphaxiv\.org' OR COALESCE(excerpt, '') ~* 'arxiv\.org')
      ORDER BY discovered_at DESC
      LIMIT 300
    `;
    const groupTopicMap = new Map(FRONTIER_X_SOURCE_GROUPS.map((g) => [g.id, g.topicId]));
    for (const row of dbTweets) {
      const handle = (row.x_post?.handle || row.author || "x_curator").toString().replace(/^@/, "").toLowerCase();
      const quoted = row.x_post?.quoted?.text ?? "";
      const hay = `${row.url}\n${row.title}\n${row.excerpt ?? ""}\n${(row.body_text ?? "").slice(0, 2000)}\n${quoted}`;
      const arxivIds = extractArxivIdsFromText(hay).filter((id) => id >= "2609.00000");
      if (arxivIds.length === 0) continue;
      const gh = extractGithubUrl(hay);
      const srcTopic = groupTopicMap.get(row.source_id) ?? null;
      for (const arxivId of arxivIds) {
        recordMention(
          arxivId,
          handle,
          String(row.x_post?.tweetId ?? row.url),
          row.x_post?.text ?? row.excerpt ?? row.title,
          row.url,
          undefined,
          gh,
          srcTopic,
        );
      }
    }
  } catch {
    // Non-blocking DB tweet scan
  }

  // Channel B2: Dedicated Frontier X Radar queries (12 DAIR.AI Topic groups, isolated strictly to frontier_candidates)
  if (FRONTIER_X_SOURCE_GROUPS.length > 0) {
    const hourBucket = new Date().toISOString().slice(0, 13);
    for (const group of FRONTIER_X_SOURCE_GROUPS) {
      try {
        const res = await searchTweets(group.query, {
          purpose: "frontier_x_radar",
          subject: `frontier:${issueDate}:${group.id}`,
          window: hourBucket,
          type: "Latest",
        });
        shardsQueried += 1;
        tweetsScanned += res.tweets.length;
        let shardHits = 0;

        for (const t of res.tweets as SdTweet[]) {
          const handle = (t.user?.screen_name ?? "").toLowerCase();
          if (!handle) continue;
          const expanded = (t.entities?.urls ?? []).map((u) => u.expanded_url || u.url).join(" ");
          const qExpanded = (t.quoted_status?.entities?.urls ?? []).map((u) => u.expanded_url || u.url).join(" ");
          const qText = t.quoted_status ? tweetText(t.quoted_status) : "";
          const fullHay = `${tweetText(t)}\n${expanded}\n${qText}\n${qExpanded}`;
          const gh = extractGithubUrl(fullHay);
          const arxivIds = await resolveIdsWithGithubFallback(fullHay, gh);
          if (arxivIds.length === 0) continue;
          for (const arxivId of arxivIds) {
            shardHits += 1;
            recordMention(
              arxivId,
              handle,
              t.id_str,
              tweetText(t),
              `https://x.com/${t.user.screen_name}/status/${t.id_str}`,
              t.favorite_count,
              gh,
              group.topicId,
            );
          }
        }
        console.info(
          `[frontier-x-radar] shard=${group.id} tweets=${res.tweets.length} x_scholar_hits=${shardHits}`,
        );
      } catch (err) {
        const msg = String(err).slice(0, 160);
        console.warn(`[frontier-x-radar] shard=${group.id} failed: ${msg}`);
        liveStatus = msg;
        break;
      }
    }

    if (shardsQueried > 0) {
      await sql`
        UPDATE frontier_scholar_watchlist
        SET last_checked_at = now()
        WHERE handle = ANY(${scholars.map((s) => s.handle)})
      `;
    }
  }

  const signals: RecalledSignal[] = [];
  for (const [arxivId, entry] of byArxiv.entries()) {
    let weighted = 0;
    let sHits = 0;
    for (const h of entry.handles) {
      const info = scholarByHandle.get(h);
      weighted += info ? Number(info.weight) : 1.0;
      if (info?.tier === "S") sHits += 1;
    }
    signals.push({
      arxivId,
      sourceTag: "x_scholar",
      xHandles: [...entry.handles],
      xWeightedScore: Number(weighted.toFixed(2)),
      xSTierHits: sHits,
      topicHints: [...entry.topicHints],
      readingListHints: [...entry.readingListHints],
      xTweets: entry.tweets,
      githubUrl: entry.githubUrl,
      hasCode: Boolean(entry.githubUrl),
      isTopLab: entry.matchedLabs.size > 0,
      matchedLabs: [...entry.matchedLabs],
    });
  }
  return { signals, shardsQueried, tweetsScanned, liveStatus };
}

async function recallGitHubStarSurge(): Promise<RecalledSignal[]> {
  const out: RecalledSignal[] = [];
  const sinceDate = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);

  // 1. Check recent Quantara github_trending_repos already persisted
  try {
    const dbRepos = await sql<{ full_name: string; url: string; stars: number; description: string | null; ai_summary: string | null }[]>`
      SELECT full_name, url, stars, description, ai_summary
      FROM github_trending_repos
      WHERE updated_at >= now() - interval '7 days'
      ORDER BY stars_today DESC, stars DESC
      LIMIT 60
    `;
    for (const r of dbRepos) {
      const ids = extractArxivIdsFromText(`${r.description ?? ""}\n${r.ai_summary ?? ""}`);
      for (const id of ids) {
        out.push({
          arxivId: id,
          githubUrl: r.url,
          githubStars: r.stars,
          hasCode: true,
          sourceTag: "github_star",
        });
      }
    }
  } catch {
    // Non-blocking
  }

  // 2. GitHub Search API for newly surging repos referencing arxiv
  try {
    const res = await guardedFetch(
      `https://api.github.com/search/repositories?q=arxiv+stars:>15&sort=updated&order=desc&per_page=20`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Quantara-Frontier-Radar/1.0",
        },
        timeoutMs: 10_000,
      },
    );
    if (res.status === 200) {
      const json = JSON.parse(res.text()) as { items?: Array<Record<string, any>> };
      for (const repo of json.items ?? []) {
        const stars = Number(repo.stargazers_count ?? 0);
        if (stars < 15) continue;
        let ids = extractArxivIdsFromText(`${repo.description ?? ""} ${repo.homepage ?? ""}`).filter((id) => id >= "2609.00000");
        if (ids.length === 0 && repo.full_name) {
          try {
            const readme = await guardedFetch(`https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch || "main"}/README.md`, { timeoutMs: 6_000 });
            if (readme.status === 200) {
              ids = extractArxivIdsFromText(readme.text().slice(0, 5000)).filter((id) => id >= "2609.00000");
            }
          } catch {
            // Skip unreachable README
          }
        }
        for (const id of ids.slice(0, 3)) {
          out.push({
            arxivId: id,
            githubUrl: String(repo.html_url),
            githubStars: stars,
            hasCode: true,
            sourceTag: "github_star",
          });
        }
      }
    }
  } catch {
    // Non-blocking
  }

  return out;
}

async function enrichMetadataBatch(candidates: Map<string, MergedCandidate>): Promise<void> {
  const ids = [...candidates.keys()];
  if (ids.length === 0) return;

  // 1. Official arXiv Atom API batch metadata + comments + affiliation tags
  for (let i = 0; i < ids.length; i += 25) {
    const chunk = ids.slice(i, i + 25);
    try {
      const res = await guardedFetch(
        `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(chunk.join(","))}&max_results=${chunk.length}`,
        { timeoutMs: 20_000 },
      );
      if (res.status !== 200) continue;
      const xml = res.text();
      for (const entry of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
        const block = entry[1] ?? "";
        const idRaw = /<id>([\s\S]*?)<\/id>/i.exec(block)?.[1] ?? "";
        const arxivId = /(\d{4}\.\d{4,5})/.exec(idRaw)?.[1];
        if (!arxivId) continue;
        const target = candidates.get(arxivId);
        if (!target) continue;

        const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] ?? "";
        const summaryRaw = /<summary>([\s\S]*?)<\/summary>/i.exec(block)?.[1] ?? "";
        const publishedRaw = /<published>([\s\S]*?)<\/published>/i.exec(block)?.[1]?.trim() ?? "";
        const commentRaw = /<arxiv:comment[^>]*>([\s\S]*?)<\/arxiv:comment>/i.exec(block)?.[1] ?? "";
        const primaryCat = /<arxiv:primary_category[^>]*term="([^"]+)"/i.exec(block)?.[1]
          ?? /<category[^>]*term="([^"]+)"/i.exec(block)?.[1]
          ?? null;
        const authors = [...block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)]
          .map((m) => collapseWhitespace(decodeXml(m[1] ?? "")))
          .filter(Boolean)
          .slice(0, 12);
        const affs = [...block.matchAll(/<arxiv:affiliation[^>]*>([\s\S]*?)<\/arxiv:affiliation>/gi)]
          .map((m) => collapseWhitespace(decodeXml(m[1] ?? "")))
          .filter(Boolean);

        const title = collapseWhitespace(decodeXml(stripTags(titleRaw)));
        const summary = collapseWhitespace(decodeXml(stripTags(summaryRaw)));
        const comment = collapseWhitespace(decodeXml(stripTags(commentRaw)));

        if (title && (!target.title || target.title === `arXiv:${arxivId}`)) target.title = title;
        if (authors.length && !target.authors) target.authors = authors.join(", ");
        if (primaryCat && !target.primaryCategory) target.primaryCategory = primaryCat;
        if (summary && (!target.abstract || summary.length > target.abstract.length)) target.abstract = summary;
        if (affs.length > 0 && !target.affiliations) {
          const joined = [...new Set(affs)].slice(0, 6).join(", ");
          if (!isAffiliationAuthorDuplicate(joined, target.authors)) {
            target.affiliations = joined;
          }
        }
        if (!target.publishedAt && publishedRaw) {
          const ms = Date.parse(publishedRaw);
          if (Number.isFinite(ms)) target.publishedAt = new Date(ms);
        }
        if (comment) {
          const gh = extractGithubUrl(comment);
          if (gh && !target.githubUrl) {
            target.githubUrl = gh;
            target.hasCode = true;
          }
          const venue = /\b((?:ICLR|NeurIPS|ICML|ACL|EMNLP|AAAI|CVPR|COLM|AAMAS)\s*20\d{2}(?:\s*(?:Oral|Spotlight|Best Paper))?)\b/i.exec(comment)?.[1];
          if (venue) target.venueHint = venue;
        }
        // Strict: NEVER pass abstract or comment into detectTopLabs
        const lab = target.affiliations ? detectTopLabs(target.affiliations) : { isTopLab: false, matchedLabs: [] };
        if (lab.isTopLab) {
          target.isTopLab = true;
          for (const l of lab.matchedLabs) target.matchedLabs.add(l);
        }
      }
    } catch {
      // Best effort batch metadata
    }
  }

  // 2. OpenAlex batch DOI lookup (`10.48550/arXiv.<id>`) for institutional affiliation & top-lab verification
  for (let i = 0; i < ids.length; i += 25) {
    const chunk = ids.slice(i, i + 25);
    const filter = chunk.map((id) => `https://doi.org/10.48550/arXiv.${id}`).join("|");
    try {
      const res = await guardedFetch(
        `https://api.openalex.org/works?filter=doi:${encodeURIComponent(filter)}&per-page=25&mailto=research@quantara.cn`,
        { headers: { accept: "application/json" }, timeoutMs: 12_000 },
      );
      if (res.status !== 200) continue;
      const json = JSON.parse(res.text()) as { results?: Array<Record<string, any>> };
      for (const work of json.results ?? []) {
        const doi = String(work.doi ?? "");
        const arxivId = /10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i.exec(doi)?.[1];
        if (!arxivId) continue;
        const target = candidates.get(arxivId);
        if (!target) continue;

        const insts = new Set<string>();
        for (const auth of work.authorships ?? []) {
          for (const inst of auth.institutions ?? []) {
            if (inst?.display_name) insts.add(String(inst.display_name));
          }
          for (const rawAff of auth.raw_affiliation_strings ?? []) {
            const lab = detectTopLabs(String(rawAff));
            if (lab.isTopLab) {
              target.isTopLab = true;
              for (const l of lab.matchedLabs) target.matchedLabs.add(l);
            }
          }
        }
        if (insts.size > 0) {
          const instStr = [...insts].slice(0, 5).join(", ");
          if (!isAffiliationAuthorDuplicate(instStr, target.authors)) {
            target.affiliations = target.affiliations || instStr;
          }
          const lab = detectTopLabs(instStr);
          if (lab.isTopLab) {
            target.isTopLab = true;
            target.sourceTags.add("top_lab");
            for (const l of lab.matchedLabs) target.matchedLabs.add(l);
          }
        }
      }
    } catch {
      // Best effort OpenAlex enrichment
    }
  }
}

const ALLOWED_AI_CATEGORIES = new Set([
  "cs.AI", "cs.CL", "cs.LG", "cs.CV", "cs.RO",
  "cs.SE", "cs.MA", "cs.IR", "cs.NE", "cs.HC", "cs.SY", "stat.ML",
]);
const MAX_L1_AGE_MS = 45 * 24 * 60 * 60 * 1000;

export function isEligibleL1Candidate(
  c: { arxivId?: string | null; title?: string | null; primaryCategory?: string | null; publishedAt?: Date | null },
  nowMs = Date.now(),
): boolean {
  if (!c.title || c.title.startsWith("arXiv:")) return false;
  if (c.arxivId && /^\d{4}\.\d{4,5}$/.test(c.arxivId) && c.arxivId < "2610.00000") return false;
  if (c.primaryCategory && !ALLOWED_AI_CATEGORIES.has(c.primaryCategory)) return false;
  if (c.publishedAt && nowMs - c.publishedAt.getTime() > MAX_L1_AGE_MS) return false;
  return true;
}

export interface Layer1Result {
  issueDate: string;
  recalledTotal: number;
  upsertedCount: number;
  byChannel: Record<string, number | string>;
}

/**
 * Layer 1: Orthogonal Peer/Community Recall (0 LLM cost).
 * Pulls HF Daily Papers, alphaXiv, PwC/Scholar Inbox, Quantara Paper DB, X Scholar Radar, and GitHub Star Surge.
 * Normalizes by arxiv_id into frontier_candidates.
 */
async function mergeAndUpsertSignals(issueDate: string, allSignals: RecalledSignal[]): Promise<{ recalledTotal: number; upsertedCount: number }> {
  const merged = new Map<string, MergedCandidate>();

  for (const s of allSignals) {
    let cur = merged.get(s.arxivId);
    if (!cur) {
      cur = {
        arxivId: s.arxivId,
        title: s.title || `arXiv:${s.arxivId}`,
        authors: s.authors ?? null,
        affiliations: s.affiliations ?? null,
        publishedAt: s.publishedAt ?? null,
        arxivUrl: s.arxivUrl ?? `https://arxiv.org/abs/${s.arxivId}`,
        pdfUrl: s.pdfUrl ?? `https://arxiv.org/pdf/${s.arxivId}`,
        githubUrl: s.githubUrl ?? null,
        abstract: s.abstract ?? null,
        sourceTags: new Set([s.sourceTag]),
        primaryCategory: s.primaryCategory ?? null,
        hfUpvotes: s.hfUpvotes ?? 0,
        hfComments: s.hfComments ?? 0,
        hfRank: s.hfRank ?? null,
        alphaxivScore: s.alphaxivScore ?? 0,
        xHandles: new Set(s.xHandles ?? []),
        xWeightedScore: s.xWeightedScore ?? 0,
        xSTierHits: s.xSTierHits ?? 0,
        topicHints: new Set(s.topicHints ?? []),
        readingListHints: new Set(s.readingListHints ?? []),
        xTweets: [...(s.xTweets ?? [])],
        githubStars: s.githubStars ?? 0,
        hasCode: Boolean(s.hasCode || s.githubUrl),
        isTopLab: Boolean(s.isTopLab),
        matchedLabs: new Set(s.matchedLabs ?? []),
        venueHint: s.venueHint ?? null,
      };
      merged.set(s.arxivId, cur);
    } else {
      cur.sourceTags.add(s.sourceTag);
      if (s.title && (!cur.title || cur.title.startsWith("arXiv:"))) cur.title = s.title;
      if (s.authors && !cur.authors) cur.authors = s.authors;
      if (s.primaryCategory && !cur.primaryCategory) cur.primaryCategory = s.primaryCategory;
      if (s.affiliations && !cur.affiliations) cur.affiliations = s.affiliations;
      if (s.publishedAt && !cur.publishedAt) cur.publishedAt = s.publishedAt;
      if (s.githubUrl && !cur.githubUrl) cur.githubUrl = s.githubUrl;
      if (s.abstract && (!cur.abstract || s.abstract.length > cur.abstract.length)) cur.abstract = s.abstract;
      cur.hfUpvotes = Math.max(cur.hfUpvotes, s.hfUpvotes ?? 0);
      cur.hfComments = Math.max(cur.hfComments, s.hfComments ?? 0);
      if (s.hfRank != null) cur.hfRank = cur.hfRank == null ? s.hfRank : Math.min(cur.hfRank, s.hfRank);
      cur.alphaxivScore = Math.max(cur.alphaxivScore, s.alphaxivScore ?? 0);
      cur.githubStars = Math.max(cur.githubStars, s.githubStars ?? 0);
      if (s.hasCode || s.githubUrl) cur.hasCode = true;
      if (s.isTopLab) cur.isTopLab = true;
      for (const h of s.xHandles ?? []) cur.xHandles.add(h);
      cur.xWeightedScore = Math.max(cur.xWeightedScore, s.xWeightedScore ?? 0);
      cur.xSTierHits = Math.max(cur.xSTierHits, s.xSTierHits ?? 0);
      for (const th of s.topicHints ?? []) cur.topicHints.add(th);
      for (const rlh of s.readingListHints ?? []) cur.readingListHints.add(rlh);
      for (const tw of s.xTweets ?? []) {
        if (cur.xTweets.length < 5 && !cur.xTweets.some((e) => e.tweetId === tw.tweetId)) {
          cur.xTweets.push(tw);
        }
      }
      for (const lab of s.matchedLabs ?? []) cur.matchedLabs.add(lab);
    }
  }

  await enrichMetadataBatch(merged);

  // Filter out empty stubs, non-AI categories, and >45-day stale papers before L1 DB persistence
  const nowMs = Date.now();
  const validList = [...merged.values()].filter((c) => isEligibleL1Candidate(c, nowMs));

  await sql`
    INSERT INTO frontier_issues (issue_date, status)
    VALUES (${issueDate}::date, 'collecting')
    ON CONFLICT (issue_date) DO UPDATE SET updated_at = now()
  `;

  let upsertedCount = 0;
  for (const c of validList) {
    if (c.isTopLab) c.sourceTags.add("top_lab");
    const canonicalKey = `arxiv:${c.arxivId}`;
    const sourceTags = [...c.sourceTags];
    const xHandles = [...c.xHandles];
    const matchedLabs = [...c.matchedLabs];
    const xMentions = xHandles.length;
    const topicHints = [...c.topicHints];
    const readingListHints = [...c.readingListHints];

    const affSafe = isAffiliationAuthorDuplicate(c.affiliations, c.authors) ? null : c.affiliations;

    await sql`
      INSERT INTO frontier_candidates (
        canonical_key, arxiv_id, issue_date, title, authors, affiliations, primary_category, published_at,
        arxiv_url, pdf_url, github_url, code_url, abstract,
        source_tags, hf_upvotes, hf_comments, hf_rank, alphaxiv_score,
        x_mentions, x_handles, x_weighted_score, x_s_tier_hits, topic_hints, reading_list_hints,
        x_tweets, github_stars, has_code, is_top_lab, matched_labs,
        signal_payload
      )
      VALUES (
        ${canonicalKey}, ${c.arxivId}, ${issueDate}::date, ${c.title}, ${c.authors}, ${affSafe}, ${c.primaryCategory}, ${c.publishedAt},
        ${c.arxivUrl}, ${c.pdfUrl}, ${c.githubUrl}, ${c.githubUrl}, ${c.abstract},
        ${sourceTags}, ${c.hfUpvotes}, ${c.hfComments}, ${c.hfRank}, ${c.alphaxivScore},
        ${xMentions}, ${xHandles}, ${c.xWeightedScore}, ${c.xSTierHits}, ${topicHints}, ${readingListHints},
        ${sql.json(c.xTweets as never)}, ${c.githubStars}, ${c.hasCode}, ${c.isTopLab}, ${matchedLabs},
        ${sql.json({ venueHint: c.venueHint } as never)}
      )
      ON CONFLICT (arxiv_id) DO UPDATE SET
        issue_date = CASE
          WHEN frontier_candidates.review_status = 'pending'
           AND frontier_candidates.issue_date < EXCLUDED.issue_date
          THEN EXCLUDED.issue_date
          ELSE frontier_candidates.issue_date
        END,
        title = COALESCE(NULLIF(EXCLUDED.title, ''), frontier_candidates.title),
        authors = COALESCE(EXCLUDED.authors, frontier_candidates.authors),
        affiliations = COALESCE(EXCLUDED.affiliations, frontier_candidates.affiliations),
        primary_category = COALESCE(EXCLUDED.primary_category, frontier_candidates.primary_category),
        published_at = COALESCE(EXCLUDED.published_at, frontier_candidates.published_at),
        github_url = COALESCE(frontier_candidates.github_url, EXCLUDED.github_url),
        code_url = COALESCE(frontier_candidates.code_url, EXCLUDED.code_url),
        abstract = CASE
          WHEN length(COALESCE(EXCLUDED.abstract, '')) > length(COALESCE(frontier_candidates.abstract, ''))
          THEN EXCLUDED.abstract ELSE frontier_candidates.abstract END,
        source_tags = ARRAY(SELECT DISTINCT unnest(frontier_candidates.source_tags || EXCLUDED.source_tags)),
        hf_upvotes = GREATEST(frontier_candidates.hf_upvotes, EXCLUDED.hf_upvotes),
        hf_comments = GREATEST(frontier_candidates.hf_comments, EXCLUDED.hf_comments),
        hf_rank = CASE
          WHEN EXCLUDED.hf_rank IS NULL THEN frontier_candidates.hf_rank
          WHEN frontier_candidates.hf_rank IS NULL THEN EXCLUDED.hf_rank
          ELSE LEAST(frontier_candidates.hf_rank, EXCLUDED.hf_rank) END,
        alphaxiv_score = GREATEST(frontier_candidates.alphaxiv_score, EXCLUDED.alphaxiv_score),
        x_handles = ARRAY(SELECT DISTINCT unnest(frontier_candidates.x_handles || EXCLUDED.x_handles)),
        x_mentions = GREATEST(
          frontier_candidates.x_mentions,
          (SELECT count(DISTINCT h)::int FROM unnest(frontier_candidates.x_handles || EXCLUDED.x_handles) AS h)
        ),
        x_weighted_score = GREATEST(frontier_candidates.x_weighted_score, EXCLUDED.x_weighted_score),
        x_s_tier_hits = GREATEST(frontier_candidates.x_s_tier_hits, EXCLUDED.x_s_tier_hits),
        topic_hints = ARRAY(SELECT DISTINCT unnest(frontier_candidates.topic_hints || EXCLUDED.topic_hints)),
        reading_list_hints = ARRAY(SELECT DISTINCT unnest(frontier_candidates.reading_list_hints || EXCLUDED.reading_list_hints)),
        x_tweets = CASE
          WHEN jsonb_array_length(EXCLUDED.x_tweets) > jsonb_array_length(frontier_candidates.x_tweets)
          THEN EXCLUDED.x_tweets ELSE frontier_candidates.x_tweets END,
        github_stars = GREATEST(frontier_candidates.github_stars, EXCLUDED.github_stars),
        has_code = frontier_candidates.has_code OR EXCLUDED.has_code,
        is_top_lab = EXCLUDED.is_top_lab,
        matched_labs = EXCLUDED.matched_labs,
        updated_at = now()
    `;
    upsertedCount += 1;
  }

  return { recalledTotal: validList.length, upsertedCount };
}

/**
 * Layer 1: Orthogonal Peer/Community Recall (0 LLM cost).
 * Pulls HF Daily Papers, alphaXiv, PwC/Scholar Inbox, Quantara Paper DB, Frontier X Scholar Radar, and GitHub Star Surge.
 * Writes exclusively to frontier_candidates; never writes to news/dynamics sources or articles.
 */
export async function runLayer1Recall(issueDate: string): Promise<Layer1Result> {
  const {
    loadExcludedArxivIds,
    recallTopInstitutionsOpenAlex,
    recallTier1LabBlogs,
    recallNicheArxivTracks,
  } = await import("./recall-sources.ts");

  const [
    hfSignals,
    axSignals,
    pwcSignals,
    dbSignals,
    xRadar,
    ghSignals,
    openAlexSignals,
    blogSignals,
    nicheArxivSignals,
    excludedIds,
  ] = await Promise.all([
    recallHuggingFaceDaily(issueDate),
    recallAlphaXiv(),
    recallPapersWithCodeAndScholarInbox(),
    recallQuantaraPaperSources(),
    recallXScholarRadar(issueDate),
    recallGitHubStarSurge(),
    recallTopInstitutionsOpenAlex(issueDate),
    recallTier1LabBlogs(issueDate),
    recallNicheArxivTracks(issueDate),
    loadExcludedArxivIds(issueDate),
  ]);

  const rawSignals = [
    ...hfSignals,
    ...axSignals,
    ...pwcSignals,
    ...dbSignals,
    ...xRadar.signals,
    ...ghSignals,
    ...openAlexSignals,
    ...blogSignals,
    ...nicheArxivSignals,
  ];
  const allSignals = rawSignals.filter((s) => !s.arxivId || !excludedIds.has(s.arxivId));
  const { recalledTotal, upsertedCount } = await mergeAndUpsertSignals(issueDate, allSignals);

  return {
    issueDate,
    recalledTotal,
    upsertedCount,
    byChannel: {
      hfDaily: hfSignals.length,
      alphaxiv: axSignals.length,
      pwcAndScholarInbox: pwcSignals.length,
      quantaraPaperDb: dbSignals.length,
      xScholarPapers: xRadar.signals.length,
      xShardsQueried: xRadar.shardsQueried,
      xTweetsScanned: xRadar.tweetsScanned,
      xLiveStatus: xRadar.liveStatus,
      githubSurge: ghSignals.length,
    },
  };
}

/** Runs only the 12 Frontier X Radar groups directly into frontier_candidates (every 3h). */
export async function runLayer1XRadarOnly(issueDate: string) {
  const xRadar = await recallXScholarRadar(issueDate);
  const { recalledTotal, upsertedCount } = await mergeAndUpsertSignals(issueDate, xRadar.signals);
  return {
    issueDate,
    recalledTotal,
    upsertedCount,
    xScholarPapers: xRadar.signals.length,
    xShardsQueried: xRadar.shardsQueried,
    xTweetsScanned: xRadar.tweetsScanned,
    xLiveStatus: xRadar.liveStatus,
  };
}
