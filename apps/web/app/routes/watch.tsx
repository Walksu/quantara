import { useState, useMemo } from "react";
import { Link, redirect, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { InterviewDetail, InterviewListItem, InterviewListResponse } from "@aihot/contracts/interviews";
import { EmptyState } from "../components/ui/Page";
import { Pagination } from "../features/feed/DayList";
import { loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { breadcrumbLd, collectionPageLd, listPath, pageMeta } from "../lib/seo";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { localizedPath } from "../i18n/locale";
import { t } from "../i18n/messages";
import { resolveLexQiaomuInfo } from "../components/interview/lex-qiaomu";
import { Badge } from "../components/ui/Badge";
import { IconExternal } from "../components/icons";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const requested = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const data = await loadOr404<InterviewListResponse>(
    `/api/site/interviews${queryString({ page: requested })}`,
    { signal: request.signal, request }
  );

  if (requested > data.pageCount && data.pageCount > 0) {
    throw redirect(localizedPath(request, data.pageCount <= 1 ? "/watch" : `/watch?page=${data.pageCount}`));
  }

  // Load featured detail for the top item if available
  let featuredDetail: InterviewDetail | null = null;
  if (data.items.length > 0 && requested === 1) {
    try {
      featuredDetail = await loadOr404<InterviewDetail>(
        `/api/site/interviews/${encodeURIComponent(data.items[0]!.id)}`,
        { signal: request.signal, request }
      );
    } catch {
      // Non-blocking fallback
    }
  }

  return { data, featuredDetail };
}

export function meta({ loaderData, location }: { loaderData?: { data: InterviewListResponse }; location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const page = loaderData?.data.page ?? 1;
  const locale = isEn ? "en" : "zh";
  const title = isEn ? "Watch — AI Video & Interview Cinema" : "视听 — AI 深度访谈与视频影院";
  const desc = isEn
    ? `Curated deep-dive AI interviews, technical lectures, and founder conversations on ${SITE.name}.`
    : `${SITE.nameZh}收录的精选行业访谈、学术讲座与视听对话。`;
  const path = listPath(isEn ? "/en/watch" : "/watch", { page: page > 1 ? page : null });

  return pageMeta({
    title,
    description: desc,
    path,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: isEn ? "Watch" : "视听", path: isEn ? "/en/watch" : "/watch" },
      ]),
      collectionPageLd(title, desc, path, locale),
    ],
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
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

type VideoCategory = "all" | "lecture" | "engineering" | "hardware" | "business";

export default function WatchPage() {
  const { data, featuredDetail } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const locale = useLocale();
  const isEn = locale === "en";

  const [activeCategory, setActiveCategory] = useState<VideoCategory>("all");
  const [isPlayingHero, setIsPlayingHero] = useState(false);

  const currentPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const featuredItem = featuredDetail || (data.items.length > 0 ? data.items[0] : null);

  // Filter video items based on activeCategory
  const filteredItems = useMemo(() => {
    if (activeCategory === "all") return data.items;

    return data.items.filter((item) => {
      const text = `${item.title} ${item.titleEn || ""} ${item.titleZh || ""} ${item.channelName} ${item.interviewee || ""} ${item.intervieweeTitle || ""} ${item.topic || ""} ${item.topicEn || ""} ${item.topicZh || ""}`.toLowerCase();
      if (activeCategory === "lecture") {
        return (
          text.includes("stanford") ||
          text.includes("lecture") ||
          text.includes("paper") ||
          text.includes("3blue1brown") ||
          text.includes("karpathy") ||
          text.includes("yannic") ||
          text.includes("精读") ||
          text.includes("讲座") ||
          text.includes("物理") ||
          text.includes("数学") ||
          text.includes("physics") ||
          text.includes("math")
        );
      }
      if (activeCategory === "engineering") {
        return (
          text.includes("mimo") ||
          text.includes("claude") ||
          text.includes("coding") ||
          text.includes("model") ||
          text.includes("deepseek") ||
          text.includes("qwen") ||
          text.includes("训练") ||
          text.includes("模型") ||
          text.includes("推理") ||
          text.includes("架构") ||
          text.includes("llm") ||
          text.includes("agent")
        );
      }
      if (activeCategory === "hardware") {
        return (
          text.includes("robot") ||
          text.includes("hardware") ||
          text.includes("limx") ||
          text.includes("unitree") ||
          text.includes("机器人") ||
          text.includes("具身") ||
          text.includes("硬件") ||
          text.includes("耳机") ||
          text.includes("芯片") ||
          text.includes("embodied")
        );
      }
      if (activeCategory === "business") {
        return (
          text.includes("founder") ||
          text.includes("ceo") ||
          text.includes("dwarkesh") ||
          text.includes("lenny") ||
          text.includes("创业") ||
          text.includes("投资") ||
          text.includes("商业") ||
          text.includes("十字路口") ||
          text.includes("融资") ||
          text.includes("pmf") ||
          text.includes("startup")
        );
      }
      return true;
    });
  }, [data.items, activeCategory]);

  const categories: Array<{ id: VideoCategory; labelKey: string }> = [
    { id: "all", labelKey: "watch.filter.all" },
    { id: "lecture", labelKey: "watch.filter.lecture" },
    { id: "engineering", labelKey: "watch.filter.engineering" },
    { id: "hardware", labelKey: "watch.filter.hardware" },
    { id: "business", labelKey: "watch.filter.business" },
  ];

  return (
    <div className="pb-16 pt-5 lg:pt-1">
      {/* Header */}
      <header className="pb-6">
        <div className="flex items-center gap-2 text-[12.5px] text-ink-4 mb-1.5">
          <span className="font-semibold text-accent">{SITE.name}</span>
          <span>/</span>
          <span className="text-ink-3">{t(locale, "watch.title")}</span>
        </div>
        <h1 className="text-[24px] font-bold tracking-tight text-ink sm:text-[28px]">
          {t(locale, "watch.title")}
        </h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-3 max-w-3xl">
          {t(locale, "watch.lead")}
        </p>
      </header>

      {/* Hero Showcase (顶层巨幕置顶) */}
      {featuredItem && currentPage === 1 && (
        <section className="mb-10 overflow-hidden rounded-panel border border-line-soft bg-surface-raised shadow-subtle">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Visual or Player Box */}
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
                      // Fallback to hqdefault if maxresdefault is missing
                      (e.currentTarget as HTMLImageElement).src = featuredItem.thumbnailUrl;
                    }}
                    alt={featuredItem.title}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  
                  {/* Clean play button overlay */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex size-14 items-center justify-center rounded-full bg-white/90 text-black shadow-lg transition-transform duration-200 group-hover:scale-110">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="7 4 19 12 7 20 7 4" />
                      </svg>
                    </div>
                  </div>

                  {/* Channel tag on bottom-left */}
                  <div className="absolute bottom-3 left-3 text-[12px] font-medium text-white/90 drop-shadow">
                    {cleanText(featuredItem.channelName)}
                  </div>
                </div>
              )}
            </div>

            {/* Content Sidebar Box */}
            <div className="flex flex-col justify-between p-5 lg:col-span-5 lg:p-7">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Badge tone="selected" dot>
                    {t(locale, "watch.featured")}
                  </Badge>
                  {featuredItem.topic ? (
                    <span className="rounded bg-surface px-2 py-0.5 text-[11.5px] font-medium text-ink-3 ring-1 ring-inset ring-line-soft">
                      {cleanText(featuredItem.topic)}
                    </span>
                  ) : null}
                </div>

                <h2 className="font-serif text-[19px] font-bold leading-snug text-ink sm:text-[22px]">
                  <Link
                    to={isEn ? `/en/interviews/${featuredItem.id}` : `/interviews/${featuredItem.id}`}
                    className="hover:text-accent transition-colors"
                  >
                    {cleanText(featuredItem.title)}
                  </Link>
                </h2>

                {featuredItem.interviewee ? (
                  <p className="mt-2 text-[13.5px] font-medium text-ink-2">
                    {cleanText(featuredItem.interviewee)}
                    {featuredItem.intervieweeTitle ? (
                      <span className="text-ink-4"> · {cleanText(featuredItem.intervieweeTitle)}</span>
                    ) : null}
                  </p>
                ) : null}

                {featuredDetail?.description ? (
                  <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-ink-3">
                    {cleanText(featuredDetail.description)}
                  </p>
                ) : null}
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-3 pt-4 border-t border-line-soft">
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
                  to={isEn ? `/en/interviews/${featuredItem.id}` : `/interviews/${featuredItem.id}`}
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

      {/* Category Pills (分类胶囊导航) */}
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
                  ? "bg-ink text-surface font-semibold"
                  : "bg-surface text-ink-3 hover:bg-surface-raised hover:text-ink ring-1 ring-inset ring-line-soft"
              }`}
            >
              {t(locale, c.labelKey as any)}
            </button>
          );
        })}
      </div>

      {/* Video Grid (视听卡片网格) */}
      {filteredItems.length === 0 ? (
        <EmptyState title={t(locale, "watch.empty")} />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:gap-6">
          {filteredItems.map((item) => {
            const isLex = Boolean(resolveLexQiaomuInfo(item));
            const itemPath = isEn ? `/en/interviews/${item.id}` : `/interviews/${item.id}`;

            return (
              <article
                key={item.id}
                className="group relative flex flex-col overflow-hidden rounded-panel border border-line-soft bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-line-hover hover:shadow-subtle"
              >
                {/* 16:9 Thumbnail Container */}
                <Link to={itemPath} className="relative aspect-video w-full overflow-hidden bg-bg-sunk block">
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

                  {/* Clean play hover cue */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <div className="flex size-11 items-center justify-center rounded-full bg-black/75 text-white shadow backdrop-blur-sm">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="7 4 19 12 7 20 7 4" />
                      </svg>
                    </div>
                  </div>

                  {/* Badges on Thumbnail */}
                  {isLex && (
                    <span className="absolute top-2.5 left-2.5 rounded bg-emerald-950/80 px-2 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur-sm">
                      {isEn ? "Guided Reading" : "精读联动"}
                    </span>
                  )}
                </Link>

                {/* Card Info Box */}
                <div className="flex flex-1 flex-col p-4">
                  {item.interviewee ? (
                    <div className="text-[12.5px] font-medium text-ink-3 truncate">
                      {cleanText(item.interviewee)}
                      {item.intervieweeTitle ? (
                        <span className="text-ink-4"> · {cleanText(item.intervieweeTitle)}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <h3 className="mt-1 font-serif text-[15px] font-semibold leading-[1.4] text-ink line-clamp-2 group-hover:text-accent transition-colors">
                    <Link to={itemPath}>
                      {cleanText(item.title)}
                    </Link>
                  </h3>

                  {item.topic ? (
                    <div className="mt-2.5">
                      <span className="rounded bg-bg-sunk px-2 py-0.5 text-[11.5px] text-ink-3">
                        {cleanText(item.topic)}
                      </span>
                    </div>
                  ) : null}

                  {/* Card Footer */}
                  <div className="mt-auto pt-3 border-t border-line-soft flex items-center justify-between text-[12px] text-ink-4">
                    <span className="truncate max-w-[140px]">{cleanText(item.channelName)}</span>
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

      {/* Pagination */}
      {data.pageCount > 1 && (
        <div className="mt-10">
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            href={(page) =>
              isEn
                ? page <= 1
                  ? "/en/watch"
                  : `/en/watch?page=${page}`
                : page <= 1
                ? "/watch"
                : `/watch?page=${page}`
            }
          />
        </div>
      )}
    </div>
  );
}
