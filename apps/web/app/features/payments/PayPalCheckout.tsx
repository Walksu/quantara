import { useEffect, useRef, useState } from "react";
import type { PaypalPublicConfig, PaypalSku } from "@aihot/contracts/pricing";
import { formatUsd } from "@aihot/contracts/pricing";
import { useLocale } from "../../i18n/use-locale";
import { useMember } from "../../lib/member";

interface PaypalButtons {
  render: (target: HTMLElement) => Promise<void>;
  close: () => Promise<void>;
}

interface PaypalNamespace {
  Buttons: (options: Record<string, unknown>) => PaypalButtons;
}

declare global {
  interface Window {
    paypal?: PaypalNamespace;
  }
}

let sdkPromise: Promise<void> | null = null;
let sdkClient: string | null = null;

function loadSdk(clientId: string): Promise<void> {
  if (window.paypal && sdkClient === clientId) return Promise.resolve();
  if (sdkPromise && sdkClient === clientId) return sdkPromise;
  sdkClient = clientId;
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture&commit=true`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error("sdk"));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

async function readProblem(res: Response): Promise<string> {
  const data = (await res.json().catch(() => null)) as { detail?: string } | null;
  return data?.detail || "PayPal 付款没有完成";
}

export function PayPalCheckout({
  sku,
  productId,
  amountUsd,
}: {
  sku: PaypalSku;
  productId?: string;
  amountUsd: number;
}) {
  const locale = useLocale();
  const { member, loading, openModal } = useMember();
  const slot = useRef<HTMLDivElement>(null);
  const paymentId = useRef<string | null>(null);
  const [config, setConfig] = useState<PaypalPublicConfig | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/site/paypal/config", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaypalPublicConfig | null) => {
        if (!controller.signal.aborted) setConfig(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfig(null);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!member || !config?.enabled || !config.clientId || !slot.current) return;
    const target = slot.current;
    let closed = false;
    let buttons: PaypalButtons | null = null;
    loadSdk(config.clientId)
      .then(() => {
        if (closed || !window.paypal) return;
        buttons = window.paypal.Buttons({
          style: { layout: "vertical", shape: "rect", label: "paypal" },
          createOrder: async () => {
            setMessage(null);
            const res = await fetch("/api/site/paypal/orders", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ sku, productId }),
            });
            if (!res.ok) throw new Error(await readProblem(res));
            const data = (await res.json()) as { id: string; paypalOrderId: string };
            paymentId.current = data.id;
            return data.paypalOrderId;
          },
          onApprove: async (data: { orderID?: string }) => {
            const id = paymentId.current;
            if (!id || !data.orderID) throw new Error("missing order");
            const res = await fetch(`/api/site/paypal/orders/${encodeURIComponent(id)}/capture`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ paypalOrderId: data.orderID }),
            });
            if (!res.ok) throw new Error(await readProblem(res));
            window.location.reload();
          },
          onCancel: () => setMessage(locale === "en" ? "Payment cancelled." : "已取消付款。"),
          onError: (error: unknown) => {
            const text = error instanceof Error ? error.message : "";
            setMessage(text && text !== "sdk" ? text : locale === "en" ? "PayPal could not finish the payment." : "PayPal 付款没有完成。");
          },
        });
        return buttons.render(target);
      })
      .catch(() => {
        if (!closed) setMessage(locale === "en" ? "PayPal could not be loaded." : "PayPal 没有加载出来。");
      });
    return () => {
      closed = true;
      void buttons?.close().catch(() => {});
    };
  }, [config, locale, member, productId, sku]);

  if (amountUsd <= 0) return null;

  const price = formatUsd(amountUsd);
  if (loading || (member && !config)) {
    return <p className="text-center text-[12.5px] text-ink-4">{locale === "en" ? "Loading PayPal…" : "正在连接 PayPal…"}</p>;
  }
  if (!member) {
    return (
      <button
        type="button"
        onClick={() => openModal("google")}
        className="w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-surface-2"
      >
        {locale === "en" ? `Sign in to pay ${price} with PayPal` : `登录后用 PayPal 支付 ${price}`}
      </button>
    );
  }

  if (config && !config.enabled) {
    return (
      <p className="text-center text-[12.5px] text-ink-4">
        {locale === "en" ? "PayPal is not configured yet. A license key still works." : "PayPal 尚未配置。授权码兑换仍然可用。"}
      </p>
    );
  }

  return (
    <div>
      <div ref={slot} />
      {message && <p className="mt-2 text-center text-[12.5px] text-ink-3">{message}</p>}
    </div>
  );
}
