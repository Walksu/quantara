// Alipay OpenAPI. Desktop uses a face-to-face QR. A phone browser gets a signed
// cashier URL (wap.pay) and leaves this site to pay. Requests are signed with the
// app private key. Notifications and official responses are checked with Alipay's public key.
import { createSign, createVerify } from "node:crypto";
import { readFileSync } from "node:fs";
import { isLoopback, payRequest, requirePayBase } from "./http.ts";
import { PaymentError } from "./errors.ts";

const OFFICIAL = ["openapi.alipay.com", "openapi-sandbox.dl.alipay.com"];

export interface AlipaySettings {
  enabled: boolean;
  appId: string | null;
  privateKey: string | null;
  publicKey: string | null;
  notifyUrl: string | null;
  gateway: string;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function loadPem(pathValue: string | undefined, inline: string | undefined): string | null {
  const path = clean(pathValue);
  if (path) {
    try {
      return readFileSync(path, "utf8");
    } catch {
      throw new PaymentError(500, "alipay_config", "支付宝密钥文件读不到");
    }
  }
  const text = clean(inline);
  return text ? text.replace(/\\n/g, "\n") : null;
}

export function alipaySettings(): AlipaySettings {
  const gateway = (clean(process.env.ALIPAY_GATEWAY) ?? "https://openapi.alipay.com/gateway.do").replace(/\/$/, "");
  const origin = new URL(gateway).origin;
  requirePayBase(origin, OFFICIAL, "支付宝");
  const appId = clean(process.env.ALIPAY_APP_ID);
  const privateKey = loadPem(process.env.ALIPAY_PRIVATE_KEY_PATH, process.env.ALIPAY_PRIVATE_KEY);
  const publicKey = loadPem(process.env.ALIPAY_PUBLIC_KEY_PATH, process.env.ALIPAY_PUBLIC_KEY);
  const notifyUrl = clean(process.env.ALIPAY_NOTIFY_URL);
  return {
    enabled: Boolean(appId && privateKey && publicKey),
    appId,
    privateKey,
    publicKey,
    notifyUrl,
    gateway,
  };
}

export function alipaySignContent(params: Record<string, string>, includeSignType = false): string {
  return Object.keys(params)
    .filter((key) => key !== "sign" && (includeSignType || key !== "sign_type") && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
}

function sign(privateKey: string, content: string): string {
  return createSign("RSA-SHA256").update(content, "utf8").sign(privateKey, "base64");
}

export function verifyAlipay(publicKey: string, params: Record<string, string>): boolean {
  const signature = params.sign;
  if (!signature) return false;
  try {
    return createVerify("RSA-SHA256").update(alipaySignContent(params), "utf8").verify(publicKey, signature, "base64");
  } catch {
    return false;
  }
}

function timestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}:${pick("second")}`;
}

function signedContent(raw: string, key: string): string | null {
  const marker = `"${key}":`;
  const start = raw.indexOf(marker);
  if (start < 0) return null;
  const brace = raw.indexOf("{", start + marker.length);
  if (brace < 0) return null;
  let depth = 0;
  for (let i = brace; i < raw.length; i++) {
    if (raw[i] === "{") depth += 1;
    else if (raw[i] === "}") {
      depth -= 1;
      if (depth === 0) return raw.slice(brace, i + 1);
    }
  }
  return null;
}

async function alipayCall(method: string, biz: Record<string, unknown>): Promise<Record<string, unknown>> {
  const settings = alipaySettings();
  if (!settings.enabled) throw new PaymentError(503, "alipay_unconfigured", "支付宝尚未配置");
  if (!isLoopback(new URL(settings.gateway).origin) && !settings.notifyUrl && method === "alipay.trade.precreate") {
    throw new PaymentError(500, "alipay_config", "请配置支付宝通知地址");
  }
  const params: Record<string, string> = {
    app_id: settings.appId!,
    method,
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: timestamp(),
    version: "1.0",
    biz_content: JSON.stringify(biz),
  };
  if (settings.notifyUrl) params.notify_url = settings.notifyUrl;
  params.sign = sign(settings.privateKey!, alipaySignContent(params, true));
  const origin = new URL(settings.gateway).origin;
  const path = `${new URL(settings.gateway).pathname}${new URL(settings.gateway).search}`;
  const res = await payRequest(origin, path, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8", accept: "application/json" },
    body: new URLSearchParams(params).toString(),
  });
  if (res.status >= 300 || !res.text) throw new PaymentError(502, "alipay_request", "支付宝请求失败");
  const responseKey = `${method.replace(/\./g, "_")}_response`;
  if (!isLoopback(origin)) {
    const content = signedContent(res.text, responseKey);
    const parsed = JSON.parse(res.text) as { sign?: string };
    const ok = Boolean(content && parsed.sign) && createVerify("RSA-SHA256").update(content ?? "", "utf8").verify(settings.publicKey!, parsed.sign ?? "", "base64");
    if (!ok) throw new PaymentError(502, "alipay_signature", "支付宝应答签名无效");
  }
  const json = JSON.parse(res.text) as Record<string, unknown>;
  const response = json[responseKey];
  if (!response || typeof response !== "object") throw new PaymentError(502, "alipay_request", "支付宝没有返回结果");
  return response as Record<string, unknown>;
}

export function createAlipayCashierUrl(input: {
  outTradeNo: string;
  subject: string;
  amountYuan: string;
  returnUrl: string | null;
}): string {
  const settings = alipaySettings();
  if (!settings.enabled) throw new PaymentError(503, "alipay_unconfigured", "支付宝尚未配置");
  const origin = new URL(settings.gateway).origin;
  if (!isLoopback(origin) && !settings.notifyUrl) {
    throw new PaymentError(500, "alipay_config", "请配置支付宝通知地址");
  }
  const params: Record<string, string> = {
    app_id: settings.appId!,
    method: "alipay.trade.wap.pay",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: timestamp(),
    version: "1.0",
    biz_content: JSON.stringify({
      out_trade_no: input.outTradeNo,
      total_amount: input.amountYuan,
      subject: input.subject.slice(0, 256),
      product_code: "QUICK_WAP_WAY",
      timeout_express: "15m",
    }),
  };
  if (settings.notifyUrl) params.notify_url = settings.notifyUrl;
  if (input.returnUrl) params.return_url = input.returnUrl;
  params.sign = sign(settings.privateKey!, alipaySignContent(params, true));
  const url = new URL(settings.gateway);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

export async function createAlipayQr(input: { outTradeNo: string; subject: string; amountYuan: string }): Promise<string> {
  const response = await alipayCall("alipay.trade.precreate", {
    out_trade_no: input.outTradeNo,
    total_amount: input.amountYuan,
    subject: input.subject.slice(0, 256),
    timeout_express: "15m",
    product_code: "FACE_TO_FACE_PAYMENT",
  });
  if (response.code !== "10000" || typeof response.qr_code !== "string") {
    throw new PaymentError(502, "alipay_create", "支付宝没有返回二维码");
  }
  return response.qr_code;
}

export interface AlipayTrade {
  status: string;
  tradeNo: string | null;
  totalAmount: string | null;
}

export async function queryAlipayTrade(outTradeNo: string): Promise<AlipayTrade> {
  const response = await alipayCall("alipay.trade.query", { out_trade_no: outTradeNo });
  if (response.code !== "10000") {
    return { status: "WAIT", tradeNo: null, totalAmount: null };
  }
  return {
    status: String(response.trade_status ?? ""),
    tradeNo: typeof response.trade_no === "string" ? response.trade_no : null,
    totalAmount: typeof response.total_amount === "string" ? response.total_amount : null,
  };
}

export function readAlipayNotification(params: Record<string, string>): Record<string, string> {
  const settings = alipaySettings();
  if (!settings.publicKey) throw new PaymentError(503, "alipay_unconfigured", "支付宝尚未配置");
  if (!verifyAlipay(settings.publicKey, params)) throw new PaymentError(401, "alipay_signature", "支付宝通知签名无效");
  if (settings.appId && params.app_id && params.app_id !== settings.appId) {
    throw new PaymentError(401, "alipay_app", "支付宝通知的应用编号不一致");
  }
  return params;
}
