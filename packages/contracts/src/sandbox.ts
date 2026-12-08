export type SandboxSourceStatus = "active" | "paused" | "error";

export interface SandboxSourceItem {
  id: string;
  memberId: string;
  name: string;
  url: string;
  feedUrl?: string | null;
  kind: string;
  status: SandboxSourceStatus;
  intervalMinutes: number;
  feishuWebhook?: string | null;
  lastFetchAt?: string | null;
  lastError?: string | null;
  fetchCount: number;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SandboxArticleItem {
  id: string;
  sandboxSourceId: string;
  sourceName?: string;
  title: string;
  url: string;
  summaryZh?: string | null;
  keyTakeaways: string[];
  publishedAt?: string | null;
  discoveredAt: string;
}

export interface SandboxDigestItem {
  id: string;
  title: string;
  dateStr: string;
  contentZh: string;
  articleIds: string[];
  sentToFeishu: boolean;
  createdAt: string;
}

export interface SandboxQuotaInfo {
  tier: string;
  isPro: boolean;
  maxSources: number;
  usedSources: number;
  remainingSources: number;
  canAdd: boolean;
}

export interface SandboxOverviewResponse {
  sources: SandboxSourceItem[];
  articles: SandboxArticleItem[];
  latestDigest?: SandboxDigestItem | null;
  quota: SandboxQuotaInfo;
}

export interface AddSandboxSourceRequest {
  url: string;
  name?: string;
  feishuWebhook?: string;
  intervalMinutes?: number;
}

export interface AddSandboxSourceResponse {
  success: boolean;
  source: SandboxSourceItem;
  message?: string;
  newArticlesFound?: number;
}

export interface UpdateSandboxWebhookRequest {
  feishuWebhook: string;
}
