import { titled } from "./lib/seo";
import { SITE } from "@aihot/industry/site";
import { localeFromPathname, stripLocale } from "./i18n/locale";
import { t } from "./i18n/messages";
import { useT, useLocalize } from "./i18n/use-locale";
import {
  isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData, useLocation, useNavigation, useRouteError, useRouteLoaderData,
  type ShouldRevalidateFunction,
} from "react-router";
import type { ReactNode } from "react";
import type { Route } from "./+types/root";
import "./app.css";
import { SiteFooter, TopNav } from "./components/shell/SiteChrome";
import { MobileTabBar } from "./components/shell/MobileTabBar";
import { BackToTop, NavigationProgress } from "./components/shell/Chrome";
import { Mark } from "./components/Logo";
import { buttonClass } from "./components/ui/Controls";
import { THEME_BOOT_SCRIPT } from "./lib/local-state";
import { apiGet } from "./lib/api.server";
import { useHydratedFlag } from "./lib/hydration";
import { MemberProvider } from "./lib/member";
import { MemberModal } from "./components/member/MemberModal";
import { SourcePreferencesProvider } from "./lib/source-preferences";
import { SourceSubscriptionDrawer } from "./components/member/SourceSubscriptionDrawer";
import { AudioProvider } from "./components/audio/AudioContext";
import { GlobalAudioBar } from "./components/audio/GlobalAudioBar";
import { useAudio } from "./components/audio/AudioContext";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico?v=20261012", sizes: "any" },
  { rel: "icon", type: "image/png", href: "/icon.png?v=20261012" },
  { rel: "apple-touch-icon", href: "/apple-icon.png?v=20261012" },
  { rel: "manifest", href: "/manifest.webmanifest" },
  { rel: "alternate", type: "application/rss+xml", title: `${SITE.nameZh} — 精选`, href: "/feed.xml" },
];

interface SiteMeta {
  changelogVersion: string | null;
}

export async function loader({ request }: Route.LoaderArgs) {
  try {
    return await apiGet<SiteMeta>("/api/site/meta", { signal: request.signal });
  } catch {
    return { changelogVersion: null } satisfies SiteMeta;
  }
}

export const shouldRevalidate: ShouldRevalidateFunction = () => false;

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const lang = localeFromPathname(pathname) === "en" ? "en" : "zh-CN";
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#FAF9F6" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#151514" />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration getKey={(location) => location.key} />
        <Scripts />
      </body>
    </html>
  );
}

/** Only a page nobody matched falls back to this; every page names itself. */
export function meta({ error, location }: Route.MetaArgs) {
  if (!error) return [];
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const locale = localeFromPathname(location.pathname);
  return [{ title: titled(notFound ? t(locale, "chrome.pageMissing") : t(locale, "chrome.errorTitle"), locale) }, { name: "robots", content: "noindex" }];
}

/** Widescreen-first consistent container layout: header, main content, and footer
    share the exact same max-width and lateral padding for perfect alignment. */
function frameClass(pathname: string): string {
  const path = stripLocale(pathname);
  if (/^\/(daily|weekly|monthly)(\/|$)/.test(path)) return "w-full px-4 lg:px-0";
  if (path.startsWith("/leaderboard") || path.startsWith("/codex-reset")) {
    return "mx-auto w-full max-w-[var(--page-max-wide)] px-4 sm:px-6 lg:px-8";
  }
  if (path === "/" || path === "/all") {
    return "mx-auto w-full max-w-[1200px] 2xl:max-w-[1320px] px-5 md:px-8";
  }
  return "mx-auto w-full max-w-[1600px] 2xl:max-w-[1800px] px-4 sm:px-6 lg:px-8";
}

/** Top bar, centred column and phone tab bar around a page (or an error). */
function SiteShell({ changelogVersion, children }: { changelogVersion: string | null; children: ReactNode }) {
  const navigation = useNavigation();
  const { pathname } = useLocation();
  const tr = useT();
  const { isMiniPlayerVisible } = useAudio();
  // 64px clears the 54px tab bar. The mini player is 60px and sits on top of that bar.
  const pad = isMiniPlayerVisible
    ? "pb-[calc(124px+env(safe-area-inset-bottom))] lg:pb-16"
    : "pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0";
  return (
    <div className={`site flex min-h-dvh flex-col ${pad}`}>
      <NavigationProgress active={navigation.state === "loading"} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">
        {tr("chrome.skip")}
      </a>
      <TopNav />
      <main id="main" className="min-w-0 flex-1 lg:pb-4">
        <div className={frameClass(pathname)}>{children}</div>
      </main>
      <SiteFooter />
      <MobileTabBar changelogVersion={changelogVersion} />
      <BackToTop />
    </div>
  );
}

export default function App() {
  const meta = useLoaderData<typeof loader>();
  useHydratedFlag();
  const { pathname } = useLocation();
  // The admin has its own chrome.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <Outlet />;
  return (
    <MemberProvider>
      <AudioProvider>
        <SourcePreferencesProvider>
          <SiteShell changelogVersion={meta.changelogVersion}>
            <Outlet />
          </SiteShell>
          <GlobalAudioBar />
          <MemberModal />
          <SourceSubscriptionDrawer />
        </SourcePreferencesProvider>
      </AudioProvider>
    </MemberProvider>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const site = useRouteLoaderData<typeof loader>("root");
  const { pathname } = useLocation();
  const tr = useT();
  const l = useLocalize();
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const notFound = status === 404;
  const body = (
    <div className="flex min-h-[70vh] items-center justify-center px-2 py-16">
      <div className="max-w-sm text-center">
        <Mark size={40} className="mx-auto mb-5" />
        <div className="mono text-[12px] text-ink-4">{status}</div>
        <h1 className="mt-1.5 text-[20px] font-bold text-ink">{notFound ? tr("chrome.notFoundTitle") : tr("chrome.errorTitle")}</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
          {notFound ? tr("chrome.notFoundBody") : tr("chrome.errorBody")}
        </p>
        <div className="mt-6 flex justify-center gap-2.5">
          <Link to={l("/")} className={buttonClass("primary")}>
            {tr("chrome.backFeatured")}
          </Link>
          <Link to={l("/all")} className={buttonClass("secondary")}>
            {tr("chrome.browseAll")}
          </Link>
        </div>
      </div>
    </div>
  );
  // Admin errors stay inside the admin's own chrome.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return body;
  return (
    <MemberProvider>
      <AudioProvider>
        <SiteShell changelogVersion={site?.changelogVersion ?? null}>{body}</SiteShell>
      </AudioProvider>
    </MemberProvider>
  );
}
