import { SITE, withSubject } from "@aihot/industry/site";
import { useLoaderData, useLocation } from "react-router";
import type { Route } from "./+types/report-latest";
import type { ReportDetail, ReportNavigationEntry } from "@aihot/contracts/site";
import { loadOr404 } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { beijingDate } from "../lib/format";
import { EmptyState } from "../components/ui/Page";
import { ReportLayout } from "../features/report/ReportLayout";
import { ReportPaper } from "../features/report/ReportPaper";
import { KIND_LABEL, kindFromPath } from "../features/report/format";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/locale";

export async function loader({ request }: Route.LoaderArgs) {
  const kind = kindFromPath(new URL(request.url).pathname);
  const { index, report } = await loadOr404<{ index: ReportNavigationEntry[]; report: ReportDetail | null }>(`/api/site/reports/${kind}/latest-page`, { signal: request.signal, request });
  return { kind, report, index, today: beijingDate(Date.now()) };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const isEn = localeFromPathname(location.pathname) === "en";
  const kind = loaderData?.kind ?? "daily";
  const enKindLabel = kind === "daily" ? "Daily Digest" : kind === "weekly" ? "Weekly Review" : "Monthly Digest";
  return pageMeta({
    title: isEn ? `AI ${enKindLabel}` : `AI ${KIND_LABEL[kind]}`,
    description: isEn
      ? `Quantara AI ${enKindLabel}, published at 08:00 (UTC+8).`
      : kind === "daily" ? `${SITE.nameZh}每天 08:00（北京时间）发布的${withSubject("日报")}。` : kind === "weekly" ? "每周综合回顾。" : "每月盘点。",
    path: location.pathname,
    image: `/og/pages/${kind}.png`,
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=300" };
}

export default function ReportLatestPage() {
  const { kind, report, index, today } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  const enKindLabel = kind === "daily" ? "Daily Digest" : kind === "weekly" ? "Weekly Review" : "Monthly Digest";

  return (
    <ReportLayout kind={kind} index={index} current={report?.key ?? null} today={today}>
      {report ? (
        <ReportPaper report={report} index={index} />
      ) : (
        <EmptyState title={isEn ? `No AI ${enKindLabel} Published Yet` : `还没有发布 AI ${KIND_LABEL[kind]}`}>
          {isEn ? "The first issue will appear here once published." : "第一期发布后会出现在这里。"}
        </EmptyState>
      )}
    </ReportLayout>
  );
}
