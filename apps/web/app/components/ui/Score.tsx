import { useLocale } from "../../i18n/use-locale";

/**
 * The AI score as a small pill, tinted by tier instead of drawn as a bar: strong picks (85+) in a wash of
 * the accent, solid ones (70+) on the quiet grey, the rest as plain text.
 */
const TIERS = [
  { min: 85, className: "bg-accent-soft text-accent ring-accent/20" },
  { min: 70, className: "bg-bg-sunk text-ink-2 ring-line dark:bg-bg-muted/60" },
  { min: 0, className: "text-ink-4 ring-line-soft" },
];

/**
 * "AI 评分 · 88" as a pill on a detail page. `compact` keeps only the number.
 * `plain` is the feed row: "评分 88", green from 85 up. The threshold only colours the number.
 */
export function ScoreLabel({ score, compact = false, plain = false }: { score: number | null; compact?: boolean; plain?: boolean }) {
  const locale = useLocale();
  const isEn = locale === "en";
  if (score === null) return null;
  const value = Math.round(score);
  if (plain) {
    const hi = value >= 85;
    return (
      <span title={isEn ? `AI Score ${value}/100` : `AI 评分 ${value}/100`} aria-label={isEn ? `AI Score ${value}` : `AI 评分 ${value} 分`} className="shrink-0 text-[12.5px] text-ink-4">
        {isEn ? "Score" : "评分"} <b className={`num font-semibold ${hi ? "text-ok" : "text-ink"}`}>{value}</b>
      </span>
    );
  }
  const tier = TIERS.find((t) => value >= t.min)!;
  return (
    <span
      title={isEn ? `AI Score ${value}/100` : `AI 评分 ${value}/100`}
      aria-label={isEn ? `AI Score ${value}` : `AI 评分 ${value} 分`}
      className={`inline-flex h-[20px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 ring-1 ring-inset ${tier.className}`}
    >
      {!compact && (
        <>
          <span className="text-[11px] font-medium leading-none opacity-80">{isEn ? "AI Score" : "AI 评分"}</span>
          <span className="h-2.5 w-px bg-current opacity-25" aria-hidden="true" />
        </>
      )}
      <span className="mono text-[12.5px] font-bold leading-none tabular-nums">{value}</span>
    </span>
  );
}
