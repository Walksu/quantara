import { SITE, withSubject } from "@aihot/industry/site";
import { Link, redirect, useLoaderData } from "react-router";
import type { Route } from "./+types/topic";
import type { FeedItemSummary } from "@aihot/contracts/site";
import type { EntityDossierProfile } from "@aihot/contracts/entity-dossier";
import { loadOr404 } from "../lib/api.server";
import { breadcrumbLd, pageMeta, titled } from "../lib/seo";
import { localizedPath } from "../i18n/locale";
import { DayList, Pagination } from "../features/feed/DayList";
import { EmptyState, MoreLink } from "../components/ui/Page";
import { EntityDossierTimeline } from "../components/dossier/EntityDossierTimeline";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";
import { TOPIC_I18N } from "../i18n/topics-data";

/** Selected items of a topic: shared caches keep the page as long as its api answer (one minute). */
export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60" };
}

interface TopicPageData {
  topic: {
    slug: string;
    name: string;
    group: string;
    definition: string;
    total: number;
    indexable: boolean;
    related: Array<{ slug: string; name: string }>;
    dossier?: EntityDossierProfile | null;
  };
  items: FeedItemSummary[];
  page: number;
  pageCount: number;
}

export async function loader({ params, request }: Route.LoaderArgs) {
  const page = params.page ? Number(params.page) : 1;
  if (params.page !== undefined && (!/^\d+$/.test(params.page) || page < 1)) throw new Response("Not found", { status: 404 });
  // Page 1 lives at the topic's own address (308).
  if (params.page === "1") throw redirect(localizedPath(request, `/topics/${params.slug}`), 308);
  const data = await loadOr404<TopicPageData>(`/api/site/topics/${encodeURIComponent(params.slug)}?page=${page}`, { signal: request.signal });
  return { data };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } } = {} as any) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  if (!loaderData) return [{ title: titled(isEn ? "Topic Not Found" : "主题不存在") }, { name: "robots", content: "noindex" }];
  const { topic, page } = loaderData.data;
  const path = page > 1
    ? (isEn ? `/en/topics/${topic.slug}/page/${page}` : `/topics/${topic.slug}/page/${page}`)
    : (isEn ? `/en/topics/${topic.slug}` : `/topics/${topic.slug}`);
  const topicName = isEn ? (TOPIC_I18N[topic.slug]?.nameEn || topic.name) : topic.name;
  const topicDef = isEn ? (TOPIC_I18N[topic.slug]?.defEn || topic.definition) : topic.definition;
  return pageMeta({
    title: page > 1 ? (isEn ? `${topicName} · Page ${page}` : `${topicName} · 第 ${page} 页`) : topicName,
    description: topicDef,
    path,
    image: `/og/topics/${topic.slug}.png`,
    noindex: !topic.indexable,
    jsonLd: breadcrumbLd([
      { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
      { name: isEn ? "Topics" : "主题", path: isEn ? "/en/topics" : "/topics" },
      { name: topicName, path },
    ]),
  });
}

export default function TopicPage() {
  const { data } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  const { topic, items, page, pageCount } = data;
  const href = (p: number) => {
    const base = isEn ? `/en/topics/${topic.slug}` : `/topics/${topic.slug}`;
    return p <= 1 ? base : `${base}/page/${p}`;
  };
  const first = (page - 1) * 20 + 1;
  const last = first + items.length - 1;
  const displayName = isEn ? (TOPIC_I18N[topic.slug]?.nameEn || topic.name) : topic.name;
  const displayDef = isEn ? (TOPIC_I18N[topic.slug]?.defEn || topic.definition) : topic.definition;

  return (
    <div className="pb-6">
      <header className="pb-4 pt-5 lg:pt-1">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[22px] font-bold leading-[1.35] text-ink">{displayName}</h1>
          <span className="hidden pt-2 lg:block">
            <MoreLink to={isEn ? "/en/topics" : "/topics"}>{isEn ? "All Topics" : "全部主题"}</MoreLink>
          </span>
        </div>
        <p className="mt-1 max-w-[640px] text-[13px] leading-relaxed text-ink-3">{displayDef}</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="text-[12.5px] text-ink-4">
            <span className="num mr-1 text-[20px] font-bold text-ink">
              {topic.total.toLocaleString(isEn ? "en-US" : "zh-CN")}
            </span>
            {isEn ? " featured items" : "条精选"}
          </span>
          {topic.related.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
              <span className="text-ink-4">{isEn ? "Related Topics" : "相关主题"}</span>
              {topic.related.map((r) => {
                const relName = isEn ? (TOPIC_I18N[r.slug]?.nameEn || r.name) : r.name;
                return (
                  <Link key={r.slug} to={isEn ? `/en/topics/${r.slug}` : `/topics/${r.slug}`} className="chip">
                    {relName}
                  </Link>
                );
              })}
            </span>
          )}
        </div>
      </header>

      {page === 1 && topic.dossier && (
        <EntityDossierTimeline dossier={topic.dossier} isEn={isEn} />
      )}

      <div className="mb-1 mt-2 flex items-baseline justify-between">
        <h2 className="text-[18px] font-bold text-ink">{isEn ? "Latest Featured" : "最新精选"}</h2>
        {items.length > 0 && (
          <span className="num text-[12px] text-ink-4">
            {isEn
              ? `Items ${first}–${last} of ${topic.total.toLocaleString("en-US")}`
              : `第 ${first}–${last} 条 · 共 ${topic.total.toLocaleString("zh-CN")} 条`}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <div className="lg:card">
          <EmptyState title={isEn ? "No featured articles in this topic yet" : "这个主题暂时还没有精选内容"} />
        </div>
      ) : (
        <DayList items={items} />
      )}
      <Pagination page={page} pageCount={pageCount} href={href} />
    </div>
  );
}
