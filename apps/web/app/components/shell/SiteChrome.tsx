import { SITE, siteBrand } from "@aihot/industry/site";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { IconBookmark, IconClose, IconMenu } from "../icons";
import { Wordmark } from "../Logo";
import { FOOTER_LEGAL, FOOTER_PLACES, TOP_NAV, TOP_NAV_MORE, tabIsActive } from "./nav";
import { ThemeSwitch } from "./ThemeSwitch";
import { MemberNavButton } from "../member/MemberNavButton";
import { localize, localeFromPathname } from "../../i18n/locale";
import { useLocale, useLocalize, useT } from "../../i18n/use-locale";

function persistLocaleCookie(locale: "zh" | "en") {
  if (typeof document === "undefined") return;
  document.cookie = `quantara_lang=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function LanguageSwitch() {
  const { pathname, search, hash } = useLocation();
  const locale = localeFromPathname(pathname);
  const here = pathname + search + hash;
  const item = "rounded-full px-1.5 py-1 text-[12px] font-semibold sm:px-2";
  return (
    <div className="flex items-center rounded-full border border-line bg-bg-sunk p-0.5 text-ink-3">
      <Link
        to={localize(here, "zh")}
        onClick={() => persistLocaleCookie("zh")}
        data-keep-href=""
        hrefLang="zh-CN"
        aria-current={locale === "zh" ? "page" : undefined}
        className={`${item} ${locale === "zh" ? "bg-surface text-ink" : "hover:text-ink"}`}
      >
        中文
      </Link>
      <Link
        to={localize(here, "en")}
        onClick={() => persistLocaleCookie("en")}
        hrefLang="en"
        aria-current={locale === "en" ? "page" : undefined}
        className={`${item} ${locale === "en" ? "bg-surface text-ink" : "hover:text-ink"}`}
      >
        EN
      </Link>
    </div>
  );
}

function TopLink({ to, label, end }: { to: string; label: string; end?: boolean }) {
  const l = useLocalize();
  const { pathname } = useLocation();
  const on = tabIsActive({ to, label, labelKey: "nav.featured", icon: () => null, end }, pathname);
  if (to === "/pro") {
    return (
      <Link
        to={l(to)}
        prefetch="intent"
        aria-current={on ? "page" : undefined}
        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold tracking-[0.04em] transition-colors ${
          on
            ? "bg-accent text-accent-contrast"
            : "border border-accent/30 bg-accent-soft text-accent-ink hover:border-accent/50"
        }`}
      >
        <span className={`size-1.5 rounded-full ${on ? "bg-accent-contrast" : "bg-accent"}`} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }
  return (
    <Link
      to={l(to)}
      prefetch="intent"
      aria-current={on ? "page" : undefined}
      className={`shrink-0 py-5 text-[14.5px] transition-colors ${on ? "font-semibold text-ink" : "font-medium text-ink-3 hover:text-ink"}`}
    >
      {label}
    </Link>
  );
}

function MoreDropdown({ items }: { items: typeof TOP_NAV_MORE }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { pathname } = useLocation();
  const isActive = items.some((item) => tabIsActive(item, pathname));
  const tr = useT();
  const l = useLocalize();

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpen(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (items.length === 0) return null;

  return (
    <div
      className="relative shrink-0"
      ref={ref}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1 py-5 text-[14.5px] transition-colors cursor-pointer ${
          isActive || open ? "font-semibold text-ink" : "font-medium text-ink-3 hover:text-ink"
        }`}
        aria-expanded={open}
      >
        <span>{tr("nav.more")}</span>
        <svg
          className={`size-3 text-ink-4 transition-transform duration-200 ${open ? "rotate-180 text-ink" : ""}`}
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="M2 3.5L5 6.5L8 3.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full -mt-2 z-50 min-w-[176px] rounded-xl border border-line bg-raised p-1.5 shadow-[var(--shadow-pop)]">
          {items.map((item) => {
            const on = tabIsActive(item, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={l(item.to)}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] transition-colors ${
                  on ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <span className={on ? "text-accent" : "text-ink-4"}><Icon size={15} /></span>
                <span>{tr(item.labelKey)}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Sticky frosted bar. Links show from the desktop breakpoint; phones keep the bottom tabs + mobile drawer. */
export function TopNav() {
  const { pathname } = useLocation();
  const tr = useT();
  const l = useLocalize();
  const brand = siteBrand(useLocale());
  const starred = tabIsActive({ to: "/starred", label: "", labelKey: "nav.starred", icon: () => null }, pathname);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-[14px]">
      <div className="mx-auto flex h-16 max-w-[1600px] 2xl:max-w-[1800px] items-center gap-2 px-4 sm:px-6 lg:gap-6 lg:px-8">
        <button
          type="button"
          onClick={() => setDrawerOpen((prev) => !prev)}
          aria-expanded={drawerOpen}
          aria-label={tr("chrome.mainNav")}
          className="grid size-9 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-bg-sunk hover:text-ink lg:hidden"
        >
          {drawerOpen ? <IconClose size={18} /> : <IconMenu size={18} />}
        </button>
        <Link to={l("/")} className="shrink-0 text-ink" aria-label={brand}>
          <Wordmark />
        </Link>
        <nav className="hidden min-w-0 flex-1 items-center gap-4 lg:flex xl:gap-6" aria-label={tr("chrome.mainNav")}>
          {TOP_NAV.map((item) => (
            <TopLink key={item.to} to={item.to} label={tr(item.labelKey)} end={item.end} />
          ))}
          <MoreDropdown items={TOP_NAV_MORE} />
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2.5">
          <LanguageSwitch />
          <MemberNavButton />
          <Link
            to={l("/starred")}
            prefetch="intent"
            aria-current={starred ? "page" : undefined}
            aria-label={tr("nav.starred")}
            title={tr("nav.starred")}
            className={`grid size-9 place-items-center rounded-full transition-colors ${starred ? "text-ink" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"}`}
          >
            <IconBookmark size={16} filled={starred} />
          </Link>
          {/* Phones keep appearance on 更多. The 108px switch overflows a 390px header. */}
          <div className="hidden sm:block">
            <ThemeSwitch className="w-[108px]" />
          </div>
        </div>
      </div>

      {drawerOpen && (
        <div className="border-t border-line bg-surface/98 px-4 py-4 shadow-[var(--shadow-pop)] backdrop-blur lg:hidden">
          <nav aria-label={tr("chrome.mainNav")} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {TOP_NAV.map((item) => {
                const on = tabIsActive(item, pathname);
                const Icon = item.icon;
                const isPro = item.to === "/pro";
                return (
                  <Link
                    key={item.to}
                    to={l(item.to)}
                    onClick={() => setDrawerOpen(false)}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-control px-3 py-2.5 text-[13.5px] transition-colors ${
                      isPro
                        ? on
                          ? "bg-accent font-semibold text-accent-contrast"
                          : "border border-accent/30 bg-accent-soft font-semibold text-accent-ink"
                        : on
                        ? "bg-bg-sunk font-semibold text-ink"
                        : "bg-surface-2/60 font-medium text-ink-2 hover:bg-bg-sunk hover:text-ink"
                    }`}
                  >
                    <Icon size={15} />
                    <span>{tr(item.labelKey)}</span>
                  </Link>
                );
              })}
            </div>

            <div className="border-t border-line-soft pt-3">
              <div className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4">
                {tr("nav.more")}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {TOP_NAV_MORE.map((item) => {
                  const on = tabIsActive(item, pathname);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={l(item.to)}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                        on ? "bg-accent-soft font-semibold text-accent" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                      }`}
                    >
                      <Icon size={14} />
                      <span className="truncate">{tr(item.labelKey)}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

const footerLink = "text-[13px] text-ink-3 transition-colors hover:text-ink";

export function SiteFooter() {
  const tr = useT();
  const l = useLocalize();
  const brand = siteBrand(useLocale());
  const email = typeof SITE.contactEmail === "string" && SITE.contactEmail.includes("@") ? SITE.contactEmail : null;
  const year = new Date().getFullYear();
  return (
    <footer className="mt-8 border-t border-line-soft">
      <div className="mx-auto w-full max-w-[1600px] 2xl:max-w-[1800px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
            <Link to={l("/")} className="shrink-0 text-ink" aria-label={brand}>
              <Wordmark size={20} />
            </Link>
            <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label={tr("footer.places")}>
              {FOOTER_PLACES.map((item) => (
                <Link key={item.to} to={l(item.to)} className={footerLink}>
                  {tr(item.labelKey)}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link to={l("/sponsor")} className="text-[13px] font-medium text-ink transition-colors hover:text-ink-2">
              {tr("footer.sponsor")}
            </Link>
            {email && (
              <a href={`mailto:${email}`} className={footerLink}>
                {email}
              </a>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-line-soft py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-4">
            {SITE.icp && (
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-ink-2">
                {SITE.icp}
              </a>
            )}
            <span>©{year} {SITE.organization.name}</span>
            <span aria-hidden="true">·</span>
            <Link to={l("/about")} className="text-ink-3 transition-colors hover:text-ink">
              {tr("footer.curatorCredit")}
            </Link>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label={tr("footer.legal")}>
            {FOOTER_LEGAL.map((item) => (
              <Link key={item.labelKey} to={l(item.to)} className="text-[12.5px] text-ink-4 transition-colors hover:text-ink">
                {tr(item.labelKey)}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
