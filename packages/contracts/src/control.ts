// Contracts for Agentic Control Gateway & Headless Operations (Grok Bot, Codex, Cursor, Scripts)

export type ControlScope =
  | "admin:full"
  | "sources:read"
  | "sources:write"
  | "articles:read"
  | "articles:write"
  | "articles:publish"
  | "ebooks:read"
  | "ebooks:write"
  | "ebooks:compile"
  | "news:read"
  | "news:write"
  | "news:admin";

export interface ControlPrincipal {
  keyId: string | null;
  name: string;
  scopes: ControlScope[];
  isMaster: boolean;
  rateLimitPerMin: number;
}

export interface ControlAuditRecord {
  id: string;
  keyId: string | null;
  actorName: string;
  action: string;
  method: string;
  path: string;
  clientIp: string;
  idempotencyKey?: string | null;
  requestPayload?: unknown;
  responseStatus: number;
  durationMs: number;
  errorMessage?: string | null;
  createdAt: string;
}

// 1. Sources Control Contracts
export interface ControlSourceItem {
  id: string;
  name: string;
  url: string;
  kind: "rss" | "atom" | "json" | "scraper" | "github" | "arxiv";
  category: string;
  enabled: boolean;
  health: "healthy" | "failing" | "stale";
  lastFetchedAt: string | null;
  consecutiveErrors: number;
  weight: number;
}

export interface ControlSourceCreateInput {
  name: string;
  url: string;
  kind?: "rss" | "atom" | "json" | "scraper" | "github" | "arxiv";
  category?: string;
  cronExpression?: string;
  enabled?: boolean;
  weight?: number;
}

export interface ControlSourceUpdateInput {
  name?: string;
  url?: string;
  category?: string;
  enabled?: boolean;
  weight?: number;
  cronExpression?: string;
}

// 2. Articles Control Contracts
export interface ControlArticleItem {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  kind: "markdown" | "pdf";
  author: string | null;
  status: "draft" | "published" | "withdrawn";
  publishedAt: string | null;
  updatedAt: string;
  sentinelRepoUrl?: string | null;
}

export interface ControlArticleCreateInput {
  slug: string;
  title: string;
  summary?: string;
  author?: string;
  kind?: "markdown" | "pdf";
  markdown: string;
  sentinelRepoUrl?: string;
  tags?: string[];
}

export interface ControlArticleUpdateInput {
  title?: string;
  summary?: string;
  author?: string;
  markdown?: string;
  sentinelRepoUrl?: string;
  tags?: string[];
}

export interface ControlArticlePublishInput {
  notifyFeishu?: boolean;
  notifyEmailSubscribers?: boolean;
  reason?: string;
}

// 3. E-Book Control Contracts
export interface ControlEBookChapterInput {
  volumeTitle?: string;
  chapterIndex?: number;
  title: string;
  summary?: string;
  markdown: string;
}

export interface ControlEBookCompileResult {
  slug: string;
  status: "valid" | "error";
  epubSizeBytes: number;
  totalChapters: number;
  downloadUrl: string;
  hashSha256: string;
}

// 4. News Control Contracts
export interface ControlNewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  category: string;
  publishedAt: string;
  visible: boolean;
  pinned: boolean;
}

export interface ControlNewsCreateInput {
  title: string;
  summary: string;
  sourceUrl: string;
  category?: string;
  pinToHot?: boolean;
  tags?: string[];
}

export interface ControlNewsMergeInput {
  fromStoryId: number;
  intoStoryId: number;
  reason: string;
}
