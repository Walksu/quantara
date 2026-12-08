// One PayPal order, one grant. The browser cannot name the price. Capturing the same
// PayPal order twice extends PRO only once, and a full refund takes that grant back.
import { randomBytes } from "node:crypto";
import {
  PRO_PERSONAL_PRICE_CNY,
  PRO_PERSONAL_PRICE_USD,
  PRO_PERSONAL_VALID_DAYS,
  usdShelfPrice,
  type CapturePaypalOrderResponse,
  type CreatePaypalOrderResponse,
  type PaypalPublicConfig,
  type PaypalSku,
} from "@aihot/contracts/pricing";
import { sql } from "../db.ts";
import { grantPaidAccess, revokePaidAccess } from "./fulfill.ts";
import { reportRevenueToXuanshu } from "../revenue/xuanshu.ts";
import {
  capturePaypalOrder,
  createPaypalOrder,
  paypalSettings,
  PaypalError,
  verifyPaypalWebhook,
  type PaypalCapture,
} from "./paypal.ts";

export { PaypalError };

interface OrderRow {
  id: string;
  member_id: string;
  sku: PaypalSku;
  product_id: string | null;
  description: string;
  amount_usd: number;
  amount_cny: number;
  paypal_order_id: string | null;
  capture_id: string | null;
  status: "created" | "captured" | "refunded" | "failed";
}

export function paypalPublicConfig(): PaypalPublicConfig {
  const settings = paypalSettings();
  return {
    enabled: settings.enabled,
    clientId: settings.enabled ? settings.clientId : null,
    currency: "USD",
    proPersonal: {
      priceCny: PRO_PERSONAL_PRICE_CNY,
      priceUsd: PRO_PERSONAL_PRICE_USD,
      validDays: PRO_PERSONAL_VALID_DAYS,
    },
  };
}

function usdCents(value: string | number): number {
  return Math.round(Number(value) * 100);
}

function cleanTitle(value: string): string {
  return value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

export async function createCheckout(input: {
  memberId: string;
  sku: PaypalSku;
  productId?: string;
}): Promise<CreatePaypalOrderResponse> {
  if (!paypalSettings().enabled) throw new PaypalError(503, "paypal_unconfigured", "PayPal 尚未配置");
  if (input.sku !== "pro_personal" && input.sku !== "product") {
    throw new PaypalError(400, "invalid_sku", "这个商品不能用 PayPal 购买");
  }

  let amountUsd = PRO_PERSONAL_PRICE_USD;
  let amountCny = PRO_PERSONAL_PRICE_CNY;
  let description = "Quantara PRO Personal, 1 year";
  let productId: string | null = null;

  if (input.sku === "product") {
    if (!input.productId) throw new PaypalError(400, "invalid_product", "缺少报告");
    const [product] = await sql<{ id: string; title: string; price_cny: number; status: string }[]>`
      SELECT id, title, price_cny, status FROM digital_products WHERE id = ${input.productId} LIMIT 1`;
    if (!product || product.status !== "published") throw new PaypalError(404, "product_not_found", "报告不存在或未上架");
    amountCny = Number(product.price_cny);
    amountUsd = usdShelfPrice(amountCny);
    if (amountUsd <= 0) throw new PaypalError(400, "invalid_price", "这份报告没有可支付的价格");
    productId = product.id;
    description = cleanTitle(product.title) || "Quantara report";
  }

  const id = `pay_${randomBytes(8).toString("hex")}`;
  await sql`
    INSERT INTO paypal_orders (id, member_id, sku, product_id, description, amount_usd, amount_cny)
    VALUES (${id}, ${input.memberId}, ${input.sku}, ${productId}, ${description}, ${amountUsd}, ${amountCny})`;

  try {
    const created = await createPaypalOrder({ paymentId: id, amountUsd, description });
    await sql`UPDATE paypal_orders SET paypal_order_id = ${created.paypalOrderId} WHERE id = ${id}`;
    return { id, paypalOrderId: created.paypalOrderId, amountUsd, currency: "USD" };
  } catch (error) {
    await sql`UPDATE paypal_orders SET status = 'failed' WHERE id = ${id} AND status = 'created'`;
    throw error;
  }
}

export async function captureCheckout(input: {
  memberId: string;
  paymentId: string;
  paypalOrderId: string;
}): Promise<CapturePaypalOrderResponse> {
  const [row] = await sql<OrderRow[]>`
    SELECT id, member_id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status
    FROM paypal_orders WHERE id = ${input.paymentId} LIMIT 1`;
  if (!row || row.member_id !== input.memberId) throw new PaypalError(404, "order_not_found", "订单不存在");
  if (row.status === "captured") return { id: row.id, status: "captured", sku: row.sku };
  if (row.status !== "created" || row.paypal_order_id !== input.paypalOrderId) {
    throw new PaypalError(409, "order_not_payable", "这笔订单不能支付");
  }
  const capture = await capturePaypalOrder(input.paypalOrderId);
  await settleCapture(row, capture);
  return { id: row.id, status: "captured", sku: row.sku };
}

async function settleCapture(row: OrderRow, capture: PaypalCapture): Promise<void> {
  if (capture.customId !== row.id) throw new PaypalError(409, "order_mismatch", "PayPal 订单和站内订单对不上");
  if (capture.paypalOrderId !== row.paypal_order_id) throw new PaypalError(409, "order_mismatch", "PayPal 订单号不一致");
  if (capture.status !== "COMPLETED") throw new PaypalError(409, "payment_pending", "PayPal 还没有完成扣款");
  if (capture.currency !== "USD" || usdCents(capture.value) !== usdCents(row.amount_usd)) {
    throw new PaypalError(409, "amount_mismatch", "扣款金额和标价不一致");
  }
  const settled: OrderRow | null = await sql.begin(async (tx) => {
    const [locked] = await tx<OrderRow[]>`
      SELECT id, member_id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status
      FROM paypal_orders WHERE id = ${row.id} FOR UPDATE`;
    if (!locked) throw new PaypalError(404, "order_not_found", "订单不存在");
    if (locked.status === "captured" || locked.status === "refunded") return null;
    if (locked.status !== "created") throw new PaypalError(409, "order_not_payable", "这笔订单不能支付");
    if (locked.capture_id && locked.capture_id !== capture.captureId) {
      throw new PaypalError(409, "order_mismatch", "这笔订单已经有另一笔扣款");
    }
    const updated = await tx`
      UPDATE paypal_orders
      SET status = 'captured', capture_id = ${capture.captureId}, captured_at = now()
      WHERE id = ${locked.id} AND status = 'created'`;
    if (updated.count !== 1) return null;
    await grantPaidAccess(tx, {
      memberId: locked.member_id,
      sku: locked.sku,
      productId: locked.product_id,
      amountCny: locked.amount_cny,
      channel: "paypal",
    });
    return locked;
  });

  if (settled) {
    void reportRevenueToXuanshu({
      orderNo: settled.id,
      revenueType: settled.sku === "pro_personal" ? "subscription" : "sale",
      currency: "USD",
      amount: settled.amount_usd,
      occurredAt: new Date(),
      meta: {
        channel: "paypal",
        sku: settled.sku,
        member_id: settled.member_id,
        product_id: settled.product_id,
        description: settled.description,
        paypal_order_id: settled.paypal_order_id,
        capture_id: capture.captureId,
      },
    });
  }
}

export async function handlePaypalWebhook(headers: Record<string, string | undefined>, event: unknown): Promise<"ignored" | "captured" | "refunded"> {
  const verified = await verifyPaypalWebhook(headers, event);
  if (!verified) throw new PaypalError(400, "invalid_webhook", "PayPal 通知签名无效");
  const body = event as {
    event_type?: string;
    resource?: {
      id?: string;
      status?: string;
      custom_id?: string;
      amount?: { currency_code?: string; value?: string };
      supplementary_data?: { related_ids?: { order_id?: string } };
      links?: Array<{ rel?: string; href?: string }>;
    };
  };
  const resource = body.resource;
  if (!resource) return "ignored";

  if (body.event_type === "PAYMENT.CAPTURE.COMPLETED" && resource.status === "COMPLETED" && resource.custom_id && resource.id && resource.amount?.value) {
    const [row] = await sql<OrderRow[]>`
      SELECT id, member_id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status
      FROM paypal_orders WHERE id = ${resource.custom_id} LIMIT 1`;
    if (!row || row.status !== "created") return "ignored";
    const orderId = resource.supplementary_data?.related_ids?.order_id ?? row.paypal_order_id;
    if (!orderId) return "ignored";
    await settleCapture(row, {
      paypalOrderId: orderId,
      captureId: resource.id,
      status: "COMPLETED",
      currency: resource.amount.currency_code ?? "",
      value: resource.amount.value,
      customId: resource.custom_id,
    });
    return "captured";
  }

  if (body.event_type === "PAYMENT.CAPTURE.REFUNDED" && resource.status === "COMPLETED") {
    const href = resource.links?.find((link) => link.rel === "up")?.href ?? "";
    const captureId = /\/captures\/([^/?#]+)/.exec(href)?.[1];
    if (!captureId) return "ignored";
    const refundedOrder: OrderRow | null = await sql.begin(async (tx) => {
      const [locked] = await tx<OrderRow[]>`
        SELECT id, member_id, sku, product_id, description, amount_usd, amount_cny, paypal_order_id, capture_id, status
        FROM paypal_orders WHERE capture_id = ${captureId} FOR UPDATE`;
      if (!locked || locked.status !== "captured") return null;
      const refundedCents = usdCents(resource.amount?.value ?? "0");
      if (resource.amount?.currency_code !== "USD" || refundedCents < usdCents(locked.amount_usd)) return null;
      const updated = await tx`
        UPDATE paypal_orders SET status = 'refunded', refunded_at = now()
        WHERE id = ${locked.id} AND status = 'captured'`;
      if (updated.count !== 1) return null;
      await revokePaidAccess(tx, {
        memberId: locked.member_id,
        sku: locked.sku,
        productId: locked.product_id,
        channel: "paypal",
      });
      return locked;
    });

    if (refundedOrder) {
      void reportRevenueToXuanshu({
        orderNo: `${refundedOrder.id}-refund`,
        revenueType: "refund",
        currency: "USD",
        amount: refundedOrder.amount_usd,
        occurredAt: new Date(),
        meta: {
          channel: "paypal",
          sku: refundedOrder.sku,
          member_id: refundedOrder.member_id,
          original_order_no: refundedOrder.id,
          capture_id: refundedOrder.capture_id,
        },
      });
      return "refunded";
    }
    return "ignored";
  }

  return "ignored";
}
