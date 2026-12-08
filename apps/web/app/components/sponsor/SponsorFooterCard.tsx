import type { ProductInsightDetail } from "@aihot/contracts/products";
import { useLocale } from "../../i18n/use-locale";

interface SponsorFooterCardProps {
  item: ProductInsightDetail;
}

export function SponsorFooterCard({ item }: SponsorFooterCardProps) {
  const locale = useLocale();
  const isEn = locale === "en";
  if (!item.isSponsored || !item.sponsorName) return null;

  const clickUrl = `/api/site/sponsor/click/${encodeURIComponent(item.slug || item.id)}`;
  const defaultCta = isEn ? `Experience the ${item.sponsorName} Developer Platform & Claim Benefits` : `体验 ${item.sponsorName} 开发者平台，领取专属权益`;
  const ctaText = item.sponsorCtaText || defaultCta;

  return (
    <div className="my-10 overflow-hidden rounded-2xl border-2 border-amber-500/40 bg-gradient-to-b from-amber-500/10 via-surface to-surface p-6 shadow-md dark:border-amber-500/30 dark:from-amber-950/30">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              {isEn ? "🛠️ Developer Benefit" : "🛠️ 专属开发者福利"}
            </span>
            <span className="text-[12px] text-ink-4">
              {isEn ? `Presented with ${item.sponsorName}` : `主理人与 ${item.sponsorName} 联合提供`}
            </span>
          </div>

          <h3 className="font-serif text-[18px] font-bold text-ink sm:text-[20px]">
            {ctaText}
          </h3>

          <p className="text-[13px] leading-relaxed text-ink-3">
            {isEn
              ? "Thank you to tier-1 AI infrastructure platforms for supporting independent technical research. Click the button below to reach the official developer console with pre-configured Quantara reader privileges."
              : "感谢顶级 AI 基础设施工具对硬核技术拆解的支持。点击下方专属通道直达官方体验控制台，已为您配置量子基态读者专属优先通道。"}
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end gap-2">
          <a
            href={clickUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 px-5 py-3 text-[14px] font-bold text-white shadow-md transition-all hover:from-amber-500 hover:to-amber-600 hover:shadow-lg active:scale-95"
          >
            <span>{isEn ? "Try It Now" : "立即前往上手体验"}</span>
            <span className="transition-transform group-hover:translate-x-0.5">↗</span>
          </a>
          <span className="text-[11px] text-ink-4">
            {isEn ? "* Official link with Quantara referral verification" : "* 官方通道 · 带量子基态专属权益标记"}
          </span>
        </div>
      </div>
    </div>
  );
}
