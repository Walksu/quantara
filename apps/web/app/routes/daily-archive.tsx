import { SITE, withSubject } from "@aihot/industry/site";
import { Link, useLoaderData } from "react-router";
import type { ReportIndexEntry } from "@aihot/contracts/site";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { beijingDate, beijingWeekday } from "../lib/format";
import { ReportLayout } from "../features/report/ReportLayout";
import { archiveGroups } from "../features/report/format";
import { Rows, SectionPage } from "../features/report/ReportPaper";
import { Nameplate } from "../features/report/Nameplate";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";

export async function loader({ request }: { request: Request }) {
  const { items: index } = await apiGet<{ items: ReportIndexEntry[] }>("/api/site/reports/daily", { signal: request.signal, request });
  return { index, today: beijingDate(Date.now()) };
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  return pageMeta({
    title: isEn ? "Daily Digest · Archives" : `${withSubject("日报")} · 历史存档`,
    description: isEn ? `Historical daily digests from ${SITE.nameEn}, archived by date.` : `${SITE.nameZh}历史日报，按日期归档。`,
    path: isEn ? "/en/daily/archive" : "/daily/archive",
    image: "/og/pages/daily.png",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=300" };
}

export default function DailyArchive() {
  const locale = useLocale();
  const isEn = locale === "en";
  const { index, today } = useLoaderData<typeof loader>();
  const months = archiveGroups("daily", index, locale);
  return (
    <ReportLayout kind="daily" index={index} current={null} today={today}>
      <div className="@container">
        <header className="pt-5 lg:pt-0">
          <div className="flex items-center justify-between gap-4 text-[12px] text-ink-4">
            <span>{isEn ? `${SITE.nameEn} · Daily Digest` : `${SITE.nameZh} · ${withSubject("日报")}`}</span>
            <span>
              {isEn ? (
                <>Total <span className="num">{index.length}</span> issues</>
              ) : (
                <>共 <span className="num">{index.length}</span> 期</>
              )}
            </span>
          </div>
          <div className="py-6 @[880px]:py-8">
            <h1 id="report-start">
              <span className="sr-only">{isEn ? "Daily Digest Archives" : "日报合订本"}</span>
              <Nameplate which="archive" className="block h-[50px] w-auto @[520px]:h-[70px] @[880px]:h-[98px]" />
            </h1>
          </div>
          <div aria-hidden="true" className="border-t border-line-strong" />
        </header>
        {months.map((m) => (
          <SectionPage key={m.id} id={`m-${m.id}`} label={m.label}>
            <Rows items={m.entries}>
              {(e, cell) => (
                <Link key={e.key} to={isEn ? `/en/daily/${e.key}` : `/daily/${e.key}`} prefetch="intent" className={`group flex gap-4 py-4 ${cell}`}>
                  <span className="flex w-9 shrink-0 flex-col items-center">
                    <span className="num text-[24px] font-black leading-none tracking-[-0.03em] text-ink transition-colors group-hover:text-accent">{e.key.slice(8, 10)}</span>
                    <span className="mt-1.5 text-[10.5px] leading-none text-ink-4">
                      {isEn ? new Date(e.key).toLocaleDateString("en-US", { weekday: "short" }) : beijingWeekday(e.key).replace("星期", "周")}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold leading-[1.55] text-ink transition-colors group-hover:text-accent">
                      {e.title ?? (isEn ? `Daily Digest ${e.key}` : `${withSubject("日报")} ${e.key}`)}
                    </span>
                    <span className="mt-1 block text-[12px] text-ink-4">
                      <span className="num">{e.count}</span> {isEn ? "highlights" : "件大事"}
                    </span>
                  </span>
                </Link>
              )}
            </Rows>
          </SectionPage>
        ))}
      </div>
    </ReportLayout>
  );
}
