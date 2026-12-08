// X (Twitter) search provider: supports both SocialData (primary/default) and TwitterAPI.io (backup).
// Active provider and API keys can be switched dynamically from the Admin settings without redeployment.
import { credential } from "../config.ts";
import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { paidRequest, ProviderRejectedError } from "./receipts.ts";

export type XProviderType = "socialdata" | "twitterapi_io";

export interface XProviderSettings {
  activeProvider: XProviderType;
  socialdataApiKey: string | null;
  twitterapiIoApiKey: string | null;
  pollingIntervalMinutes: number;
}

let cachedSettings: XProviderSettings | null = null;
let cacheExpiry = 0;

export function invalidateXProviderCache() {
  cachedSettings = null;
  cacheExpiry = 0;
}

export async function getXProviderConfig(): Promise<XProviderSettings> {
  const now = Date.now();
  if (cachedSettings && now < cacheExpiry) return cachedSettings;

  try {
    const [row] = await sql<{ value: Record<string, unknown> }[]>`
      SELECT value FROM settings WHERE key = 'x_provider_settings'
    `;
    const v = row?.value ?? {};
    const active = (v.activeProvider === "twitterapi_io" ? "twitterapi_io" : "socialdata") as XProviderType;
    const sKey = (v.socialdataApiKey as string) || credential("collectors", "SOCIALDATA_API_KEY");
    const tKey = (v.twitterapiIoApiKey as string) || credential("collectors", "TWITTERAPI_IO_API_KEY");
    const interval = Number(v.pollingIntervalMinutes) || 240;
    cachedSettings = {
      activeProvider: active,
      socialdataApiKey: sKey || null,
      twitterapiIoApiKey: tKey || null,
      pollingIntervalMinutes: interval,
    };
  } catch {
    cachedSettings = {
      activeProvider: "socialdata",
      socialdataApiKey: credential("collectors", "SOCIALDATA_API_KEY"),
      twitterapiIoApiKey: credential("collectors", "TWITTERAPI_IO_API_KEY"),
      pollingIntervalMinutes: 240,
    };
  }
  cacheExpiry = now + 15_000; // cache for 15s
  return cachedSettings;
}

export interface SdUser {
  name: string;
  screen_name: string;
  profile_image_url_https?: string;
}

export interface SdMedia {
  type: "photo" | "video" | "animated_gif";
  media_url_https: string;
  original_info?: { width?: number; height?: number };
}

export interface SdTweet {
  id_str: string;
  tweet_created_at: string;
  full_text?: string;
  text?: string;
  lang?: string;
  user: SdUser;
  in_reply_to_status_id_str?: string | null;
  in_reply_to_screen_name?: string | null;
  quoted_status?: SdTweet | null;
  retweeted_status?: SdTweet | null;
  is_quote_status?: boolean;
  entities?: { urls?: Array<{ url: string; expanded_url: string }>; media?: SdMedia[] };
  extended_entities?: { media?: SdMedia[] };
  favorite_count?: number;
  retweet_count?: number;
  reply_count?: number;
  quote_count?: number;
  views_count?: number;
}

export interface SearchResult {
  tweets: SdTweet[];
  nextCursor: string | null;
  receiptId: number;
  reused: boolean;
  provider?: string;
}

/** SocialData: US$0.20 per 1,000 objects */
function socialdataCost(objects: number) {
  return { amount: objects * 0.0002, currency: "USD", basis: "estimated" as const };
}

/** TwitterAPI.io: US$0.15 per 1,000 objects */
function twitterApiIoCost(objects: number) {
  return { amount: objects * 0.00015, currency: "USD", basis: "estimated" as const };
}

function socialdataApiBase(): string {
  return (credential("collectors", "SOCIALDATA_BASE_URL") ?? "https://api.socialdata.tools").replace(/\/$/, "");
}

function twitterapiIoBase(): string {
  return (credential("collectors", "TWITTERAPI_IO_BASE_URL") ?? "https://api.twitterapi.io").replace(/\/$/, "");
}

function normalizeTwitterApiIoTweets(items: any[]): SdTweet[] {
  return items.map((t) => {
    const user = t.author || t.user || {};
    return {
      id_str: String(t.id || t.id_str),
      tweet_created_at: t.createdAt || t.created_at || new Date().toISOString(),
      full_text: t.text || t.full_text || "",
      text: t.text || t.full_text || "",
      lang: t.lang || null,
      user: {
        name: user.name || "",
        screen_name: user.userName || user.username || user.screen_name || "",
        profile_image_url_https: user.pfp || user.profile_image_url_https,
      },
      in_reply_to_status_id_str: t.inReplyToStatusId || t.in_reply_to_status_id_str || null,
      in_reply_to_screen_name: t.inReplyToScreenName || t.in_reply_to_screen_name || null,
      favorite_count: t.likeCount ?? t.favorite_count ?? 0,
      retweet_count: t.retweetCount ?? t.retweet_count ?? 0,
      reply_count: t.replyCount ?? t.reply_count ?? 0,
      quote_count: t.quoteCount ?? t.quote_count ?? 0,
      views_count: t.viewCount ?? t.views_count ?? 0,
      entities: {
        urls: (t.entities?.urls || []).map((u: any) => ({
          url: u.url,
          expanded_url: u.expanded_url || u.expandedUrl || u.url,
        })),
        media: (t.entities?.media || []).map((m: any) => ({
          type: m.type === "video" ? ("video" as const) : m.type === "animated_gif" ? ("animated_gif" as const) : ("photo" as const),
          media_url_https: m.media_url_https || m.url || m.mediaUrl || "",
          original_info: m.original_info || (m.width && m.height ? { width: m.width, height: m.height } : undefined),
        })),
      },
    };
  });
}

async function searchViaSocialData(
  query: string,
  key: string,
  opts: { purpose: string; subject: string; window: string; type?: "Latest" | "Top"; cursor?: string | null }
): Promise<SearchResult> {
  const type = opts.type ?? "Latest";
  const receipt = await paidRequest(
    { service: "socialdata", purpose: opts.purpose, subject: opts.subject, identity: { service: "socialdata", query, type, cursor: opts.cursor ?? null, window: opts.window }, requestSummary: { query, type } },
    async () => {
      const sp = new URLSearchParams({ query, type });
      if (opts.cursor) sp.set("cursor", opts.cursor);
      const res = await guardedFetch(`${socialdataApiBase()}/twitter/search?${sp}`, {
        headers: { authorization: `Bearer ${key}`, accept: "application/json" },
        timeoutMs: 60_000,
        maxBytes: 12 * 1024 * 1024,
        route: "direct",
      });
      const text = res.text();
      if (res.status === 402 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 422) {
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}: ${text.slice(0, 200)}`, res.status, false);
      }
      if (res.status === 429 || res.status >= 500) throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true);
      const json = JSON.parse(text) as { tweets?: SdTweet[]; next_cursor?: string | null };
      const tweets = json.tweets?.length ?? 0;
      return { response: json, usage: { tweets }, cost: socialdataCost(tweets) };
    },
  );
  const json = receipt.response as { tweets?: SdTweet[]; next_cursor?: string | null };
  return { tweets: json.tweets ?? [], nextCursor: json.next_cursor ?? null, receiptId: receipt.receiptId, reused: receipt.reused, provider: "socialdata" };
}

async function searchViaTwitterApiIo(
  query: string,
  key: string,
  opts: { purpose: string; subject: string; window: string; type?: "Latest" | "Top"; cursor?: string | null }
): Promise<SearchResult> {
  const type = opts.type ?? "Latest";
  const receipt = await paidRequest(
    { service: "twitterapi_io", purpose: opts.purpose, subject: opts.subject, identity: { service: "twitterapi_io", query, type, cursor: opts.cursor ?? null, window: opts.window }, requestSummary: { query, type } },
    async () => {
      const sp = new URLSearchParams({ query, queryType: type });
      if (opts.cursor) sp.set("cursor", opts.cursor);
      const res = await guardedFetch(`${twitterapiIoBase()}/twitter/tweet/advanced_search?${sp}`, {
        headers: { "X-API-Key": key, accept: "application/json" },
        timeoutMs: 60_000,
        maxBytes: 12 * 1024 * 1024,
        route: "direct",
      });
      const text = res.text();
      if (res.status === 402 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 422) {
        throw new ProviderRejectedError(`twitterapi_io HTTP ${res.status}: ${text.slice(0, 200)}`, res.status, false);
      }
      if (res.status === 429 || res.status >= 500) throw new ProviderRejectedError(`twitterapi_io HTTP ${res.status}`, res.status, true);
      const json = JSON.parse(text) as { status?: string; message?: string; tweets?: any[]; next_cursor?: string | null; cursor?: string | null };
      if (json.status === "error") {
        throw new ProviderRejectedError(`twitterapi_io error: ${json.message || "unknown"}`, 400, false);
      }
      const rawTweets = json.tweets ?? [];
      const tweets = normalizeTwitterApiIoTweets(rawTweets);
      return { response: { tweets, next_cursor: json.next_cursor || json.cursor || null }, usage: { tweets: tweets.length }, cost: twitterApiIoCost(tweets.length) };
    },
  );
  const json = receipt.response as { tweets?: SdTweet[]; next_cursor?: string | null };
  return { tweets: json.tweets ?? [], nextCursor: json.next_cursor ?? null, receiptId: receipt.receiptId, reused: receipt.reused, provider: "twitterapi_io" };
}

/**
 * Searches recent tweets using the configured active provider (SocialData or TwitterAPI.io),
 * with automatic fallback to the backup channel if the primary channel encounters quota/auth errors.
 */
export async function searchTweets(query: string, opts: { purpose: string; subject: string; window: string; type?: "Latest" | "Top"; cursor?: string | null }): Promise<SearchResult> {
  const cfg = await getXProviderConfig();
  const primary = cfg.activeProvider;

  if (primary === "twitterapi_io") {
    if (cfg.twitterapiIoApiKey) {
      try {
        return await searchViaTwitterApiIo(query, cfg.twitterapiIoApiKey, opts);
      } catch (err) {
        // Fallback to SocialData if primary rejected and backup key is available
        if (err instanceof ProviderRejectedError && !err.retryable && cfg.socialdataApiKey) {
          return await searchViaSocialData(query, cfg.socialdataApiKey, opts);
        }
        throw err;
      }
    }
    if (cfg.socialdataApiKey) {
      return await searchViaSocialData(query, cfg.socialdataApiKey, opts);
    }
    throw new Error("Neither TWITTERAPI_IO_API_KEY nor SOCIALDATA_API_KEY is configured");
  }

  // Primary is SocialData
  if (cfg.socialdataApiKey) {
    try {
      return await searchViaSocialData(query, cfg.socialdataApiKey, opts);
    } catch (err) {
      // Fallback to TwitterAPI.io if primary rejected (e.g. 402 Insufficient balance) and backup key is available
      if (err instanceof ProviderRejectedError && !err.retryable && cfg.twitterapiIoApiKey) {
        return await searchViaTwitterApiIo(query, cfg.twitterapiIoApiKey, opts);
      }
      throw err;
    }
  }
  if (cfg.twitterapiIoApiKey) {
    return await searchViaTwitterApiIo(query, cfg.twitterapiIoApiKey, opts);
  }
  throw new Error("Neither SOCIALDATA_API_KEY nor TWITTERAPI_IO_API_KEY is configured");
}

export function tweetText(t: SdTweet): string {
  let text = t.full_text ?? t.text ?? "";
  // Expand t.co links and drop trailing media links.
  for (const u of t.entities?.urls ?? []) text = text.replaceAll(u.url, u.expanded_url);
  for (const m of t.extended_entities?.media ?? t.entities?.media ?? []) text = text.replace(/\s*https:\/\/t\.co\/\w+\s*$/, "");
  return text.trim();
}

export function tweetMedia(t: SdTweet) {
  return (t.extended_entities?.media ?? t.entities?.media ?? []).map((m) => ({
    kind: m.type === "photo" ? ("image" as const) : ("video" as const),
    url: m.media_url_https,
    width: m.original_info?.width ?? null,
    height: m.original_info?.height ?? null,
    poster: m.type === "photo" ? null : m.media_url_https,
  }));
}

/** An X Article: its title and body as DraftJS blocks (header-two, blockquote, list items, atomic media…). */
export interface SdArticle {
  title?: string;
  content_state?: { blocks?: Array<{ type?: string; text?: string }> };
}

/**
 * The long-form article a post published, looked up by the id of that post (the number in an
 * `x.com/i/article/<id>` link is not it). Null when the post published none. Paid per article.
 */
export async function getArticle(tweetId: string, opts: { purpose: string; subject: string }): Promise<SdArticle | null> {
  const cfg = await getXProviderConfig();
  const key = cfg.socialdataApiKey;
  if (!key) return null; // Only SocialData currently provides the DraftJS article extraction endpoint
  const receipt = await paidRequest(
    { service: "socialdata", purpose: opts.purpose, subject: opts.subject, identity: { article: tweetId }, requestSummary: { article: tweetId } },
    async () => {
      const res = await guardedFetch(`${socialdataApiBase()}/twitter/article/${encodeURIComponent(tweetId)}`, {
        headers: { authorization: `Bearer ${key}`, accept: "application/json" },
        timeoutMs: 30_000,
        maxBytes: 4 * 1024 * 1024,
        route: "direct",
      });
      const text = res.text();
      if (res.status === 404) return { response: null, usage: { articles: 0 }, cost: null };
      if (res.status === 402 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 422) {
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}: ${text.slice(0, 200)}`, res.status, false);
      }
      if (res.status === 429 || res.status >= 500) throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true);
      const json = JSON.parse(text) as { article?: SdArticle; status?: string };
      const article = json.status === "error" ? null : (json.article ?? null);
      return { response: article, usage: { articles: article ? 1 : 0 }, cost: socialdataCost(1) };
    },
  );
  return (receipt.response as SdArticle | null) ?? null;
}

/** One tweet by id (context for replies and quotes). Paid; the receipt makes retries free. */
export async function getTweet(id: string, opts: { purpose: string; subject: string }): Promise<SdTweet | null> {
  const cfg = await getXProviderConfig();
  const primary = cfg.activeProvider;

  if (primary === "twitterapi_io" && cfg.twitterapiIoApiKey) {
    const key = cfg.twitterapiIoApiKey;
    const receipt = await paidRequest(
      { service: "twitterapi_io", purpose: opts.purpose, subject: opts.subject, identity: { tweet: id }, requestSummary: { tweet: id } },
      async () => {
        const res = await guardedFetch(`${twitterapiIoBase()}/twitter/tweets?tweetIds=${encodeURIComponent(id)}`, {
          headers: { "X-API-Key": key, accept: "application/json" },
          timeoutMs: 30_000,
          maxBytes: 4 * 1024 * 1024,
          route: "direct",
        });
        const text = res.text();
        if (res.status === 404) return { response: null, usage: { tweets: 0 }, cost: null };
        if (res.status === 402 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 422) {
          throw new ProviderRejectedError(`twitterapi_io HTTP ${res.status}: ${text.slice(0, 200)}`, res.status, false);
        }
        if (res.status === 429 || res.status >= 500) throw new ProviderRejectedError(`twitterapi_io HTTP ${res.status}`, res.status, true);
        const json = JSON.parse(text) as { tweets?: any[] };
        const raw = json.tweets?.[0];
        const tweet = raw ? normalizeTwitterApiIoTweets([raw])[0] : null;
        return { response: tweet, usage: { tweets: tweet ? 1 : 0 }, cost: twitterApiIoCost(tweet ? 1 : 0) };
      },
    );
    return (receipt.response as SdTweet | null) ?? null;
  }

  // SocialData
  const key = cfg.socialdataApiKey;
  if (!key) throw new Error("No X API Key configured");
  const receipt = await paidRequest(
    { service: "socialdata", purpose: opts.purpose, subject: opts.subject, identity: { tweet: id }, requestSummary: { tweet: id } },
    async () => {
      const res = await guardedFetch(`${socialdataApiBase()}/twitter/tweets/${encodeURIComponent(id)}`, {
        headers: { authorization: `Bearer ${key}`, accept: "application/json" },
        timeoutMs: 30_000,
        maxBytes: 4 * 1024 * 1024,
        route: "direct",
      });
      const text = res.text();
      if (res.status === 404) return { response: null, usage: { tweets: 0 }, cost: null };
      if (res.status === 402 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 422) {
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}: ${text.slice(0, 200)}`, res.status, false);
      }
      if (res.status === 429 || res.status >= 500) throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true);
      return { response: JSON.parse(text) as SdTweet, usage: { tweets: 1 }, cost: socialdataCost(1) };
    },
  );
  return (receipt.response as SdTweet | null) ?? null;
}
