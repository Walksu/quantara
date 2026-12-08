import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import { config } from "../config.ts";
import { PaymentError } from "./errors.ts";

let proxy: ProxyAgent | null = null;

export function payHostAllowed(base: string, officialHosts: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if ((host === "127.0.0.1" || host === "localhost") && url.protocol === "http:") return true;
  return url.protocol === "https:" && officialHosts.includes(host);
}

export function isLoopback(base: string): boolean {
  const host = new URL(base).hostname.toLowerCase();
  return host === "127.0.0.1" || host === "localhost";
}

function dispatcher(base: string): Dispatcher | undefined {
  if (isLoopback(base) || !config.egressProxyUrl) return undefined;
  proxy ??= new ProxyAgent(config.egressProxyUrl);
  return proxy;
}

const PAY_TIMEOUT_MS = 20_000;

export async function payRequest(base: string, path: string, init: {
  method: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ status: number; text: string; headers: { get(name: string): string | null } }> {
  try {
    const res = await undiciFetch(`${base}${path}`, {
      method: init.method,
      headers: init.headers,
      body: init.body,
      dispatcher: dispatcher(base),
      signal: AbortSignal.timeout(PAY_TIMEOUT_MS),
    });
    return { status: res.status, text: await res.text(), headers: res.headers };
  } catch (error) {
    if (error instanceof PaymentError) throw error;
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new PaymentError(
      timedOut ? 504 : 502,
      timedOut ? "pay_timeout" : "pay_request",
      timedOut ? "支付通道没有在时限内响应" : "支付通道请求失败",
    );
  }
}

export function requirePayBase(base: string, officialHosts: readonly string[], label: string): void {
  if (!payHostAllowed(base, officialHosts)) {
    throw new PaymentError(500, "pay_config", `${label} 的接口地址只能是官方域名或本机测试桩`);
  }
}
