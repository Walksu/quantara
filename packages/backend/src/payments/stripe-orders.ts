// One Stripe PaymentIntent, one grant. Server computes USD price from SKU, verifies
// succeeded amount in cents, grants once idempotently, and revokes on full refund.
import { randomBytes } from "node:crypto";
import {
  PRO_PERSONAL_PRICE_CNY,
  PRO_PERSONAL_PRICE_USD,
  PRO_PERSONAL_VALID_DAYS,
  usdShelfPrice,
  type ConfirmStripeOrderResponse,
  type CreateStripeOrderResponse,
  type PaypalSku,
  type StripePublicConfig,
} from "@aihot/contracts/pricing";
import { sql } from "../db.ts";
import { reportRevenueToXuanshu } from "../revenue/xuanshu.ts";
import { grantPaidAccess, revokePaidAccess } from "./fulfill.ts";
import {
  createStripePaymentIntent,
  parsePaymentIntentSnapshot,
  retrieveStripePaymentIntent,
  StripeError,
  stripeSettings,
  verifyStripeWebhook,
  type StripeIntentSnapshot,
} from "./stripe.ts";

export { StripeError };

interface StripeOrderRow {
  id: string;
  member_id: string;
  sku: PaypalSku;
  product_id: string | null;
  description: string;
  amount_usd: number;
  amount_cents: number;
  amount_cny: number;
  payment_intent_id: string | null;
  charge_id: string | null;
  payment_method_type: string | null;
  status: "created" | "paid" | "refunded" | "failed";
}

export function stripePublicConfig(): StripePublicConfig {
  const settings = stripeSettings();
  return {
    enabled: settings.enabled,
    publishableKey: settings.enabled ? settings.publishableKey : null,
    currency: "USD",
    proPersonal: {
      priceCny: PRO_PERSONAL_PRICE_CNY,
      priceUsd: PRO_PERSONAL_PRICE_USD,
      validDays: PRO_PERSONAL_VALID_DAYS,
    },
  };
}

function cleanTitle(value: string): string {
  return value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

export async function createStripeCheckout(input: {
  memberId: string;
  sku: PaypalSku;
  productId?: string;
}): Promise<CreateStripeOrderResponse> {
  if (!stripeSettings().enabled) {
    throw new StripeError(503, "stripe_unconfigured", "Stripe / Link 支付尚未配置");
  }
  if (input.sku !== "pro_personal" && input.sku !== "product") {
    throw new StripeError(400, "invalid_sku", "这个商品不能用 Stripe / Link 购买");
  }

  let amountUsd = PRO_PERSONAL_PRICE_USD;
  let amountCny = PRO_PERSONAL_PRICE_CNY;
  let description = "Quantara PRO Personal, 1 year";
  let productId: string | null = null;

  if (input.sku === "product") {
    if (!input.productId) throw new StripeError(400, "invalid_product", "缺少报告");
    const [product] = await sql<{ id: string; title: string; price_cny: number; status: string }[]>`
      SELECT id, title, price_cny, status FROM digital_products WHERE id = ${input.productId} LIMIT 1`;
    if (!product || product.status !== "published") {
      throw new StripeError(404, "product_not_found", "报告不存在或未上架");
    }
    amountCny = Number(product.price_cny);
    amountUsd = usdShelfPrice(amountCny);
    if (amountUsd <= 0) throw new StripeError(400, "invalid_price", "这份报告没有可支付的价格");
    productId = product.id;
    description = cleanTitle(product.title) || "Quantara report";
  }

  const amountCents = Math.round(amountUsd * 100);
  const [member] = await sql<{ email: string | null }[]>`
    SELECT email FROM members WHERE id = ${input.memberId} LIMIT 1`;

  const id = `st_${randomBytes(8).toString("hex")}`;
  await sql`
    INSERT INTO stripe_orders (id, member_id, sku, product_id, description, amount_usd, amount_cents, amount_cny)
    VALUES (${id}, ${input.memberId}, ${input.sku}, ${productId}, ${description}, ${amountUsd}, ${amountCents}, ${amountCny})`;

  try {
    const intent = await createStripePaymentIntent({
      paymentId: id,
      memberId: input.memberId,
      sku: input.sku,
      productId,
      amountCents,
      description,
      receiptEmail: member?.email ?? null,
    });
    await sql`UPDATE stripe_orders SET payment_intent_id = ${intent.paymentIntentId} WHERE id = ${id}`;
    return {
      id,
      paymentIntentId: intent.paymentIntentId,
      clientSecret: intent.clientSecret,
      amountUsd,
      amountCents,
      currency: "USD",
      email: member?.email ?? null,
    };
  } catch (error) {
    await sql`UPDATE stripe_orders SET status = 'failed' WHERE id = ${id} AND status = 'created'`;
    throw error;
  }
}

async function settleStripePayment(row: StripeOrderRow, intent: StripeIntentSnapshot): Promise<StripeOrderRow | null> {
  if (intent.paymentId && intent.paymentId !== row.id) {
    throw new StripeError(409, "order_mismatch", "Stripe 支付单和站内订单对不上");
  }
  if (intent.paymentIntentId !== row.payment_intent_id) {
    throw new StripeError(409, "order_mismatch", "Stripe 支付单号不一致");
  }
  if (intent.status !== "succeeded") {
    throw new StripeError(409, "payment_pending", "Stripe 尚未完成扣款");
  }
  if (intent.currency !== "usd" || intent.amountReceivedCents !== row.amount_cents) {
    throw new StripeError(409, "amount_mismatch", "扣款金额和标价不一致");
  }

  const settled = await sql.begin(async (tx) => {
    const [locked] = await tx<StripeOrderRow[]>`
      SELECT id, member_id, sku, product_id, description, amount_usd, amount_cents, amount_cny,
             payment_intent_id, charge_id, payment_method_type, status
      FROM stripe_orders WHERE id = ${row.id} FOR UPDATE`;
    if (!locked) throw new StripeError(404, "order_not_found", "订单不存在");
    if (locked.status === "paid" || locked.status === "refunded") return null;
    if (locked.status !== "created") throw new StripeError(409, "order_not_payable", "这笔订单不能支付");

    const updated = await tx`
      UPDATE stripe_orders
      SET status = 'paid',
          charge_id = COALESCE(${intent.chargeId}, charge_id),
          payment_method_type = COALESCE(${intent.paymentMethodType}, payment_method_type),
          paid_at = now()
      WHERE id = ${locked.id} AND status = 'created'`;
    if (updated.count !== 1) return null;

    await grantPaidAccess(tx, {
      memberId: locked.member_id,
      sku: locked.sku,
      productId: locked.product_id,
      amountCny: locked.amount_cny,
      channel: "stripe",
    });
    return {
      ...locked,
      charge_id: intent.chargeId ?? locked.charge_id,
      payment_method_type: intent.paymentMethodType ?? locked.payment_method_type,
      status: "paid" as const,
    };
  });

  if (settled) {
    void reportRevenueToXuanshu({
      orderNo: settled.id,
      revenueType: settled.sku === "pro_personal" ? "subscription" : "sale",
      currency: "USD",
      amount: Number(settled.amount_usd),
      occurredAt: new Date(),
      meta: {
        channel: "stripe",
        payment_method_type: settled.payment_method_type,
        sku: settled.sku,
        member_id: settled.member_id,
        product_id: settled.product_id,
        description: settled.description,
        payment_intent_id: settled.payment_intent_id,
        charge_id: settled.charge_id,
      },
    });
  }

  return settled;
}

export async function confirmStripeCheckout(input: {
  memberId: string;
  paymentId: string;
  paymentIntentId?: string;
}): Promise<ConfirmStripeOrderResponse> {
  const [row] = await sql<StripeOrderRow[]>`
    SELECT id, member_id, sku, product_id, description, amount_usd, amount_cents, amount_cny,
           payment_intent_id, charge_id, payment_method_type, status
    FROM stripe_orders WHERE id = ${input.paymentId} LIMIT 1`;

  if (!row || row.member_id !== input.memberId) {
    throw new StripeError(404, "order_not_found", "订单不存在");
  }
  if (row.status === "paid" || row.status === "refunded") {
    return { id: row.id, status: row.status, sku: row.sku, paymentMethodType: row.payment_method_type };
  }
  if (row.status !== "created" || !row.payment_intent_id) {
    throw new StripeError(409, "order_not_payable", "这笔订单不能支付");
  }
  if (input.paymentIntentId && input.paymentIntentId !== row.payment_intent_id) {
    throw new StripeError(409, "order_mismatch", "Stripe 支付单号不一致");
  }

  const intent = await retrieveStripePaymentIntent(row.payment_intent_id);
  if (intent.status !== "succeeded") {
    return { id: row.id, status: row.status, sku: row.sku, paymentMethodType: intent.paymentMethodType };
  }

  const settled = await settleStripePayment(row, intent);
  return {
    id: row.id,
    status: "paid",
    sku: row.sku,
    paymentMethodType: settled?.payment_method_type ?? intent.paymentMethodType,
  };
}

export async function syncStripeOrderByAdmin(paymentId: string): Promise<ConfirmStripeOrderResponse> {
  const [row] = await sql<{ id: string; member_id: string }[]>`
    SELECT id, member_id FROM stripe_orders WHERE id = ${paymentId} LIMIT 1`;
  if (!row) throw new StripeError(404, "order_not_found", "订单不存在");
  return confirmStripeCheckout({ memberId: row.member_id, paymentId: row.id });
}

export async function handleStripeWebhook(
  rawBody: string,
  signatureHeader: string | undefined,
): Promise<"ignored" | "paid" | "refunded"> {
  if (!verifyStripeWebhook(rawBody, signatureHeader)) {
    throw new StripeError(400, "invalid_webhook", "Stripe Webhook 签名无效");
  }

  const event = JSON.parse(rawBody) as {
    type?: string;
    data?: {
      object?: Record<string, unknown>;
    };
  };

  const obj = event.data?.object;
  if (!obj) return "ignored";

  if (event.type === "payment_intent.succeeded") {
    const snapshot = parsePaymentIntentSnapshot(obj);
    const [row] = await sql<StripeOrderRow[]>`
      SELECT id, member_id, sku, product_id, description, amount_usd, amount_cents, amount_cny,
             payment_intent_id, charge_id, payment_method_type, status
      FROM stripe_orders
      WHERE payment_intent_id = ${snapshot.paymentIntentId}
         OR (${snapshot.paymentId}::text IS NOT NULL AND id = ${snapshot.paymentId})
      LIMIT 1`;
    if (!row || row.status !== "created") return "ignored";
    // Re-fetch with latest_charge expanded when charge_id isn't embedded in event payload
    const verified = snapshot.chargeId ? snapshot : await retrieveStripePaymentIntent(snapshot.paymentIntentId);
    await settleStripePayment(row, verified);
    return "paid";
  }

  if (event.type === "charge.refunded") {
    const chargeId = typeof obj.id === "string" ? obj.id : null;
    const paymentIntentId = typeof obj.payment_intent === "string" ? obj.payment_intent : null;
    const currency = typeof obj.currency === "string" ? obj.currency.toLowerCase() : "";
    const amountRefunded = Number(obj.amount_refunded ?? 0);
    if (!chargeId && !paymentIntentId) return "ignored";

    const refundedOrder = await sql.begin(async (tx) => {
      const [locked] = await tx<StripeOrderRow[]>`
        SELECT id, member_id, sku, product_id, description, amount_usd, amount_cents, amount_cny,
               payment_intent_id, charge_id, payment_method_type, status
        FROM stripe_orders
        WHERE (${chargeId}::text IS NOT NULL AND charge_id = ${chargeId})
           OR (${paymentIntentId}::text IS NOT NULL AND payment_intent_id = ${paymentIntentId})
        FOR UPDATE`;
      if (!locked || locked.status !== "paid") return null;
      if (currency !== "usd" || amountRefunded < locked.amount_cents) return null;

      const updated = await tx`
        UPDATE stripe_orders SET status = 'refunded', refunded_at = now()
        WHERE id = ${locked.id} AND status = 'paid'`;
      if (updated.count !== 1) return null;

      await revokePaidAccess(tx, {
        memberId: locked.member_id,
        sku: locked.sku,
        productId: locked.product_id,
        channel: "stripe",
      });
      return locked;
    });

    if (refundedOrder) {
      void reportRevenueToXuanshu({
        orderNo: `${refundedOrder.id}-refund`,
        revenueType: "refund",
        currency: "USD",
        amount: Number(refundedOrder.amount_usd),
        occurredAt: new Date(),
        meta: {
          channel: "stripe",
          payment_method_type: refundedOrder.payment_method_type,
          sku: refundedOrder.sku,
          member_id: refundedOrder.member_id,
          original_order_no: refundedOrder.id,
          payment_intent_id: refundedOrder.payment_intent_id,
          charge_id: refundedOrder.charge_id,
        },
      });
      return "refunded";
    }
    return "ignored";
  }

  return "ignored";
}
