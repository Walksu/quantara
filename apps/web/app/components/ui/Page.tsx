import type { ReactNode } from "react";
import { Link } from "react-router";
import { IconChevronRight } from "../icons";

/**
 * The reading template, one of the site's two page widths (the other is the full-width feeds and
 * boards): a main column and an aside (300px, 340px on wide screens) in a container that fills a 16:9
 * screen and centres on wider ones (--page-max-reading); long text keeps its own reading measure
 * inside the main column.
 * On phones the aside follows the main column; the footer closes the whole frame.
 */
export function ReadingLayout({ children, aside, footer, className = "", asideClassName = "" }: { children: ReactNode; aside?: ReactNode; footer?: ReactNode; className?: string; asideClassName?: string }) {
  return (
    <div className={`mx-auto grid max-w-[var(--page-max-reading)] gap-8 pb-14 pt-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 lg:pt-0 2xl:grid-cols-[minmax(0,1fr)_340px] ${className}`}>
      <div className="min-w-0">{children}</div>
      {aside && <aside className={`min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start ${asideClassName}`}>{aside}</aside>}
      {footer && <div className="min-w-0 lg:col-span-2">{footer}</div>}
    </div>
  );
}

/**
 * Long reads (articles, terms, privacy): responsive multi-column layout for reading experiences.
 * - When both left and right rails exist: 3-column layout on 2xl (left facts, middle text, right notes).
 * - When only right rail exists: clean 2-column layout (no empty phantom left column) expanding gracefully on widescreen.
 * - When neither rail exists: single centered reading column.
 */
export function ArticleLayout({
  children,
  left,
  right,
  railTop = "top-20",
  className = "",
  contentClassName = "",
}: {
  children: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  railTop?: string;
  className?: string;
  contentClassName?: string;
}) {
  const hasLeft = Boolean(left);
  const hasRight = Boolean(right);

  // 1. Both Left and Right rails provided (e.g. item.tsx, library-article.tsx)
  if (hasLeft && hasRight) {
    return (
      <div className={`w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-x-10 2xl:grid-cols-[260px_minmax(0,1fr)_320px] 2xl:gap-x-12 ${className}`}>
        <aside className="hidden 2xl:block">
          <div className={`sticky ${railTop} max-w-[260px] space-y-8`}>{left}</div>
        </aside>
        <div className="min-w-0">
          <div className={`mx-auto max-w-[840px] 2xl:max-w-[940px] ${contentClassName}`}>{children}</div>
        </div>
        <aside className="hidden lg:block">
          <div className={`sticky ${railTop} ml-auto w-full max-w-[280px] 2xl:max-w-[320px] space-y-8`}>{right}</div>
        </aside>
      </div>
    );
  }

  // 2. Only Right rail provided (e.g. library-article.tsx with TOC and verification)
  if (!hasLeft && hasRight) {
    return (
      <div className={`w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-x-10 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px] 2xl:gap-x-12 ${className}`}>
        <div className="min-w-0">
          <div className={`mx-auto max-w-[880px] 2xl:max-w-[1000px] ${contentClassName}`}>{children}</div>
        </div>
        <aside className="hidden lg:block">
          <div className={`sticky ${railTop} w-full max-w-[320px] 2xl:max-w-[360px] space-y-8`}>{right}</div>
        </aside>
      </div>
    );
  }

  // 3. Only Left rail provided
  if (hasLeft && !hasRight) {
    return (
      <div className={`w-full grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-x-10 xl:grid-cols-[320px_minmax(0,1fr)] 2xl:gap-x-12 ${className}`}>
        <aside className="hidden lg:block">
          <div className={`sticky ${railTop} w-full max-w-[320px] space-y-8`}>{left}</div>
        </aside>
        <div className="min-w-0">
          <div className={`mx-auto max-w-[880px] 2xl:max-w-[1000px] ${contentClassName}`}>{children}</div>
        </div>
      </div>
    );
  }

  // 4. Neither rail provided
  return (
    <div className={`w-full ${className}`}>
      <div className={`mx-auto max-w-[880px] xl:max-w-[1000px] 2xl:max-w-[1100px] ${contentClassName}`}>
        {children}
      </div>
    </div>
  );
}

/** A titled block in an article rail: a hairline, a small grey title, then the content; no card. */
export function RailSection({ title, children, className = "" }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border-t border-line pt-3.5 ${className}`}>
      <h2 className="text-[12px] font-semibold text-ink-3">{title}</h2>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

/** A small titled card in a reading page's aside. */
export function AsideCard({ title, children, className = "" }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** "完整榜单 →" style link used in card headers. */
export function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-0.5 whitespace-nowrap text-[12px] font-semibold text-accent hover:text-accent-ink">
      {children}
      <IconChevronRight size={13} />
    </Link>
  );
}

/** Quiet empty / unavailable state inside a card or list. */
export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="text-[15px] font-semibold text-ink-2">{title}</div>
      {children && <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-4">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
