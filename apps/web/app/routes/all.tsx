import { useEffect, useMemo, useState } from "react";
import { SITE, withSubject } from "@aihot/industry/site";
import { data as withHeaders, Link, useLoaderData, useNavigate, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/all";
import type { PoolResponse } from "@aihot/contracts/site";
import type { GithubTrendingResponse } from "@aihot/contracts/github-trending";
import { CATEGORY_KEYS, CATEGORY_LABELS, isCategoryKey, isChannelKey } from "@aihot/contracts/taxonomy";
import { loadOr404, queryString } from "../lib/api.server";
import { listPath, pageMeta } from "../lib/seo";
import { CategoryTabs, SearchField, SecondaryFilterBar } from "../features/feed/Filters";
import { PillTabs } from "../components/ui/Tabs";
import { DayList, Pagination } from "../features/feed/DayList";
import { EmptyState } from "../components/ui/Page";
import { RingMark } from "../components/Logo";
import { IconList } from "../components/icons";
import { CUSTOM_RULES_COOKIE_KEY, MUTED_COOKIE_KEY, useSourcePreferences } from "../lib/source-preferences";
import { CATEGORY_LABELS_EN } from "../i18n/locale";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";
import { GithubTrendingList } from "../features/feed/GithubTrendingList";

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
  const isGithubView = url.searchParams.get("view") === "github";

  if (isGithubView) {
    const since = url.searchParams.get("since") || "daily";
    const domain = url.searchParams.get("domain") || "all";
    const mode = url.searchParams.get("mode") || "momentum";
    const githubData = await loadOr404<GithubTrendingResponse>(
      `/api/site/github-trending${queryString({ since, domain, mode, limit: "80" })}`,
      { signal: request.signal, request }
    ).catch(() => ({
      items: [],
      total: 0,
      since: since as any,
      domain: domain as any,
      domains: [],
      mode: mode as any,
      updatedAt: new Date().toISOString(),
    }));

    return withHeaders(
      { isGithubView: true as const, githubData, data: null },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300" } }
    );
  }

  const channelParam = url.searchParams.get("channel") ?? "all";
  const categoryParam = url.searchParams.get("category");
  const channel = isChannelKey(channelParam) ? channelParam : "all";
  const category = categoryParam && isCategoryKey(categoryParam) ? categoryParam : null;
  const tag = url.searchParams.get("tag")?.trim() || null;
  const q = url.searchParams.get("q")?.trim().slice(0, 200) || null;
  const tab = url.searchParams.get("tab") === "relevance" ? "relevance" : null;
  const minScoreParam = url.searchParams.get("minScore");
  const minScore = minScoreParam ? Math.min(Math.max(Number(minScoreParam) || 0, 0), 100) : null;
  const sinceDaysParam = url.searchParams.get("sinceDays");
  const sinceDays = sinceDaysParam ? Math.min(Math.max(Number(sinceDaysParam) || 0, 0), 365) : null;
  // Legacy deep-paging parameters (deep, anchorAt) still open a normal page.
  const page = Math.min(Math.max(Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1), 50);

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
      if (r.a) return true;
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

  const data = await loadOr404<PoolResponse>(
    `/api/site/pool${queryString({
      channel: channel === "all" ? null : channel,
      category,
      tag,
      minScore: minScore ? String(minScore) : null,
      sinceDays: sinceDays ? String(sinceDays) : null,
      q,
      tab,
      page: page > 1 ? page : null,
      excludeSources: excludeSources.length > 0 ? excludeSources.join(",") : null,
      includeSources: includeSources && includeSources.length > 0 ? includeSources.join(",") : null,
    })}`,
    { signal: request.signal, busyRedirect: "/all/search-busy", request },
  );

  const hasCustomSources = excludeSources.length > 0 || (includeSources && includeSources.length > 0);
  const cacheControl = hasCustomSources
    ? "private, no-cache, no-store, must-revalidate"
    : "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

  return withHeaders({ isGithubView: false as const, githubData: null, data }, { headers: { "Cache-Control": cacheControl } });
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } } = {} as any) {
  const isEn = localeFromPathname(location?.pathname ?? "/all") === "en";
  if (loaderData?.isGithubView) {
    return pageMeta({
      title: isEn ? "GitHub Trending AI & Infra Repositories" : "GitHub Trending 实时热门开源项目",
      description: isEn
        ? "Curated real-time trending GitHub open-source repositories in AI infrastructure, LLM serving, and agent frameworks."
        : "精选 GitHub 实时热门 AI 基础设施、大模型微调推理与智能体开源项目，追踪 Star 飙升与架构突破。",
      path: isEn ? "/en/all?view=github" : "/all?view=github",
    });
  }
  const f = loaderData?.data?.filters;
  const q = f?.q;
  const page = loaderData?.data?.page ?? 1;
  return pageMeta({
    title: q ? (isEn ? `Search: ${q}` : `搜索：${q}`) : (isEn ? "All Updates" : `全部${withSubject("动态")}`),
    description: isEn
      ? `All AI updates indexed by ${SITE.nameEn}, filterable by category and tag with bilingual search.`
      : `${SITE.nameZh}收录的全部${withSubject("动态")}，可按类别与标签筛选，支持中英文搜索。`,
    path: listPath(isEn ? "/en/all" : "/all", { channel: f && f.channel !== "all" ? f.channel : null, category: f?.category, tag: f?.tag, q, tab: f?.tab === "relevance" ? "relevance" : null, page: page > 1 ? page : null }),
    noindex: !!q,
  });
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

function pageHref(params: URLSearchParams, page: number, feedMode?: "all" | "following", isEn?: boolean) {
  const sp = new URLSearchParams(params);
  sp.delete("deep");
  sp.delete("anchorAt");
  sp.delete("search");
  if (feedMode === "following") {
    sp.set("feed", "following");
  } else {
    sp.delete("feed");
  }
  if (page <= 1) sp.delete("page");
  else sp.set("page", String(page));
  const s = sp.toString();
  const base = isEn ? "/en/all" : "/all";
  return s ? `${base}?${s}` : base;
}

export default function AllPage() {
  const loaderResult = useLoaderData<typeof loader>();
  const { isGithubView, githubData, data } = loaderResult;
  const [params, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const locale = useLocale();
  const isEn = locale === "en";

  if (isGithubView && githubData) {
    return (
      <div className="pb-6">
        {/* Desktop Header */}
        <div className="hidden lg:block">
          <h1 className="text-[24px] font-semibold leading-[1.3] text-ink">
            {isEn ? "GitHub Trending AI & Infra Repositories" : "GitHub Trending 实时热门开源项目"}
          </h1>
          <div className="mb-4 mt-4 flex items-center justify-between gap-4">
            <CategoryTabs base="/all" category={null} channel="all" layoutId="all-cat-desk" className="min-w-0" />
          </div>
        </div>

        {/* Mobile Header */}
        <div className="lg:hidden">
          <div className="pb-3 pt-5">
            <h1 className="text-[22px] font-bold text-ink">
              {isEn ? "GitHub Trending" : "GitHub 实时热门"}
            </h1>
          </div>
          <div className="-mx-4 mt-2 border-b border-line-soft px-4 pb-3">
            <CategoryTabs base="/all" category={null} channel="all" layoutId="all-cat-mobile" size="sm" className="min-w-0" />
          </div>
        </div>

        <div className="mt-4">
          <GithubTrendingList initialData={githubData} />
        </div>
      </div>
    );
  }

  const [activeData, setActiveData] = useState<PoolResponse>(data!);
  const [isReplenishing, setIsReplenishing] = useState(false);

  // Sync activeData when SSR loader data updates (e.g. navigation / category change)
  useEffect(() => {
    if (data) setActiveData(data);
  }, [data]);

  const { followingSet, mutedSet, followingIds, mutedIds, followingCount, openDrawer } = useSourcePreferences();

  // Feed mode: "all" or "following"
  const urlFeed = params.get("feed");
  const [feedMode, setFeedMode] = useState<"all" | "following">(urlFeed === "following" ? "following" : "all");

  const setFeedModeAndUrl = (mode: "all" | "following") => {
    setFeedMode(mode);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (mode === "following") next.set("feed", "following");
      else next.delete("feed");
      next.delete("page");
      return next;
    });
  };

  const f = activeData.filters;
  const busy = (navigation.state === "loading" && navigation.location?.pathname === (isEn ? "/en/all" : "/all")) || isReplenishing;
  const keep = {
    channel: f.channel === "all" ? null : f.channel,
    category: f.category,
    tag: f.tag,
    minScore: f.minScore ? String(f.minScore) : null,
    sinceDays: f.sinceDays ? String(f.sinceDays) : null,
  };
  const searchTabHref = (tab: "time" | "relevance") => {
    const sp = new URLSearchParams(params);
    sp.delete("page");
    if (tab === "relevance") sp.set("tab", "relevance");
    else sp.delete("tab");
    const base = isEn ? "/en/all" : "/all";
    return `${base}?${sp}`;
  };
  const title = f.q ? (isEn ? `Search "${f.q}"` : `搜索“${f.q}”`) : f.tag ? `#${f.tag}` : null;
  const updated = new Date(activeData.freshness).toLocaleTimeString(isEn ? "en-US" : "zh-CN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" });

  // Replenishment sync: whenever mutedIds or feedMode/followingIds differ from activeData's query
  const desiredExclude = useMemo(() => [...mutedIds].sort(), [mutedIds]);
  const desiredInclude = useMemo(() => (feedMode === "following" ? [...followingIds].sort() : []), [feedMode, followingIds]);

  const currentExclude = useMemo(() => [...(activeData.filters.excludeSources || [])].sort(), [activeData.filters.excludeSources]);
  const currentInclude = useMemo(() => [...(activeData.filters.includeSources || [])].sort(), [activeData.filters.includeSources]);

  const excludeMatches = desiredExclude.join(",") === currentExclude.join(",");
  const includeMatches = desiredInclude.join(",") === currentInclude.join(",");

  useEffect(() => {
    if (feedMode === "following" && followingIds.length === 0) {
      return;
    }
    if (excludeMatches && includeMatches) {
      return;
    }

    const abort = new AbortController();
    setIsReplenishing(true);

    const baseFilters = data.filters;
    const page = data.page;
    const qParams = new URLSearchParams();
    if (baseFilters.channel && baseFilters.channel !== "all") qParams.set("channel", baseFilters.channel);
    if (baseFilters.category) qParams.set("category", baseFilters.category);
    if (baseFilters.tag) qParams.set("tag", baseFilters.tag);
    if (baseFilters.topic) qParams.set("topic", baseFilters.topic);
    if (baseFilters.minScore) qParams.set("minScore", String(baseFilters.minScore));
    if (baseFilters.sinceDays) qParams.set("sinceDays", String(baseFilters.sinceDays));
    if (baseFilters.q) qParams.set("q", baseFilters.q);
    if (baseFilters.tab && baseFilters.tab === "relevance") qParams.set("tab", baseFilters.tab);
    if (page > 1) qParams.set("page", String(page));

    if (desiredExclude.length > 0) {
      qParams.set("excludeSources", desiredExclude.join(","));
    }
    if (desiredInclude.length > 0) {
      qParams.set("includeSources", desiredInclude.join(","));
    }

    fetch(`/api/site/pool?${qParams.toString()}`, { signal: abort.signal })
      .then((res) => {
        if (!res.ok) throw new Error("pool fetch failed");
        return res.json();
      })
      .then((newData: PoolResponse) => {
        setActiveData(newData);
        setIsReplenishing(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.warn("Replenishment fetch failed", err);
          setIsReplenishing(false);
        }
      });

    return () => {
      abort.abort();
    };
  }, [
    excludeMatches,
    includeMatches,
    desiredExclude,
    desiredInclude,
    feedMode,
    followingIds.length,
    data.filters,
    data.page,
  ]);

  const displayItems = useMemo(() => {
    return activeData.items.filter((it) => {
      const srcId = it.source?.id;
      if (!srcId) return feedMode === "all";
      if (mutedSet.has(srcId)) return false;
      if (feedMode === "following") {
        return followingSet.has(srcId);
      }
      return true;
    });
  }, [activeData.items, feedMode, mutedSet, followingSet]);

  const navigate = useNavigate();
  const buildAllUrl = (patch: Record<string, string | null>) => {
    const sp = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    sp.delete("page");
    const qs = sp.toString();
    const base = isEn ? "/en/all" : "/all";
    return qs ? `${base}?${qs}` : base;
  };

  return (
    <div className="pb-16">
      {/* Editorial Alt Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 pt-8 sm:flex-row sm:items-end sm:justify-between sm:pt-10">
        <div>
          <h1 className="font-serif text-[28px] font-medium leading-[1.25] text-ink">
            {title ?? (isEn ? "All Updates" : `全部${withSubject("动态")}`)}
          </h1>
          {!f.q && (
            <p className="mt-1.5 text-[13.5px] text-ink-3">
              {isEn ? "Today: " : "今日更新 "}
              <span className="num">{activeData.todayCount}</span>
              {isEn ? " items · Updated at " : " 条 · 更新于 "}
              <span className="num">{updated}</span>
            </p>
          )}
        </div>
        <div className="w-full sm:w-auto">
          <SearchField variant="track" defaultValue={f.q ?? ""} keep={keep} />
        </div>
      </div>

      {/* Quiet Single-Row Filter Bar matching code_artifact.html */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4">
        <div className="flex flex-wrap items-baseline gap-6">
          <button
            type="button"
            onClick={() => setFeedModeAndUrl("all")}
            className={`border-b-[1.5px] pb-1 text-[14px] transition-colors ${
              feedMode === "all"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-ink-4 hover:text-ink-3"
            }`}
          >
            {isEn ? "All Updates" : "全部动态"}
          </button>
          <button
            type="button"
            onClick={() => setFeedModeAndUrl("following")}
            className={`border-b-[1.5px] pb-1 text-[14px] transition-colors ${
              feedMode === "following"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-ink-4 hover:text-ink-3"
            }`}
          >
            {isEn ? "Following" : "我的关注"}
            {followingCount > 0 && <span className="ml-1.5 text-[12px] text-ink-4">{followingCount}</span>}
          </button>
          <button
            type="button"
            onClick={openDrawer}
            className="text-[13px] text-ink-3 transition-colors hover:text-ink"
          >
            {isEn ? "Manage Subscriptions" : "信源订阅管理"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
            <span>{isEn ? "Topic" : "领域"}</span>
            <select
              aria-label={isEn ? "Filter by domain" : "按领域筛选"}
              value={f.category ?? "all"}
              onChange={(e) => {
                const v = e.target.value;
                navigate(buildAllUrl({ category: v === "all" ? null : v, channel: null, view: null }));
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
            <span>{isEn ? "Channel" : "频道"}</span>
            <select
              aria-label={isEn ? "Filter by channel" : "按频道筛选"}
              value={isGithubView ? "github" : f.channel}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "github") {
                  navigate(buildAllUrl({ view: "github", channel: null, category: null }));
                } else {
                  navigate(buildAllUrl({ channel: v === "all" ? null : v, view: null, category: null }));
                }
              }}
              className="cursor-pointer border-none bg-transparent px-1 py-0.5 text-[13px] text-ink outline-none"
            >
              <option value="all">{isEn ? "All" : "全部"}</option>
              <option value="firstParty">{isEn ? "First-Party" : "一手信源"}</option>
              <option value="x">{isEn ? "X Feeds" : "X 动态"}</option>
              <option value="github">GitHub Trending</option>
            </select>
          </label>
        </div>
      </div>

      <div className="pt-3">
        <SecondaryFilterBar base="/all" minScore={f.minScore} sinceDays={f.sinceDays} tag={f.tag} />
      </div>

      {f.q && (
        <div className="mb-3 mt-3 flex flex-wrap items-center justify-between gap-2 lg:mt-0">
          <PillTabs
            size="xs"
            layoutId="all-search-sort"
            label={isEn ? "Sort by" : "搜索排序"}
            active={f.tab}
            items={(["time", "relevance"] as const).map((t) => ({
              key: t,
              label: t === "time" ? (isEn ? "Latest (Title & Summary)" : "最新（标题与摘要）") : (isEn ? "Full-text relevance" : "全文相关"),
              to: searchTabHref(t),
            }))}
          />
          <span className="text-[12px] text-ink-4">
            {isEn ? "Found " : "找到 "}
            <span className="num">{activeData.total >= 2000 ? "2000+" : activeData.total}</span>
            {isEn ? " items · Updated at " : " 条 · 更新于 "}
            <span className="num">{updated}</span>
          </span>
        </div>
      )}

      <div className={`transition-opacity duration-200 ${busy ? "opacity-50" : ""}`}>
        {feedMode === "following" && followingCount === 0 ? (
          <div className="my-8 rounded-2xl border border-dashed border-line-strong bg-bg-sunk/20 p-8 text-center">
            <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-surface text-ink-4 border border-line-soft">
              <IconList size={18} />
            </div>
            <h3 className="mb-1 font-serif text-[17px] font-bold text-ink">
              {isEn ? "You haven't followed any sources yet" : "你还没有关注任何信源"}
            </h3>
            <p className="mx-auto mb-5 max-w-sm text-[13px] leading-relaxed text-ink-4">
              {isEn
                ? "We index 250+ top AI labs, leading tech companies, and academic conference feeds. Pick your favorites to curate your personal timeline."
                : "系统已收录 250+ 家顶尖 AI 实验室、领军大厂与学术顶会官方源。自主挑选你感兴趣的信源，打造定制私人 Timeline。"}
            </p>
            <button
              type="button"
              onClick={openDrawer}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-[13px] font-medium text-white shadow-sm transition-transform active:scale-95 hover:opacity-90"
            >
              <span>{isEn ? "Select Sources to Follow" : "挑选关注信源"}</span>
              <span aria-hidden="true">&rarr;</span>
            </button>
          </div>
        ) : feedMode === "following" && followingCount > 0 && displayItems.length === 0 ? (
          <div className="my-8 rounded-2xl border border-line-soft bg-bg-sunk/20 p-8 text-center">
            <div className="mb-2 text-3xl">🔍</div>
            <h3 className="mb-1 font-serif text-[17px] font-bold text-ink">
              {isEn ? "No updates from followed sources on this page" : "当前页暂无已关注信源的动态"}
            </h3>
            <p className="mx-auto mb-5 max-w-md text-[13px] leading-relaxed text-ink-4">
              {isEn
                ? `You follow ${followingCount} sources, but page ${activeData.page} has no matching items. Flip to earlier pages or follow more sources.`
                : `你已关注了 ${followingCount} 个信源，但当前第 ${activeData.page} 页中暂无匹配内容。可翻页查看更早动态，或关注更多信源。`}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={openDrawer}
                className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-surface hover:opacity-90"
              >
                {isEn ? "Adjust Followed Sources" : "调整关注信源"}
              </button>
            </div>
          </div>
        ) : displayItems.length === 0 ? (
          <div className="mt-2 lg:card">
            <EmptyState
              title={isEn ? "No items found" : "没有找到相关内容"}
              action={
                f.q && f.tab === "time" ? (
                  <Link to={searchTabHref("relevance")} className="text-[13px] font-medium text-accent hover:underline">
                    {isEn ? "Try full-text relevance search" : "试试“全文相关”，连正文一起搜"}
                  </Link>
                ) : undefined
              }
            >
              {f.q ? (isEn ? "Try different keywords or clear filters." : "换个说法，或者去掉筛选再试。") : (isEn ? "No content under this filter." : "这个筛选下暂时没有内容。")}
            </EmptyState>
          </div>
        ) : (
          <DayList items={displayItems} todayCount={f.q || feedMode === "following" ? null : activeData.todayCount} showTags />
        )}
      </div>
      <Pagination page={activeData.page} pageCount={activeData.pageCount} href={(p) => pageHref(params, p, feedMode, isEn)} />
      {activeData.page >= 50 && (
        <p className="mt-4 text-center text-[12px] text-ink-4">
          {isEn ? "Up to 50 pages available. Use search or topics for older archives." : "最多提供 50 页，更早的内容请使用搜索或主题页。"}
        </p>
      )}
    </div>
  );
}

export function SearchBusy() {
  const locale = useLocale();
  const isEn = locale === "en";
  const l = useLocalize();
  return (
    <div className="mx-auto max-w-sm py-24 text-center">
      <RingMark className="mx-auto mb-5 size-10 text-accent" spinning />
      <h1 className="text-[20px] font-bold text-ink">{isEn ? "Search is busy" : "搜索有点忙"}</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-3">
        {isEn
          ? "High search traffic right now. Please wait a few seconds and try again. Feed browsing remains unaffected."
          : "现在搜索的人比较多，请稍等几秒再试。列表浏览不受影响。"}
      </p>
      <div className="mt-6 flex justify-center gap-2.5">
        <Link to={l("/all")} className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-[13.5px] font-medium text-accent-contrast hover:bg-accent-ink">
          {isEn ? "Browse All Updates" : "浏览全部动态"}
        </Link>
        <Link to={l("/")} className="inline-flex h-9 items-center rounded-full border border-line-strong bg-surface px-4 text-[13.5px] text-ink-2 hover:border-ink-4">
          {isEn ? "Back to Featured" : "回到精选"}
        </Link>
      </div>
    </div>
  );
}
