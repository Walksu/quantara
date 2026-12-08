import { SITE } from "@aihot/industry/site";
import { Link, redirect, useLoaderData } from "react-router";
import {
  INTERVIEW_CATEGORIES,
  type InterviewCategory,
  type InterviewListResponse,
} from "@aihot/contracts/interviews";
import { EmptyState } from "../components/ui/Page";
import { PillTabs } from "../components/ui/Tabs";
import { Pagination } from "../features/feed/DayList";
import { loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { breadcrumbLd, collectionPageLd, listPath, pageMeta } from "../lib/seo";
import { localeFromPathname } from "../lib/i18n";
import { resolveLexQiaomuInfo } from "../components/interview/lex-qiaomu";
import { localizedPath } from "../i18n/locale";
import { t } from "../i18n/messages";
import { useLocale } from "../i18n/use-locale";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const requested = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const category = (url.searchParams.get("category") || "all").trim();
  const query: Record<string, string | number> = { page: requested };
  if (category && category !== "all") {
    query.category = category;
  }

  const data = await loadOr404<InterviewListResponse>(
    `/api/site/interviews${queryString(query)}`,
    { signal: request.signal, request }
  );

  if (requested > data.pageCount && data.pageCount > 0) {
    const catSuffix = category && category !== "all" ? `category=${category}` : "";
    const pSuffix = data.pageCount > 1 ? `page=${data.pageCount}` : "";
    const qs = [pSuffix, catSuffix].filter(Boolean).join("&");
    throw redirect(localizedPath(request, qs ? `/interviews?${qs}` : "/interviews"));
  }

  return { data, currentCategory: category };
}

export function meta({
  loaderData,
  location,
}: {
  loaderData?: { data: InterviewListResponse; currentCategory?: string };
  location?: { pathname: string };
} = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const page = loaderData?.data.page ?? 1;
  const currentCategory = loaderData?.currentCategory || "all";
  const locale = isEn ? "en" : "zh";

  const catMeta = INTERVIEW_CATEGORIES.find((c) => c.key === currentCategory);
  const catLabel =
    catMeta && catMeta.key !== "all"
      ? isEn
        ? ` — ${catMeta.labelEn}`
        : ` · ${catMeta.labelZh}`
      : "";

  const title = isEn
    ? `Interviews${catLabel} — AI Dialogues & In-depth Conversations`
    : `访谈${catLabel} — AI 行业深度对谈与专访精选`;
  const desc = isEn
    ? `Selected AI industry interviews and dialogues curated by ${SITE.name}.`
    : `${SITE.nameZh}收录的精选行业访谈与对话。`;
  const path = listPath(isEn ? "/en/interviews" : "/interviews", {
    page: page > 1 ? page : null,
  });

  return pageMeta({
    title,
    description: desc,
    path,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: isEn ? "Interviews" : "访谈", path: isEn ? "/en/interviews" : "/interviews" },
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

export default function InterviewsPage() {
  const { data, currentCategory } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";

  const tabs = INTERVIEW_CATEGORIES.map((cat) => {
    const isAll = cat.key === "all";
    const to = isEn
      ? (isAll ? "/en/interviews" : `/en/interviews?category=${cat.key}`)
      : (isAll ? "/interviews" : `/interviews?category=${cat.key}`);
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
    <div className="pb-10">
      <header className="pb-3 pt-5 lg:pt-1">
        <h1 className="text-[24px] font-semibold leading-[1.3] text-ink">{t(locale, "interviews.title")}</h1>
        <p className="mt-1 text-[13px] text-ink-3">{t(locale, "interviews.lead")}</p>
        <div className="mt-3.5 pt-1">
          <PillTabs
            items={tabs}
            active={currentCategory}
            layoutId="interviews-cat"
            size="sm"
            className="w-full"
          />
        </div>
      </header>

      {data.items.length === 0 ? (
        <EmptyState title={t(locale, "interviews.empty")} />
      ) : (
        <ul className="divide-y divide-line-soft">
          {data.items.map((item) => {
            const isLex = Boolean(resolveLexQiaomuInfo(item));
            const catBadge = getCategoryBadge(item.category);
            return (
              <li key={item.id}>
                <Link
                  to={isEn ? `/en/interviews/${item.id}` : `/interviews/${item.id}`}
                  prefetch="intent"
                  className="group flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 sm:gap-6 py-4.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-serif text-[17.5px] font-semibold leading-snug text-ink group-hover:text-accent transition-colors">
                      {cleanText(item.title)}
                    </div>

                    {item.interviewee ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px]">
                        <span className="font-medium text-ink-2">{cleanText(item.interviewee)}</span>
                        {item.intervieweeTitle ? (
                          <span className="text-ink-4">· {cleanText(item.intervieweeTitle)}</span>
                        ) : null}
                        {catBadge ? (
                          <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium text-accent">
                            {catBadge}
                          </span>
                        ) : null}
                        {item.topic ? (
                          <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11.5px] text-ink-3">
                            {cleanText(item.topic)}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      catBadge ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px]">
                          <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium text-accent">
                            {catBadge}
                          </span>
                          {item.topic ? (
                            <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[11.5px] text-ink-3">
                              {cleanText(item.topic)}
                            </span>
                          ) : null}
                        </div>
                      ) : null
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-4">
                      <span className="truncate max-w-[200px]">{cleanText(item.channelName)}</span>
                      <span>·</span>
                      <time dateTime={item.publishedAt} className="num">
                        {beijingDate(item.publishedAt)}
                      </time>
                      {isLex ? (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            <span className="size-1 rounded-full bg-emerald-500" />
                            {isEn ? "Xiangyang Qiaomu Guided Reading" : "向阳乔木中文精读"}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                <div className="relative aspect-video w-full sm:w-48 sm:shrink-0 overflow-hidden rounded-panel bg-surface ring-1 ring-inset ring-line-soft">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="size-full flex items-center justify-center text-ink-4 text-[12px]">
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

      {data.pageCount > 1 ? (
        <Pagination
          page={data.page}
          pageCount={data.pageCount}
          href={(page) => {
            const base = isEn ? "/en/interviews" : "/interviews";
            const catPart = currentCategory && currentCategory !== "all" ? `category=${currentCategory}` : "";
            const pagePart = page > 1 ? `page=${page}` : "";
            const qs = [pagePart, catPart].filter(Boolean).join("&");
            return qs ? `${base}?${qs}` : base;
          }}
        />
      ) : null}
    </div>
  );
}
