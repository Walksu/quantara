import { useEffect, useState } from "react";
import type { CnOrderResponse, CnPayProvider, CnPayPublicConfig, PaypalSku } from "@aihot/contracts/pricing";
import { useLocale } from "../../i18n/use-locale";
import { useMember } from "../../lib/member";
import { IconAlipay, IconWechatPay } from "../../components/icons";

const PENDING_KEY = "quantara.cn-pay";
const QR_TTL_MS = 15 * 60 * 1000;

interface PendingPayment {
  id: string;
  sku: PaypalSku;
  productId?: string;
}

async function readProblem(res: Response): Promise<string> {
  const data = (await res.json().catch(() => null)) as { detail?: string } | null;
  return data?.detail || "";
}

function readPending(sku: PaypalSku, productId?: string): string | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as PendingPayment;
    if (pending.sku !== sku || pending.productId !== productId || !pending.id) return null;
    return pending.id;
  } catch {
    sessionStorage.removeItem(PENDING_KEY);
    return null;
  }
}

export function CnPayCheckout({
  sku,
  productId,
  amountCny,
}: {
  sku: PaypalSku;
  productId?: string;
  amountCny: number;
}) {
  const locale = useLocale();
  const { member, loading, openModal } = useMember();
  const en = locale === "en";
  const [config, setConfig] = useState<CnPayPublicConfig | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [provider, setProvider] = useState<CnPayProvider | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/site/pay/config", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CnPayPublicConfig | null) => {
        if (!controller.signal.aborted) setConfig(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfig(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!member) return;
    const pending = readPending(sku, productId);
    if (pending) setOrderId(pending);
  }, [member, productId, sku]);

  useEffect(() => {
    if (!member || !orderId) return;
    let stopped = false;
    let timer = 0;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      if (Date.now() - started > QR_TTL_MS) {
        sessionStorage.removeItem(PENDING_KEY);
        setOrderId(null);
        setQr(null);
        setMessage(en ? "The code expired. Start the payment again." : "二维码已过期，请重新发起付款。");
        return;
      }
      try {
        const res = await fetch(`/api/site/pay/orders/${encodeURIComponent(orderId)}/sync`, { method: "POST" });
        if (stopped) return;
        if (!res.ok) {
          if (res.status === 401 || res.status === 409) {
            sessionStorage.removeItem(PENDING_KEY);
            setOrderId(null);
            setMessage((await readProblem(res)) || (en ? "Payment could not be confirmed." : "付款没有确认。"));
            return;
          }
        } else {
          const data = (await res.json()) as CnOrderResponse;
          if (data.status === "paid") {
            sessionStorage.removeItem(PENDING_KEY);
            window.location.reload();
            return;
          }
          if (data.status === "closed" || data.status === "failed" || data.status === "refunded") {
            sessionStorage.removeItem(PENDING_KEY);
            setOrderId(null);
            setQr(null);
            setMessage(data.status === "closed"
              ? (en ? "This payment was closed." : "这笔付款已关闭。")
              : (en ? "This payment did not start. Try again." : "付款没有发起，请再试一次。"));
            return;
          }
        }
      } catch {
        // The next tick tries the query again. A dropped poll is not a failed payment.
      }
      if (!stopped) timer = window.setTimeout(() => void tick(), 2000);
    };
    timer = window.setTimeout(() => void tick(), 1500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [en, member, orderId]);

  if (amountCny <= 0) return null;

  const price = `¥${amountCny}`;
  if (loading || !ready) {
    return <p className="text-center text-[12.5px] text-ink-4">{en ? "Loading checkout…" : "正在连接微信支付和支付宝…"}</p>;
  }
  if (!member) {
    return (
      <button
        type="button"
        onClick={() => openModal("google")}
        className="flex items-center justify-center gap-2 w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-surface-2 transition-colors"
      >
        <div className="flex items-center -space-x-1">
          <IconAlipay className="size-4 text-[#1677ff]" />
          <IconWechatPay className="size-4 text-[#07c160]" />
        </div>
        <span>{en ? `Sign in to pay ${price} with Alipay / WeChat` : `登录后用支付宝或微信支付 ${price}`}</span>
      </button>
    );
  }
  if (!config) {
    return <p className="text-center text-[12.5px] text-ink-4">{en ? "Checkout is unavailable right now." : "支付通道暂时没有连上。"}</p>;
  }
  if (!config.wechat && !config.alipay) {
    return (
      <p className="text-center text-[12.5px] text-ink-4">
        {en ? "WeChat Pay and Alipay are not configured yet. A license key still works." : "微信支付和支付宝尚未配置。授权码兑换仍然可用。"}
      </p>
    );
  }

  async function start(next: CnPayProvider) {
    setBusy(true);
    setMessage(null);
    const mobile = window.matchMedia("(max-width: 960px)").matches;
    const inWeChat = /MicroMessenger/i.test(navigator.userAgent);
    const cashier = next === "alipay" && mobile && !inWeChat;
    try {
      const res = await fetch("/api/site/pay/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider: next,
          sku,
          productId,
          surface: cashier ? "cashier" : "qr",
          returnPath: `${window.location.pathname}${window.location.search}`,
        }),
      });
      if (!res.ok) {
        setMessage((await readProblem(res)) || (en ? "Payment could not be started." : "付款没有发起，请再试一次。"));
        return;
      }
      const data = (await res.json()) as CnOrderResponse;
      if (data.payUrl) {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ id: data.id, sku, productId } satisfies PendingPayment));
        setOrderId(data.id);
        window.location.assign(data.payUrl);
        return;
      }
      setProvider(next);
      setQr(data.qrDataUrl);
      setOrderId(data.id);
      if (next === "alipay" && inWeChat) {
        setMessage(en ? "WeChat is open, so scan this code with Alipay." : "当前在微信内，请打开支付宝扫描此二维码。");
      }
    } catch {
      setMessage(en ? "Payment could not be started." : "付款没有发起，请再试一次。");
    } finally {
      setBusy(false);
    }
  }

  const scan = provider === "wechat"
    ? (en ? "Scan with WeChat. Keep this page open until the payment is confirmed." : "请使用微信扫一扫。确认到账前请不要关闭页面。")
    : (en ? "Scan with Alipay. Keep this page open until the payment is confirmed." : "请使用支付宝扫一扫。确认到账前请不要关闭页面。");

  return (
    <div>
      <div className="grid gap-2">
        {config.alipay && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void start("alipay")}
            className="flex items-center justify-center gap-2 w-full rounded-xl border border-[#1677ff]/30 bg-[#1677ff]/5 hover:bg-[#1677ff]/10 text-ink px-4 py-2.5 text-[13.5px] font-semibold transition-colors disabled:opacity-60 shadow-2xs"
          >
            <IconAlipay className="size-4.5 text-[#1677ff]" />
            <span>{en ? `Alipay ${price}` : `支付宝支付 ${price}`}</span>
          </button>
        )}
        {config.wechat && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void start("wechat")}
            className="flex items-center justify-center gap-2 w-full rounded-xl border border-[#07c160]/30 bg-[#07c160]/5 hover:bg-[#07c160]/10 text-ink px-4 py-2.5 text-[13.5px] font-semibold transition-colors disabled:opacity-60 shadow-2xs"
          >
            <IconWechatPay className="size-4.5 text-[#07c160]" />
            <span>{en ? `WeChat Pay ${price}` : `微信支付 ${price}`}</span>
          </button>
        )}
      </div>
      {qr && (
        <div className="mt-3 text-center">
          <img
            src={qr}
            alt={provider === "wechat" ? (en ? "WeChat Pay code" : "微信支付二维码") : (en ? "Alipay code" : "支付宝二维码")}
            width={240}
            height={240}
            className="mx-auto rounded-lg border border-line bg-white"
          />
          <p className="mt-2 text-[12.5px] text-ink-3">{scan}</p>
        </div>
      )}
      {!qr && orderId && <p className="mt-2 text-center text-[12.5px] text-ink-3">{en ? "Confirming the payment…" : "正在确认付款…"}</p>}
      {message && <p className="mt-2 text-center text-[12.5px] text-ink-3">{message}</p>}
    </div>
  );
}
