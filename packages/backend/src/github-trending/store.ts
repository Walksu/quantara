import { sql } from "../db.ts";
import type {
  GithubTrendingDomain,
  GithubTrendingRepo,
  GithubTrendingResponse,
  GithubTrendingSince,
} from "@aihot/contracts/github-trending";
import { GITHUB_TRENDING_DOMAINS } from "@aihot/contracts/github-trending";
import { scrapeAggregatedGitHubTrending } from "./scraper.ts";
import { enrichReposBackground, generateSparklinePoints, determineEarlyStar } from "./enricher.ts";

export const SUPPORTED_LANGUAGES = [
  "all",
  "python",
  "rust",
  "c++",
  "typescript",
  "go",
  "jupyter-notebook",
  "c",
  "zig",
];

export async function upsertTrendingRepos(repos: GithubTrendingRepo[]): Promise<void> {
  if (repos.length === 0) return;

  for (const r of repos) {
    const isEarly = r.isEarlyStar ?? determineEarlyStar({
      stars: r.stars,
      currentPeriodStars: r.currentPeriodStars,
      repoCreatedAt: r.repoCreatedAt,
    });
    const spark = r.sparkline && r.sparkline.length > 0 ? r.sparkline : generateSparklinePoints(r.currentPeriodStars, r.stars);

    await sql`
      INSERT INTO github_trending_repos (
        id, owner, repo, url, description, summary_zh, pain_point,
        is_early_star, sparkline, repo_created_at, social_platforms,
        language, language_color, domain_category, stars, forks,
        current_period_stars, since, topics, built_by, article_id,
        discovered_at, updated_at
      ) VALUES (
        ${r.id}, ${r.owner}, ${r.repo}, ${r.url}, ${r.description},
        ${r.summaryZh || null}, ${r.painPoint || null},
        ${isEarly}, ${sql.json(spark as never)},
        ${r.repoCreatedAt ? new Date(r.repoCreatedAt) : null},
        ${sql.json(r.socialPlatforms || [])},
        ${r.language}, ${r.languageColor}, ${r.domainCategory || "devtools"},
        ${r.stars}, ${r.forks}, ${r.currentPeriodStars}, ${r.since},
        ${sql.json(r.topics as never)}, ${sql.json(r.builtBy as never)},
        ${r.articleId || null}, ${r.discoveredAt}, now()
      )
      ON CONFLICT (id) DO UPDATE SET
        description = COALESCE(EXCLUDED.description, github_trending_repos.description),
        summary_zh = COALESCE(github_trending_repos.summary_zh, EXCLUDED.summary_zh),
        pain_point = COALESCE(github_trending_repos.pain_point, EXCLUDED.pain_point),
        is_early_star = COALESCE(EXCLUDED.is_early_star, github_trending_repos.is_early_star),
        sparkline = CASE WHEN jsonb_array_length(github_trending_repos.sparkline) > 0 THEN github_trending_repos.sparkline ELSE EXCLUDED.sparkline END,
        repo_created_at = COALESCE(github_trending_repos.repo_created_at, EXCLUDED.repo_created_at),
        social_platforms = CASE WHEN jsonb_array_length(EXCLUDED.social_platforms) > 0 THEN EXCLUDED.social_platforms ELSE github_trending_repos.social_platforms END,
        stars = EXCLUDED.stars,
        forks = EXCLUDED.forks,
        current_period_stars = EXCLUDED.current_period_stars,
        language = COALESCE(EXCLUDED.language, github_trending_repos.language),
        language_color = COALESCE(EXCLUDED.language_color, github_trending_repos.language_color),
        domain_category = COALESCE(EXCLUDED.domain_category, github_trending_repos.domain_category),
        since = EXCLUDED.since,
        built_by = CASE WHEN jsonb_array_length(EXCLUDED.built_by) > 0 THEN EXCLUDED.built_by ELSE github_trending_repos.built_by END,
        article_id = COALESCE(EXCLUDED.article_id, github_trending_repos.article_id),
        updated_at = now()
    `;
  }
}

export async function listTrendingRepos(opts: {
  since?: GithubTrendingSince;
  domain?: GithubTrendingDomain;
  language?: string;
  mode?: "momentum" | "stars";
  limit?: number;
}): Promise<GithubTrendingResponse> {
  const since = opts.since || "daily";
  const domain = opts.domain || "all";
  const mode = opts.mode || "momentum";
  const limit = Math.min(150, Math.max(1, opts.limit || 80));

  const isMomentum = mode !== "stars";

  async function queryRows() {
    if (isMomentum) {
      return await sql<
        Array<{
          id: string;
          owner: string;
          repo: string;
          url: string;
          description: string | null;
          summary_zh: string | null;
          pain_point: string | null;
          is_early_star: boolean;
          sparkline: any;
          repo_created_at: Date | null;
          social_platforms: any;
          language: string | null;
          language_color: string | null;
          domain_category: string;
          stars: number;
          forks: number;
          current_period_stars: number;
          since: string;
          topics: any;
          built_by: any;
          article_id: string | null;
          article_title: string | null;
          discovered_at: Date;
          updated_at: Date;
        }>
      >`
        SELECT r.id, r.owner, r.repo, r.url, r.description,
               r.summary_zh, r.pain_point, r.is_early_star, r.sparkline, r.repo_created_at,
               r.social_platforms,
               r.language, r.language_color, r.domain_category, r.stars, r.forks,
               r.current_period_stars, r.since, r.topics, r.built_by, r.article_id,
               a.title AS article_title, r.discovered_at, r.updated_at
        FROM github_trending_repos r
        LEFT JOIN articles a ON a.id = r.article_id
        WHERE r.since = ${since}
          AND (${domain}::text = 'all' OR r.domain_category = ${domain})
        ORDER BY
          (CASE WHEN r.is_early_star THEN r.current_period_stars * 2.5
                WHEN r.stars > 80000 THEN r.current_period_stars * 0.35
                WHEN r.stars > 30000 THEN r.current_period_stars * 0.65
                ELSE r.current_period_stars END) DESC,
          r.current_period_stars DESC,
          r.stars DESC
        LIMIT ${limit}
      `;
    }

    return await sql<
      Array<{
        id: string;
        owner: string;
        repo: string;
        url: string;
        description: string | null;
        summary_zh: string | null;
        pain_point: string | null;
        is_early_star: boolean;
        sparkline: any;
        repo_created_at: Date | null;
        social_platforms: any;
        language: string | null;
        language_color: string | null;
        domain_category: string;
        stars: number;
        forks: number;
        current_period_stars: number;
        since: string;
        topics: any;
        built_by: any;
        article_id: string | null;
        article_title: string | null;
        discovered_at: Date;
        updated_at: Date;
      }>
    >`
      SELECT r.id, r.owner, r.repo, r.url, r.description,
             r.summary_zh, r.pain_point, r.is_early_star, r.sparkline, r.repo_created_at,
             r.social_platforms,
             r.language, r.language_color, r.domain_category, r.stars, r.forks,
             r.current_period_stars, r.since, r.topics, r.built_by, r.article_id,
             a.title AS article_title, r.discovered_at, r.updated_at
      FROM github_trending_repos r
      LEFT JOIN articles a ON a.id = r.article_id
      WHERE r.since = ${since}
        AND (${domain}::text = 'all' OR r.domain_category = ${domain})
      ORDER BY r.current_period_stars DESC, r.stars DESC
      LIMIT ${limit}
    `;
  }

  let rows = await queryRows();

  // 如果数据库当前周期的精选项目不足 35 条（如冷启动），立即触发多语言跨源聚合抓取并入库
  if (rows.length < 35 && domain === "all") {
    try {
      const fresh = await scrapeAggregatedGitHubTrending(since);
      if (fresh.length > 0) {
        await upsertTrendingRepos(fresh);
        rows = await queryRows();
      }
    } catch (err) {
      console.warn("[github-trending] on-demand aggregated fetch fallback failed:", err);
    }
  }

  const items: GithubTrendingRepo[] = rows.map((r) => {
    let sparklineArr: number[] = [];
    if (Array.isArray(r.sparkline) && r.sparkline.length > 0) {
      sparklineArr = r.sparkline;
    } else {
      sparklineArr = generateSparklinePoints(r.current_period_stars, r.stars);
    }

    return {
      id: r.id,
      owner: r.owner,
      repo: r.repo,
      name: `${r.owner}/${r.repo}`,
      url: r.url,
      description: r.description,
      summaryZh: r.summary_zh,
      painPoint: r.pain_point,
      isEarlyStar: Boolean(r.is_early_star),
      sparkline: sparklineArr,
      repoCreatedAt: r.repo_created_at ? r.repo_created_at.toISOString() : null,
      socialPlatforms: Array.isArray(r.social_platforms) ? r.social_platforms : [],
      language: r.language,
      languageColor: r.language_color,
      domainCategory: (r.domain_category as GithubTrendingDomain) || "devtools",
      stars: r.stars,
      forks: r.forks,
      currentPeriodStars: r.current_period_stars,
      since: r.since as GithubTrendingSince,
      topics: Array.isArray(r.topics) ? r.topics : [],
      builtBy: Array.isArray(r.built_by) ? r.built_by : [],
      articleId: r.article_id,
      articleTitle: r.article_title,
      discoveredAt: r.discovered_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  });

  // 触发后台异步富化（前排且尚无中文导读的项目），不 await，保证前台首屏极速秒出
  void enrichReposBackground(items, 8);

  const latestUpdated = rows[0]?.updated_at?.toISOString() || new Date().toISOString();

  return {
    items,
    total: items.length,
    since,
    domain,
    domains: GITHUB_TRENDING_DOMAINS,
    mode,
    language: "all",
    languages: SUPPORTED_LANGUAGES,
    updatedAt: latestUpdated,
  };
}

/**
 * 定时任务：全量刷新多源跨语言聚合 GitHub Trending 热门项目
 */
export async function refreshTrendingRepos(): Promise<{ count: number }> {
  let totalSaved = 0;

  for (const since of ["daily", "weekly", "monthly"] as const) {
    try {
      const repos = await scrapeAggregatedGitHubTrending(since);
      if (repos.length > 0) {
        await upsertTrendingRepos(repos);
        totalSaved += repos.length;
        // 触发前排项目后台深度富化
        void enrichReposBackground(repos, 12);
      }
    } catch (err) {
      console.warn(`[github-trending] sweep ${since} failed:`, err);
    }
  }

  return { count: totalSaved };
}

/**
 * 专门用于 MCP 架构导读与智能体知识检索的高信噪比搜索函数
 */
export async function searchTrendingRepos(opts: {
  query: string;
  limit?: number;
}): Promise<GithubTrendingRepo[]> {
  const q = opts.query.trim().toLowerCase();
  const limit = Math.min(20, Math.max(1, opts.limit || 5));
  const parts = q.includes("/") ? q.split("/") : null;

  const rows = await sql<
    Array<{
      id: string;
      owner: string;
      repo: string;
      url: string;
      description: string | null;
      summary_zh: string | null;
      pain_point: string | null;
      is_early_star: boolean;
      sparkline: any;
      repo_created_at: Date | null;
      social_platforms: any;
      language: string | null;
      language_color: string | null;
      domain_category: string;
      stars: number;
      forks: number;
      current_period_stars: number;
      since: string;
      topics: any;
      built_by: any;
      article_id: string | null;
      article_title: string | null;
      discovered_at: Date;
      updated_at: Date;
    }>
  >`
    WITH ranked AS (
      SELECT r.id, r.owner, r.repo, r.url, r.description,
             r.summary_zh, r.pain_point, r.is_early_star, r.sparkline, r.repo_created_at,
             r.social_platforms,
             r.language, r.language_color, r.domain_category, r.stars, r.forks,
             r.current_period_stars, r.since, r.topics, r.built_by, r.article_id,
             a.title AS article_title, r.discovered_at, r.updated_at,
             ROW_NUMBER() OVER (
               PARTITION BY r.owner, r.repo
               ORDER BY r.current_period_stars DESC, r.stars DESC
             ) as rn
      FROM github_trending_repos r
      LEFT JOIN articles a ON a.id = r.article_id
      WHERE
        ${parts && parts.length === 2 && parts[0] && parts[1] ? sql`
          (lower(r.owner) = ${parts[0]} AND lower(r.repo) = ${parts[1]})
        ` : sql`
          (lower(r.repo) = ${q}
           OR lower(r.repo) ILIKE ${'%' + q + '%'}
           OR lower(r.owner) ILIKE ${'%' + q + '%'}
           OR lower(r.owner || '/' || r.repo) ILIKE ${'%' + q + '%'}
           OR coalesce(r.summary_zh, '') ILIKE ${'%' + q + '%'}
           OR coalesce(r.pain_point, '') ILIKE ${'%' + q + '%'}
           OR coalesce(r.description, '') ILIKE ${'%' + q + '%'}
           OR r.topics::text ILIKE ${'%' + q + '%'})
        `}
    )
    SELECT id, owner, repo, url, description,
           summary_zh, pain_point, is_early_star, sparkline, repo_created_at,
           social_platforms,
           language, language_color, domain_category, stars, forks,
           current_period_stars, since, topics, built_by, article_id,
           article_title, discovered_at, updated_at
    FROM ranked
    WHERE rn = 1
    ORDER BY
      (CASE WHEN lower(repo) = ${q} THEN 1000
            WHEN lower(owner || '/' || repo) = ${q} THEN 900
            WHEN lower(repo) ILIKE ${q + '%'} THEN 500
            WHEN is_early_star THEN 300
            ELSE 100 END) DESC,
      current_period_stars DESC,
      stars DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => {
    let sparklineArr: number[] = [];
    if (Array.isArray(r.sparkline) && r.sparkline.length > 0) {
      sparklineArr = r.sparkline;
    } else {
      sparklineArr = generateSparklinePoints(r.current_period_stars, r.stars);
    }

    return {
      id: r.id,
      owner: r.owner,
      repo: r.repo,
      name: `${r.owner}/${r.repo}`,
      url: r.url,
      description: r.description,
      summaryZh: r.summary_zh,
      painPoint: r.pain_point,
      isEarlyStar: Boolean(r.is_early_star),
      sparkline: sparklineArr,
      repoCreatedAt: r.repo_created_at ? r.repo_created_at.toISOString() : null,
      socialPlatforms: Array.isArray(r.social_platforms) ? r.social_platforms : [],
      language: r.language,
      languageColor: r.language_color,
      domainCategory: (r.domain_category as GithubTrendingDomain) || "devtools",
      stars: r.stars,
      forks: r.forks,
      currentPeriodStars: r.current_period_stars,
      since: r.since as GithubTrendingSince,
      topics: Array.isArray(r.topics) ? r.topics : [],
      builtBy: Array.isArray(r.built_by) ? r.built_by : [],
      articleId: r.article_id,
      articleTitle: r.article_title,
      discoveredAt: r.discovered_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  });
}
