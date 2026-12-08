import { guardedFetch } from "../lib/http-fetch.ts";
import type {
  GithubTrendingRepo,
  GithubTrendingSince,
} from "@aihot/contracts/github-trending";
import { classifyTrendingRepo } from "./classifier.ts";
import { generateSparklinePoints, determineEarlyStar } from "./enricher.ts";

interface TrendshiftRawItem {
  id: number;
  rank: number;
  score: number;
  full_name: string;
  language?: string | null;
  repository_language?: string | null;
  repository_description?: string | null;
  repository_stars: number;
  repository_forks: number;
  repository_stars_gained: number;
  repository_created_at?: string | null;
  tags?: Array<{ slug?: string; name?: string } | string>;
  social_mention_platforms?: string[];
}

/**
 * 从 Trendshift 提取社区真实加权与反作弊过滤后的实时爆发黑马项目 (借鉴 Trendshift RSC 引擎)
 */
export async function scrapeTrendshiftRepos(
  since: GithubTrendingSince = "daily"
): Promise<GithubTrendingRepo[]> {
  const path = since === "weekly" ? "weekly" : since === "monthly" ? "monthly" : "";
  const targetUrl = path ? `https://trendshift.io/${path}` : `https://trendshift.io/`;

  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    RSC: "1",
    Accept: "text/x-component, text/html, */*",
    "Accept-Language": "en-US,en;q=0.9",
  };

  try {
    const res = await guardedFetch(targetUrl, {
      headers,
      timeoutMs: 12000,
      route: "egress",
    });

    if (res.status !== 200) {
      console.warn(`[trendshift] fetch failed with status ${res.status} for ${targetUrl}`);
      return [];
    }

    const text = res.text();
    const match = /"initialData"\s*:\s*/.exec(text);
    if (!match) {
      console.warn(`[trendshift] initialData not matched in payload from ${targetUrl}`);
      return [];
    }

    const start = match.index + match[0].length;
    let depth = 0;
    let end = start;
    for (let i = start; i < text.length; i++) {
      if (text[i] === "[") depth++;
      else if (text[i] === "]") {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    const jsonStr = text.slice(start, end);
    const rawList = JSON.parse(jsonStr) as TrendshiftRawItem[];
    const nowStr = new Date().toISOString();

    const items: GithubTrendingRepo[] = [];

    for (const raw of rawList) {
      if (!raw.full_name || !raw.full_name.includes("/")) continue;
      const [owner, repo] = raw.full_name.split("/");
      if (!owner || !repo) continue;

      const lang = raw.language || raw.repository_language || null;
      const desc = raw.repository_description || null;
      const stars = Number(raw.repository_stars) || 0;
      const forks = Number(raw.repository_forks) || 0;
      const gained = Number(raw.repository_stars_gained) || 0;
      const createdAt = raw.repository_created_at || null;

      // 提取 tags
      const topics: string[] = [];
      if (Array.isArray(raw.tags)) {
        for (const t of raw.tags) {
          if (typeof t === "string") topics.push(t);
          else if (t && typeof t === "object") {
            if (t.name) topics.push(t.name);
            else if (t.slug) topics.push(t.slug);
          }
        }
      }

      const domainCategory = classifyTrendingRepo({
        name: raw.full_name,
        description: desc,
        topics,
        language: lang,
      });

      const isEarlyStar = determineEarlyStar({
        stars,
        currentPeriodStars: gained,
        repoCreatedAt: createdAt,
      });

      const sparkline = generateSparklinePoints(gained, stars);

      const socialPlatforms: string[] = [];
      if (Array.isArray(raw.social_mention_platforms)) {
        for (const p of raw.social_mention_platforms) {
          const s = String(p).toLowerCase();
          if (s.includes("hackernews") || s === "hn") socialPlatforms.push("hn");
          else if (s.includes("reddit")) socialPlatforms.push("reddit");
          else if (s === "x" || s.includes("twitter")) socialPlatforms.push("x");
        }
      }

      items.push({
        id: `${raw.full_name}:${since}`,
        owner,
        repo,
        name: raw.full_name,
        url: `https://github.com/${owner}/${repo}`,
        description: desc,
        summaryZh: null,
        painPoint: null,
        isEarlyStar,
        sparkline,
        repoCreatedAt: createdAt,
        socialPlatforms,
        language: lang,
        languageColor: null, // 前端有默认兜底
        domainCategory,
        stars,
        forks,
        currentPeriodStars: gained,
        since,
        topics,
        builtBy: [],
        discoveredAt: nowStr,
        updatedAt: nowStr,
      });
    }

    return items;
  } catch (err) {
    console.warn(`[trendshift] scrape exception for ${targetUrl}:`, err);
    return [];
  }
}
