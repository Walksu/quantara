import { Link, redirect, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { ProductInsightSummary, ProductListResponse, ProductSourceType } from "@aihot/contracts/products";
import { EmptyState } from "../components/ui/Page";
import { Pagination } from "../features/feed/DayList";
import {
  EditorialArchiveList,
  EditorialGridSection,
  EditorialHero,
  EditorialMasthead,
  type EditorialItem,
  type EditorialTab,
} from "../components/editorial/EditorialShowcase";
import { loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { listPath, pageMeta } from "../lib/seo";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { localizedPath } from "../i18n/locale";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const sourceType = url.searchParams.get("sourceType") || "";
  const mediaType = url.searchParams.get("mediaType") || "";
  const tag = url.searchParams.get("tag") || "";
  const q = url.searchParams.get("q") || "";
  const isUnfilteredHome = !sourceType && !mediaType && !tag && !q && page === 1;

  const qs = queryString({
    page,
    limit: isUnfilteredHome ? 24 : 12,
    sourceType: sourceType || undefined,
    mediaType: mediaType || undefined,
    tag: tag || undefined,
    q: q || undefined,
  });

  const data = await loadOr404<ProductListResponse>(`/api/site/products${qs}`, { signal: request.signal });

  if (page > data.pageCount && data.pageCount > 0) {
    throw redirect(localizedPath(request, data.pageCount <= 1 ? "/products" : `/products?page=${data.pageCount}`));
  }

  return { data, currentSourceType: sourceType, currentMediaType: mediaType, currentTag: tag, currentQ: q };
}

export function meta({ loaderData, location }: { loaderData?: { data: ProductListResponse }; location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const page = loaderData?.data.page ?? 1;
  return pageMeta({
    title: isEn ? "Industry Products" : "行业产品",
    description: isEn
      ? `${SITE.name} Industry Products · In-depth breakdowns, hands-on evaluations, and frontline product radar.`
      : `${SITE.nameZh}行业产品 · 深度拆解、实操评测与前沿行业风向速递。`,
    path: listPath(isEn ? "/en/products" : "/products", { page: page > 1 ? page : null }),
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

function toEditorialItem(item: ProductInsightSummary, isEn: boolean): EditorialItem {
  const sourceLabel =
    item.sourceType === "original"
      ? (isEn ? "Original" : "原创")
      : item.sourceType === "curated"
      ? (isEn ? "Curated" : "精选")
      : (isEn ? "Radar" : "动态");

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

function pickSectionItems(
  items: ProductInsightSummary[],
  sourceType: ProductSourceType,
  heroIds: Set<string>,
): ProductInsightSummary[] {
  const matching = items.filter((item) => item.sourceType === sourceType);
  const fresh = matching.filter((item) => !heroIds.has(item.id));
  const pool = fresh.length >= 4 ? fresh : [...fresh, ...matching.filter((item) => heroIds.has(item.id))];
  return pool.slice(0, 4);
}

export default function ProductsPage() {
  const { data, currentSourceType, currentMediaType, currentTag, currentQ } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const locale = useLocale();
  const isEn = locale === "en";

  const makeFilterUrl = (overrides: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "") {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    next.delete("page");
    const s = next.toString();
    const base = isEn ? "/en/products" : "/products";
    return s ? `${base}?${s}` : base;
  };

  const tabs: EditorialTab[] = [
    { key: "all", label: isEn ? "Home" : "全部精选", to: makeFilterUrl({ sourceType: null }), active: !currentSourceType },
    { key: "original", label: isEn ? "Original" : "原创出品", to: makeFilterUrl({ sourceType: "original" }), active: currentSourceType === "original" },
    { key: "curated", label: isEn ? "Curated" : "精选好文", to: makeFilterUrl({ sourceType: "curated" }), active: currentSourceType === "curated" },
    { key: "dynamic", label: isEn ? "Radar" : "动态雷达", to: makeFilterUrl({ sourceType: "dynamic" }), active: currentSourceType === "dynamic" },
  ];

  const MEDIA_OPTIONS: Array<{ value: string; label: string }> = [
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
        { key: "original", title: isEn ? "Original Deep Dives" : "原创出品", items: pickSectionItems(data.items, "original", heroIds) },
        { key: "curated", title: isEn ? "Curated Picks" : "精选好文", items: pickSectionItems(data.items, "curated", heroIds) },
        { key: "dynamic", title: isEn ? "Dynamic Radar" : "动态雷达", items: pickSectionItems(data.items, "dynamic", heroIds) },
      ]
    : [];

  return (
    <div className="pb-16">
      <EditorialMasthead
        eyebrow={`${SITE.name} PRODUCTS`}
        title={isEn ? "Industry Products" : "行业产品"}
        subtitle={
          isEn
            ? "Curating original deep dives, top selected evaluations, and major industry product updates."
            : "汇聚主理人原创深度拆解、全网精选好文评测与行业重磅产品动态。"
        }
        tabs={tabs}
        rightSlot={
          <div className="flex items-center justify-center gap-1 text-[12px]">
            {MEDIA_OPTIONS.map((opt) => {
              const active = currentMediaType === opt.value;
              return (
                <Link
                  key={opt.value}
                  to={makeFilterUrl({ mediaType: opt.value || null })}
                  preventScrollReset
                  className={`rounded-control px-2.5 py-1 transition-colors ${
                    active
                      ? "bg-bg-sunk font-semibold text-ink"
                      : "text-ink-4 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </Link>
              );
            })}
          </div>
        }
      />

      {data.availableTags.length > 0 && (
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-line-soft py-2.5 text-[12px]">
          <Link
            to={makeFilterUrl({ tag: null })}
            preventScrollReset
            className={`shrink-0 transition-colors ${
              !currentTag ? "font-semibold text-accent" : "text-ink-4 hover:text-ink"
            }`}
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
                className={`shrink-0 transition-colors ${
                  active ? "font-semibold text-accent" : "text-ink-3 hover:text-ink"
                }`}
              >
                #{tag} <span className="font-mono text-[11px] opacity-65">{count}</span>
              </Link>
            );
          })}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="mt-10">
          <EmptyState title={isEn ? "No products found" : "未找到相关产品内容"}>
            {isEn
              ? "Try switching filters or clearing selected tags to view more industry product content."
              : "您可以尝试切换筛选分类，或清除标签查看更多行业产品内容。"}
          </EmptyState>
        </div>
      ) : isMainShowcase && leadRaw ? (
        <>
          <EditorialHero
            lead={toEditorialItem(leadRaw, isEn)}
            secondary={secondaryRaw.map((item) => toEditorialItem(item, isEn))}
          />
          {sections.map((section) => (
            <EditorialGridSection
              key={section.key}
              title={section.title}
              viewAllTo={makeFilterUrl({ sourceType: section.key })}
              viewAllLabel={isEn ? "VIEW ALL" : "查看全部"}
              items={section.items.map((item) => toEditorialItem(item, isEn))}
            />
          ))}
        </>
      ) : (
        <div className="mt-4">
          <EditorialArchiveList items={data.items.map((item) => toEditorialItem(item, isEn))} />
        </div>
      )}

      {data.pageCount > 1 && (
        <div className="mt-8">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(page) => makeFilterUrl({ page: String(page) })}
          />
        </div>
      )}
    </div>
  );
}
