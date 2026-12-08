import { SITE } from "@aihot/industry/site";
import { FEATURES } from "@aihot/industry/features";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { readerMeta } from "../lib/seo";
import { useLocalize, useT } from "../i18n/use-locale";
import { t, type MessageKey } from "../i18n/messages";
import { localeFromPathname } from "../i18n/locale";
import { ThemeSwitch } from "../components/shell/ThemeSwitch";
import { IconApps, IconBookmark, IconChart, IconChevronRight, IconDoc, IconFlame, IconGlobe, IconGrid, IconHeart, IconHistory, IconMail, IconMessage, IconMoon, IconPlug, IconUsers, IconVideo } from "../components/icons";

/** Shared caches may keep this page for five minutes. */
export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

export function meta({ location }: { location: { pathname: string } }) {
  const locale = localeFromPathname(location.pathname);
  return readerMeta(location.pathname, { title: t(locale, "more.title"), path: "/more", noindex: true });
}

type Row = { to: string; label: MessageKey; icon: ReactNode };

const GROUPS: Array<{ title: MessageKey; rows: Row[] }> = [
  {
    title: "nav.groupContent",
    rows: [
      { to: "/sources", label: "nav.sources", icon: <IconGlobe size={18} /> },
      { to: "/library", label: "nav.library", icon: <IconDoc size={18} /> },
      { to: "/watch", label: "nav.watch", icon: <IconVideo size={18} /> },
      { to: "/interviews", label: "nav.interviews", icon: <IconUsers size={18} /> },
      { to: "/pro", label: "nav.proLong", icon: <IconMail size={18} /> },
      { to: "/products", label: "nav.products", icon: <IconApps size={18} /> },
      { to: "/topics", label: "nav.topicsIndex", icon: <IconGrid size={18} /> },
      ...(FEATURES.leaderboard ? [{ to: "/leaderboard", label: "nav.leaderboard" as const, icon: <IconChart size={18} /> }] : []),
      ...(FEATURES.codexResetMonitor ? [{ to: "/codex-reset", label: "nav.codex" as const, icon: <IconHistory size={18} /> }] : []),
      { to: "/agent", label: "nav.agent", icon: <IconPlug size={18} /> },
    ],
  },
  {
    title: "nav.groupPrefs",
    rows: [
      { to: "/hot", label: "nav.hot", icon: <IconFlame size={18} /> },
      { to: "/starred", label: "nav.starred", icon: <IconBookmark size={18} /> },
    ],
  },
  {
    title: "nav.groupSite",
    rows: [
      { to: "/about", label: "nav.about", icon: <IconHeart size={18} /> },
      { to: "/changelog", label: "nav.changelog", icon: <IconHistory size={18} /> },
      { to: "/feedback", label: "nav.feedback", icon: <IconMessage size={18} /> },
    ],
  },
];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <div className="px-4 pb-1 pt-3 text-[11.5px] text-ink-4">{title}</div>
      <ul className="divide-y divide-line-soft">{children}</ul>
    </section>
  );
}

export default function MorePage() {
  const tr = useT();
  const l = useLocalize();
  return (
    <div className="mx-auto max-w-[var(--page-max-reading)] pb-8">
      <h1 className="pb-4 pt-5 text-[22px] font-bold text-ink lg:pt-1">{tr("more.title")}</h1>
      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 2xl:grid-cols-3">
        {GROUPS.map((g) => (
          <Group key={g.title} title={tr(g.title)}>
            {g.rows.map((r) => (
              <li key={r.to}>
                <Link to={l(r.to)} className="flex h-[50px] items-center gap-3 px-4 text-[15px] font-medium text-ink transition-colors active:bg-bg-sunk lg:hover:bg-bg-sunk">
                  <span className="text-ink-3">{r.icon}</span>
                  <span className="flex-1">{tr(r.label)}</span>
                  <IconChevronRight size={16} className="text-ink-4" />
                </Link>
              </li>
            ))}
            {g.title === "nav.groupPrefs" && (
              <li className="flex h-[58px] items-center gap-3 px-4 text-[15px] font-medium text-ink">
                <span className="text-ink-3">
                  <IconMoon size={18} />
                </span>
                <span className="flex-1">{tr("chrome.appearance")}</span>
                <ThemeSwitch className="w-[124px]" />
              </li>
            )}
          </Group>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12px] text-ink-4">
        <Link to={l("/terms")} className="hover:text-ink-2">{tr("nav.terms")}</Link>
        <Link to={l("/privacy")} className="hover:text-ink-2">{tr("nav.privacy")}</Link>
        <a href="/feed.xml" className="hover:text-ink-2">RSS</a>
        {SITE.icp && <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-ink-2">{SITE.icp}</a>}
      </div>
    </div>
  );
}
