import { config } from "../config.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { FetchError, type Candidate, type SourceRow } from "./types.ts";

export interface RedditSourceConfig {
  subreddit: string;
  sort?: "hot" | "top" | "new" | "rising";
  time?: "hour" | "day" | "week" | "month" | "year" | "all";
  minScore?: number;
  limit?: number;
  _aihot?: {
    initialBackfillLimit?: number;
    initialBackfillMonths?: number;
  };
}

interface CachedToken {
  token: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

export function resetRedditTokenCache(): void {
  cachedToken = null;
}

export async function getRedditAccessToken(
  customFetch?: typeof guardedFetch
): Promise<string> {
  const clientId = config.redditClientId;
  const clientSecret = config.redditClientSecret;

  if (!clientId || !clientSecret) {
    throw new FetchError(
      "Reddit API 未配置：请在 .env 中设置 REDDIT_CLIENT_ID 和 REDDIT_CLIENT_SECRET (访问 https://www.reddit.com/prefs/apps 免费创建 script 类型应用即可获取)"
    );
  }

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now) {
    return cachedToken.token;
  }

  const userAgent = config.redditUserAgent;
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const fetcher = customFetch ?? guardedFetch;

  const res = await fetcher("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    route: "egress",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": userAgent,
    },
    body: "grant_type=client_credentials",
    timeoutMs: 15_000,
  });

  if (res.status !== 200) {
    throw new FetchError(`Reddit OAuth 认证失败 (HTTP ${res.status}): ${res.text()}`);
  }

  let data: Record<string, any>;
  try {
    data = JSON.parse(res.text());
  } catch {
    throw new FetchError(`Reddit OAuth 响应非合法 JSON: ${res.text().slice(0, 200)}`);
  }

  if (!data.access_token) {
    throw new FetchError(`Reddit OAuth 未返回 access_token: ${JSON.stringify(data)}`);
  }

  const expiresInSec = typeof data.expires_in === "number" ? data.expires_in : 3600;
  cachedToken = {
    token: data.access_token,
    expiresAt: now + (expiresInSec - 300) * 1000, // Refresh 5 minutes early
  };

  return data.access_token;
}

export async function fetchRedditSub(
  source: SourceRow,
  opts: { customFetch?: typeof guardedFetch } = {}
): Promise<Candidate[]> {
  const cfg = (source.config ?? {}) as RedditSourceConfig;
  const subreddit = cfg.subreddit?.trim().replace(/^r\//i, "");

  if (!subreddit) {
    throw new FetchError("配置错误：缺少 subreddit 社区名称");
  }

  const token = await getRedditAccessToken(opts.customFetch);
  const sort = cfg.sort || "hot";
  const limit = Math.min(cfg.limit || 25, 60);
  const timeParam = cfg.time ? `&t=${cfg.time}` : sort === "top" ? "&t=day" : "";
  const minScore = typeof cfg.minScore === "number" ? cfg.minScore : 10;
  const userAgent = config.redditUserAgent;

  const endpoint = `https://oauth.reddit.com/r/${subreddit}/${sort}.json?limit=${limit}${timeParam}`;
  const fetcher = opts.customFetch ?? guardedFetch;

  const res = await fetcher(endpoint, {
    method: "GET",
    route: "egress",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": userAgent,
    },
    timeoutMs: 15_000,
  });

  if (res.status !== 200) {
    throw new FetchError(`Reddit API 请求失败 (HTTP ${res.status}): ${res.text().slice(0, 300)}`);
  }

  let listing: Record<string, any>;
  try {
    listing = JSON.parse(res.text());
  } catch {
    throw new FetchError(`Reddit API 响应非合法 JSON: ${res.text().slice(0, 200)}`);
  }

  const children = Array.isArray(listing?.data?.children) ? listing.data.children : [];
  const candidates: Candidate[] = [];

  for (const child of children) {
    const post = child.data;
    if (!post) continue;

    // 过滤置顶公告
    if (post.stickied) continue;

    // 过滤低于分数门槛的灌水帖
    if (typeof post.score === "number" && post.score < minScore) continue;

    // 过滤被删除帖
    if (post.removed_by_category || post.title === "[deleted]" || post.author === "[deleted]") {
      continue;
    }

    // 处理链接：外部链接直接使用，自建自述帖（Text post）使用 Reddit permalink
    const isOutboundLink = post.url && !post.is_self && /^https?:\/\//i.test(post.url);
    const itemUrl = isOutboundLink
      ? post.url
      : `https://www.reddit.com${post.permalink || `/r/${subreddit}/comments/${post.id}`}`;

    candidates.push({
      url: itemUrl,
      title: post.title?.trim() || "Untitled Reddit Post",
      publishedAt: post.created_utc ? new Date(post.created_utc * 1000) : new Date(),
      author: post.author ? `u/${post.author}` : null,
      excerpt: post.selftext ? post.selftext.slice(0, 500).trim() : null,
      raw: {
        id: post.id,
        name: post.name,
        score: post.score,
        upvoteRatio: post.upvote_ratio,
        numComments: post.num_comments,
        permalink: post.permalink,
        subreddit: post.subreddit,
        isSelf: post.is_self,
        domain: post.domain,
        linkFlairText: post.link_flair_text || null,
      },
    });
  }

  return candidates;
}
