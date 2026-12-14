import { useState } from "react";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import { apiGet } from "../lib/api.server";
import { localeFromPathname } from "../lib/i18n";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { breadcrumbLd, collectionPageLd, pageMeta } from "../lib/seo";
import {
  DEFAULT_READING_LISTS,
  DEFAULT_TOPICS,
  type FrontierFeedData,
  type FrontierPaper,
  type ReadingListItem,
} from "../features/frontier/types";

const PAGE_SIZE = 40;

const EMPTY_FEED: FrontierFeedData = {
  stats: {
    totalPapers: 0,
    totalIssues: 0,
    sinceYear: "2026",
    sinceDate: "2026-12-06",
    latestDate: "2026-12-06",
    archiveMonths: [],
    dailyBars: [],
  },
  topics: DEFAULT_TOPICS,
  readingLists: DEFAULT_READING_LISTS,
  papers: [],
  total: 0,
  page: 1,
  pageSize: PAGE_SIZE,
  activeIssueNumber: null,
  activeIssueDate: null,
};

function findCollectionMeta(listId: string, readingLists?: ReadingListItem[]): ReadingListItem | null {
  const fromApi = readingLists?.find((r) => r.id === listId);
  const fromDefault = DEFAULT_READING_LISTS.find((r) => r.id === listId);
  const base = fromApi ?? fromDefault;
  if (!base) return null;
  return {
    ...fromDefault,
    ...fromApi,
    id: base.id,
    labelEn: fromApi?.labelEn ?? fromDefault?.labelEn ?? base.labelEn,
    labelZh: fromApi?.labelZh ?? fromDefault?.labelZh ?? base.labelZh,
    shortLabelEn: fromApi?.shortLabelEn ?? fromDefault?.shortLabelEn ?? fromApi?.labelEn ?? fromDefault?.labelEn,
    shortLabelZh: fromApi?.shortLabelZh ?? fromDefault?.shortLabelZh ?? fromApi?.labelZh ?? fromDefault?.labelZh,
    eyebrowEn: fromApi?.eyebrowEn ?? fromDefault?.eyebrowEn,
    eyebrowZh: fromApi?.eyebrowZh ?? fromDefault?.eyebrowZh,
    descriptionEn: fromApi?.descriptionEn ?? fromDefault?.descriptionEn,
    descriptionZh: fromApi?.descriptionZh ?? fromDefault?.descriptionZh,
  };
}

function formatShortAuthors(authors: string): string {
  const list = authors
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) return "ARXIV PREPRINT";
  if (list.length === 1) return list[0]!;
  return `${list[0]} ET AL.`;
}

function CollectionPaperThumb({ paper }: { paper: FrontierPaper }) {
  if (paper.firstPageImageUrl) {
    return (
      <img
        src={paper.firstPageImageUrl}
        alt={paper.titleEn}
        className="h-full w-full object-cover object-top"
        loading="lazy"
      />
    );
  }
  return (
    <div className="flex h-full flex-col justify-between bg-surface p-2">
      <div className="font-mono text-[6.5px] text-ink-4">arXiv:{paper.arxivId}</div>
      <div className="line-clamp-4 font-serif text-[8.5px] font-semibold leading-tight text-ink">
        {paper.titleEn}
      </div>
      <div className="truncate font-serif text-[7px] text-ink-3">{paper.authors}</div>
    </div>
  );
}

export async function loader({ params, request }: { params: { listId?: string }; request: Request }) {
  const listId = (params.listId ?? "").trim();
  const baseMeta = findCollectionMeta(listId);
  if (!baseMeta) {
    throw new Response("Not Found", { status: 404 });
  }

  const url = new URL(request.url);
  const qs = new URLSearchParams();
  qs.set("list", listId);
  qs.set("pageSize", String(PAGE_SIZE));
  const q = url.searchParams.get("q");
  const page = url.searchParams.get("page");
  if (q) qs.set("q", q);
  if (page) qs.set("page", page);

  const feed = await apiGet<FrontierFeedData>(`/api/site/frontier/papers?${qs.toString()}`, {
    signal: request.signal,
  }).catch(() => EMPTY_FEED);

  return { listId, feed };
}

function conciseDescription(raw: string, maxLen = 140): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[.,;:\s]+$/, "")}…`;
}

export function meta({
  loaderData,
  data,
  location,
}: {
  loaderData?: { listId: string; feed: FrontierFeedData };
  data?: { listId: string; feed: FrontierFeedData };
  location?: { pathname: string };
}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const locale = isEn ? "en" : "zh";
  const resolved = loaderData ?? data;
  const listId = resolved?.listId ?? "";
  const item = findCollectionMeta(listId, resolved?.feed?.readingLists);
  if (!item) {
    return pageMeta({
      title: isEn ? "Collection Not Found" : "未找到该专题合集",
      description: isEn ? SITE.nameEn : SITE.nameZh,
      path: location?.pathname || (isEn ? "/en/frontier" : "/frontier"),
      locale,
      noindex: true,
    });
  }
  const label = isEn ? (item.shortLabelEn ?? item.labelEn) : (item.shortLabelZh ?? item.labelZh);
  const title = isEn ? `${label} — Paper Collection` : `${label} — 专题论文合集`;
  const rawDesc = (isEn ? item.descriptionEn : item.descriptionZh) ?? (isEn ? SITE.nameEn : SITE.nameZh);
  const description = conciseDescription(rawDesc, 140);
  const path = isEn ? `/en/frontier/collections/${item.id}` : `/frontier/collections/${item.id}`;
  return pageMeta({
    title,
    description,
    path,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: isEn ? "Frontier Papers" : "前沿论文", path: isEn ? "/en/frontier" : "/frontier" },
        { name: label, path },
      ]),
      collectionPageLd(title, description, path, locale),
    ],
  });
}

export default function FrontierCollectionPage() {
  const { listId, feed } = useLoaderData<typeof loader>();
  const params = useParams();
  const activeId = params.listId ?? listId;
  const [searchParams, setSearchParams] = useSearchParams();
  const locale = useLocale();
  const l = useLocalize();
  const isEn = locale === "en";

  const urlQuery = searchParams.get("q") ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);

  const rawLists = feed.readingLists.length ? feed.readingLists : DEFAULT_READING_LISTS;
  const readingLists = rawLists.map((item) => findCollectionMeta(item.id, rawLists) ?? item);
  const activeList = findCollectionMeta(activeId, rawLists) ?? readingLists[0]!;
  const otherLists = readingLists.filter((item) => item.id !== activeList.id);

  const papers = feed.papers;
  const totalPages = Math.max(1, Math.ceil(feed.total / (feed.pageSize || PAGE_SIZE)));
  const collectionCount = urlQuery.trim() ? feed.total : (activeList.count ?? feed.total);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    const trimmed = queryInput.trim();
    if (trimmed) next.set("q", trimmed);
    else next.delete("q");
    next.delete("page");
    setSearchParams(next, { preventScrollReset: false });
  };

  const resetSearch = () => {
    setQueryInput("");
    setSearchParams({}, { preventScrollReset: false });
  };

  const goToPage = (pg: number) => {
    const next = new URLSearchParams(searchParams);
    if (pg <= 1) next.delete("page");
    else next.set("page", String(pg));
    setSearchParams(next, { preventScrollReset: false });
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Top Kicker */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3">
        <Link to={l("/frontier")} className="text-ink-3 transition-colors hover:text-accent">
          ← {isEn ? "ALL PAPERS" : "全部前沿论文"}
        </Link>
        <span>{isEn ? "PAPER COLLECTION" : "专题论文合集"}</span>
      </div>

      {/* Collection Masthead */}
      <header className="pb-7">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div className="max-w-[600px]">
            <h1 className="font-serif text-[40px] leading-[1.06] tracking-tight text-ink sm:text-[54px]">
              {isEn ? activeList.shortLabelEn ?? activeList.labelEn : activeList.shortLabelZh ?? activeList.labelZh}
            </h1>
            <p className="mt-4 font-serif text-[16.5px] leading-[1.58] text-ink-2">
              {isEn ? activeList.descriptionEn : activeList.descriptionZh}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Link
                to={l("/frontier")}
                className="inline-flex items-center gap-2 border border-line-strong bg-ink px-4 py-2 text-[13px] font-medium text-bg transition-colors hover:border-accent hover:bg-accent hover:text-white"
              >
                <span>{isEn ? "Browse daily issues" : "浏览每日精选期刊"}</span>
                <span aria-hidden="true">→</span>
              </Link>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                {isEn ? "CURATED DAILY · HUMAN-REVIEWED" : "每日更新 · 人工终审收录"}
              </span>
            </div>
          </div>

          <div className="shrink-0 pt-1 text-left sm:text-right">
            <div className="font-serif text-[36px] leading-none text-ink tabular-nums sm:text-[42px]">
              {collectionCount.toLocaleString()}
            </div>
            <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
              {isEn ? (collectionCount === 1 ? "PAPER" : "PAPERS") : "收录论文"}
            </div>
          </div>
        </div>
      </header>

      {/* Collection-Scoped Search Bar */}
      <form onSubmit={handleSearch} className="mb-6 flex border border-line bg-bg">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5">
          <svg className="size-4 shrink-0 text-ink-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={
              isEn
                ? "Search this collection"
                : "在本专题合集中搜索标题、作者、机构或 arXiv 编号…"
            }
            aria-label={isEn ? "Search this collection" : "在本专题合集中搜索"}
            className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-4"
          />
          {urlQuery && (
            <button
              type="button"
              onClick={resetSearch}
              className="shrink-0 cursor-pointer font-mono text-[11px] uppercase tracking-wider text-accent hover:underline"
            >
              {isEn ? "Reset" : "重置"}
            </button>
          )}
        </div>
        <button
          type="submit"
          className="cursor-pointer border-l border-line bg-ink px-6 py-2.5 text-[13px] font-medium text-bg transition-colors hover:border-accent hover:bg-accent hover:text-white"
        >
          {isEn ? "Search" : "搜索"}
        </button>
      </form>

      {/* Underline Collection Tabs (Switch between curated reading lists cleanly) */}
      <nav aria-label={isEn ? "Collections" : "专题切换"} className="flex flex-wrap items-center gap-6 border-b border-line">
        {readingLists.map((item) => {
          const isActive = item.id === activeList.id;
          return (
            <Link
              key={item.id}
              to={l(`/frontier/collections/${item.id}`)}
              className={`-mb-px border-b-2 pb-3 text-[13.5px] transition-colors ${
                isActive
                  ? "border-accent font-medium text-ink"
                  : "border-transparent text-ink-3 hover:text-ink"
              }`}
            >
              <span>{isEn ? item.shortLabelEn ?? item.labelEn : item.shortLabelZh ?? item.labelZh}</span>
              {typeof item.count === "number" && (
                <span className="ml-1.5 font-mono text-[11.5px] tabular-nums text-ink-4">
                  {item.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Editorial Companion Lead */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line py-6">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-3">
            {isEn ? activeList.eyebrowEn ?? "READING LIST" : activeList.eyebrowZh ?? "专题阅读清单"}
          </div>
          <h2 className="mt-1.5 font-serif text-[22px] leading-[1.25] text-ink sm:text-[26px]">
            {urlQuery.trim()
              ? isEn
                ? `Matches for "${urlQuery.trim()}" in this collection`
                : `本专题中匹配 “${urlQuery.trim()}” 的论文`
              : isEn
                ? "Selected papers in this collection."
                : "经人工终审收录于本专题的代表性论文。"}
          </h2>
        </div>
        <Link
          to={l("/all?category=paper")}
          className="font-mono text-[11.5px] text-accent transition-colors hover:underline"
        >
          {isEn ? "Explore full paper archive →" : "查看全部论文流 →"}
        </Link>
      </div>

      {/* Numbered Single-Column Paper List */}
      {papers.length === 0 ? (
        <div className="border-b border-line bg-surface px-6 py-14 text-center">
          <p className="font-serif text-[19px] text-ink">
            {urlQuery.trim()
              ? isEn
                ? "No papers matched your search in this collection."
                : "本专题合集中暂无符合该关键词的论文。"
              : isEn
                ? "New papers for this collection are queued for editorial review."
                : "该专题合集正在持续收录与人工终审中。"}
          </p>
          <p className="mt-2 font-mono text-[12px] text-ink-3">
            {isEn
              ? "Every paper here passes multi-source recall, 6-point verification, and human curation."
              : "仅经由多通道召回、6 项客观核验及人工终审通过的高信号论文才会加入专题清单。"}
          </p>
          {urlQuery.trim() && (
            <button
              type="button"
              onClick={resetSearch}
              className="mt-5 cursor-pointer border border-line-strong bg-ink px-4 py-2 text-[12.5px] font-medium text-bg"
            >
              {isEn ? "Clear search" : "清空搜索词"}
            </button>
          )}
        </div>
      ) : (
        <ol className="divide-y divide-line border-b border-line">
          {papers.map((paper, idx) => {
            const rankStr = String(((feed.page || 1) - 1) * (feed.pageSize || PAGE_SIZE) + idx + 1).padStart(2, "0");
            return (
              <li key={paper.slug} className="py-7">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[36px_108px_1fr] sm:items-start sm:gap-6">
                  {/* Rank Index */}
                  <div className="pt-0.5 font-mono text-[12px] font-medium tabular-nums text-hot">
                    {rankStr}
                  </div>

                  {/* Portrait Page-1 Thumbnail */}
                  <Link
                    to={l(`/frontier/${paper.slug}`)}
                    className="block w-[96px] shrink-0 overflow-hidden border border-line bg-surface shadow-[0_1px_2px_rgba(10,10,10,0.04)] transition-colors hover:border-ink-4 sm:w-[108px]"
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <CollectionPaperThumb paper={paper} />
                    </div>
                  </Link>

                  {/* Paper Summary & Actions */}
                  <div className="min-w-0">
                    <Link to={l(`/frontier/${paper.slug}`)} className="group block">
                      <h3 className="font-serif text-[20px] font-medium leading-[1.26] text-ink transition-colors group-hover:text-accent sm:text-[22px]">
                        {isEn ? paper.titleEn : paper.titleZh}
                      </h3>
                    </Link>

                    {!isEn && paper.titleEn && paper.titleEn !== paper.titleZh && (
                      <div className="mt-1 font-serif text-[13px] leading-[1.35] text-ink-3">
                        {paper.titleEn}
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                      <span>{formatShortAuthors(paper.authors)}</span>
                      <span>·</span>
                      <span className="tabular-nums">{paper.issueDate}</span>
                      <span>·</span>
                      <span className="font-semibold text-hot">
                        {isEn ? paper.topicLabelEn : paper.topicLabelZh}
                      </span>
                      {paper.affiliations && (
                        <>
                          <span>·</span>
                          <span className="normal-case tracking-normal text-ink-3">{paper.affiliations}</span>
                        </>
                      )}
                    </div>

                    <p className="mt-3 font-serif text-[15px] leading-[1.68] text-ink-2">
                      {isEn ? paper.summaryEn : paper.summaryZh}
                    </p>

                    <div className="mt-5 flex flex-wrap items-center gap-2.5">
                      <Link
                        to={l(`/frontier/${paper.slug}#ask-paper-box`)}
                        className="inline-flex items-center border border-accent bg-accent px-3.5 py-2 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
                      >
                        {isEn ? "Chat with this paper" : "向这篇论文提问"}
                      </Link>
                      <Link
                        to={l(`/frontier/${paper.slug}`)}
                        className="inline-flex items-center border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-line-strong"
                      >
                        {isEn ? "Read the summary" : "阅读中文精读"}
                      </Link>
                      <a
                        href={paper.arxivUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-line-strong"
                      >
                        <span>arXiv</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                      <a
                        href={paper.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-line-strong"
                      >
                        <span>PDF</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                      {paper.githubUrl && (
                        <a
                          href={paper.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-line-strong"
                        >
                          <span>GitHub</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Pagination when > 1 page */}
      {totalPages > 1 && (
        <nav
          aria-label={isEn ? "Pagination" : "分页"}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 font-mono text-[11.5px] text-ink-3"
        >
          <span className="tabular-nums">
            {isEn
              ? `${(feed.page - 1) * feed.pageSize + 1}–${(feed.page - 1) * feed.pageSize + papers.length} OF ${feed.total.toLocaleString()}`
              : `第 ${(feed.page - 1) * feed.pageSize + 1}–${(feed.page - 1) * feed.pageSize + papers.length} 篇 / 共 ${feed.total.toLocaleString()} 篇`}
          </span>
          <div className="flex items-center gap-2">
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => goToPage(pg)}
                className={`cursor-pointer px-2.5 py-1 ${
                  pg === feed.page ? "border border-line-strong font-semibold text-ink" : "hover:text-accent"
                }`}
              >
                {pg}
              </button>
            ))}
            {feed.page < totalPages && (
              <button
                type="button"
                onClick={() => goToPage(feed.page + 1)}
                className="cursor-pointer pl-2 hover:text-accent"
              >
                {isEn ? "Next →" : "下一页 →"}
              </button>
            )}
          </div>
        </nav>
      )}

      {/* Other Curated Reading Lists (mirrors DAIR.AI bottom editorial directory) */}
      {otherLists.length > 0 && (
        <section className="mt-12 pt-2">
          <div className="border-b border-line pb-5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "MORE COLLECTIONS" : "更多专题阅读清单"}
            </div>
            <h2 className="mt-1.5 font-serif text-[26px] leading-[1.2] text-ink">
              {isEn ? "Beyond this reading list" : "探索更多严选研究专题"}
            </h2>
            <p className="mt-1.5 text-[14px] text-ink-3">
              {isEn
                ? "Switch to other thematic reading lists curated across our daily paper funnel."
                : "切换浏览 Quantara 每日精选漏斗沉淀的其他高信号前沿专题。"}
            </p>
          </div>
          <div className="divide-y divide-line border-b border-line">
            {otherLists.map((item) => (
              <Link
                key={item.id}
                to={l(`/frontier/collections/${item.id}`)}
                className="group flex flex-col justify-between gap-2 py-5 transition-colors hover:bg-[rgba(10,10,10,0.015)] sm:flex-row sm:items-center sm:px-2"
              >
                <div className="max-w-[660px]">
                  <div className="flex items-center gap-2 font-serif text-[18px] font-medium text-ink transition-colors group-hover:text-accent">
                    <span>{isEn ? item.labelEn : item.labelZh}</span>
                    <span className="font-mono text-[13px] text-ink-3 transition-transform group-hover:translate-x-0.5">→</span>
                  </div>
                  <p className="mt-1 text-[13.5px] leading-[1.55] text-ink-3">
                    {isEn ? item.descriptionEn : item.descriptionZh}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-ink-3">
                  {isEn ? `${item.count ?? 0} papers` : `${item.count ?? 0} 篇收录`}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
