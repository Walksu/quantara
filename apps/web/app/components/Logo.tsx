// The site's wordmark and a small ring used as the loader. The mark is industry/brand/logo.svg.
import { siteBrand } from "@aihot/industry/site";
import { useLocale } from "../i18n/use-locale";

const LOGO_SRC = "/logo.svg?v=20261012";

/** The brand mark. The wordmark names the site beside it. */
export function Mark({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src={LOGO_SRC}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function Wordmark({ size = 22, className = "" }: { size?: number; className?: string }) {
  const brand = siteBrand(useLocale());
  return (
    <span className={`inline-flex items-center gap-2 font-semibold leading-none tracking-[-0.02em] text-ink ${className}`} style={{ fontSize: Math.round(size * 0.82) }} aria-label={brand} role="img">
      <Mark size={size} />
      <span aria-hidden="true">{brand}</span>
    </span>
  );
}

/** A ring with a dot; spinning, it is the loader. */
export function RingMark({ className = "", spinning = false }: { className?: string; spinning?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g style={spinning ? { transformOrigin: "12px 12px", animation: "spin-slow 1.1s linear infinite" } : undefined}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="42 15" />
      </g>
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}
