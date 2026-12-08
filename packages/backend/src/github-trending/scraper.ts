import * as cheerio from "cheerio";
import { guardedFetch } from "../lib/http-fetch.ts";
import { sql } from "../db.ts";
import type { GithubTrendingRepo, GithubTrendingSince } from "@aihot/contracts/github-trending";
import { classifyTrendingRepo } from "./classifier.ts";
import { scrapeTrendshiftRepos } from "./trendshift.ts";
import { generateSparklinePoints, determineEarlyStar } from "./enricher.ts";

export interface ScrapeOptions {
  since?: GithubTrendingSince;
  language?: string;
}

/**
 * 抓取 GitHub 官方 Trending 页面
 */
export async function scrapeGitHubTrending(opts: ScrapeOptions = {}): Promise<GithubTrendingRepo[]> {
  const since = opts.since || "daily";
  const language = opts.language && opts.language !== "all" ? opts.language.toLowerCase().trim() : "";
  const targetUrl = language
    ? `https://github.com/trending/${encodeURIComponent(language)}?since=${since}`
    : `https://github.com/trending?since=${since}`;

  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7",
  };

  try {
    const res = await guardedFetch(targetUrl, {
      headers,
      timeoutMs: 12000,
      route: "egress",
    });

    if (res.status < 200 || res.status >= 300) {
      console.warn(`[github-trending] fetch failed: status ${res.status} for ${targetUrl}`);
      return [];
    }

    const html = res.text();
    const $ = cheerio.load(html);
    const items: GithubTrendingRepo[] = [];
    const nowStr = new Date().toISOString();

    const articles = $("article.Box-row");
    for (let i = 0; i < articles.length; i++) {
      const el = articles[i];
      const $el = $(el);

      const titleAnchor = $el.find("h2 a, h2.h3 a").first();
      const href = titleAnchor.attr("href")?.trim() || "";
      if (!href) continue;

      const parts = href.replace(/^\//, "").split("/").filter(Boolean);
      if (parts.length < 2) continue;
      const owner = parts[0]!;
      const repo = parts[1]!;
      const name = `${owner}/${repo}`;
      const url = `https://github.com/${owner}/${repo}`;

      const description = $el.find("p").text().trim() || null;

      // 过滤掉纯资料仓库与面试题库
      const isNoise =
        /^(awesome-|interview|leetcode|interview-|面经|developer-roadmap)/i.test(repo) ||
        /(interview|刷题|题库|offer收割|求职指南)/i.test(description || "");
      if (isNoise) continue;

      // 编程语言与颜色
      const langText = $el.find("[itemprop='programmingLanguage']").first().text().trim() || null;
      const langColorStyle = $el.find(".repo-language-color").attr("style") || "";
      const colorMatch = langColorStyle.match(/background-color:\s*([^;]+)/i);
      const languageColor = colorMatch ? colorMatch[1]!.trim() : null;

      // Stars & Forks
      const starsText = $el.find("a[href$='/stargazers']").first().text().trim().replace(/,/g, "");
      const forksText = $el.find("a[href$='/forks']").first().text().trim().replace(/,/g, "");
      const stars = Number.parseInt(starsText, 10) || 0;
      const forks = Number.parseInt(forksText, 10) || 0;

      // Period Stars
      const periodText = $el.find("span.float-sm-right, span.d-inline-block.float-sm-right").text().trim();
      const periodMatch = periodText.match(/([\d,]+)\s+stars/i);
      const currentPeriodStars = periodMatch
        ? Number.parseInt(periodMatch[1]!.replace(/,/g, ""), 10) || 0
        : 0;

      // Built by contributors
      const builtBy: Array<{ username: string; avatarUrl: string }> = [];
      $el.find("span:contains('Built by') a, a[data-hovercard-type='user']").each((_, userEl) => {
        const $u = $(userEl);
        const userHref = $u.attr("href")?.replace(/^\//, "") || "";
        const avatarSrc = $u.find("img").attr("src") || "";
        if (userHref && avatarSrc) {
          builtBy.push({ username: userHref, avatarUrl: avatarSrc });
        }
      });

      const domainCategory = classifyTrendingRepo({
        name,
        description,
        topics: [],
        language: langText,
      });

      const isEarlyStar = determineEarlyStar({
        stars,
        currentPeriodStars,
      });

      const sparkline = generateSparklinePoints(currentPeriodStars, stars);

      items.push({
        id: `${name}:${since}`,
        owner,
        repo,
        name,
        url,
        description,
        summaryZh: null,
        painPoint: null,
        isEarlyStar,
        sparkline,
        repoCreatedAt: null,
        language: langText,
        languageColor,
        domainCategory,
        stars,
        forks,
        currentPeriodStars,
        since,
        topics: [],
        builtBy: builtBy.slice(0, 5),
        discoveredAt: nowStr,
        updatedAt: nowStr,
      });
    }

    await batchMatchArticles(items);
    return items;
  } catch (err) {
    console.warn(`[github-trending] scrape failed for ${targetUrl}:`, err);
    return [];
  }
}

/**
 * 核心技术语言与 AI Infra 聚合抓取流
 */
export const AGGREGATE_LANGUAGES = [
  "", // 全榜 (All)
  "python", // AI / 机器学习 / 数据科学
  "rust", // 高性能底层系统 / 基础设施
  "c++", // 大模型推理引擎 / CUDA / 编译优化
  "typescript", // 智能体框架 / 全栈开发者工具
  "go", // 云原生 / 高并发微服务
  "jupyter-notebook", // AI 研报 / 论文复现
  "c", // 基础核心库
] as const;

/**
 * 深度多源融合爬虫（Trendshift 社区反作弊高动能黑马流 + GitHub 官方多语言聚合流）
 */
export async function scrapeAggregatedGitHubTrending(
  since: GithubTrendingSince = "daily"
): Promise<GithubTrendingRepo[]> {
  const repoMap = new Map<string, GithubTrendingRepo>();
  const trendshiftBonusKeys = new Set<string>();

  // 1. 优先抓取 Trendshift 社区真实加权与反作弊过滤的高动能黑马
  try {
    const trendshiftRepos = await scrapeTrendshiftRepos(since);
    for (const item of trendshiftRepos) {
      const key = `${item.owner}/${item.repo}`.toLowerCase();
      repoMap.set(key, item);
      trendshiftBonusKeys.add(key);
    }
  } catch (err) {
    console.warn(`[scraper] trendshift fetch failed for ${since}:`, err);
  }

  // 2. 并行/错峰抓取 GitHub 官方多语言 Trending
  for (let i = 0; i < AGGREGATE_LANGUAGES.length; i++) {
    const lang = AGGREGATE_LANGUAGES[i]!;
    try {
      const items = await scrapeGitHubTrending({ since, language: lang });
      for (const item of items) {
        const key = `${item.owner}/${item.repo}`.toLowerCase();
        const existing = repoMap.get(key);
        if (!existing) {
          repoMap.set(key, item);
        } else {
          // 合并补充元数据
          if (item.currentPeriodStars > existing.currentPeriodStars) {
            existing.currentPeriodStars = item.currentPeriodStars;
          }
          if (item.stars > existing.stars) {
            existing.stars = item.stars;
          }
          if (!existing.language && item.language) {
            existing.language = item.language;
            existing.languageColor = item.languageColor;
          }
          if (existing.builtBy.length === 0 && item.builtBy.length > 0) {
            existing.builtBy = item.builtBy;
          }
          if (existing.domainCategory === "devtools" && item.domainCategory !== "devtools") {
            existing.domainCategory = item.domainCategory;
          }
        }
      }
    } catch (err) {
      console.warn(`[scraper] github trending scrape failed for lang "${lang}":`, err);
    }
    // 错峰微延迟（80ms）
    if (i < AGGREGATE_LANGUAGES.length - 1) {
      await new Promise((r) => setTimeout(r, 80));
    }
  }

  const merged = Array.from(repoMap.values());
  await batchMatchArticles(merged);

  // 3. 高动能排序算法（结合 Trendshift 动能加权与周期增量）
  // 赋予 Trendshift 挖掘出的新黑马显著的展示位加权，防止被几万星老仓库沉底掩盖
  merged.sort((a, b) => {
    const aKey = `${a.owner}/${a.repo}`.toLowerCase();
    const bKey = `${b.owner}/${b.repo}`.toLowerCase();
    const aIsTrendshift = trendshiftBonusKeys.has(aKey);
    const bIsTrendshift = trendshiftBonusKeys.has(bKey);

    // Trendshift 上榜的黑马项目优先排在前面，若同源按新增 Stars 倒序
    if (aIsTrendshift && !bIsTrendshift) return -1;
    if (!aIsTrendshift && bIsTrendshift) return 1;

    if (b.currentPeriodStars !== a.currentPeriodStars) {
      return b.currentPeriodStars - a.currentPeriodStars;
    }
    return b.stars - a.stars;
  });

  return merged;
}

/**
 * 尝试批量匹配量子基态现有文章库关联
 */
async function batchMatchArticles(items: GithubTrendingRepo[]): Promise<void> {
  if (items.length === 0) return;
  for (const it of items) {
    try {
      const [art] = await sql<{ id: string; title: string }[]>`
        SELECT id, title FROM articles
        WHERE (canonical_url ILIKE ${`%github.com/${it.owner}/${it.repo}%`} OR link_original ILIKE ${`%github.com/${it.owner}/${it.repo}%`})
        ORDER BY published_at DESC LIMIT 1
      `;
      if (art) {
        it.articleId = art.id;
        it.articleTitle = art.title;
      }
    } catch {
      // ignore
    }
  }
}
