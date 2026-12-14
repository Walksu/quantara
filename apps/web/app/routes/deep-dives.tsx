import { useMemo, useState } from "react";
import { Link, redirect, useLoaderData, useSearchParams } from "react-router";
import type { Route } from "./+types/deep-dives";
import { SITE } from "@aihot/industry/site";
import type {
  ProductInsightSummary,
  ProductListResponse,
  ProductSourceType,
} from "@aihot/contracts/products";
import type { LibraryListItem, LibraryListResponse } from "@aihot/contracts/library";
import {
  INTERVIEW_CATEGORIES,
  type InterviewCategory,
  type InterviewDetail,
  type InterviewListResponse,
} from "@aihot/contracts/interviews";
import { EmptyState } from "../components/ui/Page";
import { PillTabs } from "../components/ui/Tabs";
import { Badge } from "../components/ui/Badge";
import { IconExternal } from "../components/icons";
import { Pagination } from "../features/feed/DayList";
import {
  EditorialArchiveList,
  EditorialGridSection,
  EditorialHero,
  EditorialMasthead,
  type EditorialItem,
  type EditorialTab,
} from "../components/editorial/EditorialShowcase";
import { resolveLexQiaomuInfo } from "../components/interview/lex-qiaomu";
import { loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { breadcrumbLd, collectionPageLd, listPath, pageMeta } from "../lib/seo";
import { localeFromPathname, localizedPath } from "../i18n/locale";
import { t } from "../i18n/messages";
import { useLocale, useLocalize } from "../i18n/use-locale";

export type DeepDiveTab = "products" | "library" | "interviews" | "watch";

function parseTab(raw: string | null): DeepDiveTab {
  if (raw === "library" || raw === "interviews" || raw === "watch" || raw === "products") {
    return raw;
  }
  return "products";
}

function cleanText(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const locale = localeFromPathname(url.pathname);
  const tab = parseTab(url.searchParams.get("tab"));
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);

  if (tab === "library") {
    const libraryData = await loadOr404<LibraryListResponse>(
      `/api/site/library${queryString({ page, locale })}`,
      { signal: request.signal, request }
    );
    if (page > libraryData.pageCount && libraryData.pageCount > 0) {
      const qs = libraryData.pageCount <= 1 ? "?tab=library" : `?tab=library&page=${libraryData.pageCount}`;
      throw redirect(localizedPath(request, `/deep-dives${qs}`));
    }
    return {
      tab: "library" as const,
      libraryData,
      productsData: null,
      interviewsData: null,
      watchData: null,
      featuredDetail: null,
      currentSourceType: "",
      currentMediaType: "",
      currentTag: "",
      currentQ: "",
      currentCategory: "all",
    };
  }

  if (tab === "interviews") {
    const category = (url.searchParams.get("category") || "all").trim();
    const interviewsData = await loadOr404<InterviewListResponse>(
      `/api/site/interviews${queryString({
        page,
        category: category && category !== "all" ? category : undefined,
      })}`,
      { signal: request.signal, request }
    );
    if (page > interviewsData.pageCount && interviewsData.pageCount > 0) {
      const sp = new URLSearchParams({ tab: "interviews" });
      if (interviewsData.pageCount > 1) sp.set("page", String(interviewsData.pageCount));
      if (category && category !== "all") sp.set("category", category);
      throw redirect(localizedPath(request, `/deep-dives?${sp.toString()}`));
    }
    return {
      tab: "interviews" as const,
      libraryData: null,
      productsData: null,
      interviewsData,
      watchData: null,
      featuredDetail: null,
      currentSourceType: "",
      currentMediaType: "",
      currentTag: "",
      currentQ: "",
      currentCategory: category,
    };
  }

  if (tab === "watch") {
    const watchData = await loadOr404<InterviewListResponse>(
      `/api/site/interviews${queryString({ page })}`,
      { signal: request.signal, request }
    );
    if (page > watchData.pageCount && watchData.pageCount > 0) {
      const qs = watchData.pageCount <= 1 ? "?tab=watch" : `?tab=watch&page=${watchData.pageCount}`;
      throw redirect(localizedPath(request, `/deep-dives${qs}`));
    }
    let featuredDetail: InterviewDetail | null = null;
    if (watchData.items.length > 0 && page === 1) {
      try {
        featuredDetail = await loadOr404<InterviewDetail>(
          `/api/site/interviews/${encodeURIComponent(watchData.items[0]!.id)}`,
          { signal: request.signal, request }
        );
      } catch {
        // Non-blocking fallback
      }
    }
    return {
      tab: "watch" as const,
      libraryData: null,
      productsData: null,
      interviewsData: null,
      watchData,
      featuredDetail,
      currentSourceType: "",
      currentMediaType: "",
      currentTag: "",
      currentQ: "",
      currentCategory: "all",
    };
  }

  // Default tab: products
  const sourceType = url.searchParams.get("sourceType") || "";
  const mediaType = url.searchParams.get("mediaType") || "";
  const tag = url.searchParams.get("tag") || "";
  const q = url.searchParams.get("q") || "";
  const isUnfilteredHome = !sourceType && !mediaType && !tag && !q && page === 1;

  const productsData = await loadOr404<ProductListResponse>(
    `/api/site/products${queryString({
      page,
      limit: isUnfilteredHome ? 24 : 12,
      sourceType: sourceType || undefined,
      mediaType: mediaType || undefined,
      tag: tag || undefined,
      q: q || undefined,
    })}`,
    { signal: request.signal, request }
  );

  if (page > productsData.pageCount && productsData.pageCount > 0) {
    const qs = productsData.pageCount <= 1 ? "" : `?page=${productsData.pageCount}`;
    throw redirect(localizedPath(request, `/deep-dives${qs}`));
  }

  return {
    tab: "products" as const,
    libraryData: null,
    productsData,
    interviewsData: null,
    watchData: null,
    featuredDetail: null,
    currentSourceType: sourceType,
    currentMediaType: mediaType,
    currentTag: tag,
    currentQ: q,
    currentCategory: "all",
  };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const locale = localeFromPathname(location.pathname);
  const isEn = locale === "en";
  const tab = loaderData?.tab ?? "products";
  const tabTitle =
    tab === "library"
      ? t(locale, "deepDives.tab.library")
      : tab === "interviews"
      ? t(locale, "deepDives.tab.interviews")
      : tab === "watch"
      ? t(locale, "deepDives.tab.watch")
      : t(locale, "deepDives.tab.products");

  const baseTitle = t(locale, "deepDives.title");
  const title = tab === "products" ? baseTitle : `${baseTitle} · ${tabTitle}`;
  const description = t(locale, "deepDives.description");
  const basePath = isEn ? "/en/deep-dives" : "/deep-dives";
  const page =
    loaderData?.productsData?.page ??
    loaderData?.libraryData?.page ??
    loaderData?.interviewsData?.page ??
    loaderData?.watchData?.page ??
    1;
  const path = listPath(basePath, {
    tab: tab === "products" ? null : tab,
    page: page > 1 ? page : null,
  });

  return pageMeta({
    title,
    description,
    path,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: baseTitle, path: basePath },
      ]),
      collectionPageLd(title, description, path, locale),
    ],
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

function productToEditorial(item: ProductInsightSummary, isEn: boolean): EditorialItem {
  const sourceLabel =
    item.sourceType === "original"
      ? isEn ? "Original" : "原创"
      : item.sourceType === "curated"
      ? isEn ? "Curated" : "精选"
      : isEn ? "Radar" : "动态";

  let metaTag: string | null = null;
  if (item.isProExclusive) {
    metaTag = isEn ? "PRO" : "PRO 独家";
  } else if (item.isSponsored) {
    metaTag = isEn ? "Sponsored" : "特邀拆解";
  } else if (item.category) {
    metaTag = item.category;
  }

  return {
    id: item.id,
    to: isEn ? `/en/products/${item.slug || item.id}` : `/products/${item.slug || item.id}`,
    title: item.title,
    summary: item.summary,
    coverUrl: item.coverUrl,
    author: item.sourceName ? `${item.author} · ${item.sourceName}` : item.author,
    date: item.publishedAt ? beijingDate(item.publishedAt) : null,
    eyebrow: sourceLabel,
    badge: item.videoDuration ? `▶ ${item.videoDuration}` : null,
    metaTag,
    note: item.curatorComment ? `${isEn ? "Curator's Take: " : "主理人点评："}${item.curatorComment}` : null,
  };
}

function pickProductSection(
  items: ProductInsightSummary[],
  sourceType: ProductSourceType,
  heroIds: Set<string>,
): ProductInsightSummary[] {
  const matching = items.filter((item) => item.sourceType === sourceType);
  const fresh = matching.filter((item) => !heroIds.has(item.id));
  const pool = fresh.length >= 4 ? fresh : [...fresh, ...matching.filter((item) => heroIds.has(item.id))];
  return pool.slice(0, 4);
}

function libraryToEditorial(item: LibraryListItem, isEn: boolean): EditorialItem {
  let metaTag: string | null = null;
  if (item.healthStatus === "caveat") {
    metaTag = isEn ? "Eco Shift" : "生态异动";
  } else if (item.healthStatus === "deprecated") {
    metaTag = isEn ? "Outdated" : "已过时";
  } else if (item.translationSlug) {
    metaTag = isEn ? "ZH Peer" : "EN Peer";
  }

  return {
    id: item.slug,
    to: isEn ? `/en/library/${item.slug}` : `/library/${item.slug}`,
    title: item.title,
    summary: item.summary,
    coverUrl: item.cover ? `/library/${item.slug}/media/${encodeURIComponent(item.cover)}` : null,
    author: item.author || "Quantara Editorial",
    date: beijingDate(item.publishedAt),
    eyebrow: item.kind === "pdf" ? "PDF SPEC" : isEn ? "DEEP RESEARCH" : "深度研报",
    metaTag,
  };
}

type VideoCategory = "all" | "lecture" | "engineering" | "hardware" | "business";

export default function DeepDivesPage() {
  const loaderData = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const locale = useLocale();
  const isEn = locale === "en";
  const l = useLocalize();

  const hubTabs: EditorialTab[] = [
    {
      key: "products",
      label: t(locale, "deepDives.tab.products"),
      to: l("/deep-dives"),
      active: loaderData.tab === "products",
    },
    {
      key: "library",
      label: t(locale, "deepDives.tab.library"),
      to: l("/deep-dives?tab=library"),
      active: loaderData.tab === "library",
    },
    {
      key: "interviews",
      label: t(locale, "deepDives.tab.interviews"),
      to: l("/deep-dives?tab=interviews"),
      active: loaderData.tab === "interviews",
    },
    {
      key: "watch",
      label: t(locale, "deepDives.tab.watch"),
      to: l("/deep-dives?tab=watch"),
      active: loaderData.tab === "watch",
    },
  ];

  return (
    <div className="pb-16">
      <EditorialMasthead
        eyebrow={`${SITE.name} DEEP DIVES`}
        title={t(locale, "deepDives.title")}
        subtitle={t(locale, "deepDives.subtitle")}
        tabs={hubTabs}
      />

      {loaderData.tab === "products" && loaderData.productsData && (
        <ProductsTabPanel
          data={loaderData.productsData}
          currentSourceType={loaderData.currentSourceType}
          currentMediaType={loaderData.currentMediaType}
          currentTag={loaderData.currentTag}
          currentQ={loaderData.currentQ}
          searchParams={searchParams}
          isEn={isEn}
          l={l}
        />
      )}

      {loaderData.tab === "library" && loaderData.libraryData && (
        <LibraryTabPanel data={loaderData.libraryData} isEn={isEn} locale={locale} l={l} />
      )}

      {loaderData.tab === "interviews" && loaderData.interviewsData && (
        <InterviewsTabPanel
          data={loaderData.interviewsData}
          currentCategory={loaderData.currentCategory}
          isEn={isEn}
          locale={locale}
          l={l}
        />
      )}

      {loaderData.tab === "watch" && loaderData.watchData && (
        <WatchTabPanel
          data={loaderData.watchData}
          featuredDetail={loaderData.featuredDetail}
          page={loaderData.watchData.page}
          isEn={isEn}
          locale={locale}
          l={l}
        />
      )}
    </div>
  );
}

function ProductsTabPanel({
  data,
  currentSourceType,
  currentMediaType,
  currentTag,
  currentQ,
  searchParams,
  isEn,
  l,
}: {
  data: ProductListResponse;
  currentSourceType: string;
  currentMediaType: string;
  currentTag: string;
  currentQ: string;
  searchParams: URLSearchParams;
  isEn: boolean;
  l: (path: string) => string;
}) {
  const makeFilterUrl = (overrides: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    next.delete("tab");
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    const s = next.toString();
    return l(s ? `/deep-dives?${s}` : "/deep-dives");
  };

  const SOURCE_FILTERS = [
    { key: "", label: isEn ? "All" : "全部精选" },
    { key: "original", label: isEn ? "Original" : "原创出品" },
    { key: "curated", label: isEn ? "Curated" : "精选好文" },
    { key: "dynamic", label: isEn ? "Radar" : "动态雷达" },
  ];

  const MEDIA_OPTIONS = [
    { value: "", label: isEn ? "All" : "全部" },
    { value: "article", label: isEn ? "Article" : "图文" },
    { value: "video", label: isEn ? "Video" : "视频" },
    { value: "brief", label: isEn ? "Brief" : "短讯" },
  ];

  const isMainShowcase = !currentSourceType && !currentMediaType && !currentTag && !currentQ && data.page === 1;
  const leadRaw = isMainShowcase ? (data.featuredItem ?? data.items[0] ?? null) : null;
  const secondaryRaw = leadRaw
    ? data.items.filter((item) => item.id !== leadRaw.id).slice(0, 4)
    : [];
  const heroIds = new Set<string>([
    ...(leadRaw ? [leadRaw.id] : []),
    ...secondaryRaw.map((item) => item.id),
  ]);

  const sections: Array<{ key: ProductSourceType; title: string; items: ProductInsightSummary[] }> = isMainShowcase
    ? [
        { key: "original", title: isEn ? "Original Deep Dives" : "原创出品", items: pickProductSection(data.items, "original", heroIds) },
        { key: "curated", title: isEn ? "Curated Picks" : "精选好文", items: pickProductSection(data.items, "curated", heroIds) },
        { key: "dynamic", title: isEn ? "Dynamic Radar" : "动态雷达", items: pickProductSection(data.items, "dynamic", heroIds) },
      ]
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft py-3 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {SOURCE_FILTERS.map((f) => {
            const active = currentSourceType === f.key;
            return (
              <Link
                key={f.key || "all"}
                to={makeFilterUrl({ sourceType: f.key || null })}
                preventScrollReset
                className={`rounded-full px-3 py-1 transition-colors ${
                  active
                    ? "bg-ink font-semibold text-surface"
                    : "bg-surface text-ink-3 ring-1 ring-inset ring-line-soft hover:text-ink"
                }`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-1 text-[12px]">
          {MEDIA_OPTIONS.map((opt) => {
            const active = currentMediaType === opt.value;
            return (
              <Link
                key={opt.value || "all-media"}
                to={makeFilterUrl({ mediaType: opt.value || null })}
                preventScrollReset
                className={`rounded-control px-2.5 py-1 transition-colors ${
                  active ? "bg-bg-sunk font-semibold text-ink" : "text-ink-4 hover:text-ink"
                }`}
              >
                {opt.label}
              </Link>
            );
          })}
        </div>
      </div>

      {data.availableTags.length > 0 && (
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-line-soft py-2.5 text-[12px]">
          <Link
            to={makeFilterUrl({ tag: null })}
            preventScrollReset
            className={`shrink-0 transition-colors ${!currentTag ? "font-semibold text-accent" : "text-ink-4 hover:text-ink"}`}
          >
            {isEn ? "All Tags" : "全部标签"}
          </Link>
          {data.availableTags.map(({ tag, count }) => {
            const active = currentTag === tag;
            return (
              <Link
                key={tag}
                to={makeFilterUrl({ tag: active ? null : tag })}
                preventScrollReset
                className={`shrink-0 transition-colors ${active ? "font-semibold text-accent" : "text-ink-3 hover:text-ink"}`}
              >
                #{tag} <span className="font-mono text-[11px] opacity-65">{count}</span>
              </Link>
            );
          })}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="mt-10">
          <EmptyState title={isEn ? "No products found" : "未找到相关拆解内容"}>
            {isEn
              ? "Try switching filters or clearing selected tags to view more breakdowns."
              : "尝试切换筛选分类，或清除标签查看更多产品拆解内容。"}
          </EmptyState>
        </div>
      ) : isMainShowcase && leadRaw ? (
        <>
          <EditorialHero
            lead={productToEditorial(leadRaw, isEn)}
            secondary={secondaryRaw.map((item) => productToEditorial(item, isEn))}
          />
          {sections.map((section) => (
            <EditorialGridSection
              key={section.key}
              title={section.title}
              viewAllTo={makeFilterUrl({ sourceType: section.key })}
              viewAllLabel={isEn ? "VIEW ALL" : "查看全部"}
              items={section.items.map((item) => productToEditorial(item, isEn))}
            />
          ))}
        </>
      ) : (
        <div className="mt-4">
          <EditorialArchiveList items={data.items.map((item) => productToEditorial(item, isEn))} />
        </div>
      )}

      {data.pageCount > 1 && (
        <div className="mt-8">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(page) => {
              const next = new URLSearchParams(searchParams);
              next.delete("tab");
              if (page > 1) next.set("page", String(page));
              else next.delete("page");
              const qs = next.toString();
              return l(qs ? `/deep-dives?${qs}` : "/deep-dives");
            }}
          />
        </div>
      )}
    </div>
  );
}

function LibraryTabPanel({
  data,
  isEn,
  locale,
  l,
}: {
  data: LibraryListResponse;
  isEn: boolean;
  locale: "zh" | "en";
  l: (path: string) => string;
}) {
  const mapped = data.items.map((item) => libraryToEditorial(item, isEn));
  const showHero = data.page === 1 && mapped.length >= 2;
  const heroLead = showHero ? mapped[0]! : null;
  const heroSecondary = showHero ? mapped.slice(1, 5) : [];
  const gridItems = showHero ? mapped.slice(5) : mapped;

  return (
    <div>
      {mapped.length === 0 ? (
        <div className="mt-10">
          <EmptyState title={t(locale, "library.empty")} />
        </div>
      ) : (
        <>
          {heroLead && <EditorialHero lead={heroLead} secondary={heroSecondary} />}
          {gridItems.length > 0 && (
            <EditorialGridSection
              title={
                showHero
                  ? isEn ? "More in Archive" : "智库归档"
                  : isEn ? `Archive · Page ${data.page}` : `智库归档 · 第 ${data.page} 页`
              }
              items={gridItems}
            />
          )}
        </>
      )}

      {data.pageCount > 1 && (
        <div className="mt-8">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(page) => l(page <= 1 ? "/deep-dives?tab=library" : `/deep-dives?tab=library&page=${page}`)}
          />
        </div>
      )}
    </div>
  );
}

function InterviewsTabPanel({
  data,
  currentCategory,
  isEn,
  locale,
  l,
}: {
  data: InterviewListResponse;
  currentCategory: string;
  isEn: boolean;
  locale: "zh" | "en";
  l: (path: string) => string;
}) {
  const tabs = INTERVIEW_CATEGORIES.map((cat) => {
    const isAll = cat.key === "all";
    const to = l(isAll ? "/deep-dives?tab=interviews" : `/deep-dives?tab=interviews&category=${cat.key}`);
    return {
      key: cat.key,
      label: isEn ? cat.labelEn : cat.labelZh,
      to,
      prefetch: "intent" as const,
    };
  });

  const getCategoryBadge = (cat?: InterviewCategory | null) => {
    if (!cat) return null;
    const item = INTERVIEW_CATEGORIES.find((c) => c.key === cat);
    if (!item || item.key === "all") return null;
    return isEn ? item.labelEn : item.labelZh;
  };

  return (
    <div>
      <div className="border-b border-line-soft py-3.5">
        <PillTabs
          items={tabs}
          active={currentCategory}
          layoutId="deep-dives-interviews-cat"
          size="sm"
          className="w-full"
        />
      </div>

      {data.items.length === 0 ? (
        <div className="mt-10">
          <EmptyState title={t(locale, "interviews.empty")} />
        </div>
      ) : (
        <ul className="divide-y divide-line-soft">
          {data.items.map((item) => {
            const isLex = Boolean(resolveLexQiaomuInfo(item));
            const catBadge = getCategoryBadge(item.category);
            return (
              <li key={item.id}>
                <Link
                  to={l(`/interviews/${item.id}`)}
                  prefetch="intent"
                  className="group flex flex-col-reverse justify-between gap-3 py-4.5 sm:flex-row sm:items-center sm:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-serif text-[17.5px] font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                      {cleanText(item.title)}
                    </div>

                    {(item.interviewee || catBadge) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px]">
                        {item.interviewee && (
                          <span className="font-medium text-ink-2">{cleanText(item.interviewee)}</span>
                        )}
                        {item.interviewee && item.intervieweeTitle && (
                          <span className="text-ink-4">· {cleanText(item.intervieweeTitle)}</span>
                        )}
                        {catBadge && (
                          <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium text-accent">
                            {catBadge}
                          </span>
                        )}
                        {item.topic && (
                          <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11.5px] text-ink-3">
                            {cleanText(item.topic)}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-4">
                      <span className="max-w-[200px] truncate">{cleanText(item.channelName)}</span>
                      <span>·</span>
                      <time dateTime={item.publishedAt} className="num">
                        {beijingDate(item.publishedAt)}
                      </time>
                      {isLex && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            <span className="size-1 rounded-full bg-emerald-500" />
                            {isEn ? "Xiangyang Qiaomu Guided Reading" : "向阳乔木中文精读"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="relative aspect-video w-full overflow-hidden rounded-panel bg-surface ring-1 ring-inset ring-line-soft sm:w-48 sm:shrink-0">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-[12px] text-ink-4">
                        {isEn ? "Cover" : "视频封面"}
                      </div>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {data.pageCount > 1 && (
        <div className="mt-8">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(page) => {
              const sp = new URLSearchParams({ tab: "interviews" });
              if (page > 1) sp.set("page", String(page));
              if (currentCategory && currentCategory !== "all") sp.set("category", currentCategory);
              return l(`/deep-dives?${sp.toString()}`);
            }}
          />
        </div>
      )}
    </div>
  );
}

function WatchTabPanel({
  data,
  featuredDetail,
  page,
  isEn,
  locale,
  l,
}: {
  data: InterviewListResponse;
  featuredDetail: InterviewDetail | null;
  page: number;
  isEn: boolean;
  locale: "zh" | "en";
  l: (path: string) => string;
}) {
  const [activeCategory, setActiveCategory] = useState<VideoCategory>("all");
  const [isPlayingHero, setIsPlayingHero] = useState(false);

  const featuredItem = featuredDetail || (data.items.length > 0 ? data.items[0] : null);

  const filteredItems = useMemo(() => {
    if (activeCategory === "all") return data.items;
    return data.items.filter((item) => {
      const text = `${item.title} ${item.titleEn || ""} ${item.titleZh || ""} ${item.channelName} ${item.interviewee || ""} ${item.intervieweeTitle || ""} ${item.topic || ""} ${item.topicEn || ""} ${item.topicZh || ""}`.toLowerCase();
      if (activeCategory === "lecture") {
        return /stanford|lecture|paper|3blue1brown|karpathy|yannic|精读|讲座|物理|数学|physics|math/.test(text);
      }
      if (activeCategory === "engineering") {
        return /mimo|claude|coding|model|deepseek|qwen|训练|模型|推理|架构|llm|agent/.test(text);
      }
      if (activeCategory === "hardware") {
        return /robot|hardware|limx|unitree|机器人|具身|硬件|耳机|芯片|embodied/.test(text);
      }
      if (activeCategory === "business") {
        return /founder|ceo|dwarkesh|lenny|创业|投资|商业|十字路口|融资|pmf|startup/.test(text);
      }
      return true;
    });
  }, [data.items, activeCategory]);

  const categories: Array<{ id: VideoCategory; labelKey: "watch.filter.all" | "watch.filter.lecture" | "watch.filter.engineering" | "watch.filter.hardware" | "watch.filter.business" }> = [
    { id: "all", labelKey: "watch.filter.all" },
    { id: "lecture", labelKey: "watch.filter.lecture" },
    { id: "engineering", labelKey: "watch.filter.engineering" },
    { id: "hardware", labelKey: "watch.filter.hardware" },
    { id: "business", labelKey: "watch.filter.business" },
  ];

  return (
    <div className="pt-6">
      {featuredItem && page === 1 && (
        <section className="mb-8 overflow-hidden rounded-panel border border-line-soft bg-surface-raised shadow-subtle">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="relative aspect-video w-full bg-black lg:col-span-7">
              {isPlayingHero ? (
                <iframe
                  title={featuredItem.title}
                  src={`https://www.youtube-nocookie.com/embed/${featuredItem.videoId}?autoplay=1`}
                  className="absolute inset-0 size-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="group relative size-full cursor-pointer" onClick={() => setIsPlayingHero(true)}>
                  <img
                    src={`https://i.ytimg.com/vi/${featuredItem.videoId}/maxresdefault.jpg`}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = featuredItem.thumbnailUrl;
                    }}
                    alt={featuredItem.title}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex size-14 items-center justify-center rounded-full bg-white/90 text-black shadow-lg transition-transform duration-200 group-hover:scale-110">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="7 4 19 12 7 20 7 4" />
                      </svg>
                    </div>
                  </div>
                  <div className="absolute bottom-3 left-3 text-[12px] font-medium text-white/90 drop-shadow">
                    {cleanText(featuredItem.channelName)}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between p-5 lg:col-span-5 lg:p-7">
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tone="selected" dot>
                    {t(locale, "watch.featured")}
                  </Badge>
                  {featuredItem.topic && (
                    <span className="rounded bg-surface px-2 py-0.5 text-[11.5px] font-medium text-ink-3 ring-1 ring-inset ring-line-soft">
                      {cleanText(featuredItem.topic)}
                    </span>
                  )}
                </div>

                <h2 className="font-serif text-[19px] font-bold leading-snug text-ink sm:text-[22px]">
                  <Link to={l(`/interviews/${featuredItem.id}`)} className="transition-colors hover:text-accent">
                    {cleanText(featuredItem.title)}
                  </Link>
                </h2>

                {featuredItem.interviewee && (
                  <p className="mt-2 text-[13.5px] font-medium text-ink-2">
                    {cleanText(featuredItem.interviewee)}
                    {featuredItem.intervieweeTitle && (
                      <span className="text-ink-4"> · {cleanText(featuredItem.intervieweeTitle)}</span>
                    )}
                  </p>
                )}

                {featuredDetail?.description && (
                  <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-ink-3">
                    {cleanText(featuredDetail.description)}
                  </p>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
                <button
                  type="button"
                  onClick={() => setIsPlayingHero(!isPlayingHero)}
                  className="inline-flex items-center gap-2 rounded-control bg-ink px-4 py-2 text-[13px] font-semibold text-surface transition-opacity hover:opacity-90"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="7 4 19 12 7 20 7 4" />
                  </svg>
                  {isPlayingHero ? t(locale, "watch.close") : t(locale, "watch.play")}
                </button>

                <Link
                  to={l(`/interviews/${featuredItem.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3.5 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-surface-raised"
                >
                  {t(locale, "watch.deepRead")}
                  <IconExternal size={14} className="text-ink-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-line-soft pb-4">
        {categories.map((c) => {
          const active = activeCategory === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCategory(c.id)}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                active
                  ? "bg-ink font-semibold text-surface"
                  : "bg-surface text-ink-3 ring-1 ring-inset ring-line-soft hover:bg-surface-raised hover:text-ink"
              }`}
            >
              {t(locale, c.labelKey)}
            </button>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState title={t(locale, "watch.empty")} />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:gap-6">
          {filteredItems.map((item) => {
            const isLex = Boolean(resolveLexQiaomuInfo(item));
            const itemPath = l(`/interviews/${item.id}`);

            return (
              <article
                key={item.id}
                className="group relative flex flex-col overflow-hidden rounded-panel border border-line-soft bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-line-hover hover:shadow-subtle"
              >
                <Link to={itemPath} className="relative block aspect-video w-full overflow-hidden bg-bg-sunk">
                  <img
                    src={`https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = item.thumbnailUrl;
                    }}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/15 transition-opacity group-hover:opacity-40" />
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <div className="flex size-11 items-center justify-center rounded-full bg-black/75 text-white shadow backdrop-blur-sm">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="7 4 19 12 7 20 7 4" />
                      </svg>
                    </div>
                  </div>
                  {isLex && (
                    <span className="absolute left-2.5 top-2.5 rounded bg-emerald-950/80 px-2 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur-sm">
                      {isEn ? "Guided Reading" : "精读联动"}
                    </span>
                  )}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                  {item.interviewee && (
                    <div className="truncate text-[12.5px] font-medium text-ink-3">
                      {cleanText(item.interviewee)}
                      {item.intervieweeTitle && (
                        <span className="text-ink-4"> · {cleanText(item.intervieweeTitle)}</span>
                      )}
                    </div>
                  )}

                  <h3 className="mt-1 line-clamp-2 font-serif text-[15px] font-semibold leading-[1.4] text-ink transition-colors group-hover:text-accent">
                    <Link to={itemPath}>{cleanText(item.title)}</Link>
                  </h3>

                  {item.topic && (
                    <div className="mt-2.5">
                      <span className="rounded bg-bg-sunk px-2 py-0.5 text-[11.5px] text-ink-3">
                        {cleanText(item.topic)}
                      </span>
                    </div>
                  )}

                  <div className="mt-auto flex items-center justify-between border-t border-line-soft pt-3 text-[12px] text-ink-4">
                    <span className="max-w-[140px] truncate">{cleanText(item.channelName)}</span>
                    <time dateTime={item.publishedAt} className="num shrink-0">
                      {beijingDate(item.publishedAt)}
                    </time>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {data.pageCount > 1 && (
        <div className="mt-10">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(p) => l(p <= 1 ? "/deep-dives?tab=watch" : `/deep-dives?tab=watch&page=${p}`)}
          />
        </div>
      )}
    </div>
  );
}
