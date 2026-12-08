import { useState, useEffect, lazy, Suspense } from "react";
import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  ProductInsightDetail,
  ProductRelatedInterviewItem,
  ProductRelatedNewsItem,
} from "@aihot/contracts/products";
import type { MemberProfile } from "@aihot/contracts/pro";
import { ArticleLayout } from "../components/ui/Page";
import { apiGet, loadOr404 } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { pageMeta } from "../lib/seo";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { useMember } from "../lib/member";
import { PaywallCard } from "../components/member/PaywallCard";
import { SponsorHeader } from "../components/sponsor/SponsorHeader";
import { SponsorFooterCard } from "../components/sponsor/SponsorFooterCard";

const PosterSheet = lazy(() => import("../features/item/PosterSheet"));

export async function loader({ params, request }: { params: { id?: string }; request: Request }) {
  const cookie = request.headers.get("cookie") || "";
  let member: MemberProfile | null = null;
  if (cookie) {
    try {
      const meRes = await apiGet<{ member?: MemberProfile }>("/api/site/auth/me", {
        signal: request.signal,
        request,
      }).catch(() => null);
      member = meRes?.member || null;
    } catch {
      // Non-blocking
    }
  }

  const item = await loadOr404<ProductInsightDetail>(
    `/api/site/products/${encodeURIComponent(params.id!)}`,
    { signal: request.signal, request }
  );

  let relatedNews: ProductRelatedNewsItem[] = [];
  let relatedInterviews: ProductRelatedInterviewItem[] = [];

  try {
    const [newsRes, interviewsRes] = await Promise.all([
      apiGet<{ items: ProductRelatedNewsItem[] }>(
        `/api/site/products/${encodeURIComponent(item.id)}/related-news?limit=5`,
        { signal: request.signal, request }
      ).catch(() => ({ items: [] })),
      apiGet<{ items: ProductRelatedInterviewItem[] }>(
        `/api/site/products/${encodeURIComponent(item.id)}/related-interviews?limit=3`,
        { signal: request.signal, request }
      ).catch(() => ({ items: [] })),
    ]);
    relatedNews = newsRes.items || [];
    relatedInterviews = interviewsRes.items || [];
  } catch {
    // Non-blocking fallback
  }

  return { item, relatedNews, relatedInterviews, initialMember: member };
}

export function meta({ loaderData, location }: { loaderData?: { item: ProductInsightDetail }; location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const item = loaderData?.item;
  return pageMeta({
    title: item ? `${item.title} — ${isEn ? "Industry Products" : "行业产品"}` : (isEn ? "Industry Products" : "行业产品"),
    description: item?.summary || item?.title || (isEn ? `${SITE.name} Industry Products` : `${SITE.nameZh}行业产品`),
    path: item ? (isEn ? `/en/products/${item.slug || item.id}` : `/products/${item.slug || item.id}`) : (isEn ? "/en/products" : "/products"),
    type: "article",
  });
}

export function headers({ loaderData }: { loaderData?: { item?: ProductInsightDetail } } = {}) {
  if (loaderData?.item?.isProExclusive) {
    return { "Cache-Control": "private, no-cache, no-store, must-revalidate" };
  }
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

export default function ProductDetailPage() {
  const { item, relatedNews, relatedInterviews, initialMember } = useLoaderData<typeof loader>();
  const { member: clientMember, isPro: clientIsPro, isTeam: clientIsTeam } = useMember();
  const member = clientMember || initialMember;
  const isTeam = Boolean(clientIsTeam || member?.tier === "pro_team");
  const isPro = Boolean(clientIsPro || member?.isPro || isTeam);
  const locale = useLocale();
  const isEn = locale === "en";

  const [posterOpen, setPosterOpen] = useState(false);
  const [inspired, setInspired] = useState(false);
  const [inspiringCount, setInspiringCount] = useState(item.inspiringCount || 0);
  const [isBouncing, setIsBouncing] = useState(false);

  useEffect(() => {
    try {
      const key = `quantara_inspired_${item.id}`;
      if (localStorage.getItem(key)) {
        setInspired(true);
      }
    } catch {}
  }, [item.id]);

  const handleReact = async () => {
    if (inspired) return;
    setInspired(true);
    setInspiringCount((c) => c + 1);
    setIsBouncing(true);
    setTimeout(() => setIsBouncing(false), 500);
    try {
      localStorage.setItem(`quantara_inspired_${item.id}`, "1");
      await fetch(`/api/site/products/${encodeURIComponent(item.id)}/react`, {
        method: "POST",
      });
    } catch (err) {
      console.error("Failed to submit reaction", err);
    }
  };

  return (
    <ArticleLayout>
      <article className="pb-16 pt-5 lg:pt-2">
        {/* Breadcrumb & Category Badge */}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[12.5px]">
          <Link to={isEn ? "/en/products" : "/products"} className="font-semibold text-accent hover:underline">
            {isEn ? "Industry Products" : "行业产品"}
          </Link>
          <span className="text-ink-4">/</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              item.sourceType === "original"
                ? "bg-amber-soft text-gold-deep"
                : item.sourceType === "curated"
                ? "bg-accent-soft text-accent"
                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {item.sourceType === "original"
              ? (isEn ? "Original Breakdown" : "原创出品 · 深度拆解")
              : item.sourceType === "curated"
              ? (isEn ? "Curated Recommendation" : "精选好文 · 主理人推荐")
              : (isEn ? "Dynamic Radar" : "动态速递 · 行业雷达")}
          </span>
          {item.isProExclusive && (
            <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-deep flex items-center gap-1">
              <span>👑</span>
              <span>{isEn ? "PRO Exclusive" : "PRO 独家智库"}</span>
            </span>
          )}
          {item.isSponsored && (
            <span className="rounded-full bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <span>⚡</span>
              <span>{isEn ? "Sponsored Breakdown" : "商业赞助 · 客观拆解"}</span>
            </span>
          )}
          {item.category && (
            <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] text-ink-3">
              {item.category}
            </span>
          )}
        </div>

        {/* Title */}
        <h1 className="font-serif text-[26px] font-bold leading-[1.35] text-ink lg:text-[32px] xl:text-[36px] xl:leading-[1.3]">
          {item.title}
        </h1>

        {/* Meta Author & Time */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[13px] text-ink-4">
          <span className="font-medium text-ink-2">{item.author}</span>
          {item.authorTitle && <span>({item.authorTitle})</span>}
          {item.sourceName && <span>· {isEn ? `Source: ${item.sourceName}` : `来源: ${item.sourceName}`}</span>}
          <span>·</span>
          {item.publishedAt && (
            <time dateTime={item.publishedAt}>
              {beijingDate(item.publishedAt)}
            </time>
          )}
          <span>·</span>
          <span>
            {item.mediaType === "video"
              ? (isEn ? `Approx. ${item.videoDuration || "15 min"} video` : `约 ${item.videoDuration || "15 分钟"} 视频`)
              : (isEn ? `Approx. ${item.readingMinutes} min read` : `约 ${item.readingMinutes} 分钟阅读`)}
          </span>
          <span>·</span>
          <span>{isEn ? `${item.viewCount} views` : `${item.viewCount} 次阅读`}</span>
        </div>

        {/* Quick Interaction Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleReact}
            disabled={inspired}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all ${
              inspired
                ? "bg-amber-soft text-gold-deep font-semibold"
                : "border border-line-soft bg-surface-2 text-ink-3 hover:border-gold-deep hover:text-gold-deep active:scale-95"
            } ${isBouncing ? "scale-108" : ""}`}
            title={inspired ? (isEn ? "You marked this inspiring" : "您已标记过有启发") : (isEn ? "Found inspiring? Click to applaud" : "觉得有启发？点击为本篇点赞")}
          >
            <span>{inspired ? (isEn ? "Inspired" : "已获得启发") : (isEn ? "Inspiring" : "有启发")}</span>
            <span className="text-[11.5px] opacity-80 font-mono">({inspiringCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-3 transition-colors hover:border-line-strong hover:text-ink"
            title={isEn ? "Generate editorial share poster" : "生成报刊风分享海报"}
          >
            <span>{isEn ? "Poster" : "生成海报"}</span>
          </button>
        </div>

        {/* Sponsor Independent Disclosure Header */}
        <SponsorHeader item={item} />

        {/* Video Player Embed (if video type) */}
        {item.mediaType === "video" && item.videoEmbedUrl && (
          <div className="my-6 overflow-hidden rounded-2xl border border-line-soft bg-black shadow-md">
            <div className="relative aspect-video w-full">
              <iframe
                src={item.videoEmbedUrl}
                title={item.title}
                className="size-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
        )}

        {/* Curator Comment Callout */}
        {item.curatorComment && (
          <div className="my-6 rounded-xl border border-line-soft bg-surface-2 p-4.5 text-[14px] leading-relaxed text-ink-2">
            <div className="flex items-center gap-1.5 font-semibold text-ink-3 text-[12px] uppercase tracking-wider mb-1.5">
              <span>{isEn ? "Curator's Take & Key Rationale" : "主理人导读与推荐理由"}</span>
            </div>
            {item.curatorComment}
          </div>
        )}

        {/* Summary (if not video embed and has summary) */}
        {item.summary && (!item.curatorComment || item.mediaType === "video") && (
          <div className="my-6 rounded-xl border border-line-soft bg-surface-2 p-4 text-[14px] leading-relaxed text-ink-3">
            <strong className="block text-ink text-[12.5px] uppercase tracking-wider mb-1 font-semibold">
              {isEn ? "Executive Summary" : "内容要点摘要"}
            </strong>
            {item.summary}
          </div>
        )}

        {/* PRO / Team VIP Unlocked Banner */}
        {item.isProExclusive && isPro && (
          isTeam ? (
            <div className="my-6 flex items-center justify-between rounded-2xl border-2 border-accent/40 bg-accent/10 px-5 py-3 text-[13px] text-accent">
              <div className="flex items-center gap-2 font-semibold">
                <span className="text-[16px]">💎</span>
                <span>{isEn ? `Reading unabridged full text as an Enterprise Team PRO VIP` : `您正在以${SITE.nameZh}企业团队版尊享身份阅读未删节完整正文`}</span>
              </div>
              <span className="text-[12px] font-bold rounded-full bg-accent text-white px-2.5 py-0.5">{isEn ? "Team Edition" : "团队尊享解锁"}</span>
            </div>
          ) : (
            <div className="my-6 flex items-center justify-between rounded-2xl border border-gold-deep/30 bg-amber-soft/30 px-5 py-3 text-[13px] text-gold-deep">
              <div className="flex items-center gap-2 font-semibold">
                <span className="text-[16px]">👑</span>
                <span>{isEn ? `Reading full text as a ${SITE.name} PRO member` : `您正在以${SITE.nameZh} PRO 尊享会员身份阅读完整正文`}</span>
              </div>
              <span className="text-[12px] opacity-80 font-medium">{isEn ? "PRO Unlocked" : "独家专栏已解锁"}</span>
            </div>
          )
        )}

        {/* Markdown Content / Paywalled Content */}
        {item.isProExclusive && !isPro ? (
          <div className="relative mt-6 lg:mt-8">
            {item.contentHtml ? (
              <div
                className="prose prose-compact leading-relaxed pointer-events-none select-none max-h-[360px] overflow-hidden"
                style={{
                  maskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
                  WebkitMaskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
                }}
                dangerouslySetInnerHTML={{ __html: item.contentHtml }}
              />
            ) : null}
            <PaywallCard articleTitle={item.title} />
          </div>
        ) : item.contentHtml ? (
          <div
            className="prose prose-compact mt-6 leading-relaxed lg:mt-8"
            dangerouslySetInnerHTML={{ __html: item.contentHtml }}
          />
        ) : item.contentMarkdown ? (
          <div className="prose prose-compact mt-6 whitespace-pre-wrap leading-relaxed lg:mt-8">
            {item.contentMarkdown}
          </div>
        ) : null}

        {/* Sponsor Technical Playground & Reader Exclusive Benefits */}
        <SponsorFooterCard item={item} />

        {/* External Link Button (if curated / has originalUrl) */}
        {item.originalUrl && (
          <div className="mt-8 pt-4 border-t border-line-soft flex items-center justify-between">
            <span className="text-[13px] text-ink-4">
              {isEn ? `Curated and indexed by ${SITE.name}. Copyright belongs to original creators.` : `本文由 ${SITE.nameZh}收录推荐，版权归原作者所有。`}
            </span>
            <a
              href={item.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-4 py-1.5 text-[12.5px] font-medium text-ink hover:bg-surface transition-colors"
            >
              <span>{isEn ? "Visit Original Source ↗" : "访问原文章 / 原视频源站 ↗"}</span>
            </a>
          </div>
        )}

        {/* Related News Timeline */}
        {relatedNews.length > 0 && (
          <section className="mt-12 rounded-2xl border border-line-soft bg-surface-2/60 p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-line-soft pb-3">
              <h2 className="font-serif text-[16px] font-bold text-ink">
                {isEn ? "Related Recent Updates & Releases" : "关联近期动态与发版速递"}
              </h2>
              <span className="text-[12px] text-ink-4">{isEn ? "High-Impact Events" : "全网高分事件"}</span>
            </div>
            <div className="space-y-3">
              {relatedNews.map((news) => (
                <div
                  key={news.id}
                  className="group flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-4 rounded-xl border border-line-soft/60 bg-surface p-3 transition-colors hover:border-line-strong"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2 text-[11.5px] text-ink-4">
                      <span className="font-semibold text-ink-3">{news.sourceName}</span>
                      <span>·</span>
                      <time dateTime={news.timelineAt}>{beijingDate(news.timelineAt)}</time>
                    </div>
                    <Link
                      to={isEn ? `/en/items/${news.id}` : `/items/${news.id}`}
                      className="block text-[14px] font-medium leading-snug text-ink transition-colors group-hover:text-accent"
                    >
                      {news.title}
                    </Link>
                    {news.summary && (
                      <p className="mt-1 text-[12.5px] text-ink-3 line-clamp-1 leading-relaxed">
                        {news.summary}
                      </p>
                    )}
                  </div>
                  <Link
                    to={isEn ? `/en/items/${news.id}` : `/items/${news.id}`}
                    className="shrink-0 text-[12px] font-medium text-accent hover:underline sm:self-center"
                  >
                    {isEn ? "Details →" : "查看详情 →"}
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Related Interviews from interviews module */}
        {relatedInterviews.length > 0 && (
          <section className="mt-6 rounded-2xl border border-accent/20 bg-accent-soft/20 p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-line-soft pb-3">
              <div className="flex items-center gap-2">
                <span className="text-[15px]">🎙️</span>
                <h2 className="font-serif text-[16px] font-bold text-ink">
                  {isEn ? "Related Executive Interviews" : "关联人物深度访谈专题"}
                </h2>
              </div>
              <span className="text-[12px] text-accent font-medium">{isEn ? "Thought Leadership" : "思想源头"}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {relatedInterviews.map((iv) => (
                <Link
                  key={iv.id}
                  to={isEn ? `/en/interviews/${iv.id}` : `/interviews/${iv.id}`}
                  className="group flex gap-3 rounded-xl border border-line-soft bg-surface p-3 transition-all hover:border-accent hover:shadow-sm"
                >
                  {iv.thumbnailUrl && (
                    <img
                      src={iv.thumbnailUrl}
                      alt={iv.title}
                      className="h-16 w-24 rounded-lg object-cover shrink-0 bg-surface-2"
                      loading="lazy"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-ink-4">
                      <span className="font-semibold text-accent">{iv.interviewee || iv.channelName}</span>
                      {iv.intervieweeTitle && <span className="truncate">· {iv.intervieweeTitle}</span>}
                    </div>
                    <h3 className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug text-ink group-hover:text-accent transition-colors">
                      {iv.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Engagement Box */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line-soft bg-surface-2 p-4.5 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13.5px] font-medium text-ink">
              {isEn ? "Helpful for your research or decisions?" : "对您的工作或技术决策有启发？"}
            </span>
            <button
              type="button"
              onClick={handleReact}
              disabled={inspired}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium transition-all ${
                inspired
                  ? "bg-amber-soft text-gold-deep font-semibold shadow-xs"
                  : "border border-line bg-surface text-ink-2 hover:border-gold-deep hover:text-gold-deep active:scale-95"
              } ${isBouncing ? "scale-108" : ""}`}
            >
              <span>{inspired ? (isEn ? "Inspired" : "已获得启发") : (isEn ? "Inspiring" : "有启发")}</span>
              <span className="font-mono text-[12px] opacity-80">({inspiringCount})</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:border-ink-4 hover:text-ink"
          >
            <span>{isEn ? "Generate Share Poster" : "生成分享海报"}</span>
          </button>
        </div>

        {/* Bottom CTA Card */}
        <div className="mt-8 rounded-2xl border border-line bg-surface-2 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="font-serif text-[18px] font-semibold text-ink">
                {isEn ? "Enjoyed this product teardown?" : "喜欢这份行业产品拆解？"}
              </h3>
              <p className="mt-1 text-[13px] text-ink-3">
                {isEn
                  ? `Subscribe to ${SITE.name} PRO Weekly Brief to receive top industry shifts and reports.`
                  : `订阅${SITE.nameZh} PRO 内参周报，每周顶级行业变量与深度研报第一时间送达飞书。`}
              </p>
            </div>
            <Link
              to={isEn ? "/en/pro" : "/pro"}
              className="shrink-0 rounded-full bg-accent px-5 py-2.5 text-[13.5px] font-medium text-accent-contrast shadow-xs transition-opacity hover:opacity-90 text-center"
            >
              {isEn ? "Explore PRO Subscription →" : "前往 PRO 订阅专区 →"}
            </Link>
          </div>
        </div>

        {posterOpen && (
          <Suspense fallback={null}>
            <PosterSheet
              id={item.id}
              title={item.title}
              src={`/og/products/${item.id}.png`}
              open={posterOpen}
              onClose={() => setPosterOpen(false)}
            />
          </Suspense>
        )}
      </article>
    </ArticleLayout>
  );
}
