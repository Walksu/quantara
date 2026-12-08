import { Link, useLoaderData } from "react-router";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { t, topicsLead, type MessageKey } from "../i18n/messages";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";
import { TOPIC_I18N } from "../i18n/topics-data";

interface TopicSummary {
  slug: string;
  name: string;
  group: "company" | "field" | "genre";
  definition: string;
  total: number;
  recent: number;
  indexable: boolean;
  latestAt: string | null;
}

export async function loader({ request }: { request: Request }) {
  return apiGet<{ topics: TopicSummary[] }>("/api/site/topics", { signal: request.signal });
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  return pageMeta({
    title: isEn ? "Topics" : "主题",
    description: isEn
      ? "AI topics aggregated by companies & models, research fields, and media types across 38+ directions."
      : "按公司与模型、技术方向、内容形态聚合的 AI 主题页：OpenAI、Anthropic、Agent、多模态、论文与教程等 38 个方向。",
    path: isEn ? "/en/topics" : "/topics",
    image: "/og/pages/topics.png",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

const GROUPS = [
  { key: "company", name: "公司与模型", blurb: "按厂商与模型系追踪：谁发了什么、又赢了哪一局" },
  { key: "field", name: "技术方向", blurb: "按技术领域深挖：Agent、多模态、具身智能……" },
  { key: "genre", name: "内容形态", blurb: "按内容类型浏览：论文、教程、观点、政策……" },
] as const;

const GROUP_COPY: Record<(typeof GROUPS)[number]["key"], { name: MessageKey; blurb: MessageKey }> = {
  company: { name: "topics.company", blurb: "topics.companyBlurb" },
  field: { name: "topics.field", blurb: "topics.fieldBlurb" },
  genre: { name: "topics.genre", blurb: "topics.genreBlurb" },
};

export default function TopicsPage() {
  const { topics } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  return (
    <div className="pb-10">
      <header className="pb-2 pt-5 lg:pt-1">
        <h1 className="text-[24px] font-semibold leading-[1.3] text-ink">{t(locale, "topics.title")}</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
          {topicsLead(locale, topics.length)}
        </p>
      </header>
      {GROUPS.map((g) => (
        <section key={g.key} aria-labelledby={`topics-${g.key}`} className="pt-8">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 id={`topics-${g.key}`} className="text-[15px] font-bold text-ink">
              {t(locale, GROUP_COPY[g.key].name)}
            </h2>
            <p className="text-[12px] text-ink-4">{t(locale, GROUP_COPY[g.key].blurb)}</p>
          </div>
          <ul className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {topics
              .filter((t) => t.group === g.key)
              .map((t) => {
                const displayName = isEn ? (TOPIC_I18N[t.slug]?.nameEn || t.name) : t.name;
                const displayDef = isEn ? (TOPIC_I18N[t.slug]?.defEn || t.definition) : t.definition;
                return (
                  <li key={t.slug}>
                    <Link
                      to={isEn ? `/en/topics/${t.slug}` : `/topics/${t.slug}`}
                      prefetch="intent"
                      aria-label={isEn ? `View featured articles on ${displayName}` : `查看${displayName}相关精选文章`}
                      className="card card-hover group flex h-full flex-col px-5 py-[18px]"
                    >
                      <span className="text-[15px] font-bold text-ink transition-colors group-hover:text-accent">{displayName}</span>
                      <span className="mt-1.5 line-clamp-2 flex-1 text-[12.5px] leading-[1.7] text-ink-3">{displayDef}</span>
                      <span className="mono mt-3 text-[11.5px] text-accent">
                        {isEn ? `View ${t.total} featured` : `查看 ${t.total} 条精选`}{" "}
                        <span className="inline-block transition-transform duration-200 group-hover:translate-x-0.5">→</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
