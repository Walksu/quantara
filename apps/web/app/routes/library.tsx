import { redirect, useLoaderData } from "react-router";
import type { LibraryListItem, LibraryListResponse } from "@aihot/contracts/library";
import type { Route } from "./+types/library";
import { EmptyState } from "../components/ui/Page";
import { Pagination } from "../features/feed/DayList";
import {
  EditorialGridSection,
  EditorialHero,
  EditorialMasthead,
  type EditorialItem,
} from "../components/editorial/EditorialShowcase";
import { loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { listPath, readerMeta } from "../lib/seo";
import { localizedPath } from "../i18n/locale";
import { t } from "../i18n/messages";
import { useLocale } from "../i18n/use-locale";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const isEn = url.pathname === "/en/library" || url.pathname.startsWith("/en/library");
  const locale = isEn ? "en" : "zh";
  const requested = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const data = await loadOr404<LibraryListResponse>(`/api/site/library${queryString({ page: requested, locale })}`, { signal: request.signal });
  if (requested > data.pageCount) throw redirect(localizedPath(request, data.pageCount <= 1 ? "/library" : `/library?page=${data.pageCount}`));
  return { data, locale };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const page = loaderData?.data.page ?? 1;
  const locale = location.pathname === "/en" || location.pathname.startsWith("/en/") ? "en" : "zh";
  return readerMeta(location.pathname, {
    title: t(locale, "library.title"),
    description: t(locale, "library.description"),
    path: listPath(locale === "en" ? "/en/library" : "/library", { page: page > 1 ? page : null }),
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

function toEditorialItem(item: LibraryListItem, isEn: boolean): EditorialItem {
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
    eyebrow: item.kind === "pdf" ? "PDF SPEC" : (isEn ? "DEEP RESEARCH" : "深度研报"),
    metaTag,
  };
}

export default function LibraryPage() {
  const { data } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  const mapped = data.items.map((item) => toEditorialItem(item, isEn));
  const showHero = data.page === 1 && mapped.length >= 2;
  const heroLead = showHero ? mapped[0]! : null;
  const heroSecondary = showHero ? mapped.slice(1, 5) : [];
  const gridItems = showHero ? mapped.slice(5) : mapped;

  return (
    <div className="pb-14">
      <EditorialMasthead
        eyebrow={isEn ? "AI & SYSTEMS INTELLIGENCE ARCHIVE" : "QUANTARA INTELLIGENCE ARCHIVE"}
        title={t(locale, "library.title")}
        subtitle={
          isEn
            ? "Long-form architectural deep dives, state-of-the-art syntheses, and peer-verified research papers."
            : "聚焦大模型前沿架构、智能体基建与系统工程的深度出版物，支持活体生态追踪与同行核验。"
        }
      />
      <div className="border-t border-line-strong" />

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
                  ? (isEn ? "More in Archive" : "智库归档")
                  : (isEn ? `Archive · Page ${data.page}` : `智库归档 · 第 ${data.page} 页`)
              }
              items={gridItems}
            />
          )}
        </>
      )}

      <div className="mt-6">
        <Pagination
          page={data.page}
          pageCount={data.pageCount}
          href={(page) => (isEn ? (page <= 1 ? "/en/library" : `/en/library?page=${page}`) : (page <= 1 ? "/library" : `/library?page=${page}`))}
        />
      </div>
    </div>
  );
}
