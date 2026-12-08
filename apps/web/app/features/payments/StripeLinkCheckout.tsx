import { useEffect, useRef, useState } from "react";
import type {
  ConfirmStripeOrderResponse,
  CreateStripeOrderResponse,
  PaypalSku,
  StripePublicConfig,
} from "@aihot/contracts/pricing";
import { formatUsd } from "@aihot/contracts/pricing";
import { useLocale } from "../../i18n/use-locale";
import { useMember } from "../../lib/member";

interface StripeElement {
  mount: (domElement: HTMLElement) => void;
  unmount: () => void;
  destroy: () => void;
  on: (event: string, handler: (payload: any) => void) => void;
}

interface StripeElementsInstance {
  create: (type: "expressCheckout" | "payment", options?: Record<string, unknown>) => StripeElement;
  submit: () => Promise<{ error?: { message?: string } }>;
}

interface StripeClient {
  elements: (options: Record<string, unknown>) => StripeElementsInstance;
  confirmPayment: (options: Record<string, unknown>) => Promise<{
    error?: { message?: string };
    paymentIntent?: { id: string; status: string };
  }>;
}

declare global {
  interface Window {
    Stripe?: (publishableKey: string, options?: Record<string, unknown>) => StripeClient;
  }
}

let stripeSdkPromise: Promise<void> | null = null;

function loadStripeJs(): Promise<void> {
  if (typeof window !== "undefined" && window.Stripe) return Promise.resolve();
  if (stripeSdkPromise) return stripeSdkPromise;
  stripeSdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.stripe.com/v3/";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      stripeSdkPromise = null;
      reject(new Error("stripe_sdk_load_failed"));
    };
    document.head.appendChild(script);
  });
  return stripeSdkPromise;
}

async function readProblem(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { detail?: string } | null;
  return data?.detail || fallback;
}

function buildReturnUrl(paymentId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("stripe_payment_id", paymentId);
  return url.toString();
}

export function StripeLinkCheckout({
  sku,
  productId,
  amountUsd,
}: {
  sku: PaypalSku;
  productId?: string;
  amountUsd: number;
}) {
  const locale = useLocale();
  const isEn = locale === "en";
  const { member, loading, openModal } = useMember();

  const expressSlot = useRef<HTMLDivElement>(null);
  const paymentSlot = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElementsInstance | null>(null);
  const stripeRef = useRef<StripeClient | null>(null);
  const busyRef = useRef(false);

  const [config, setConfig] = useState<StripePublicConfig | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [expressReady, setExpressReady] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // 1. Load public Stripe config
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/site/stripe/config", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: StripePublicConfig | null) => {
        if (!controller.signal.aborted) setConfig(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfig(null);
      });
    return () => controller.abort();
  }, []);

  // 2. Complete confirmation if returning from a 3DS / Link redirect
  useEffect(() => {
    if (!member || !config?.enabled || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const paymentId = url.searchParams.get("stripe_payment_id");
    const paymentIntentId = url.searchParams.get("payment_intent");
    if (!paymentId || !paymentIntentId) return;

    let cancelled = false;
    setBusy(true);
    setMessage(isEn ? "Confirming Link / Stripe payment..." : "正在确认 Link / Stripe 支付结果...");

    fetch(`/api/site/stripe/orders/${encodeURIComponent(paymentId)}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paymentIntentId }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readProblem(res, isEn ? "Payment confirmation failed." : "付款确认失败"));
        return (await res.json()) as ConfirmStripeOrderResponse;
      })
      .then((confirmed) => {
        if (cancelled) return;
        url.searchParams.delete("stripe_payment_id");
        url.searchParams.delete("payment_intent");
        url.searchParams.delete("payment_intent_client_secret");
        url.searchParams.delete("redirect_status");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
        if (confirmed.status === "paid") {
          window.location.reload();
        } else {
          setBusy(false);
          setMessage(isEn ? "Payment is still processing. Please refresh shortly." : "支付仍在处理中，请稍候刷新页面查看。");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setBusy(false);
        setMessage(err instanceof Error ? err.message : isEn ? "Could not confirm payment." : "无法核对付款状态。");
      });

    return () => {
      cancelled = true;
    };
  }, [member?.id, config?.enabled, isEn]);

  const submitWithElements = async () => {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements || busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setMessage(submitError.message || (isEn ? "Please check your payment details." : "请检查付款信息。"));
        busyRef.current = false;
        setBusy(false);
        return;
      }

      const orderRes = await fetch("/api/site/stripe/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sku, productId }),
      });
      if (!orderRes.ok) {
        throw new Error(await readProblem(orderRes, isEn ? "Could not start Stripe checkout." : "未能创建 Stripe 支付单"));
      }
      const order = (await orderRes.json()) as CreateStripeOrderResponse;

      const result = await stripe.confirmPayment({
        elements,
        clientSecret: order.clientSecret,
        confirmParams: {
          return_url: buildReturnUrl(order.id),
        },
        redirect: "if_required",
      });

      if (result.error) {
        setMessage(result.error.message || (isEn ? "Payment failed." : "付款没有完成。"));
        busyRef.current = false;
        setBusy(false);
        return;
      }

      const intentId = result.paymentIntent?.id ?? order.paymentIntentId;
      const confirmRes = await fetch(`/api/site/stripe/orders/${encodeURIComponent(order.id)}/confirm`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paymentIntentId: intentId }),
      });
      if (!confirmRes.ok) {
        throw new Error(await readProblem(confirmRes, isEn ? "Payment confirmation failed." : "付款确认失败"));
      }
      const confirmed = (await confirmRes.json()) as ConfirmStripeOrderResponse;
      if (confirmed.status === "paid") {
        window.location.reload();
        return;
      }
      setMessage(isEn ? "Payment submitted, syncing status..." : "付款已提交，正在同步结果，请稍候刷新。");
      busyRef.current = false;
      setBusy(false);
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : isEn ? "Link payment failed." : "Link 付款未能完成。");
      busyRef.current = false;
      setBusy(false);
    }
  };

  // 3. Initialize deferred Stripe Elements + ExpressCheckoutElement (Link / Apple Pay / Google Pay)
  useEffect(() => {
    if (!member || !config?.enabled || !config.publishableKey || !expressSlot.current || amountUsd <= 0) return;

    let disposed = false;
    let expressEl: StripeElement | null = null;
    const isDark = typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark";

    loadStripeJs()
      .then(() => {
        if (disposed || !window.Stripe || !expressSlot.current) return;
        const stripe = window.Stripe(config.publishableKey!, {
          locale: isEn ? "en" : "zh",
        });
        stripeRef.current = stripe;

        const elements = stripe.elements({
          mode: "payment",
          amount: Math.round(amountUsd * 100),
          currency: "usd",
          appearance: {
            theme: isDark ? "night" : "stripe",
            variables: {
              borderRadius: "12px",
            },
          },
        });
        elementsRef.current = elements;

        expressEl = elements.create("expressCheckout", {
          paymentMethods: {
            link: "auto",
            applePay: "auto",
            googlePay: "auto",
          },
          buttonTheme: {
            link: isDark ? "light" : "black",
          },
          buttonHeight: 42,
        });
        expressEl.on("ready", (ev: { availablePaymentMethods?: Record<string, boolean> }) => {
          if (disposed) return;
          const avail = ev?.availablePaymentMethods;
          const hasExpress = Boolean(avail && Object.values(avail).some(Boolean));
          setExpressReady(hasExpress);
          if (!hasExpress) setShowCardForm(true);
        });
        expressEl.on("confirm", () => {
          void submitWithElements();
        });
        expressEl.mount(expressSlot.current);
        setSdkReady(true);
      })
      .catch(() => {
        if (!disposed) {
          setMessage(isEn ? "Stripe / Link could not be loaded." : "Link / Stripe 支付组件暂时无法加载。");
        }
      });

    return () => {
      disposed = true;
      try {
        expressEl?.destroy();
      } catch {
        // ignore unmount errors
      }
      elementsRef.current = null;
    };
  }, [member?.id, config?.enabled, config?.publishableKey, amountUsd, isEn]);

  // 4. Mount embedded PaymentElement (Link email OTP + international Card) when expanded
  useEffect(() => {
    if (!showCardForm || !sdkReady || !elementsRef.current || !paymentSlot.current) return;
    let paymentEl: StripeElement | null = null;
    try {
      paymentEl = elementsRef.current.create("payment", {
        layout: "tabs",
        defaultValues: member?.email ? { billingDetails: { email: member.email } } : undefined,
      });
      paymentEl.mount(paymentSlot.current);
    } catch {
      // ignore duplicate mount
    }
    return () => {
      try {
        paymentEl?.destroy();
      } catch {
        // ignore
      }
    };
  }, [showCardForm, sdkReady, member?.email]);

  if (!config?.enabled || !config.publishableKey || amountUsd <= 0) return null;

  const usdLabel = formatUsd(amountUsd);

  return (
    <div className="space-y-2.5">
      {loading ? (
        <div className="h-[42px] rounded-xl border border-line bg-surface-2" />
      ) : !member ? (
        <button
          type="button"
          onClick={() => openModal("google")}
          className="w-full rounded-xl border border-[#00D66F]/40 bg-[#00D66F]/10 px-4 py-2.5 text-[13px] font-semibold text-[#047857] dark:text-[#34d399] hover:bg-[#00D66F]/15 transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <span className="inline-block size-2 rounded-full bg-[#00D66F]" />
          <span>{isEn ? `Sign in to pay with Link / Card (${usdLabel})` : `登录后使用 Link / 国际卡快捷支付 (${usdLabel})`}</span>
        </button>
      ) : (
        <div className="rounded-xl border border-line-soft bg-surface-2/40 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <span className="inline-block size-2 rounded-full bg-[#00D66F]" />
              <span>{isEn ? `Link / Card (${usdLabel})` : `Link 一键钱包 / 国际卡 (${usdLabel})`}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowCardForm((v) => !v)}
              className="text-[11.5px] font-medium text-accent hover:underline cursor-pointer"
            >
              {showCardForm
                ? (isEn ? "Hide card form" : "收起表单")
                : (isEn ? "Pay with Link email / card" : "Link 邮箱或卡号支付")}
            </button>
          </div>

          <div ref={expressSlot} className={expressReady ? "min-h-[42px]" : "hidden"} />

          {showCardForm && (
            <div className="space-y-3 pt-1">
              <div ref={paymentSlot} className="min-h-[48px]" />
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitWithElements()}
                className="w-full rounded-xl bg-[#00D66F] px-4 py-2.5 text-[13px] font-bold text-[#011e0f] shadow-xs transition hover:brightness-95 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? (isEn ? "Processing..." : "正在处理付款...")
                  : (isEn ? `Pay ${usdLabel} with Link / Card` : `立即通过 Link / 银行卡支付 ${usdLabel}`)}
              </button>
            </div>
          )}
        </div>
      )}

      {message ? <p className="text-[12px] text-ink-3" role="status">{message}</p> : null}
    </div>
  );
}
