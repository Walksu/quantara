import type { ReactNode } from "react";
import { Link } from "react-router";
import { IntentLink } from "./IntentLink";

export interface TabItem {
  key: string;
  label: ReactNode;
  /** Link target; tabs without one call onSelect. */
  to?: string;
  prefetch?: "intent";
  replace?: boolean;
  count?: number | null;
}

const SIZES = {
  md: "h-9 px-4 text-[14px]",
  sm: "h-8 px-3.5 text-[13px]",
  xs: "h-7 px-3 text-[12.5px]",
} as const;

/**
 * The site's one switch control. The chosen option is an ink pill; the rest are quiet text.
 * `layoutId` stays so existing call sites keep a stable name, and is unused now that the thumb
 * no longer glides. Scrolls sideways when it runs out of room; `fill` spreads the options.
 */
export function PillTabs({
  items, active, onSelect, layoutId: _layoutId, size = "md", label, fill = false, className = "",
}: {
  items: TabItem[];
  active: string;
  onSelect?: (key: string) => void;
  /** Kept so every existing switch still names itself. The gliding thumb is gone. */
  layoutId: string;
  size?: keyof typeof SIZES;
  label?: string;
  fill?: boolean;
  className?: string;
}) {
  const links = items.some((t) => t.to);
  const Track = links ? "nav" : "div";
  return (
    <div className={`scrollbar-none max-w-full overflow-x-auto ${fill ? "w-full" : ""} ${className}`}>
      <Track
        data-pill-track=""
        aria-label={label}
        role={links ? undefined : "tablist"}
        className={`${fill ? "grid w-full" : "inline-flex w-max"} gap-1`}
        style={fill ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}
      >
        {items.map((t) => {
          const on = t.key === active;
          const inner = (
            <span className="relative inline-flex items-center gap-1">
              {t.label}
              {t.count !== undefined && t.count !== null && <span className={`num text-[0.86em] font-normal ${on ? "text-bg/70" : "text-ink-4"}`}>{t.count}</span>}
            </span>
          );
          const cls = `relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full outline-offset-1 transition-colors duration-150 active:scale-[0.98] ${SIZES[size]} ${on ? "bg-ink font-semibold text-bg" : "font-medium text-ink-4 hover:text-ink"}`;
          const TabLink = t.prefetch === "intent" ? IntentLink : Link;
          return t.to ? (
            <TabLink key={t.key} to={t.to} replace={t.replace} preventScrollReset aria-current={on ? "page" : undefined} className={cls}>
              {inner}
            </TabLink>
          ) : (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onSelect?.(t.key)} className={cls}>
              {inner}
            </button>
          );
        })}
      </Track>
    </div>
  );
}
