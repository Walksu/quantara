// Shared types and contracts for Digital Products and Whitepapers.

export type DigitalProductCategory =
  | "whitepaper"
  | "workflow_pack"
  | "eval_dataset"
  | "architecture_kit";

export type DigitalProductStatus = "draft" | "published" | "archived";

export type EntitlementPurchaseType =
  | "direct_purchase"
  | "pro_benefit"
  | "license_key"
  | "paypal"
  | "wechat"
  | "alipay"
  | "stripe";

export type DigitalProductKeyStatus = "unused" | "used" | "revoked";

export interface TocItem {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  pageNumber?: number;
  isFreePreview?: boolean;
  children?: TocItem[];
}

export interface DigitalProductSummary {
  id: string;
  slug: string;
  title: string;
  titleEn?: string | null;
  subtitle: string | null;
  category: DigitalProductCategory;
  priceCny: number;
  /** PayPal shelf price in whole US dollars. Derived from priceCny; the client cannot set it. */
  priceUsd: number;
  originalPriceCny: number;
  isProFree: boolean;
  coverUrl: string;
  bannerUrl: string | null;
  fileName: string | null;
  fileSizeBytes: number;
  fileFormat: string;
  abstract: string;
  abstractEn?: string | null;
  highlights: string[];
  readingMinutes: number;
  salesCount: number;
  downloadCount: number;
  status: DigitalProductStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DigitalProductDetail extends DigitalProductSummary {
  tableOfContents: TocItem[];
  sampleMarkdown: string;
  sampleHtml?: string;
  fullMarkdown?: string;
  fullHtml?: string;
  hasAccess: boolean;
  accessType?: EntitlementPurchaseType | null;
  watermarkText?: string | null;
  canDownload: boolean;
}

export interface DigitalProductListResponse {
  items: DigitalProductSummary[];
  total: number;
}

export interface DigitalProductEntitlement {
  id: string;
  productId: string;
  memberId: string;
  purchaseType: EntitlementPurchaseType;
  amountCny: number;
  licenseKeyId: string | null;
  downloadCount: number;
  lastDownloadedAt: string | null;
  watermarkText: string | null;
  createdAt: string;
}

export interface DigitalProductKeyItem {
  id: string;
  productId: string;
  keyCode: string;
  status: DigitalProductKeyStatus;
  redeemedBy: string | null;
  redeemedAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface CreateDigitalProductInput {
  slug: string;
  title: string;
  subtitle?: string | null;
  category?: DigitalProductCategory;
  priceCny?: number;
  originalPriceCny?: number;
  isProFree?: boolean;
  coverUrl: string;
  bannerUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSizeBytes?: number;
  fileFormat?: string;
  abstract: string;
  highlights?: string[];
  tableOfContents?: TocItem[];
  sampleMarkdown: string;
  fullMarkdown: string;
  readingMinutes?: number;
  status?: DigitalProductStatus;
}

export interface UpdateDigitalProductInput {
  slug?: string;
  title?: string;
  subtitle?: string | null;
  category?: DigitalProductCategory;
  priceCny?: number;
  originalPriceCny?: number;
  isProFree?: boolean;
  coverUrl?: string;
  bannerUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSizeBytes?: number;
  fileFormat?: string;
  abstract?: string;
  highlights?: string[];
  tableOfContents?: TocItem[];
  sampleMarkdown?: string;
  fullMarkdown?: string;
  readingMinutes?: number;
  status?: DigitalProductStatus;
}

export interface GenerateProductKeysInput {
  count: number;
  note?: string;
}

export interface RedeemProductKeyInput {
  keyCode: string;
}
