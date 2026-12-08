import type { ProductInsightDetail, ProductInsightSummary } from "@aihot/contracts/products";
import { useLocale } from "../../i18n/use-locale";

interface SponsorHeaderProps {
  item: ProductInsightDetail | (ProductInsightSummary & { sponsorDisclosure?: string | null });
}

export function SponsorHeader({ item }: SponsorHeaderProps) {
  const locale = useLocale();
  const isEn = locale === "en";
  if (!item.isSponsored || !item.sponsorName) return null;

  const defaultDisclosureZh = `本期拆解由 ${item.sponsorName} 赞助呈现。量子基态主理人团队坚持实测先行，拥有 100% 独立写作权与评价自由，如实保留性能限制与架构选型建议。赞助方未对技术结论做任何商业干预。`;
  const defaultDisclosureEn = `Sponsored by ${item.sponsorName}. Quantara's editorial team maintains 100% independent evaluation and testing freedom, objectively documenting architectural trade-offs and limits with zero commercial influence on findings.`;
  const disclosureText = ("sponsorDisclosure" in item && item.sponsorDisclosure) ? item.sponsorDisclosure : (isEn ? defaultDisclosureEn : defaultDisclosureZh);

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-amber-500/10 to-transparent p-5 text-ink shadow-sm dark:border-amber-500/20 dark:from-amber-950/20 dark:via-amber-900/10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-500/20 pb-3">
        <div className="flex items-center gap-2.5">
          {item.sponsorLogoUrl ? (
            <img
              src={item.sponsorLogoUrl}
              alt={item.sponsorName}
              className="size-7 rounded-md object-contain bg-surface/80 p-0.5 border border-amber-500/20"
            />
          ) : (
            <span className="flex size-7 items-center justify-center rounded-md bg-amber-500/20 text-[14px]">
              ⚡
            </span>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[14px] text-amber-900 dark:text-amber-200">
                {item.sponsorName}
              </span>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.2 text-[10.5px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                {isEn ? "Sponsored Partner" : "本期赞助伙伴"}
              </span>
            </div>
            {item.sponsorTagline && (
              <p className="text-[12px] text-amber-800/80 dark:text-amber-300/80">
                {item.sponsorTagline}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-surface-2/80 px-2.5 py-1 text-[11px] font-medium text-ink-3 border border-amber-500/20">
          <span className="text-amber-600 dark:text-amber-400">🛡️</span>
          <span>{isEn ? "Independent Testing Guarantee" : "独立客观实测承诺"}</span>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-3 dark:text-ink-2">
        <span className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400 font-mono text-[11px]">
          {isEn ? "[Disclosure]" : "[声明]"}
        </span>
        <p className="italic">
          {disclosureText}
        </p>
      </div>
    </div>
  );
}
