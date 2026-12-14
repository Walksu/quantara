// Overseas shelf prices for PayPal. The yuan price stays on the page for readers in China.
// PayPal charges USD. A raw yuan/7 conversion sits under PayPal's international fee
// (about 4.4% plus a fixed charge), so the charge is the next common digital-goods rung
// at or above that number: 229 yuan is $39 for a year, 199 yuan is $29 for one report.

const USD_RUNGS = [9, 19, 29, 39, 49, 79, 99, 149, 199, 299, 499] as const;

/** Next standard USD rung at or above yuan/7. Zero or a bad price returns 0 and cannot be charged. */
export function usdShelfPrice(priceCny: number): number {
  if (!Number.isFinite(priceCny) || priceCny <= 0) return 0;
  const floor = priceCny / 7;
  for (const rung of USD_RUNGS) {
    if (rung >= floor) return rung;
  }
  return Math.ceil(floor);
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "$0";
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

/** Personal PRO, one year. Team seats stay off PayPal. */
export const PRO_PERSONAL_PRICE_CNY = 229;
export const PRO_PERSONAL_VALID_DAYS = 365;
export const PRO_PERSONAL_PRICE_USD = usdShelfPrice(PRO_PERSONAL_PRICE_CNY);

/** Personal PRO monthly rate reference */
export const PRO_PERSONAL_MONTHLY_PRICE_CNY = 39;
export const PRO_PERSONAL_MONTHLY_PRICE_USD = 6;

/** Team Edition, one year. */
export const PRO_TEAM_PRICE_CNY = 1299;
export const PRO_TEAM_VALID_DAYS = 365;
export const PRO_TEAM_PRICE_USD = usdShelfPrice(PRO_TEAM_PRICE_CNY);

/** Free / anonymous rolling 7-day trial limits on Frontier paper workflows. */
export const FRONTIER_FREE_WEEKLY_ASK_LIMIT = 3;
export const FRONTIER_FREE_WEEKLY_EXPORT_LIMIT = 3;
export const FRONTIER_QUOTA_WINDOW_DAYS = 7;

export type PlanTierId = "free" | "pro_personal" | "pro_team";

export interface TierPlanMetadata {
  id: PlanTierId;
  nameZh: string;
  nameEn: string;
  badgeZh: string;
  badgeEn: string;
  priceCny: number;
  priceUsd: number;
  billingCycle: "free" | "yearly";
  validDays: number | null;
  frontierAskWeeklyLimit: number | null;
  frontierExportWeeklyLimit: number | null;
  workflowScope: "trial" | "personal" | "team";
}

export const PRO_TIER_PLANS: Record<PlanTierId, TierPlanMetadata> = {
  free: {
    id: "free",
    nameZh: "免费版",
    nameEn: "Free",
    badgeZh: "Free · 试读体验",
    badgeEn: "Free · Trial",
    priceCny: 0,
    priceUsd: 0,
    billingCycle: "free",
    validDays: null,
    frontierAskWeeklyLimit: FRONTIER_FREE_WEEKLY_ASK_LIMIT,
    frontierExportWeeklyLimit: FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
    workflowScope: "trial",
  },
  pro_personal: {
    id: "pro_personal",
    nameZh: "PRO 个人版",
    nameEn: "Personal PRO",
    badgeZh: "Personal PRO · 个人效率工作流",
    badgeEn: "Personal PRO · Personal Workflows",
    priceCny: PRO_PERSONAL_PRICE_CNY,
    priceUsd: PRO_PERSONAL_PRICE_USD,
    billingCycle: "yearly",
    validDays: PRO_PERSONAL_VALID_DAYS,
    frontierAskWeeklyLimit: null,
    frontierExportWeeklyLimit: null,
    workflowScope: "personal",
  },
  pro_team: {
    id: "pro_team",
    nameZh: "Team 团队版",
    nameEn: "Team Edition",
    badgeZh: "Team PRO · 团队基础设施",
    badgeEn: "Team Edition · Team Infrastructure",
    priceCny: PRO_TEAM_PRICE_CNY,
    priceUsd: PRO_TEAM_PRICE_USD,
    billingCycle: "yearly",
    validDays: PRO_TEAM_VALID_DAYS,
    frontierAskWeeklyLimit: null,
    frontierExportWeeklyLimit: null,
    workflowScope: "team",
  },
};

export type PaypalSku = "pro_personal" | "product";

export interface PaypalPublicConfig {
  enabled: boolean;
  clientId: string | null;
  currency: "USD";
  proPersonal: {
    priceCny: number;
    priceUsd: number;
    validDays: number;
  };
}

export interface CreatePaypalOrderRequest {
  sku: PaypalSku;
  productId?: string;
}

export interface CreatePaypalOrderResponse {
  id: string;
  paypalOrderId: string;
  amountUsd: number;
  currency: "USD";
}

export interface CapturePaypalOrderResponse {
  id: string;
  status: "captured";
  sku: PaypalSku;
}

/** Domestic checkout. The server prices the order in yuan. Team seats are not a sku. */
export type CnPayProvider = "wechat" | "alipay";
export type CnPaySurface = "qr" | "cashier";

export interface CnPayPublicConfig {
  wechat: boolean;
  alipay: boolean;
  proPersonalCny: number;
}

export interface CreateCnOrderRequest {
  provider: CnPayProvider;
  sku: PaypalSku;
  productId?: string;
  /** Phone browsers use the Alipay cashier. WeChat is always a QR. */
  surface?: CnPaySurface;
  returnPath?: string;
}

export interface CnOrderResponse {
  id: string;
  provider: CnPayProvider;
  status: "created" | "paid" | "refunded" | "failed" | "closed";
  amountCny: number;
  qrDataUrl: string | null;
  payUrl: string | null;
}

/** Stripe Elements (Link / Card / Wallet) checkout in USD. Server computes price from SKU. */
export interface StripePublicConfig {
  enabled: boolean;
  publishableKey: string | null;
  currency: "USD";
  proPersonal: {
    priceCny: number;
    priceUsd: number;
    validDays: number;
  };
}

export interface CreateStripeOrderRequest {
  sku: PaypalSku;
  productId?: string;
}

export interface CreateStripeOrderResponse {
  id: string;
  paymentIntentId: string;
  clientSecret: string;
  amountUsd: number;
  amountCents: number;
  currency: "USD";
  email: string | null;
}

export interface ConfirmStripeOrderResponse {
  id: string;
  status: "created" | "paid" | "refunded" | "failed";
  sku: PaypalSku;
  paymentMethodType: string | null;
}
