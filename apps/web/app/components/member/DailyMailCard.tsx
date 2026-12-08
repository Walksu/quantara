import { useEffect, useState } from "react";
import { useMember } from "../../lib/member";
import { useLocale } from "../../i18n/use-locale";

interface DailyMailState {
  configured: boolean;
  eligible: boolean;
  subscription: { email: string; status: "active" | "unsubscribed"; locale?: "zh" | "en" | "bilingual" | "auto" } | null;
}

/** Daily report mail. Visible to everyone who opens the account; only an active subscriber can turn it on. */
export function DailyMailCard() {
  const { member, isPro, loading } = useMember();
  const locale = useLocale();
  const isEn = locale === "en";
  const [state, setState] = useState<DailyMailState | null>(null);
  const [email, setEmail] = useState("");
  const [preferredLocale, setPreferredLocale] = useState<"zh" | "en" | "bilingual">(isEn ? "en" : "zh");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!member) return;
    let cancelled = false;
    setEmail(member.email ?? "");
    void fetch("/api/site/member/daily-mail", { headers: { "Cache-Control": "no-cache" } })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error(data?.detail || (isEn ? "Failed to read daily mail settings" : "暂时无法读取日报邮件设置"));
        if (!cancelled) {
          setState(data);
          if (data.subscription?.email) setEmail(data.subscription.email);
          if (data.subscription?.locale && ["zh", "en", "bilingual"].includes(data.subscription.locale)) {
            setPreferredLocale(data.subscription.locale);
          } else if (isEn) {
            setPreferredLocale("en");
          }
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [member, isEn]);

  if (loading || !member || !isPro) {
    return (
      <section className="rounded-2xl border border-line-soft bg-surface p-4">
        <h3 className="text-[14px] font-semibold text-ink">{isEn ? "Daily Brief Email" : "每日日报邮件"}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
          {isEn
            ? "Available to active PRO subscribers. Upgrade your account to receive the daily intelligence brief."
            : "此服务仅订阅用户可用。开通仍在有效期内的个人版或团队版之后，可以在这里打开接收。"}
        </p>
      </section>
    );
  }

  async function turnOn() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/site/member/daily-mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale: preferredLocale }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.detail || (isEn ? "Failed to enable daily brief" : "暂时无法打开接收"));
      setState((prev) => ({ configured: data.configured, eligible: true, subscription: data.subscription ?? prev?.subscription ?? null }));
      setMessage(
        data.configured
          ? (isEn ? "Enabled. A daily brief will be sent to this email at 8:00 AM (Beijing Time)." : "已打开。每天北京时间早晨 8:00 会发到这个邮箱，所有人同一时间。")
          : (isEn ? "Noted. Mail server is pending configuration." : "已记下。邮件服务器尚未配置，配置好之后才会开始发送。")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : (isEn ? "Failed to enable delivery" : "暂时无法打开接收"));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/site/member/daily-mail/stop", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.detail || (isEn ? "Failed to stop delivery" : "暂时无法停止"));
      setState((prev) => prev ? { ...prev, subscription: data.subscription } : prev);
      setMessage(isEn ? "Daily brief stopped. Membership is unaffected." : "已停止接收。会员资格不受影响。");
    } catch (err) {
      setError(err instanceof Error ? err.message : (isEn ? "Failed to stop" : "暂时无法停止"));
    } finally {
      setBusy(false);
    }
  }

  const active = state?.subscription?.status === "active";

  return (
    <section className="rounded-2xl border border-line-soft bg-surface p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold text-ink">{isEn ? "Daily Brief Email" : "每日日报邮件"}</h3>
        {active && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {isEn ? "Active Subscription" : "正在每日推送"}
          </span>
        )}
      </div>

      <div className="mt-3 space-y-3">
          <p className="text-[12.5px] leading-relaxed text-ink-3">
            {active
              ? (isEn
                  ? `Delivering to ${state?.subscription?.email}. Sent daily at 8:00 AM (Beijing Time), containing all selected news, articles, interviews, and new research reports.`
                  : `正在发到 ${state?.subscription?.email}。每天北京时间早晨 8:00 发一封，所有收件人同一时间。信里是这一期的全部入选资讯，以及同期的文章、访谈和新上架研报。`)
              : (isEn
                  ? "Once enabled, the morning brief containing all curated news, articles, interviews, and new research reports will be delivered to your inbox daily at 8:00 AM (Beijing Time)."
                  : "打开之后，每天北京时间早晨 8:00 会把这一期的全部入选资讯、文章、访谈和新上架研报发到你留下的邮箱。所有收件人同一时间，不按所在国家分开。登录本身不会自动订阅。")}
          </p>
          {state && !state.configured && (
            <p className="text-[12.5px] leading-relaxed text-ink-3">
              {isEn ? "Mail service is currently being configured. You can enable it now and delivery will begin once live." : "邮件服务器尚未配置。可以先打开接收，配置完成之后才会开始发送。"}
            </p>
          )}

          {/* Multilingual Preference Switcher */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center justify-between pt-1">
            <span className="text-[12px] font-medium text-ink-3">
              {isEn ? "Email Language:" : "早报邮件语言："}
            </span>
            <div className="inline-flex rounded-xl bg-surface-2 p-0.5 border border-line">
              <button
                type="button"
                onClick={() => setPreferredLocale("zh")}
                className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-all ${
                  preferredLocale === "zh"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                🇨🇳 简体中文
              </button>
              <button
                type="button"
                onClick={() => setPreferredLocale("en")}
                className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-all ${
                  preferredLocale === "en"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                🌐 English
              </button>
              <button
                type="button"
                onClick={() => setPreferredLocale("bilingual")}
                className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-all ${
                  preferredLocale === "bilingual"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                🔄 中英双语
              </button>
            </div>
          </div>

          <form
            className="flex flex-col gap-2 sm:flex-row pt-1"
            onSubmit={(event) => {
              event.preventDefault();
              void turnOn();
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={isEn ? "Recipient Email" : "接收邮箱"}
              autoComplete="email"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="shrink-0 rounded-xl bg-accent px-4 py-2 text-[13px] font-semibold text-accent-contrast disabled:opacity-40"
            >
              {busy ? (isEn ? "Saving..." : "正在保存...") : active ? (isEn ? "Update Settings" : "更新配置") : (isEn ? "Enable Delivery" : "打开接收")}
            </button>
          </form>

          <div className="flex items-center gap-3 pt-1">
            {active && (
              <button type="button" onClick={() => void turnOff()} disabled={busy} className="text-[12.5px] font-medium text-ink-3 hover:text-hot disabled:opacity-40">
                {isEn ? "Disable Delivery" : "停止接收"}
              </button>
            )}
            <a
              href={`/api/site/daily-mail/preview?lang=${preferredLocale}`}
              target="_blank"
              rel="noreferrer"
              className="text-[12px] font-medium text-accent hover:underline ml-auto"
            >
              {isEn ? "Preview Template ↗" : "预览模板效果 ↗"}
            </a>
          </div>
      </div>
      {message && <p className="mt-2 text-[12.5px] text-emerald-700 dark:text-emerald-400">{message}</p>}
      {error && <p className="mt-2 text-[12.5px] text-hot">{error}</p>}
    </section>
  );
}
