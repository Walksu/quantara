import { useState } from "react";
import { useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import { pageMeta } from "../lib/seo";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";

export function headers() {
  return { "Cache-Control": "no-store" };
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  return pageMeta({
    title: isEn ? "Unsubscribe from Daily Digest" : "停止接收每日日报",
    description: isEn ? `Unsubscribe from ${SITE.nameEn} daily digest emails. Your membership remains unchanged.` : `停止接收${SITE.nameZh}每日日报邮件。会员资格不受影响。`,
    path: isEn ? "/en/daily-mail/unsubscribe" : "/daily-mail/unsubscribe",
    noindex: true,
  });
}

export default function DailyMailUnsubscribe() {
  const locale = useLocale();
  const isEn = locale === "en";
  const [params] = useSearchParams();
  const token = params.get("token")?.trim() ?? "";
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"stopped" | "already" | null>(null);
  const [error, setError] = useState("");

  async function stop() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/site/daily-mail/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || (isEn ? "Failed to unsubscribe" : "暂时无法停止"));
      setDone(data?.already ? "already" : "stopped");
    } catch (err) {
      setError(err instanceof Error ? err.message : (isEn ? "Failed to unsubscribe" : "暂时无法停止"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-serif text-[26px] font-bold text-ink">{isEn ? "Unsubscribe from Daily Digest" : "停止接收每日日报"}</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-ink-3">
        {isEn ? "You will no longer receive daily morning digest emails. Your membership status remains unaffected." : "停止之后不再发送每天早上的日报。会员资格不受影响。"}
      </p>
      {!token ? (
        <p className="mt-6 text-[14px] text-ink">{isEn ? "Invalid or incomplete unsubscribe link." : "这个链接不完整。"}</p>
      ) : done ? (
        <p className="mt-6 text-[14px] text-ink">{done === "already" ? (isEn ? "You are already unsubscribed." : "这份日报已经停止发送。") : (isEn ? "Unsubscribed successfully." : "已停止接收。")}</p>
      ) : (
        <button
          type="button"
          onClick={() => void stop()}
          disabled={busy}
          className="mt-6 rounded-xl bg-accent px-5 py-2.5 text-[14px] font-semibold text-accent-contrast disabled:opacity-40"
        >
          {busy ? (isEn ? "Unsubscribing..." : "正在停止...") : (isEn ? "Unsubscribe" : "停止接收")}
        </button>
      )}
      {error && <p className="mt-3 text-[13px] text-hot">{error}</p>}
    </div>
  );
}
