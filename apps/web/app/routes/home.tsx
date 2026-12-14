import { useState } from "react";
import { data as withHeaders, Link, redirect, useLoaderData, useNavigate } from "react-router";
import type { Route } from "./+types/home";
import type { TimelineResponse } from "@aihot/contracts/site";
import { CATEGORY_KEYS, CATEGORY_LABELS, isCategoryKey, isChannelKey } from "@aihot/contracts/taxonomy";
import { loadOr404, queryString, releaseBoundCache } from "../lib/api.server";
import { listPath, organizationLd, readerMeta } from "../lib/seo";
import { CATEGORY_LABELS_EN, localizedPath } from "../i18n/locale";
import { homeFilterLine, t } from "../i18n/messages";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { Timeline } from "../features/feed/Timeline";
import { HomeLead, HomeValueBanner } from "../features/feed/HomeHero";
import { IconSearch } from "../components/icons";
import { beijingDate } from "../lib/format";
import { CUSTOM_RULES_COOKIE_KEY, MUTED_COOKIE_KEY, useSourcePreferences } from "../lib/source-preferences";

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rawVal] = part.split("=");
    const key = rawKey?.trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(rawVal.join("=").trim());
      } catch {
        cookies[key] = rawVal.join("=").trim();
      }
    }
  }
  return cookies;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q");
  // Search lives on /all; keep the parameters so old links still land on results.
  if (q && q.trim()) throw redirect(localizedPath(request, `/all${url.search}`));
  const channelParam = url.searchParams.get("channel") ?? "all";
  if (channelParam === "x") throw redirect(localizedPath(request, `/all${url.search}`));
  const categoryParam = url.searchParams.get("category");
  const channel = isChannelKey(channelParam) ? channelParam : "all";
  const category = categoryParam && isCategoryKey(categoryParam) ? categoryParam : null;
  const tag = url.searchParams.get("tag")?.trim() || null;

  const cookieHeader = request.headers.get("cookie");
  const cookies = parseCookies(cookieHeader);
  const cookieMuted = cookies[MUTED_COOKIE_KEY]
    ? cookies[MUTED_COOKIE_KEY].split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const rulesCookie = cookies[CUSTOM_RULES_COOKIE_KEY];
  let customRules: Record<string, { a?: number; s?: number; al?: string[]; de?: string[] }> = {};
  if (rulesCookie) {
    try {
      customRules = JSON.parse(rulesCookie);
    } catch {}
  }
  const extraExcludes = Object.entries(customRules)
    .filter(([_, r]) => {
      if (r.s) return true;
      if (category && r.de && r.de.includes(category)) return true;
      if (r.al && r.al.length > 0 && (!category || !r.al.includes(category))) return true;
      return false;
    })
    .map(([id]) => id);

  const baseExcludes = Array.from(new Set([...cookieMuted, ...extraExcludes]));

  const excludeParam = url.searchParams.get("excludeSources");
  const excludeSources = excludeParam !== null
    ? excludeParam.split(",").map((s) => s.trim()).filter(Boolean)
    : baseExcludes;

  const includeSources = url.searchParams.get("includeSources")
    ? url.searchParams.get("includeSources")!.split(",").map((s) => s.trim()).filter(Boolean)
    : null;

  const isEn = url.pathname === "/en" || url.pathname.startsWith("/en/");
  const upstream = new Headers();
  const data = await loadOr404<TimelineResponse>(
    `/api/site/timeline${queryString({
      channel: channel === "all" ? null : channel,
      category,
      tag,
      locale: isEn ? "en" : null,
      excludeSources: excludeSources.length > 0 ? excludeSources.join(",") : null,
      includeSources: includeSources && includeSources.length > 0 ? includeSources.join(",") : null,
    })}`,
    { responseHeaders: upstream, signal: request.signal, request }
  );

  const hasCustomSources = excludeSources.length > 0 || (includeSources && includeSources.length > 0);
  const cacheHeader = hasCustomSources
    ? { "cache-control": "private, no-cache, no-store, must-revalidate" }
    : releaseBoundCache(data.refreshAt, 60, Date.now(), upstream);

  return withHeaders({ data, filters: { channel, category, tag, topic: null } }, { headers: cacheHeader });
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const f = loaderData?.filters;
  const path = listPath("/", { channel: f && f.channel !== "all" ? f.channel : null, category: f?.category, tag: f?.tag });
  return readerMeta(location.pathname, { path, jsonLd: stripHome(path) ? organizationLd() : undefined });
}

function stripHome(path: string): boolean {
  return path === "/" || path === "";
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export default function Home() {
  const { data, filters } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  const l = useLocalize();
  const navigate = useNavigate();
  const [feedMode, setFeedMode] = useState<"all" | "following">("all");
  const { followingCount, openDrawer } = useSourcePreferences();

  const filtered = filters.channel !== "all" || filters.category !== null || !!filters.tag;
  const today = beijingDate(Date.now());
  const todayCount = data.dayCounts[today] ?? null;

  const buildUrl = (nextCat: string | null, nextChannel: string) => {
    const sp = new URLSearchParams();
    if (nextChannel && nextChannel !== "all") sp.set("channel", nextChannel);
    if (nextCat) sp.set("category", nextCat);
    const qs = sp.toString();
    return l(qs ? `/?${qs}` : "/");
  };

  return (
    <div className="pb-16">
      {/* Quiet single-row filter bar matching code_artifact.html */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6 pt-8 sm:pt-9">
        <div className="flex flex-wrap items-baseline gap-6">
          <button
            type="button"
            onClick={() => setFeedMode("all")}
            className={`border-b-[1.5px] pb-1 text-[14px] transition-colors ${
              feedMode === "all"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-ink-4 hover:text-ink-3"
            }`}
          >
            {isEn ? "All Curated" : "全网精选"}
          </button>
          <button
            type="button"
            onClick={() => setFeedMode("following")}
            className={`border-b-[1.5px] pb-1 text-[14px] transition-colors ${
              feedMode === "following"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-ink-4 hover:text-ink-3"
            }`}
          >
            {isEn ? "Following" : "我的关注"}
            {followingCount > 0 && <span className="ml-1.5 text-[12px] text-ink-4">{followingCount}</span>}
          </button>
          <span className="text-[13px] tracking-[0.01em] text-ink-4" suppressHydrationWarning>
            {filters.tag ? `#${filters.tag} · ` : ""}
            {homeFilterLine(locale, todayCount, filtered)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
            <span>{isEn ? "Topic" : "领域"}</span>
            <select
              aria-label={isEn ? "Filter by domain" : "按领域筛选"}
              value={filters.category ?? "all"}
              onChange={(e) => {
                const v = e.target.value;
                navigate(buildUrl(v === "all" ? null : v, "all"));
              }}
              className="cursor-pointer border-none bg-transparent px-1 py-0.5 text-[13px] text-ink outline-none"
            >
              <option value="all">{isEn ? "All" : "全部"}</option>
              {CATEGORY_KEYS.map((k) => (
                <option key={k} value={k}>
                  {(isEn && CATEGORY_LABELS_EN[k]) || CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
            <span>{isEn ? "Source" : "信源"}</span>
            <select
              aria-label={isEn ? "Filter by channel" : "按信源筛选"}
              value={filters.channel === "firstParty" ? "firstParty" : "all"}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "x") {
                  navigate(l("/all?channel=x"));
                } else {
                  navigate(buildUrl(null, v));
                }
              }}
              className="cursor-pointer border-none bg-transparent px-1 py-0.5 text-[13px] text-ink outline-none"
            >
              <option value="all">{isEn ? "All" : "全部"}</option>
              <option value="firstParty">{isEn ? "First-Party" : "一手信源"}</option>
              <option value="x">{isEn ? "X Feeds" : "X 动态"}</option>
            </select>
          </label>

          <div className="flex items-center gap-1.5 text-[12.5px]">
            <Link
              to={l("/hot")}
              className="rounded-full border border-line-soft bg-surface-2/60 px-2.5 py-1 text-ink-3 transition-colors hover:border-line hover:text-ink"
            >
              {t(locale, "nav.hot")}
            </Link>
            <Link
              to={l("/all")}
              className="rounded-full border border-line-soft bg-surface-2/60 px-2.5 py-1 text-ink-3 transition-colors hover:border-line hover:text-ink"
            >
              {t(locale, "nav.all")}
            </Link>
            <Link
              to={l("/topics")}
              className="rounded-full border border-line-soft bg-surface-2/60 px-2.5 py-1 text-ink-3 transition-colors hover:border-line hover:text-ink"
            >
              {t(locale, "nav.topics")}
            </Link>
          </div>

          <button
            type="button"
            onClick={openDrawer}
            className="text-[13px] text-ink-3 transition-colors hover:text-ink"
          >
            {isEn ? "Sources" : "订阅"}
          </button>

          <Link
            to={l("/all")}
            title={t(locale, "chrome.searchLabel")}
            aria-label={t(locale, "chrome.searchLabel")}
            className="inline-flex size-7 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-bg-sunk hover:text-ink"
          >
            <IconSearch size={15} />
          </Link>
        </div>
      </div>

      {/* Restrained Value Proposition Banner for cold/anonymous visitors */}
      <HomeValueBanner />

      {/* Frameless Editorial Hero Spread */}
      <HomeLead cards={data.cards} hot={data.hot} dayCounts={data.dayCounts} />

      {/* Quiet Editorial Feed */}
      <section className="pt-8">
        <Timeline
          initial={data}
          filters={data.filters}
          feedMode={feedMode}
          onFeedModeChange={setFeedMode}
          hideFilterBar
        />
      </section>
    </div>
  );
}
