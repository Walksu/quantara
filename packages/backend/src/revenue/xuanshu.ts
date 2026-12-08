// Integration with XUANSHU (万寰集团跨产品收入汇聚与经营分析中枢)
// Product: jingni (惊霓科技)
// Fail-soft: failures never throw errors or block user payment transactions.

import { sql } from "../db.ts";

export type RevenueType = "sale" | "subscription" | "service" | "ad" | "refund" | "other";
export type RevenueCurrency = "CNY" | "USD";

export interface XuanshuConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  productKey: string;
}

export function xuanshuConfig(): XuanshuConfig {
  const baseUrl = (process.env.XUANSHU_REVENUE_URL || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.XUANSHU_REVENUE_KEY || "").trim();
  const productKey = (process.env.XUANSHU_PRODUCT_KEY || "jingni").trim();
  return {
    enabled: Boolean(baseUrl && apiKey),
    baseUrl,
    apiKey,
    productKey,
  };
}

export interface ReportRevenueParams {
  orderNo: string;
  revenueType: RevenueType;
  currency: RevenueCurrency;
  amount: number;
  occurredAt?: Date | string;
  meta?: Record<string, unknown>;
}

export interface ReportRevenueResult {
  success: boolean;
  duplicated?: boolean;
  recordId?: string;
  skipped?: boolean;
  error?: string;
}

/**
 * Reports a single transaction (subscription / sale / refund) to XUANSHU.
 * Fail-soft: Never throws, logs warnings on failures, returns result status.
 */
export async function reportRevenueToXuanshu(params: ReportRevenueParams): Promise<ReportRevenueResult> {
  const cfg = xuanshuConfig();
  if (!cfg.enabled) {
    return { success: true, skipped: true };
  }

  const amountNum = Number(params.amount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    console.warn(`[xuanshu-revenue] Skipped report for ${params.orderNo}: invalid amount ${params.amount}`);
    return { success: false, error: "invalid_amount" };
  }

  const endpoint = `${cfg.baseUrl}/api/revenue/records`;
  const occurredAtIso = params.occurredAt instanceof Date
    ? params.occurredAt.toISOString()
    : (params.occurredAt || new Date().toISOString());

  const body = {
    order_no: params.orderNo,
    revenue_type: params.revenueType,
    currency: params.currency,
    amount: Math.round(amountNum * 100) / 100,
    occurred_at: occurredAtIso,
    meta: {
      brand: cfg.productKey,
      app: "quantara",
      platform: "Quantara",
      ...params.meta,
    },
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": cfg.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`[xuanshu-revenue] Failed to report ${params.orderNo} (${res.status}): ${errText}`);
      return { success: false, error: `http_${res.status}` };
    }

    const json = (await res.json()) as {
      success?: boolean;
      data?: { record?: { record_id?: string }; duplicated?: boolean };
      message?: string;
    };

    if (!json.success) {
      console.warn(`[xuanshu-revenue] Rejected report for ${params.orderNo}: ${json.message}`);
      return { success: false, error: json.message };
    }

    return {
      success: true,
      duplicated: Boolean(json.data?.duplicated),
      recordId: json.data?.record?.record_id,
    };
  } catch (err) {
    console.warn(`[xuanshu-revenue] Network error reporting ${params.orderNo}:`, err);
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Reports multiple revenue records in batches of up to 100.
 */
export async function reportRevenueBatchToXuanshu(records: ReportRevenueParams[]): Promise<{
  accepted: number;
  duplicated: number;
  failedCount: number;
  skipped?: boolean;
  error?: string;
}> {
  const cfg = xuanshuConfig();
  if (!cfg.enabled) {
    return { accepted: 0, duplicated: 0, failedCount: 0, skipped: true };
  }
  if (records.length === 0) {
    return { accepted: 0, duplicated: 0, failedCount: 0 };
  }

  const endpoint = `${cfg.baseUrl}/api/revenue/records/batch`;
  let totalAccepted = 0;
  let totalDuplicated = 0;
  let totalFailed = 0;

  // XUANSHU accepts max 100 per request
  for (let i = 0; i < records.length; i += 100) {
    const chunk = records.slice(i, i + 100);
    const payload = {
      records: chunk.map((r) => {
        const amountNum = Number(r.amount);
        return {
          order_no: r.orderNo,
          revenue_type: r.revenueType,
          currency: r.currency,
          amount: Math.round(amountNum * 100) / 100,
          occurred_at: r.occurredAt instanceof Date ? r.occurredAt.toISOString() : (r.occurredAt || new Date().toISOString()),
          meta: {
            brand: cfg.productKey,
            app: "quantara",
            platform: "Quantara",
            ...r.meta,
          },
        };
      }),
    };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": cfg.apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        console.warn(`[xuanshu-revenue] Batch chunk failed (${res.status}): ${text}`);
        totalFailed += chunk.length;
        continue;
      }

      const json = (await res.json()) as {
        success?: boolean;
        data?: { accepted?: number; duplicated?: number; failed?: unknown[] };
        message?: string;
      };

      if (!json.success) {
        console.warn(`[xuanshu-revenue] Batch chunk rejected: ${json.message}`);
        totalFailed += chunk.length;
        continue;
      }

      totalAccepted += json.data?.accepted ?? 0;
      totalDuplicated += json.data?.duplicated ?? 0;
      totalFailed += (json.data?.failed ?? []).length;
    } catch (err) {
      console.warn("[xuanshu-revenue] Batch network error:", err);
      totalFailed += chunk.length;
    }
  }

  return {
    accepted: totalAccepted,
    duplicated: totalDuplicated,
    failedCount: totalFailed,
  };
}

/**
 * Historical backfill helper: finds all captured/paid and refunded orders in Quantara,
 * and synchronizes them to XUANSHU. Safe to re-run anytime because of XUANSHU's idempotency.
 */
export async function syncHistoricalRevenueToXuanshu(options?: { since?: Date }): Promise<{
  paypalCount: number;
  cnCount: number;
  stripeCount: number;
  batchResult: { accepted: number; duplicated: number; failedCount: number; skipped?: boolean };
}> {
  const recordsToSync: ReportRevenueParams[] = [];

  // 1. PayPal orders
  interface PaypalOrderRecord {
    id: string;
    sku: "pro_personal" | "product";
    product_id: string | null;
    description: string;
    amount_usd: number;
    amount_cny: number;
    paypal_order_id: string | null;
    capture_id: string | null;
    status: string;
    captured_at: Date | null;
    refunded_at: Date | null;
    created_at: Date;
    member_id: string;
  }

  const paypalRows = options?.since
    ? await sql<PaypalOrderRecord[]>`
        SELECT id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status, captured_at, refunded_at, created_at, member_id
        FROM paypal_orders
        WHERE status IN ('captured', 'refunded') AND created_at >= ${options.since}
        ORDER BY created_at ASC`
    : await sql<PaypalOrderRecord[]>`
        SELECT id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status, captured_at, refunded_at, created_at, member_id
        FROM paypal_orders
        WHERE status IN ('captured', 'refunded')
        ORDER BY created_at ASC`;

  for (const row of paypalRows) {
    if (row.status === "captured" || row.status === "refunded") {
      recordsToSync.push({
        orderNo: row.id,
        revenueType: row.sku === "pro_personal" ? "subscription" : "sale",
        currency: "USD",
        amount: Number(row.amount_usd),
        occurredAt: row.captured_at || row.created_at,
        meta: {
          channel: "paypal",
          sku: row.sku,
          member_id: row.member_id,
          product_id: row.product_id,
          description: row.description,
          paypal_order_id: row.paypal_order_id,
          capture_id: row.capture_id,
        },
      });
    }
    if (row.status === "refunded") {
      recordsToSync.push({
        orderNo: `${row.id}-refund`,
        revenueType: "refund",
        currency: "USD",
        amount: Number(row.amount_usd),
        occurredAt: row.refunded_at || new Date(),
        meta: {
          channel: "paypal",
          sku: row.sku,
          member_id: row.member_id,
          original_order_no: row.id,
          capture_id: row.capture_id,
        },
      });
    }
  }

  // 2. Domestic (WeChat Pay / Alipay) orders
  interface CnOrderRecord {
    id: string;
    provider: "wechat" | "alipay";
    sku: "pro_personal" | "product";
    product_id: string | null;
    description: string;
    amount_fen: number;
    amount_cny: number;
    provider_trade_no: string | null;
    status: string;
    paid_at: Date | null;
    refunded_at: Date | null;
    created_at: Date;
    member_id: string;
  }

  const cnRows = options?.since
    ? await sql<CnOrderRecord[]>`
        SELECT id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status, paid_at, refunded_at, created_at, member_id
        FROM cn_orders
        WHERE status IN ('paid', 'refunded') AND created_at >= ${options.since}
        ORDER BY created_at ASC`
    : await sql<CnOrderRecord[]>`
        SELECT id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status, paid_at, refunded_at, created_at, member_id
        FROM cn_orders
        WHERE status IN ('paid', 'refunded')
        ORDER BY created_at ASC`;

  for (const row of cnRows) {
    if (row.status === "paid" || row.status === "refunded") {
      recordsToSync.push({
        orderNo: row.id,
        revenueType: row.sku === "pro_personal" ? "subscription" : "sale",
        currency: "CNY",
        amount: Number(row.amount_cny),
        occurredAt: row.paid_at || row.created_at,
        meta: {
          channel: row.provider,
          sku: row.sku,
          member_id: row.member_id,
          product_id: row.product_id,
          description: row.description,
          provider_trade_no: row.provider_trade_no,
        },
      });
    }
    if (row.status === "refunded") {
      recordsToSync.push({
        orderNo: `${row.id}-refund`,
        revenueType: "refund",
        currency: "CNY",
        amount: Number(row.amount_cny),
        occurredAt: row.refunded_at || new Date(),
        meta: {
          channel: row.provider,
          sku: row.sku,
          member_id: row.member_id,
          original_order_no: row.id,
          provider_trade_no: row.provider_trade_no,
        },
      });
    }
  }

  // 3. Stripe (Link / Card / Wallet) orders
  interface StripeOrderRecord {
    id: string;
    sku: "pro_personal" | "product";
    product_id: string | null;
    description: string;
    amount_usd: number;
    payment_intent_id: string | null;
    charge_id: string | null;
    payment_method_type: string | null;
    status: string;
    paid_at: Date | null;
    refunded_at: Date | null;
    created_at: Date;
    member_id: string;
  }

  const stripeRows = options?.since
    ? await sql<StripeOrderRecord[]>`
        SELECT id, sku, product_id, description, amount_usd, payment_intent_id, charge_id, payment_method_type, status, paid_at, refunded_at, created_at, member_id
        FROM stripe_orders
        WHERE status IN ('paid', 'refunded') AND created_at >= ${options.since}
        ORDER BY created_at ASC`
    : await sql<StripeOrderRecord[]>`
        SELECT id, sku, product_id, description, amount_usd, payment_intent_id, charge_id, payment_method_type, status, paid_at, refunded_at, created_at, member_id
        FROM stripe_orders
        WHERE status IN ('paid', 'refunded')
        ORDER BY created_at ASC`;

  for (const row of stripeRows) {
    if (row.status === "paid" || row.status === "refunded") {
      recordsToSync.push({
        orderNo: row.id,
        revenueType: row.sku === "pro_personal" ? "subscription" : "sale",
        currency: "USD",
        amount: Number(row.amount_usd),
        occurredAt: row.paid_at || row.created_at,
        meta: {
          channel: "stripe",
          payment_method_type: row.payment_method_type,
          sku: row.sku,
          member_id: row.member_id,
          product_id: row.product_id,
          description: row.description,
          payment_intent_id: row.payment_intent_id,
          charge_id: row.charge_id,
        },
      });
    }
    if (row.status === "refunded") {
      recordsToSync.push({
        orderNo: `${row.id}-refund`,
        revenueType: "refund",
        currency: "USD",
        amount: Number(row.amount_usd),
        occurredAt: row.refunded_at || new Date(),
        meta: {
          channel: "stripe",
          payment_method_type: row.payment_method_type,
          sku: row.sku,
          member_id: row.member_id,
          original_order_no: row.id,
          payment_intent_id: row.payment_intent_id,
          charge_id: row.charge_id,
        },
      });
    }
  }

  const batchResult = await reportRevenueBatchToXuanshu(recordsToSync);
  return {
    paypalCount: paypalRows.length,
    cnCount: cnRows.length,
    stripeCount: stripeRows.length,
    batchResult,
  };
}
