// PayPal Orders v2. The secret never leaves this module. Loopback is allowed only so tests
// can stand in for the API; every other host has to be PayPal's own.
import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import { config } from "../config.ts";
import { PaymentError } from "./errors.ts";

const LIVE = "https://api-m.paypal.com";
const SANDBOX = "https://api-m.sandbox.paypal.com";

export class PaypalError extends PaymentError {}

export interface PaypalSettings {
  enabled: boolean;
  clientId: string | null;
  webhookId: string | null;
  apiBase: string;
  mode: "sandbox" | "live";
}

export function paypalSettings(): PaypalSettings {
  const clientId = clean(process.env.PAYPAL_CLIENT_ID);
  const secret = clean(process.env.PAYPAL_CLIENT_SECRET);
  const mode = process.env.PAYPAL_MODE === "live" ? "live" : "sandbox";
  const override = clean(process.env.PAYPAL_API_BASE);
  const apiBase = (override ?? (mode === "live" ? LIVE : SANDBOX)).replace(/\/$/, "");
  assertPaypalBase(apiBase);
  return {
    enabled: Boolean(clientId && secret),
    clientId,
    webhookId: clean(process.env.PAYPAL_WEBHOOK_ID),
    apiBase,
    mode,
  };
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function assertPaypalBase(base: string): void {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new PaypalError(500, "paypal_config", "PAYPAL_API_BASE 不是合法地址");
  }
  const host = url.hostname.toLowerCase();
  const loopback = host === "127.0.0.1" || host === "localhost";
  const official = host === "api-m.paypal.com" || host === "api-m.sandbox.paypal.com";
  if (loopback && url.protocol === "http:") return;
  if (official && url.protocol === "https:") return;
  throw new PaypalError(500, "paypal_config", "PAYPAL_API_BASE 只能是 PayPal 官方地址或本机测试桩");
}

let cached: { key: string; token: string; exp: number } | null = null;
let proxy: ProxyAgent | null = null;

function dispatcher(base: string): Dispatcher | undefined {
  const host = new URL(base).hostname.toLowerCase();
  if (host === "127.0.0.1" || host === "localhost" || !config.egressProxyUrl) return undefined;
  proxy ??= new ProxyAgent(config.egressProxyUrl);
  return proxy;
}

async function paypalToken(settings: PaypalSettings): Promise<string> {
  const clientId = settings.clientId;
  const secret = clean(process.env.PAYPAL_CLIENT_SECRET);
  if (!clientId || !secret) throw new PaypalError(503, "paypal_unconfigured", "PayPal 尚未配置");
  const key = `${settings.apiBase}\n${clientId}`;
  if (cached && cached.key === key && cached.exp > Date.now() + 30_000) return cached.token;
  const res = await undiciFetch(`${settings.apiBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: "grant_type=client_credentials",
    dispatcher: dispatcher(settings.apiBase),
  });
  const text = await res.text();
  if (!res.ok) throw new PaypalError(502, "paypal_auth", `PayPal 登录失败（${res.status}）`);
  const json = JSON.parse(text) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new PaypalError(502, "paypal_auth", "PayPal 没有返回访问令牌");
  cached = { key, token: json.access_token, exp: Date.now() + (json.expires_in ?? 300) * 1000 };
  return json.access_token;
}

async function paypalJson(path: string, init: { method: string; body?: unknown }): Promise<{ status: number; json: unknown }> {
  const settings = paypalSettings();
  if (!settings.enabled) throw new PaypalError(503, "paypal_unconfigured", "PayPal 尚未配置");
  const token = await paypalToken(settings);
  const res = await undiciFetch(`${settings.apiBase}${path}`, {
    method: init.method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json",
      prefer: "return=representation",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    dispatcher: dispatcher(settings.apiBase),
  });
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, json };
}

export interface CreatedPaypalOrder {
  paypalOrderId: string;
}

export async function createPaypalOrder(input: { paymentId: string; amountUsd: number; description: string }): Promise<CreatedPaypalOrder> {
  const value = input.amountUsd.toFixed(2);
  const { status, json } = await paypalJson("/v2/checkout/orders", {
    method: "POST",
    body: {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: input.paymentId,
          custom_id: input.paymentId,
          description: input.description.slice(0, 127),
          amount: { currency_code: "USD", value },
        },
      ],
      application_context: {
        brand_name: "Quantara",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    },
  });
  const order = json as { id?: string; status?: string };
  if (status >= 300 || !order.id) throw new PaypalError(502, "paypal_create", "PayPal 没有创建订单");
  return { paypalOrderId: order.id };
}

export interface PaypalCapture {
  paypalOrderId: string;
  captureId: string;
  status: string;
  currency: string;
  value: string;
  customId: string | null;
}

function readCapture(json: unknown, fallbackOrderId: string): PaypalCapture {
  const order = json as {
    id?: string;
    purchase_units?: Array<{
      custom_id?: string;
      payments?: { captures?: Array<{ id?: string; status?: string; custom_id?: string; amount?: { currency_code?: string; value?: string } }> };
    }>;
  };
  const unit = order.purchase_units?.[0];
  const capture = unit?.payments?.captures?.find((item) => item.status === "COMPLETED") ?? unit?.payments?.captures?.[0];
  if (!order.id && !fallbackOrderId) throw new PaypalError(502, "paypal_capture", "PayPal 没有返回订单");
  if (!capture?.id || !capture.amount?.value || !capture.amount.currency_code) {
    throw new PaypalError(502, "paypal_capture", "PayPal 没有返回扣款结果");
  }
  return {
    paypalOrderId: order.id || fallbackOrderId,
    captureId: capture.id,
    status: capture.status ?? "",
    currency: capture.amount.currency_code,
    value: capture.amount.value,
    customId: capture.custom_id ?? unit?.custom_id ?? null,
  };
}

function alreadyCaptured(json: unknown): boolean {
  const body = json as { name?: string; details?: Array<{ issue?: string }> };
  return body.details?.some((item) => item.issue === "ORDER_ALREADY_CAPTURED") ?? false;
}

export async function capturePaypalOrder(paypalOrderId: string): Promise<PaypalCapture> {
  const captured = await paypalJson(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, { method: "POST", body: {} });
  if (captured.status < 300) return readCapture(captured.json, paypalOrderId);
  if (!alreadyCaptured(captured.json)) throw new PaypalError(502, "paypal_capture", "PayPal 扣款失败");
  const loaded = await paypalJson(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, { method: "GET" });
  if (loaded.status >= 300) throw new PaypalError(502, "paypal_capture", "PayPal 扣款结果无法核对");
  return readCapture(loaded.json, paypalOrderId);
}

export async function verifyPaypalWebhook(headers: Record<string, string | undefined>, event: unknown): Promise<boolean> {
  const settings = paypalSettings();
  if (!settings.webhookId) throw new PaypalError(503, "paypal_webhook", "PayPal 通知编号尚未配置");
  const { status, json } = await paypalJson("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: {
      auth_algo: headers["paypal-auth-algo"],
      cert_url: headers["paypal-cert-url"],
      transmission_id: headers["paypal-transmission-id"],
      transmission_sig: headers["paypal-transmission-sig"],
      transmission_time: headers["paypal-transmission-time"],
      webhook_id: settings.webhookId,
      webhook_event: event,
    },
  });
  const verdict = json as { verification_status?: string };
  return status < 300 && verdict.verification_status === "SUCCESS";
}
