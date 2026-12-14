import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import { apiGet } from "../lib/api.server";
import { localeFromPathname } from "../lib/i18n";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { breadcrumbLd, collectionPageLd, pageMeta } from "../lib/seo";
import {
  DEFAULT_READING_LISTS,
  DEFAULT_TOPICS,
  type FrontierFeedData,
} from "../features/frontier/types";
import { PaperPageGraphic } from "../components/frontier/PaperPageGraphic";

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
  pageSize: 24,
  activeIssueNumber: null,
  activeIssueDate: null,
};

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const qs = new URLSearchParams();
  for (const key of ["topic", "list", "month", "date", "q", "page"]) {
    const val = url.searchParams.get(key);
    if (val) qs.set(key, val);
  }
  const feed = await apiGet<FrontierFeedData>(`/api/site/frontier/papers?${qs.toString()}`, {
    signal: request.signal,
  }).catch(() => EMPTY_FEED);

  return { feed };
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const locale = isEn ? "en" : "zh";
  const path = isEn ? "/en/frontier" : "/frontier";
  const title = isEn ? "AI Papers of the Day" : "每日 AI 论文精选";
  const description = (isEn
    ? `${SITE.name} — Every paper worth reading in AI, hand-picked one day at a time.`
    : `${SITE.nameZh} — 每一篇值得精读的 AI 论文，每日严选呈现。`
  ).slice(0, 140);
  return pageMeta({
    title,
    description,
    path,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: isEn ? "Frontier Papers" : "前沿论文", path },
      ]),
      collectionPageLd(title, description, path, locale),
    ],
  });
}

export default function FrontierResearchPage() {
  const { feed } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const locale = useLocale();
  const l = useLocalize();
  const isEn = locale === "en";

  const selectedTopic = searchParams.get("topic");
  const selectedList = searchParams.get("list");
  const selectedMonth = searchParams.get("month");
  const selectedDate = searchParams.get("date");
  const urlQuery = searchParams.get("q") ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);

  const stats = feed.stats;
  const topics = feed.topics.length ? feed.topics : DEFAULT_TOPICS;
  const readingLists = feed.readingLists.length ? feed.readingLists : DEFAULT_READING_LISTS;
  const papers = feed.papers;
  const totalPages = Math.max(1, Math.ceil(feed.total / feed.pageSize));

  const updateFilter = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    setSearchParams(next, { preventScrollReset: false });
  };

  const clearAllFilters = () => {
    setQueryInput("");
    setSearchParams({});
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilter({ q: queryInput.trim() || null });
  };

  const hasFilter = Boolean(selectedTopic || selectedList || selectedMonth || selectedDate || urlQuery.trim());
  const featuredPaper = papers.find((p) => p.featured) ?? papers[0] ?? null;
  const showHero = feed.page === 1 && !hasFilter && Boolean(featuredPaper);
  const gridPapers = showHero && featuredPaper ? papers.filter((p) => p.slug !== featuredPaper.slug) : papers;

  // Group archive months into Year rows matching DAIR.AI's `2026 | N days` sidebar rhythm
  const archiveYearsMap = new Map<string, { year: string; days: number; papers: number }>();
  for (const m of stats.archiveMonths) {
    const y = m.year || m.ym.slice(0, 4);
    if (!y) continue;
    const prev = archiveYearsMap.get(y) ?? { year: y, days: 0, papers: 0 };
    prev.days += m.days;
    prev.papers += m.papers;
    archiveYearsMap.set(y, prev);
  }
  const archiveYears = [...archiveYearsMap.values()].sort((a, b) => b.year.localeCompare(a.year));

  const bars = stats.dailyBars;
  const maxBar = Math.max(1, ...bars.map((b) => b.papers));
  const displayIssueNo = feed.activeIssueNumber ?? stats.totalIssues;

  return (
    <div className="mx-auto w-full max-w-[1380px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Editorial Top Kicker */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3">
        <span>
          {isEn
            ? `QUANTARA · CURATED DAILY SINCE ${stats.sinceYear}`
            : `QUANTARA · 每日严选 AI 论文（始于 ${stats.sinceYear}）`}
        </span>
        <span className="tabular-nums">
          {isEn
            ? `ISSUE ${displayIssueNo} · ${feed.activeIssueDate ?? stats.latestDate}`
            : `第 ${displayIssueNo} 期 · ${feed.activeIssueDate ?? stats.latestDate}`}
        </span>
      </div>

      {/* Masthead */}
      <header className="pb-6">
        <h1 className="font-serif text-[44px] leading-[1.04] tracking-tight text-ink sm:text-[58px]">
          {isEn ? (
            <>
              AI Papers <em className="italic text-accent">of the</em> Day
            </>
          ) : (
            <>
              每日 <em className="italic text-accent">AI</em> 论文
            </>
          )}
        </h1>

        <div className="mt-4 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="font-serif text-[17px] leading-[1.45] text-ink-2">
              {isEn
                ? "Every paper worth reading in AI, hand-picked one day at a time."
                : "每一篇值得精读的 AI 论文，每日严选一篇接一篇呈现。"}
            </p>
          </div>

          <div className="flex shrink-0 items-baseline gap-7">
            <div>
              <div className="font-serif text-[28px] leading-none text-ink tabular-nums">
                {stats.totalPapers.toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "PAPERS" : "收录论文"}
              </div>
            </div>
            <div>
              <div className="font-serif text-[28px] leading-none text-ink tabular-nums">
                {stats.totalIssues.toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "DAILY ISSUES" : "精选期数"}
              </div>
            </div>
            <div>
              <div className="font-serif text-[28px] leading-none text-ink tabular-nums">
                {stats.sinceYear}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "SINCE" : "始于"}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Search Bar */}
      <form onSubmit={handleSearch} className="mb-8 flex border border-line bg-bg">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5">
          <svg className="size-4 shrink-0 text-ink-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={isEn ? "Search papers, authors, topics..." : "搜索论文标题、作者、主题或 arXiv 编号…"}
            aria-label={isEn ? "Search frontier papers" : "搜索前沿论文"}
            className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-4"
          />
          {hasFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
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

      {/* Main 2-Column Editorial Region */}
      <div className="grid grid-cols-1 border-t border-line lg:grid-cols-[220px_1fr]">
        {/* Left Sidebar: READING LISTS, 01-10 TOPICS, & DAILY ARCHIVE */}
        <aside className="border-b border-line py-6 lg:border-b-0 lg:border-r lg:pr-6">
          {/* READING LISTS */}
          <div>
            <h4 className="border-b border-line pb-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "READING LISTS" : "专题阅读清单"}
            </h4>
            <div className="divide-y divide-line-soft">
              {readingLists.map((list) => {
                const active = selectedList === list.id;
                return (
                  <Link
                    key={list.id}
                    to={l(`/frontier/collections/${list.id}`)}
                    className={`group flex w-full items-baseline justify-between gap-2 py-3 text-left font-serif text-[16px] leading-[1.35] transition-colors ${
                      active ? "font-semibold text-accent" : "text-ink hover:text-accent"
                    }`}
                  >
                    <span>{isEn ? list.labelEn : list.labelZh}</span>
                    {typeof list.count === "number" && (
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-ink-3">
                        {list.count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* TOPICS 01 - 10 */}
          <div className="mt-8">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "TOPICS" : "核心主题"}
              </h4>
              {selectedTopic && (
                <button
                  type="button"
                  onClick={() => updateFilter({ topic: null })}
                  className="cursor-pointer font-mono text-[10px] uppercase text-accent hover:underline"
                >
                  {isEn ? "ALL" : "全部"}
                </button>
              )}
            </div>
            <div className="divide-y divide-line-soft">
              {topics.map((topic) => {
                const active = selectedTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => updateFilter({ topic: active ? null : topic.id })}
                    className="group flex w-full cursor-pointer items-baseline gap-3 py-2.5 text-left transition-colors"
                  >
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-3">
                      {topic.index}
                    </span>
                    <span
                      className={`min-w-0 flex-1 font-serif text-[16px] leading-[1.25] transition-colors ${
                        active ? "font-medium text-accent" : "text-ink group-hover:text-accent"
                      }`}
                    >
                      {isEn ? topic.labelEn : topic.labelZh}
                    </span>
                    <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-ink-3">
                      {topic.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ARCHIVE (Year buckets adapted to Daily Issues: 1 issue per day) */}
          <div className="mt-8">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "ARCHIVE" : "往期归档"}
              </h4>
              {(selectedMonth || selectedDate) && (
                <button
                  type="button"
                  onClick={() => updateFilter({ month: null, date: null })}
                  className="cursor-pointer font-mono text-[10px] uppercase text-accent hover:underline"
                >
                  {isEn ? "ALL" : "全部"}
                </button>
              )}
            </div>
            <div className="divide-y divide-line-soft">
              {archiveYears.length === 0 ? (
                <div className="py-3 font-mono text-[11.5px] text-ink-4">
                  {isEn ? "First issue pending" : "首批期刊整理中"}
                </div>
              ) : (
                archiveYears.map((yr) => {
                  const active = selectedMonth === yr.year;
                  return (
                    <button
                      key={yr.year}
                      type="button"
                      onClick={() => updateFilter({ month: active ? null : yr.year, date: null })}
                      className="group flex w-full cursor-pointer items-baseline justify-between gap-2 py-2.5 text-left transition-colors"
                    >
                      <span
                        className={`font-serif text-[16px] tabular-nums transition-colors ${
                          active ? "font-medium text-accent" : "text-ink group-hover:text-accent"
                        }`}
                      >
                        {yr.year}
                      </span>
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-ink-3">
                        {isEn ? `${yr.days} issues` : `共 ${yr.days} 期`}
                      </span>
                    </button>
                  );
                })
              )}
              {bars.length > 0 &&
                [...bars]
                  .reverse()
                  .slice(0, 12)
                  .map((b, idx) => {
                    const issueNo = Math.max(1, stats.totalIssues - idx);
                    const active = selectedDate === b.day;
                    return (
                      <button
                        key={b.day}
                        type="button"
                        onClick={() => updateFilter({ date: active ? null : b.day, month: null })}
                        className="group flex w-full cursor-pointer items-baseline justify-between gap-2 py-2 pl-2.5 text-left transition-colors"
                      >
                        <span
                          className={`font-mono text-[11.5px] tabular-nums transition-colors ${
                            active ? "font-semibold text-accent" : "text-ink-2 group-hover:text-accent"
                          }`}
                        >
                          {isEn ? `Issue ${issueNo} · ${b.day.slice(5)}` : `第 ${issueNo} 期 · ${b.day.slice(5)}`}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-4">
                          {isEn ? b.papers : `${b.papers} 篇`}
                        </span>
                      </button>
                    );
                  })}
            </div>
          </div>
        </aside>

        {/* Center Main Column */}
        <main className="min-w-0 py-6 lg:pl-8">
          {papers.length === 0 ? (
            <div className="border border-line bg-surface px-6 py-16 text-center">
              <p className="font-serif text-[20px] text-ink">
                {hasFilter
                  ? isEn
                    ? "No matching curated papers under current filters."
                    : "当前筛选条件下暂无已入选的精选论文。"
                  : isEn
                    ? "No curated frontier issue has been published yet."
                    : "前沿研究每日精选漏斗已就绪，首期严选论文正在终端审批发布。"}
              </p>
              <p className="mt-2 font-mono text-[12px] text-ink-3">
                {isEn
                  ? "Only papers passing our 5-stage peer recall, co-occurrence ranking, objective rubric & editorial review appear here."
                  : "仅经由「多通道正交召回 → 跨源共现评分 → 6 项客观清单核验 → 人工终审」的论文才会收录于此。"}
              </p>
              {hasFilter && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-5 cursor-pointer border border-line-strong bg-ink px-4 py-2 text-[12.5px] font-medium text-bg"
                >
                  {isEn ? "Show all curated papers" : "查看全部已收录论文"}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Hero Lead Card: Paper of the Day (unfiltered page 1 only) */}
              {showHero && featuredPaper && (
                <section className="grid grid-cols-1 gap-6 pb-8 md:grid-cols-[276px_1fr] md:items-start">
                  <Link to={l(`/frontier/${featuredPaper.slug}`)} className="block transition-opacity hover:opacity-95">
                    <PaperPageGraphic paper={featuredPaper} size="hero" isEn={isEn} />
                  </Link>
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-3">
                      <span>{featuredPaper.issueOrder} · {isEn ? featuredPaper.publishedEn : featuredPaper.publishedZh}</span>{" "}
                      <span className="ml-1.5 font-semibold text-hot">
                        {isEn ? featuredPaper.topicLabelEn : featuredPaper.topicLabelZh}
                      </span>
                    </div>
                    <Link to={l(`/frontier/${featuredPaper.slug}`)} className="group block">
                      <h2 className="mt-2 font-serif text-[30px] leading-[1.12] tracking-tight text-ink transition-colors group-hover:text-accent sm:text-[36px]">
                        {isEn ? featuredPaper.titleEn : featuredPaper.titleZh}
                      </h2>
                    </Link>
                    {featuredPaper.affiliations && (
                      <p className="mt-2 font-mono text-[11.5px] text-ink-3">{featuredPaper.affiliations}</p>
                    )}
                    <p className="mt-3 font-serif text-[16px] leading-[1.6] text-ink-2">
                      {isEn ? featuredPaper.summaryEn : featuredPaper.summaryZh}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <Link
                        to={l(`/frontier/${featuredPaper.slug}`)}
                        className="inline-flex items-center gap-2 border border-line-strong bg-ink px-4 py-2 text-[12.5px] font-medium text-bg transition-colors hover:border-accent hover:bg-accent hover:text-white"
                      >
                        <span>{isEn ? "Read the summary" : "阅读精读拆解"}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                      <a
                        href={featuredPaper.arxivUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3 hover:text-accent"
                      >
                        arXiv:{featuredPaper.arxivId} ↗
                      </a>
                    </div>
                  </div>
                </section>
              )}

              {/* Grid Header & 3-Column Hairline Paper Card Grid */}
              {gridPapers.length > 0 && (
                <>
                  <div className={`flex flex-wrap items-center justify-between gap-2 ${showHero ? "border-t border-line pt-5" : ""} pb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3`}>
                    <span>
                      {selectedDate
                        ? isEn
                          ? `ISSUE ${feed.activeIssueNumber ?? ""} · ${selectedDate} · ${feed.total} PAPERS`
                          : `第 ${feed.activeIssueNumber ?? ""} 期 · ${selectedDate} · 共 ${feed.total} 篇`
                        : isEn
                          ? `LATEST ISSUE ${displayIssueNo} · ${feed.total} CURATED PAPERS`
                          : `最新第 ${displayIssueNo} 期 · 累计收录 ${feed.total} 篇`}
                    </span>
                    <Link to={l("/all?category=paper")} className="text-ink-3 transition-colors hover:text-accent">
                      {isEn ? "RAW PAPER STREAM →" : "原始论文全量流 →"}
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 border-t border-l border-line sm:grid-cols-2 xl:grid-cols-3">
                    {gridPapers.map((paper) => (
                      <Link
                        key={paper.slug}
                        to={l(`/frontier/${paper.slug}`)}
                        className="group flex flex-col justify-between border-r border-b border-line p-4 transition-colors hover:bg-[rgba(10,10,10,0.015)]"
                      >
                        <div>
                          <PaperPageGraphic paper={paper} size="card" isEn={isEn} />
                          <h3 className="mt-3.5 line-clamp-2 font-serif text-[17.5px] leading-[1.28] text-ink transition-colors group-hover:text-accent">
                            {isEn ? paper.titleEn : paper.titleZh}
                          </h3>
                          <p className="mt-2 line-clamp-3 text-[12.5px] leading-[1.55] text-ink-3">
                            {isEn ? paper.summaryEn : paper.summaryZh}
                          </p>
                        </div>
                        <div className="mt-4 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.08em]">
                          <span className="text-ink-3 tabular-nums">{paper.issueOrder}</span>
                          <span className="font-medium text-hot">
                            {isEn ? paper.topicLabelEn : paper.topicLabelZh}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              )}

              {/* Pagination Strip */}
              <nav
                aria-label={isEn ? "Pagination" : "分页"}
                className="flex flex-wrap items-center justify-between gap-3 pt-5 font-mono text-[11.5px] text-ink-3"
              >
                <span className="tabular-nums">
                  {isEn
                    ? `${(feed.page - 1) * feed.pageSize + 1}–${(feed.page - 1) * feed.pageSize + papers.length} OF ${feed.total.toLocaleString()}`
                    : `第 ${(feed.page - 1) * feed.pageSize + 1}–${(feed.page - 1) * feed.pageSize + papers.length} 篇 / 共 ${feed.total.toLocaleString()} 篇`}
                </span>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, idx) => idx + 1).map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => updateFilter({ page: pg === 1 ? null : String(pg) })}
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
                        onClick={() => updateFilter({ page: String(feed.page + 1) })}
                        className="cursor-pointer pl-2 hover:text-accent"
                      >
                        {isEn ? "Next →" : "下一页 →"}
                      </button>
                    )}
                  </div>
                )}
              </nav>
            </>
          )}
        </main>
      </div>

      {/* Bottom Daily Archive Timeline Sparkline (Real DB Daily Frontier Volume) */}
      {bars.length > 0 && (
        <section className="mt-10 border-t border-line pt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-3">
            <span>
              {isEn
                ? `${stats.totalIssues} ISSUES OF AI RESEARCH · PAPERS PER DAY`
                : `${stats.totalIssues} 期每日 AI 前沿论文 · 每日严选收录篇数`}
            </span>
            <span>{stats.sinceDate} — {stats.latestDate}</span>
          </div>
          <div className="flex h-14 items-end gap-1 border-b border-line pb-2">
            {bars.map((b) => {
              const hPct = Math.max(12, Math.round((b.papers / maxBar) * 100));
              const active = selectedDate === b.day;
              return (
                <button
                  key={b.day}
                  type="button"
                  onClick={() => updateFilter({ date: active ? null : b.day, month: null })}
                  title={isEn ? `${b.day}: ${b.papers} papers` : `${b.day}：${b.papers} 篇`}
                  aria-label={`${b.day} (${b.papers})`}
                  className={`flex-1 cursor-pointer transition-colors ${
                    active ? "bg-accent" : "bg-ink/15 hover:bg-accent"
                  }`}
                  style={{ height: `${hPct}%` }}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
