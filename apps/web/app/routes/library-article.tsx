import { useState } from "react";
import "katex/dist/katex.min.css";
import { Link, useLoaderData } from "react-router";
import type { LibraryArticle } from "@aihot/contracts/library";
import type { Route } from "./+types/library-article";
import { Button, buttonClass } from "../components/ui/Controls";
import { ArticleLayout, RailSection } from "../components/ui/Page";
import { loadOr404 } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { pageMeta } from "../lib/seo";
import { LivingHealthBadge } from "../components/library/LivingHealthBadge";
import { LivingTimelineCard } from "../components/library/LivingTimelineCard";
import { ReaderProbeAppendixCard } from "../components/library/ReaderProbeAppendixCard";
import { ReaderProbeModal } from "../components/library/ReaderProbeModal";
import { FloatingStickyToc } from "../components/interactive/FloatingStickyToc";
import { InteractiveArticleContent } from "../components/interactive/InteractiveArticleContent";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";

export async function loader({ params, request }: Route.LoaderArgs) {
  const article = await loadOr404<LibraryArticle>(`/api/site/library/${encodeURIComponent(params.slug)}`, { signal: request.signal });
  return { article };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } } = {} as any) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  const article = loaderData?.article;
  const image = (article as any)?.coverImage || (article ? `/og/library/${article.slug}.png` : "/og/site.png");
  return pageMeta({
    title: article?.title ?? (isEn ? "Article" : "文章"),
    description: article?.summary || article?.title || (isEn ? "Article" : "文章"),
    path: article ? (isEn ? `/en/library/${article.slug}` : `/library/${article.slug}`) : (isEn ? "/en/library" : "/library"),
    image,
    type: "article",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

export default function LibraryArticlePage() {
  const { article } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";
  const [isProbeModalOpen, setIsProbeModalOpen] = useState(false);
  const [highlightedExcerpt, setHighlightedExcerpt] = useState("");
  const [copied, setCopied] = useState(false);

  // Author initial for monogram avatar
  const authorInitial = (article.author?.trim() || "Q").charAt(0).toUpperCase();

  // Reading time estimate (approx 500 cpm for zh, 1000 cpm for en)
  const approxLength = (article.html?.length || 2500) * 0.45;
  const readTimeMinutes = Math.max(3, Math.ceil(approxLength / (isEn ? 200 : 350)));

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const sentinelRail = (article.sentinelRepoUrl || (article.timelineEvents && article.timelineEvents.length > 0)) && (
    <RailSection title={isEn ? "Living Status" : "活体状态"}>
      <div className="space-y-2 text-[12px]">
        <LivingHealthBadge
          status={article.healthStatus}
          repoUrl={article.sentinelRepoUrl}
          lastCheckedAt={article.sentinelLastCheckedAt}
        />
        <p className="text-[11.5px] leading-relaxed text-ink-4">
          {isEn
            ? "Continuously monitored by sentinel agents tracking live technical ecosystems and milestone releases."
            : "由研报守护者特工持续巡检跟踪真实技术生态与版本里程碑。"}
        </p>
      </div>
    </RailSection>
  );

  const probeRail = (
    <RailSection title={isEn ? "Verification & Appendices" : "事实核验与附录"}>
      <div className="space-y-2.5 text-[12px]">
        <div className="flex items-center justify-between text-ink-3">
          <span>{isEn ? "Peer verification appendices" : "同行核验附录"}</span>
          <span className="font-mono text-[11.5px] font-semibold text-ink">
            {article.probeTickets?.length || 0} {isEn ? "items" : "篇"}
          </span>
        </div>
        <p className="text-[12px] leading-relaxed text-ink-4">
          {isEn
            ? "Technical appendices synthesized from reader inquiries and multi-source evidence."
            : "由读者质疑与真实生态证据链研判后沉淀的技术附录。"}
        </p>
        <button
          type="button"
          onClick={() => {
            setHighlightedExcerpt("");
            setIsProbeModalOpen(true);
          }}
          className="group inline-flex items-center gap-1 text-[12px] font-semibold text-[#6630b2] dark:text-[#a78bfa] hover:underline transition-colors"
        >
          <span>{isEn ? "Request verification for claims" : "对文中断言发起求证"}</span>
          <span className="transition-transform group-hover:translate-x-0.5">→</span>
        </button>
      </div>
    </RailSection>
  );

  const outline = article.outline && article.outline.length > 1 && (
    <FloatingStickyToc outline={article.outline} title={isEn ? "Table of Contents" : "本文目录"} />
  );

  const leftRail = (
    <div className="space-y-6">
      <div>
        <Link
          to={isEn ? "/en/library" : "/library"}
          className="group inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#6630b2] dark:text-[#a78bfa] hover:underline transition-colors"
        >
          <span className="transition-transform group-hover:-translate-x-0.5">←</span>
          <span>{isEn ? "Back to Library" : "返回文章库"}</span>
        </Link>
      </div>

      <RailSection title={isEn ? "Article Overview" : "文章概要"}>
        <div className="space-y-2.5 text-[12px] text-ink-3">
          <div className="flex items-center justify-between">
            <span className="text-ink-4">{isEn ? "Published" : "发布时间"}</span>
            <span className="num font-medium text-ink">{beijingDate(article.publishedAt)}</span>
          </div>
          {article.author && (
            <div className="flex items-center justify-between">
              <span className="text-ink-4">{isEn ? "Author" : "作者 / 整理"}</span>
              <span className="font-medium text-ink truncate max-w-[130px]" title={article.author}>
                {article.author}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-ink-4">{isEn ? "Read Time" : "预计阅读"}</span>
            <span className="font-mono text-ink text-[11.5px] font-medium">
              ~{readTimeMinutes} {isEn ? "mins" : "分钟"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-4">{isEn ? "Format" : "格式规范"}</span>
            <span className="font-mono text-ink uppercase text-[11px] px-1.5 py-0.5 rounded bg-ink/5 font-medium">
              {article.kind} · {article.locale || "zh"}
            </span>
          </div>
        </div>
      </RailSection>

      <RailSection title={isEn ? "Quick Actions" : "快捷操作"}>
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full flex items-center justify-between rounded-lg border border-line-soft bg-surface px-3 py-2 text-xs font-medium text-ink-2 hover:border-line hover:text-ink transition-colors shadow-2xs group"
          >
            <span className="flex items-center gap-1.5">
              <span>{copied ? "✓" : "🔗"}</span>
              <span>{copied ? (isEn ? "Copied!" : "已复制链接") : (isEn ? "Share Link" : "复制分享链接")}</span>
            </span>
            <span className="text-[11px] text-ink-4 font-mono group-hover:text-accent">url</span>
          </button>

          <a
            href={`/api/site/library/${encodeURIComponent(article.slug)}/epub`}
            download
            className="flex items-center justify-between rounded-lg border border-line-soft bg-surface px-3 py-2 text-xs font-medium text-ink-2 hover:border-line hover:text-ink transition-colors shadow-2xs group"
          >
            <span className="flex items-center gap-1.5">
              <span>📥</span>
              <span>{isEn ? "Export EPUB" : "导出 EPUB 电子书"}</span>
            </span>
            <span className="text-[11px] text-ink-4 font-mono group-hover:text-accent">.epub</span>
          </a>

          {article.kind === "pdf" && (
            <a
              href={isEn ? `/en/library/${article.slug}/file?download=1` : `/library/${article.slug}/file?download=1`}
              className="flex items-center justify-between rounded-lg border border-line-soft bg-surface px-3 py-2 text-xs font-medium text-ink-2 hover:border-line hover:text-ink transition-colors shadow-2xs group"
            >
              <span className="flex items-center gap-1.5">
                <span>📄</span>
                <span>{isEn ? "Download PDF" : "下载 PDF 原档"}</span>
              </span>
              <span className="text-[11px] text-ink-4 font-mono group-hover:text-accent">.pdf</span>
            </a>
          )}
        </div>
      </RailSection>
    </div>
  );

  return (
    <ArticleLayout left={leftRail} right={<>{outline}{sentinelRail}{probeRail}</>}>
      {/* Latent Space Style Floating Paper Canvas */}
      <article className="rounded-2xl sm:rounded-3xl bg-surface border border-line-soft/80 shadow-[0_2px_16px_rgba(23,45,67,0.04)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.35)] p-6 sm:p-10 lg:p-12 mb-14 transition-colors">
        
        {/* Eyebrow & Format Header Bar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-[12px]">
          <div className="flex items-center gap-2.5">
            <Link
              to={isEn ? "/en/library" : "/library"}
              className="font-mono text-[11px] sm:text-[12px] font-bold tracking-[0.14em] uppercase text-[#d93829] dark:text-[#ff6b5a] hover:underline"
            >
              {article.kind === "pdf" ? (isEn ? "RESEARCH PAPER · PDF" : "学术文献 · PDF") : (isEn ? "DEEP RESEARCH" : "深度研报")}
            </Link>
            <span className="text-line-soft font-light">|</span>
            <span className="font-mono text-[10.5px] font-semibold uppercase px-1.5 py-0.5 rounded bg-ink/5 text-ink-3">
              {article.locale === "en" ? "EN" : "ZH"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {article.translation && article.translation.status === "published" && (
              <Link
                to={article.translation.locale === "en" ? `/en/library/${article.translation.slug}` : `/library/${article.translation.slug}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#6630b2]/30 bg-[#6630b2]/5 px-2.5 py-1 text-xs font-medium text-[#6630b2] dark:text-[#a78bfa] hover:bg-[#6630b2]/10 transition-colors"
                title={article.translation.locale === "en" ? "English Version Available" : "查阅中文原版"}
              >
                <span>🌐</span>
                <span>{article.translation.locale === "en" ? "English Version →" : "中文原版 →"}</span>
              </Link>
            )}

            <a
              href={`/api/site/library/${encodeURIComponent(article.slug)}/epub`}
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface px-3 py-1 font-mono text-xs font-medium text-ink-2 hover:text-ink hover:border-line transition-colors shadow-2xs"
              title={isEn ? "Download publication-grade EPUB format" : "下载出版物级 EPUB 格式电子书"}
            >
              <span>📥</span>
              <span>{isEn ? "Export EPUB" : "导出 EPUB"}</span>
            </a>
          </div>
        </div>

        {/* Editorial Heading with Latent Space Negative Letter Spacing & Midnight Slate Ink */}
        <h1 className="text-[28px] sm:text-[36px] lg:text-[42px] font-[750] tracking-[-1.5px] leading-[1.18] text-[#172d43] dark:text-[#f8fafc]">
          {article.title}
        </h1>

        {/* Lede / Summary */}
        {article.summary && (
          <p className="mt-4 text-[17px] sm:text-[19px] lg:text-[20px] font-normal leading-[1.65] text-[#596579] dark:text-[#94a3b8]">
            {article.summary}
          </p>
        )}
        
        {/* Author Byline & Meta Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8ee] dark:border-slate-800/80 pb-6">
          <div className="flex items-center gap-3">
            {/* Monogram Author Badge */}
            <div className="flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-[#e2e8f0] to-[#cbd5e1] font-bold text-sm text-[#172d43] shadow-2xs dark:from-slate-700 dark:to-slate-800 dark:text-slate-100 border border-white/60 dark:border-slate-700">
              {authorInitial}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[14px] text-[#172d43] dark:text-slate-200">
                  {article.author || "Quantara Technical Editorial"}
                </span>
                {article.healthStatus && (
                  <LivingHealthBadge
                    status={article.healthStatus}
                    repoUrl={article.sentinelRepoUrl}
                    lastCheckedAt={article.sentinelLastCheckedAt}
                  />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[12.5px] text-[#718096] dark:text-slate-400">
                <time dateTime={article.publishedAt}>{beijingDate(article.publishedAt)}</time>
                <span>·</span>
                <span>
                  {isEn ? `${readTimeMinutes} min read` : `预计阅读 ${readTimeMinutes} 分钟`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface/80 px-3 py-1.5 text-[12px] font-medium text-ink-3 hover:text-ink hover:border-line hover:bg-surface transition-all shadow-2xs"
              title={isEn ? "Copy article link" : "复制文章链接"}
            >
              <span>{copied ? "✓" : "🔗"}</span>
              <span>{copied ? (isEn ? "Copied!" : "已复制链接") : (isEn ? "Share" : "分享")}</span>
            </button>
          </div>
        </div>

        {/* Inline Collapsible TOC ("On this page") */}
        {article.outline && article.outline.length > 1 && (
          <details className="group my-8 rounded-2xl border border-[#e2e8ee] dark:border-slate-800 bg-[#f8fafc]/80 dark:bg-slate-900/40 p-4 transition-all open:pb-5">
            <summary className="flex cursor-pointer select-none items-center justify-between text-[13px] font-bold tracking-wide text-[#172d43] dark:text-slate-200 uppercase">
              <span className="flex items-center gap-2">
                <span className="text-[#6630b2] dark:text-purple-400 font-serif text-base">§</span>
                <span>{isEn ? "On this page" : "本文目录与核心章节"}</span>
                <span className="text-[11px] font-normal font-mono text-[#718096] dark:text-slate-500">
                  ({article.outline.length} {isEn ? "sections" : "节"})
                </span>
              </span>
              <span className="text-xs text-[#718096] transition-transform duration-200 group-open:rotate-180">
                ▼
              </span>
            </summary>
            <nav className="mt-3.5 space-y-1.5 border-t border-[#e2e8ee]/80 dark:border-slate-800/80 pt-3">
              {article.outline.map((item, idx) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    const el = document.getElementById(item.id);
                    if (el) {
                      const navOffset = 84;
                      const top = el.getBoundingClientRect().top + window.pageYOffset - navOffset;
                      window.scrollTo({ top, behavior: "smooth" });
                    }
                  }}
                  className="block py-0.5 text-[13.5px] leading-snug font-medium text-[#2b4051] dark:text-slate-300 hover:text-[#6630b2] dark:hover:text-purple-300 transition-colors"
                >
                  <span className="font-mono text-[11px] text-[#8e9eb0] dark:text-slate-500 mr-2">
                    {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}.
                  </span>
                  {item.text}
                </a>
              ))}
            </nav>
          </details>
        )}

        {/* Main Content Area */}
        {article.kind === "markdown" ? (
          <div className="prose max-w-none">
            <InteractiveArticleContent html={article.html ?? ""} className="" />
          </div>
        ) : (
          <div className="mt-6">
            <a className={buttonClass("primary")} href={isEn ? `/en/library/${article.slug}/file?download=1` : `/library/${article.slug}/file?download=1`}>
              {isEn ? "Download PDF" : "下载 PDF"}
            </a>
            <iframe title={article.title} src={isEn ? `/en/library/${article.slug}/file` : `/library/${article.slug}/file`} className="mt-4 h-[50vh] w-full rounded-panel border border-line-soft bg-surface lg:h-[70vh]" />
          </div>
        )}

        {/* Living Ecosystem Timeline */}
        {(article.sentinelRepoUrl || (article.timelineEvents && article.timelineEvents.length > 0)) && (
          <div className="mt-14 pt-10 border-t border-[#e2e8ee] dark:border-slate-800">
            <LivingTimelineCard events={article.timelineEvents} />
          </div>
        )}

        {/* 倒置需求探针：特工核实附录列表 */}
        {article.probeTickets && article.probeTickets.length > 0 && (
          <div className="mt-14 pt-10 border-t border-[#e2e8ee] dark:border-slate-800">
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-[20px] font-bold text-[#172d43] dark:text-[#f8fafc] tracking-tight">
                  {isEn ? "Epistemic Appendices & Evidence Chains" : "同行核实附录与认识论边界 (Epistemic Appendices)"}
                </h2>
                <p className="mt-1 text-[13px] text-[#596579] dark:text-[#94a3b8]">
                  {isEn
                    ? "Synthesized from reader inquiries, monitored codebases, and Bayesian likelihood verification."
                    : "由读者求证工单驱动，探针特工结合贝叶斯多源证据链研判后沉淀的公开技术附录。"}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setHighlightedExcerpt("");
                  setIsProbeModalOpen(true);
                }}
                className="shrink-0"
              >
                {isEn ? "Submit New Inquiry" : "向特工提交新质疑"}
              </Button>
            </div>

            <div className="space-y-4">
              {article.probeTickets.map((ticket, i) => (
                <ReaderProbeAppendixCard key={ticket.id} ticket={ticket} index={i} />
              ))}
            </div>
          </div>
        )}

        {/* 底部求证邀请横幅 */}
        <div className="mt-12 rounded-2xl border border-[#b9d0e0]/60 dark:border-slate-800 bg-[#f1f5f8]/50 dark:bg-slate-900/50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div>
            <h4 className="text-[15px] font-semibold text-[#172d43] dark:text-[#f8fafc]">
              {isEn ? "Found limitations or unverified claims in this piece?" : "发现文中断言存在局限或夸大？"}
            </h4>
            <p className="mt-1 text-[12.5px] text-[#596579] dark:text-[#94a3b8] leading-relaxed">
              {isEn
                ? "Submit an inquiry for specific assertions. Probe agents will perform reverse benchmarking with Bayesian likelihood ratios."
                : "支持针对特定技术论断发起求证质疑，探针特工将结合贝叶斯信源几率比完成反向实测与边界标定。"}
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            onClick={() => {
              setHighlightedExcerpt("");
              setIsProbeModalOpen(true);
            }}
          >
            {isEn ? "Dispatch Probe Agent" : "派遣探针特工求证"}
          </Button>
        </div>
      </article>

      <ReaderProbeModal
        isOpen={isProbeModalOpen}
        onClose={() => setIsProbeModalOpen(false)}
        articleSlug={article.slug}
        defaultHighlightedText={highlightedExcerpt}
      />
    </ArticleLayout>
  );
}
