export type ProductSourceType = "original" | "curated" | "dynamic";
export type ProductMediaType = "article" | "video" | "brief";
export type ProductStatus = "draft" | "published" | "archived";
export type VideoPlatform = "bilibili" | "youtube" | "local" | "other";

export interface ProductInsightSummary {
  id: string;
  slug: string;
  title: string;
  sourceType: ProductSourceType;
  mediaType: ProductMediaType;
  author: string;
  authorTitle: string | null;
  sourceName: string | null;
  originalUrl: string | null;
  videoPlatform: VideoPlatform | null;
  videoId: string | null;
  videoDuration: string | null;
  coverUrl: string | null;
  summary: string;
  curatorComment: string | null;
  productTags: string[];
  category: string;
  readingMinutes: number;
  status: ProductStatus;
  isFeatured: boolean;
  featuredOrder: number;
  isProExclusive: boolean;
  isSponsored: boolean;
  sponsorName: string | null;
  sponsorLogoUrl: string | null;
  sponsorTagline: string | null;
  viewCount: number;
  inspiringCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInsightDetail extends ProductInsightSummary {
  videoEmbedUrl: string | null;
  contentMarkdown: string;
  contentHtml: string;
  sponsorCtaText: string | null;
  sponsorCtaUrl: string | null;
  sponsorDisclosure: string | null;
  sponsorClicks: number;
}

export interface ProductListParams {
  page?: number;
  limit?: number;
  sourceType?: ProductSourceType | "all";
  mediaType?: ProductMediaType | "all";
  tag?: string;
  category?: string;
  q?: string;
}

export interface ProductListResponse {
  items: ProductInsightSummary[];
  total: number;
  page: number;
  pageCount: number;
  featuredItem?: ProductInsightSummary | null;
  availableTags: Array<{ tag: string; count: number }>;
}

export interface ProductCreateInput {
  id?: string;
  slug?: string;
  title: string;
  sourceType: ProductSourceType;
  mediaType: ProductMediaType;
  author?: string;
  authorTitle?: string | null;
  sourceName?: string | null;
  originalUrl?: string | null;
  videoPlatform?: VideoPlatform | null;
  videoId?: string | null;
  videoEmbedUrl?: string | null;
  videoDuration?: string | null;
  coverUrl?: string | null;
  summary?: string;
  curatorComment?: string | null;
  contentMarkdown?: string;
  readingMinutes?: number;
  productTags?: string[];
  category?: string;
  status?: ProductStatus;
  isFeatured?: boolean;
  featuredOrder?: number;
  isProExclusive?: boolean;
  isSponsored?: boolean;
  sponsorName?: string | null;
  sponsorLogoUrl?: string | null;
  sponsorTagline?: string | null;
  sponsorCtaText?: string | null;
  sponsorCtaUrl?: string | null;
  sponsorDisclosure?: string | null;
}

export interface ProductUpdateInput extends Partial<ProductCreateInput> {}

export interface ProductClipRequest {
  url: string;
}

export interface ProductClipResult {
  url: string;
  title: string;
  author: string;
  authorTitle?: string | null;
  sourceName?: string | null;
  sourceType: ProductSourceType;
  mediaType: ProductMediaType;
  videoPlatform?: VideoPlatform | null;
  videoId?: string | null;
  videoEmbedUrl?: string | null;
  videoDuration?: string | null;
  coverUrl?: string | null;
  summary: string;
  curatorComment?: string | null;
  productTags: string[];
  category: string;
  keyTakeaways?: string[];
  contentMarkdown?: string;
}

export interface ProductRelatedNewsItem {
  id: string;
  title: string;
  summary: string | null;
  publishedAt: string | null;
  timelineAt: string;
  sourceName: string;
  originalUrl: string;
}

export interface ProductRelatedInterviewItem {
  id: string;
  videoId: string;
  title: string;
  channelName: string;
  interviewee: string | null;
  intervieweeTitle: string | null;
  topic: string | null;
  thumbnailUrl: string;
  publishedAt: string;
}

export type SponsorInquiryBudget = "single" | "quarterly" | "launchpad" | "custom";
export type SponsorInquiryStatus = "pending" | "contacted" | "negotiating" | "closed" | "rejected";

export interface SponsorInquiryInput {
  companyName: string;
  brandProduct: string;
  contactName: string;
  contactRole?: string | null;
  contactWechat?: string | null;
  contactEmail: string;
  budgetRange?: SponsorInquiryBudget;
  targetTimeline?: string | null;
  briefNotes?: string | null;
}

export interface SponsorInquiryItem extends SponsorInquiryInput {
  id: string;
  budgetRange: SponsorInquiryBudget;
  status: SponsorInquiryStatus;
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SponsorInquiryUpdateInput {
  status?: SponsorInquiryStatus;
  internalNotes?: string | null;
}

export interface SponsorRoiSummary {
  productId: string;
  productSlug: string;
  productTitle: string;
  sponsorName: string;
  sponsorLogoUrl: string | null;
  sponsorTagline: string | null;
  sponsorCtaText: string | null;
  sponsorCtaUrl: string | null;
  viewCount: number;
  inspiringCount: number;
  sponsorClicks: number;
  ctr: number;
  publishedAt: string | null;
}

