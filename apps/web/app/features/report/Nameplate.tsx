// The report nameplates (industry/brand/nameplates/, made by scripts/nameplates.ts from the pack's
// subject word). Each logotype is cached on its own; the two paths take the theme's ink and accent.
import daily from "@aihot/industry/brand/nameplates/daily.svg?url&no-inline";
import weekly from "@aihot/industry/brand/nameplates/weekly.svg?url&no-inline";
import monthly from "@aihot/industry/brand/nameplates/monthly.svg?url&no-inline";
import archive from "@aihot/industry/brand/nameplates/archive.svg?url&no-inline";
import viewBoxes from "@aihot/industry/brand/nameplates/index.json";
import { useLocale } from "../../i18n/use-locale";

const NAMEPLATES = {
  daily: { url: daily, viewBox: viewBoxes.daily },
  weekly: { url: weekly, viewBox: viewBoxes.weekly },
  monthly: { url: monthly, viewBox: viewBoxes.monthly },
  archive: { url: archive, viewBox: viewBoxes.archive },
} as const;

const EN_MASTHEAD: Record<keyof typeof NAMEPLATES, { prefix: string; text: string }> = {
  daily: { prefix: "AI", text: "DAILY" },
  weekly: { prefix: "AI", text: "WEEKLY" },
  monthly: { prefix: "AI", text: "MONTHLY" },
  archive: { prefix: "AI", text: "ARCHIVE" },
};

export function Nameplate({ which, className = "" }: { which: keyof typeof NAMEPLATES; className?: string }) {
  const locale = useLocale();
  if (locale === "en") {
    const item = EN_MASTHEAD[which] || EN_MASTHEAD.daily;
    return (
      <span className={`inline-flex items-baseline font-serif font-black tracking-[-0.04em] leading-none select-none text-[36px] @[520px]:text-[52px] @[880px]:text-[68px] @[1040px]:text-[80px] ${className}`}>
        <span className="text-accent mr-2">{item.prefix}</span>
        <span className="text-ink">{item.text}</span>
      </span>
    );
  }
  const n = NAMEPLATES[which];
  return (
    <svg viewBox={n.viewBox} className={className} aria-hidden="true" focusable="false">
      <use href={`${n.url}#accent`} className="fill-accent" />
      <use href={`${n.url}#ink`} className="fill-ink" />
    </svg>
  );
}
