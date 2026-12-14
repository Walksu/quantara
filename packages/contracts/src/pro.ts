// Shared types and contracts for the PRO newsletter module.
import {
  FRONTIER_FREE_WEEKLY_ASK_LIMIT,
  FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
  PRO_PERSONAL_PRICE_CNY,
  PRO_TEAM_PRICE_CNY,
} from "./pricing.ts";

export type ProIssueStatus = "draft" | "scheduled" | "published";
export type ProSubscriptionStatus = "active" | "disabled" | "failed";

export interface IssueHeadlineMetadata {
  sponsorId: string;
  sponsorName: string;
  sponsorLogoUrl: string;
  tagline: string;
  ctaText: string;
  ctaUrl: string;
  larkCardTheme?: string;
  clicksFeishu: number;
  clicksWeb: number;
  totalClicks: number;
}

export interface ProIssueSummary {
  id: string;
  issueNo: number;
  title: string;
  summary: string;
  coverUrl?: string | null;
  status: ProIssueStatus;
  publishedAt: string | null;
  createdAt: string;
  readingMinutes: number;
  headlineSponsor?: IssueHeadlineMetadata | null;
}

export interface ProIssueDetail extends ProIssueSummary {
  contentMarkdown: string;
  html?: string;
  feishuCard?: unknown;
  metadata?: Record<string, unknown>;
}

export interface ProIssueListResponse {
  page: number;
  pageCount: number;
  total: number;
  items: ProIssueSummary[];
}

export type MemberTier = "free" | "pro_personal" | "pro_team";
export type LicenseKeyStatus = "unused" | "used" | "revoked";

export interface MemberProfile {
  id: string;
  nickname: string;
  avatarUrl: string | null;
  tier: MemberTier;
  validUntil: string | null;
  isPro: boolean;
  remainingDays: number;
  hasWechatBound: boolean;
  hasGoogleBound?: boolean;
  email?: string | null;
}

export interface GoogleAuthUrlResponse {
  url: string;
}

export interface GoogleAuthCallbackRequest {
  code: string;
  state?: string;
}

export interface GoogleAuthCallbackResponse {
  success: boolean;
  member: MemberProfile;
  sessionToken: string;
  isNewUser: boolean;
}

export interface LicenseKeyItem {
  id: string;
  keyCode: string;
  tier: "pro_personal" | "pro_team";
  validDays: number;
  status: LicenseKeyStatus;
  maxSeats: number;
  usedSeats: number;
  redeemedBy: string | null;
  note: string | null;
  createdAt: string;
  redeemedAt: string | null;
}

export interface LicenseKeyCreateInput {
  tier: "pro_personal" | "pro_team";
  validDays?: number;
  count?: number;
  maxSeats?: number;
  note?: string;
}

export interface LicenseKeyListResponse {
  items: LicenseKeyItem[];
  total: number;
}

export interface RedeemKeyRequest {
  keyCode: string;
}

export type RedeemKeyResponse =
  | { success: true; member: MemberProfile; sessionToken: string; message: string }
  | { success: false; member?: never; sessionToken?: never; message: string };

export interface WechatQrResponse {
  ticket: string;
  qrUrl: string;
  expiresInSeconds: number;
}

export interface WechatPollResponse {
  status: "pending" | "confirmed" | "expired";
  member?: MemberProfile;
  sessionToken?: string;
}

export interface ProSubscriptionRow {
  id: string;
  targetKind: "feishu_webhook";
  webhookUrl: string;
  name: string;
  tier: "personal" | "team";
  validUntil: string | null;
  maxSeats: number;
  licenseKeyId: string | null;
  status: ProSubscriptionStatus;
  failCount: number;
  lastDeliveredAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface ProSubscribeInput {
  webhookUrl: string;
  name?: string;
  keyCode?: string;
}

export interface ProIssueCreateInput {
  id?: string;
  issueNo: number;
  title: string;
  summary?: string;
  contentMarkdown: string;
  feishuCard?: unknown;
  status?: ProIssueStatus;
  coverUrl?: string | null;
  metadata?: Record<string, unknown>;
  headlineSponsorId?: string | null;
  headlineSlotId?: string | null;
  headlineTagline?: string | null;
  headlineCtaText?: string | null;
  headlineCtaUrl?: string | null;
}

export interface ProIssueUpdateInput {
  issueNo?: number;
  title?: string;
  summary?: string;
  contentMarkdown?: string;
  feishuCard?: unknown;
  status?: ProIssueStatus;
  coverUrl?: string | null;
  metadata?: Record<string, unknown>;
  headlineSponsorId?: string | null;
  headlineSlotId?: string | null;
  headlineTagline?: string | null;
  headlineCtaText?: string | null;
  headlineCtaUrl?: string | null;
}

export interface ProPushResult {
  success: boolean;
  totalTargets: number;
  sentCount: number;
  failedCount: number;
  details?: Array<{ target: string; status: string; error?: string }>;
}

// ---------------------------------------------------------------------------
// Headline Sponsorship Contracts
// ---------------------------------------------------------------------------

export type HeadlineSlotPeriod = "monthly" | "quarterly";
export type HeadlineSlotStatus = "available" | "reserved" | "active" | "completed";

export interface HeadlineSponsorSummary {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  defaultTagline: string;
  defaultCtaText: string;
  defaultCtaUrl: string;
  larkCardTheme: string;
}

export interface HeadlineSponsorDetail extends HeadlineSponsorSummary {
  contactName?: string | null;
  contactEmail?: string | null;
  contactWechat?: string | null;
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HeadlineSponsorSlotItem {
  id: string;
  slotKey: string; // e.g. "2026-10", "2026-Q4"
  periodType: HeadlineSlotPeriod;
  status: HeadlineSlotStatus;
  priceCny: number;
  startDate: string;
  endDate: string;
  notes?: string | null;
  sponsor?: HeadlineSponsorSummary | null;
  customTagline?: string | null;
  customCtaText?: string | null;
  customCtaUrl?: string | null;
}

export interface HeadlineMonthlyReportSummary {
  slotKey: string;
  sponsorName: string;
  periodRange: string;
  totalIssuesPushed: number;
  totalFeishuGroupsDelivered: number;
  estimatedReach: number;
  totalClicksFeishu: number;
  totalClicksWeb: number;
  totalClicks: number;
  overallCtr: number;
  issues: Array<{
    issueNo: number;
    title: string;
    publishedAt: string;
    clicksFeishu: number;
    clicksWeb: number;
    totalClicks: number;
  }>;
}

export interface HeadlineSponsorCreateInput {
  name: string;
  logoUrl: string;
  websiteUrl: string;
  defaultTagline: string;
  defaultCtaText: string;
  defaultCtaUrl: string;
  larkCardTheme?: string;
  contactName?: string;
  contactEmail?: string;
  contactWechat?: string;
  internalNotes?: string;
}

export interface HeadlineSlotUpdateInput {
  sponsorId?: string | null;
  status?: HeadlineSlotStatus;
  priceCny?: number;
  customTagline?: string | null;
  customCtaText?: string | null;
  customCtaUrl?: string | null;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Frontier Paper Workflow Quotas & Tier Decoupling Metadata
// ---------------------------------------------------------------------------

export type FrontierQuotaAction = "ask" | "export";

export interface FrontierQuotaStatus {
  action: FrontierQuotaAction;
  tier: MemberTier;
  unlimited: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
  windowDays: number;
  resetAt: string | null;
}

export interface FrontierPaperAskResponse {
  answer: string;
  quota: FrontierQuotaStatus;
}

export interface FrontierPaperExportResponse {
  markdown: string;
  filename: string;
  quota: FrontierQuotaStatus;
}

export interface ProRequiredProblemPayload {
  type?: string;
  title?: string;
  status: 403;
  code: "pro_required";
  detail: string;
  quota: FrontierQuotaStatus;
}

export interface MemberTierSpec {
  tier: MemberTier;
  priceCny: number;
  workflowGroupZh: string;
  workflowGroupEn: string;
  frontierAskLimitPerWeek: number | null;
  frontierExportLimitPerWeek: number | null;
  apiDailyQuota: number;
  apiQpm: number;
  feishuWebhook: boolean;
  feishu4hLine: boolean;
  multiSeatSharing: boolean;
}

export const MEMBER_TIER_SPECS: Record<MemberTier, MemberTierSpec> = {
  free: {
    tier: "free",
    priceCny: 0,
    workflowGroupZh: "日常浏览与试用体验",
    workflowGroupEn: "Daily Reading & Trial",
    frontierAskLimitPerWeek: FRONTIER_FREE_WEEKLY_ASK_LIMIT,
    frontierExportLimitPerWeek: FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
    apiDailyQuota: 0,
    apiQpm: 0,
    feishuWebhook: false,
    feishu4hLine: false,
    multiSeatSharing: false,
  },
  pro_personal: {
    tier: "pro_personal",
    priceCny: PRO_PERSONAL_PRICE_CNY,
    workflowGroupZh: "个人效率工作流",
    workflowGroupEn: "Personal Efficiency Workflows",
    frontierAskLimitPerWeek: null,
    frontierExportLimitPerWeek: null,
    apiDailyQuota: 0,
    apiQpm: 0,
    feishuWebhook: false,
    feishu4hLine: false,
    multiSeatSharing: false,
  },
  pro_team: {
    tier: "pro_team",
    priceCny: PRO_TEAM_PRICE_CNY,
    workflowGroupZh: "团队基础设施",
    workflowGroupEn: "Team Infrastructure",
    frontierAskLimitPerWeek: null,
    frontierExportLimitPerWeek: null,
    apiDailyQuota: 5000,
    apiQpm: 300,
    feishuWebhook: true,
    feishu4hLine: true,
    multiSeatSharing: true,
  },
};
