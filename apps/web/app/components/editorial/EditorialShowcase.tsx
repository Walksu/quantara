// Editorial publication layout primitives (a16z.news-inspired layout & rhythm,
// rendered in Quantara's cool-white / slate-ink design tokens).
import { useState } from "react";
import { Link } from "react-router";

export interface EditorialItem {
  id: string;
  to: string;
  title: string;
  summary?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  date?: string | null;
  eyebrow?: string | null;
  note?: string | null;
  badge?: string | null;
  metaTag?: string | null;
}

export interface EditorialTab {
  key: string;
  label: string;
  to: string;
  active: boolean;
}

const COOL_COVER_PALETTES = [
  "bg-[linear-gradient(145deg,#0f172a_0%,#1e3a5f_100%)] text-slate-50",
  "bg-[linear-gradient(145deg,#132a42_0%,#1d4b6e_100%)] text-slate-50",
  "bg-[linear-gradient(145deg,#172030_0%,#2b3d54_100%)] text-slate-50",
  "bg-[linear-gradient(145deg,#112633_0%,#176b75_100%)] text-slate-50",
  "bg-[linear-gradient(145deg,#1b2436_0%,#2d3f66_100%)] text-slate-50",
];

function hashTitle(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function EditorialCover({
  src,
  title,
  eyebrow,
  author,
  badge,
  compact = false,
  className = "",
}: {
  src?: string | null;
  title: string;
  eyebrow?: string | null;
  author?: string | null;
  badge?: string | null;
  compact?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  const palette = COOL_COVER_PALETTES[hashTitle(title) % COOL_COVER_PALETTES.length]!;

  return (
    <div className={`relative overflow-hidden bg-bg-sunk ring-1 ring-inset ring-line-strong/70 ${className}`}>
      {showImage ? (
        <img
          src={src!}
          alt={title}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
      ) : (
        <div className={`relative flex size-full flex-col justify-between ${palette} ${compact ? "p-2.5" : "p-4 sm:p-5"}`}>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgba(93,238,240,0.14),transparent_55%)]" />
          {!compact && (
            <span className="relative font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300/80">
              {eyebrow || "QUANTARA"}
            </span>
          )}
          <p
            className={`relative font-serif font-semibold leading-[1.28] tracking-[-0.02em] text-white ${
              compact ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-[15px] sm:text-[18px]"
            }`}
          >
            {title}
          </p>
          {!compact && (
            <span className="relative truncate text-[11px] font-medium text-slate-300/75">
              {author || "Quantara Editorial"}
            </span>
          )}
        </div>
      )}
      {badge && (
        <span className="absolute bottom-2 right-2 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-white backdrop-blur-xs">
          {badge}
        </span>
      )}
    </div>
  );
}

function Byline({ item, center = false }: { item: EditorialItem; center?: boolean }) {
  const parts: string[] = [];
  if (item.date) parts.push(item.date);
  if (item.author) parts.push(item.author);
  if (parts.length === 0 && !item.metaTag) return null;

  return (
    <div
      className={`mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-medium uppercase tracking-[0.05em] text-ink-4 ${
        center ? "sm:justify-center" : ""
      }`}
    >
      {item.eyebrow && <span className="text-accent">{item.eyebrow}</span>}
      {item.eyebrow && parts.length > 0 && <span aria-hidden="true">·</span>}
      {parts.length > 0 && <span className="truncate">{parts.join(" · ")}</span>}
      {item.metaTag && (
        <>
          <span aria-hidden="true">·</span>
          <span className="rounded-mark border border-line-strong px-1.5 py-px text-[10px] font-semibold tracking-[0.04em] text-ink-3">
            {item.metaTag}
          </span>
        </>
      )}
    </div>
  );
}

export function EditorialMasthead({
  eyebrow,
  title,
  subtitle,
  tabs,
  rightSlot,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  tabs?: EditorialTab[];
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="pt-4 sm:pt-6">
      <div className="pb-6 text-center">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-[30px] font-bold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[38px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mx-auto mt-2.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-3 sm:text-[15.5px]">
            {subtitle}
          </p>
        )}
      </div>

      {(tabs?.length || rightSlot) && (
        <div className="flex flex-col gap-3 border-y border-line-strong py-0 sm:flex-row sm:items-center sm:justify-between">
          {tabs && tabs.length > 0 ? (
            <nav aria-label={title} className="-mb-px flex items-center gap-6 overflow-x-auto no-scrollbar sm:mx-auto">
              {tabs.map((tab) => (
                <Link
                  key={tab.key}
                  to={tab.to}
                  preventScrollReset
                  className={`shrink-0 border-b-2 py-3 text-[13.5px] transition-colors ${
                    tab.active
                      ? "border-ink font-semibold text-ink"
                      : "border-transparent font-medium text-ink-3 hover:text-ink"
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>
          ) : (
            <div />
          )}
          {rightSlot && <div className="pb-3 sm:pb-0 sm:pl-4">{rightSlot}</div>}
        </div>
      )}
    </header>
  );
}

export function EditorialHero({
  lead,
  secondary,
}: {
  lead: EditorialItem;
  secondary: EditorialItem[];
}) {
  const hasSecondary = secondary.length > 0;
  return (
    <section
      className={`mt-7 grid grid-cols-1 gap-8 pb-8 ${
        hasSecondary ? "lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-line-strong" : ""
      }`}
    >
      {/* Left column: Lead story */}
      <article className={`group ${hasSecondary ? "lg:pr-8" : "mx-auto max-w-2xl"}`}>
        <Link to={lead.to} prefetch="intent" className="block">
          <EditorialCover
            src={lead.coverUrl}
            title={lead.title}
            eyebrow={lead.eyebrow}
            author={lead.author}
            badge={lead.badge}
            className="-mx-4 aspect-[16/9] rounded-none sm:mx-0 sm:aspect-[3/2] sm:rounded-control"
          />
          <div className="mt-5 text-left sm:px-3 sm:text-center">
            <h2 className="text-[22px] font-bold leading-[1.26] tracking-[-0.025em] text-ink transition-colors group-hover:text-accent sm:text-[26px]">
              {lead.title}
            </h2>
            {lead.summary && (
              <p className="mt-2.5 line-clamp-2 text-[14.5px] leading-[1.6] text-ink-3">
                {lead.summary}
              </p>
            )}
            {lead.note && (
              <p className="mx-auto mt-2.5 line-clamp-2 max-w-xl text-[13px] leading-relaxed text-ink-2">
                {lead.note}
              </p>
            )}
            <Byline item={lead} center />
          </div>
        </Link>
      </article>

      {/* Right column: 4 secondary stacked items */}
      {hasSecondary && (
        <div className="divide-y divide-line-strong border-t border-line-strong pt-6 lg:border-t-0 lg:pl-8 lg:pt-0">
          {secondary.slice(0, 4).map((item) => (
            <article key={item.id} className="group py-5 first:pt-0 last:pb-0">
              <Link
                to={item.to}
                prefetch="intent"
                className="flex items-start justify-between gap-4 sm:gap-5"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 text-[16px] font-bold leading-[1.35] tracking-[-0.015em] text-ink transition-colors group-hover:text-accent sm:text-[17px]">
                    {item.title}
                  </h3>
                  {item.summary && (
                    <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.5] text-ink-3">
                      {item.summary}
                    </p>
                  )}
                  <Byline item={item} />
                </div>
                <EditorialCover
                  src={item.coverUrl}
                  title={item.title}
                  eyebrow={item.eyebrow}
                  author={item.author}
                  badge={item.badge}
                  compact
                  className="size-[72px] shrink-0 rounded-control sm:h-[100px] sm:w-[150px]"
                />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function EditorialGridSection({
  title,
  viewAllTo,
  viewAllLabel = "VIEW ALL",
  items,
}: {
  title: string;
  viewAllTo?: string;
  viewAllLabel?: string;
  items: EditorialItem[];
}) {
  if (items.length === 0) return null;
  return (
    <section className="border-t border-line-strong pt-6 pb-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[20px] font-bold leading-tight tracking-[-0.02em] text-ink">{title}</h2>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="shrink-0 font-mono text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3 transition-colors hover:text-accent"
          >
            {viewAllLabel} →
          </Link>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <article key={item.id} className="group">
            <Link to={item.to} prefetch="intent" className="block">
              <EditorialCover
                src={item.coverUrl}
                title={item.title}
                eyebrow={item.eyebrow}
                author={item.author}
                badge={item.badge}
                className="aspect-[3/2] w-full rounded-control"
              />
              <h3 className="mt-3 line-clamp-2 text-[16px] font-bold leading-[1.35] tracking-[-0.015em] text-ink transition-colors group-hover:text-accent">
                {item.title}
              </h3>
              {item.summary && (
                <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.5] text-ink-3">
                  {item.summary}
                </p>
              )}
              <Byline item={item} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function EditorialArchiveList({ items }: { items: EditorialItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mx-auto max-w-[700px] divide-y divide-line-strong">
      {items.map((item) => (
        <article key={item.id} className="group py-6">
          <Link
            to={item.to}
            prefetch="intent"
            className="flex items-start justify-between gap-5 sm:gap-7"
          >
            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-2 text-[17.5px] font-bold leading-[1.35] tracking-[-0.015em] text-ink transition-colors group-hover:text-accent sm:text-[19px]">
                {item.title}
              </h3>
              {item.summary && (
                <p className="mt-1.5 line-clamp-2 text-[14px] leading-[1.55] text-ink-3">
                  {item.summary}
                </p>
              )}
              <Byline item={item} />
            </div>
            {item.coverUrl && (
              <EditorialCover
                src={item.coverUrl}
                title={item.title}
                eyebrow={item.eyebrow}
                author={item.author}
                badge={item.badge}
                compact
                className="size-[72px] shrink-0 rounded-control sm:h-[104px] sm:w-[156px]"
              />
            )}
          </Link>
        </article>
      ))}
    </div>
  );
}
