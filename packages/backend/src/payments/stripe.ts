// Stripe PaymentIntents v1 client (supports Link, Card, Apple/Google Pay via Elements).
// The secret key never leaves this module. Loopback is allowed only so unit tests can stand in.
import { createHmac, timingSafeEqual } from "node:crypto";
import { PaymentError } from "./errors.ts";
import { payRequest, requirePayBase } from "./http.ts";

const OFFICIAL_HOSTS = ["api.stripe.com"] as const;
const WEBHOOK_TOLERANCE_SECONDS = 300;

export class StripeError extends PaymentError {}

export interface StripeSettings {
  enabled: boolean;
  publishableKey: string | null;
  webhookSecret: string | null;
  apiBase: string;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function stripeSettings(): StripeSettings {
  const publishableKey = clean(process.env.STRIPE_PUBLISHABLE_KEY);
  const secretKey = clean(process.env.STRIPE_SECRET_KEY);
  const webhookSecret = clean(process.env.STRIPE_WEBHOOK_SECRET);
  const apiBase = (clean(process.env.STRIPE_API_BASE) ?? "https://api.stripe.com").replace(/\/$/, "");
  requirePayBase(apiBase, OFFICIAL_HOSTS, "Stripe");
  return {
    enabled: Boolean(publishableKey && secretKey),
    publishableKey,
    webhookSecret,
    apiBase,
  };
}

function secretKeyOrThrow(): { settings: StripeSettings; secretKey: string } {
  const settings = stripeSettings();
  const secretKey = clean(process.env.STRIPE_SECRET_KEY);
  if (!settings.enabled || !secretKey) {
    throw new StripeError(503, "stripe_unconfigured", "Stripe / Link 支付尚未配置");
  }
  return { settings, secretKey };
}

async function stripeForm(
  path: string,
  init: { method: "GET" | "POST"; form?: URLSearchParams; idempotencyKey?: string },
): Promise<{ status: number; json: unknown }> {
  const { settings, secretKey } = secretKeyOrThrow();
  const headers: Record<string, string> = {
    authorization: `Bearer ${secretKey}`,
    accept: "application/json",
  };
  if (init.form) headers["content-type"] = "application/x-www-form-urlencoded";
  if (init.idempotencyKey) headers["idempotency-key"] = init.idempotencyKey;

  const res = await payRequest(settings.apiBase, path, {
    method: init.method,
    headers,
    body: init.form ? init.form.toString() : undefined,
  });

  let json: unknown = null;
  if (res.text) {
    try {
      json = JSON.parse(res.text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, json };
}

export interface CreatedPaymentIntent {
  paymentIntentId: string;
  clientSecret: string;
}

export async function createStripePaymentIntent(input: {
  paymentId: string;
  memberId: string;
  sku: string;
  productId: string | null;
  amountCents: number;
  description: string;
  receiptEmail?: string | null;
}): Promise<CreatedPaymentIntent> {
  const form = new URLSearchParams();
  form.set("amount", String(input.amountCents));
  form.set("currency", "usd");
  form.set("description", input.description.slice(0, 200));
  form.set("automatic_payment_methods[enabled]", "true");
  form.set("metadata[payment_id]", input.paymentId);
  form.set("metadata[member_id]", input.memberId);
  form.set("metadata[sku]", input.sku);
  if (input.productId) form.set("metadata[product_id]", input.productId);
  if (input.receiptEmail) form.set("receipt_email", input.receiptEmail);

  const { status, json } = await stripeForm("/v1/payment_intents", {
    method: "POST",
    form,
    idempotencyKey: `pi_create_${input.paymentId}`,
  });

  const body = json as { id?: string; client_secret?: string; error?: { message?: string } } | null;
  if (status >= 300 || !body?.id || !body?.client_secret) {
    throw new StripeError(502, "stripe_create", body?.error?.message || "Stripe 没有创建支付单");
  }
  return { paymentIntentId: body.id, clientSecret: body.client_secret };
}

export interface StripeIntentSnapshot {
  paymentIntentId: string;
  status: string;
  currency: string;
  amountCents: number;
  amountReceivedCents: number;
  paymentId: string | null;
  chargeId: string | null;
  paymentMethodType: string | null;
}

export function parsePaymentIntentSnapshot(raw: unknown): StripeIntentSnapshot {
  const intent = raw as {
    id?: string;
    status?: string;
    currency?: string;
    amount?: number;
    amount_received?: number;
    metadata?: Record<string, string>;
    payment_method_types?: string[];
    latest_charge?: string | {
      id?: string;
      payment_method_details?: { type?: string };
    } | null;
  } | null;

  if (!intent?.id) {
    throw new StripeError(502, "stripe_retrieve", "Stripe 没有返回支付单详情");
  }

  const latestCharge = intent.latest_charge;
  const chargeObj = latestCharge && typeof latestCharge === "object" ? latestCharge : null;
  const chargeId = typeof latestCharge === "string" ? latestCharge : (chargeObj?.id ?? null);
  const paymentMethodType = chargeObj?.payment_method_details?.type ?? intent.payment_method_types?.[0] ?? null;

  return {
    paymentIntentId: intent.id,
    status: intent.status ?? "",
    currency: (intent.currency ?? "").toLowerCase(),
    amountCents: Number(intent.amount ?? 0),
    amountReceivedCents: Number(intent.amount_received ?? intent.amount ?? 0),
    paymentId: intent.metadata?.payment_id ?? null,
    chargeId,
    paymentMethodType,
  };
}

export async function retrieveStripePaymentIntent(paymentIntentId: string): Promise<StripeIntentSnapshot> {
  const { status, json } = await stripeForm(
    `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}?expand[]=latest_charge`,
    { method: "GET" },
  );
  if (status >= 300 || !json) {
    const err = (json as { error?: { message?: string } } | null)?.error?.message;
    throw new StripeError(502, "stripe_retrieve", err || "Stripe 支付状态无法核对");
  }
  return parsePaymentIntentSnapshot(json);
}

/** Verifies Stripe-Signature (`t=...,v1=...`) against the exact raw UTF-8 request body. */
export function verifyStripeWebhook(rawBody: string, signatureHeader: string | undefined, nowMs = Date.now()): boolean {
  const settings = stripeSettings();
  if (!settings.webhookSecret) {
    throw new StripeError(503, "stripe_webhook", "Stripe Webhook 密钥尚未配置");
  }
  if (!signatureHeader) return false;

  let timestamp: number | null = null;
  const v1Sigs: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === "t") {
      const parsed = Number.parseInt(v, 10);
      if (Number.isFinite(parsed)) timestamp = parsed;
    } else if (k === "v1" && /^[0-9a-f]+$/i.test(v)) {
      v1Sigs.push(v.toLowerCase());
    }
  }

  if (timestamp === null || v1Sigs.length === 0) return false;
  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - timestamp) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const expectedBuf = Buffer.from(
    createHmac("sha256", settings.webhookSecret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex"),
    "hex",
  );

  for (const sig of v1Sigs) {
    const actualBuf = Buffer.from(sig, "hex");
    if (actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}
