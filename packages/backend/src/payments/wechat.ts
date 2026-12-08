// WeChat Pay API v3, Native QR only. The merchant private key signs our requests.
// Incoming notifications are verified with the WeChat Pay public key, then decrypted with the API v3 key.
import { createDecipheriv, createSign, createVerify, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isLoopback, payRequest, requirePayBase } from "./http.ts";
import { PaymentError } from "./errors.ts";

const OFFICIAL = ["api.mch.weixin.qq.com"];

export interface WechatSettings {
  enabled: boolean;
  appId: string | null;
  mchId: string | null;
  serial: string | null;
  apiV3Key: string | null;
  privateKey: string | null;
  publicKey: string | null;
  publicKeyId: string | null;
  notifyUrl: string | null;
  apiBase: string;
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
      throw new PaymentError(500, "wechat_config", "微信支付私钥或公钥文件读不到");
    }
  }
  const text = clean(inline);
  return text ? text.replace(/\\n/g, "\n") : null;
}

export function wechatSettings(): WechatSettings {
  const apiBase = (clean(process.env.WECHAT_PAY_API_BASE) ?? "https://api.mch.weixin.qq.com").replace(/\/$/, "");
  requirePayBase(apiBase, OFFICIAL, "微信支付");
  const appId = clean(process.env.WECHAT_PAY_APP_ID);
  const mchId = clean(process.env.WECHAT_PAY_MCH_ID);
  const serial = clean(process.env.WECHAT_PAY_SERIAL);
  const apiV3Key = clean(process.env.WECHAT_PAY_API_V3_KEY);
  const privateKey = loadPem(process.env.WECHAT_PAY_PRIVATE_KEY_PATH, process.env.WECHAT_PAY_PRIVATE_KEY);
  const publicKey = loadPem(process.env.WECHAT_PAY_PUBLIC_KEY_PATH, process.env.WECHAT_PAY_PUBLIC_KEY);
  const publicKeyId = clean(process.env.WECHAT_PAY_PUBLIC_KEY_ID);
  const notifyUrl = clean(process.env.WECHAT_PAY_NOTIFY_URL);
  const enabled = Boolean(appId && mchId && serial && apiV3Key && privateKey && publicKey && publicKeyId);
  return { enabled, appId, mchId, serial, apiV3Key, privateKey, publicKey, publicKeyId, notifyUrl, apiBase };
}

function sign(privateKey: string, message: string): string {
  return createSign("RSA-SHA256").update(message).sign(privateKey, "base64");
}

function authorization(settings: WechatSettings, method: string, path: string, body: string): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomBytes(16).toString("hex");
  const message = `${method}\n${path}\n${timestamp}\n${nonce}\n${body}\n`;
  const signature = sign(settings.privateKey!, message);
  return `WECHATPAY2-SHA256-RSA2048 mchid="${settings.mchId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${settings.serial}"`;
}

function header(headers: { get(name: string): string | null }, name: string): string {
  return headers.get(name) ?? headers.get(name.toLowerCase()) ?? "";
}

function verifyMessage(publicKey: string, message: string, signature: string): boolean {
  if (!signature) return false;
  try {
    return createVerify("RSA-SHA256").update(message).verify(publicKey, signature, "base64");
  } catch {
    return false;
  }
}

async function wechatJson(settings: WechatSettings, method: string, path: string, body?: unknown): Promise<unknown> {
  const payload = body === undefined ? "" : JSON.stringify(body);
  const res = await payRequest(settings.apiBase, path, {
    method,
    headers: {
      authorization: authorization(settings, method, path, payload),
      accept: "application/json",
      "content-type": "application/json",
      "user-agent": "Quantara",
    },
    body: payload || undefined,
  });
  if (!isLoopback(settings.apiBase)) {
    const message = `${header(res.headers, "wechatpay-timestamp")}\n${header(res.headers, "wechatpay-nonce")}\n${res.text}\n`;
    const serial = header(res.headers, "wechatpay-serial");
    if (serial !== settings.publicKeyId || !verifyMessage(settings.publicKey!, message, header(res.headers, "wechatpay-signature"))) {
      throw new PaymentError(502, "wechat_signature", "微信支付应答签名无效");
    }
  }
  if (res.status >= 300) throw new PaymentError(502, "wechat_request", "微信支付请求失败");
  return res.text ? JSON.parse(res.text) : {};
}

export async function createWechatNative(input: { outTradeNo: string; description: string; amountFen: number }): Promise<string> {
  const settings = wechatSettings();
  if (!settings.enabled) throw new PaymentError(503, "wechat_unconfigured", "微信支付尚未配置");
  if (!isLoopback(settings.apiBase) && !settings.notifyUrl) {
    throw new PaymentError(500, "wechat_config", "请配置微信支付通知地址");
  }
  const expire = new Date(Date.now() + 15 * 60 * 1000);
  const body: Record<string, unknown> = {
    appid: settings.appId,
    mchid: settings.mchId,
    description: input.description.slice(0, 127),
    out_trade_no: input.outTradeNo,
    time_expire: expire.toISOString().replace(/\.\d{3}Z$/, "+00:00"),
    amount: { total: input.amountFen, currency: "CNY" },
  };
  if (settings.notifyUrl) body.notify_url = settings.notifyUrl;
  const json = await wechatJson(settings, "POST", "/v3/pay/transactions/native", body) as { code_url?: string };
  if (!json.code_url) throw new PaymentError(502, "wechat_create", "微信支付没有返回二维码");
  return json.code_url;
}

export interface WechatTrade {
  tradeState: string;
  transactionId: string | null;
  amountFen: number | null;
  currency: string | null;
}

export async function queryWechatTrade(outTradeNo: string): Promise<WechatTrade> {
  const settings = wechatSettings();
  if (!settings.enabled) throw new PaymentError(503, "wechat_unconfigured", "微信支付尚未配置");
  const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(settings.mchId!)}`;
  const json = await wechatJson(settings, "GET", path) as {
    trade_state?: string;
    transaction_id?: string;
    amount?: { total?: number; currency?: string };
  };
  return {
    tradeState: json.trade_state ?? "",
    transactionId: json.transaction_id ?? null,
    amountFen: json.amount?.total ?? null,
    currency: json.amount?.currency ?? null,
  };
}

export function decryptWechatResource(apiV3Key: string, resource: { ciphertext: string; nonce: string; associated_data?: string }): unknown {
  const key = Buffer.from(apiV3Key, "utf8");
  if (key.length !== 32) throw new PaymentError(500, "wechat_config", "微信支付 APIv3 密钥必须是 32 位");
  const buf = Buffer.from(resource.ciphertext, "base64");
  if (buf.length <= 16) throw new PaymentError(400, "wechat_notify", "微信支付通知内容无效");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(resource.nonce, "utf8"));
  if (resource.associated_data) decipher.setAAD(Buffer.from(resource.associated_data, "utf8"));
  decipher.setAuthTag(buf.subarray(buf.length - 16));
  const plain = Buffer.concat([decipher.update(buf.subarray(0, buf.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

export function readWechatNotification(headers: Record<string, string | undefined>, rawBody: string): { eventType: string; resource: Record<string, unknown> } {
  const settings = wechatSettings();
  if (!settings.publicKey || !settings.publicKeyId || !settings.apiV3Key) {
    throw new PaymentError(503, "wechat_unconfigured", "微信支付尚未配置");
  }
  const timestamp = headers["wechatpay-timestamp"] ?? "";
  const nonce = headers["wechatpay-nonce"] ?? "";
  const signature = headers["wechatpay-signature"] ?? "";
  const serial = headers["wechatpay-serial"] ?? "";
  const message = `${timestamp}\n${nonce}\n${rawBody}\n`;
  if (serial !== settings.publicKeyId || !verifyMessage(settings.publicKey, message, signature)) {
    throw new PaymentError(401, "wechat_signature", "微信支付通知签名无效");
  }
  const body = JSON.parse(rawBody) as {
    event_type?: string;
    resource?: { ciphertext: string; nonce: string; associated_data?: string };
  };
  if (!body.event_type || !body.resource?.ciphertext) throw new PaymentError(400, "wechat_notify", "微信支付通知不完整");
  const resource = decryptWechatResource(settings.apiV3Key, body.resource) as Record<string, unknown>;
  return { eventType: body.event_type, resource };
}
