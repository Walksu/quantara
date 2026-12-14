import { useRef, useState } from "react";
import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import {
  FRONTIER_FREE_WEEKLY_ASK_LIMIT,
  FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
  PRO_PERSONAL_PRICE_CNY,
  PRO_PERSONAL_PRICE_USD,
  formatUsd,
} from "@aihot/contracts/pricing";
import type { FrontierQuotaStatus } from "@aihot/contracts/pro";
import { apiGet } from "../lib/api.server";
import { localeFromPathname } from "../lib/i18n";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { useMember } from "../lib/member";
import { pageMeta, siteUrl } from "../lib/seo";
import { DEFAULT_READING_LISTS, type FrontierPaper } from "../features/frontier/types";
import { PaperPageGraphic } from "../components/frontier/PaperPageGraphic";

interface PaperDetailResponse {
  paper: FrontierPaper;
  sameIssuePapers: FrontierPaper[];
  relatedPapers: FrontierPaper[];
  issueTotalPapers: number;
}

export async function loader({ params, request }: { params: { slug?: string }; request: Request }) {
  const slug = params.slug ?? "";
  if (!slug) throw new Response("Not Found", { status: 404 });
  try {
    const data = await apiGet<PaperDetailResponse>(`/api/site/frontier/papers/${encodeURIComponent(slug)}`, {
      signal: request.signal,
    });
    return { data };
  } catch {
    throw new Response("Not Found", { status: 404 });
  }
}

export function meta({
  loaderData,
  data,
  location,
}: {
  loaderData?: { data: PaperDetailResponse };
  data?: { data: PaperDetailResponse };
  location?: { pathname: string };
}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const resolved = loaderData ?? data;
  const paper = resolved?.data?.paper;
  if (!paper) {
    return pageMeta({
      title: isEn ? "Paper Not Found" : "未找到该论文",
      description: SITE.nameZh,
      path: location?.pathname || "/frontier",
    });
  }
  const base = siteUrl();
  const path = isEn ? `/en/frontier/${paper.slug}` : `/frontier/${paper.slug}`;
  const url = `${base}${path}`;
  const title = isEn ? paper.titleEn : paper.titleZh;
  const description = isEn ? paper.summaryEn : paper.summaryZh;
  const authorEntities = paper.authors
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((name) => ({ "@type": "Person", name }));

  return pageMeta({
    title,
    description,
    path,
    image: paper.firstPageImageUrl || undefined,
    type: "article",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ScholarlyArticle",
      headline: title,
      ...( !isEn && paper.titleEn !== paper.titleZh ? { alternativeHeadline: paper.titleEn } : {}),
      description,
      abstract: isEn ? paper.abstractEn : paper.abstractZh,
      inLanguage: isEn ? "en-US" : "zh-CN",
      url,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": url,
      },
      datePublished: paper.issueDate,
      sameAs: [paper.arxivUrl, paper.pdfUrl, paper.githubUrl, paper.projectUrl].filter(Boolean),
      identifier: {
        "@type": "PropertyValue",
        propertyID: "arXiv",
        value: paper.arxivId,
      },
      ...(authorEntities.length > 0 ? { author: authorEntities } : {}),
      about: {
        "@type": "Thing",
        name: isEn ? paper.topicLabelEn : paper.topicLabelZh,
      },
      isPartOf: {
        "@type": "PublicationIssue",
        ...(paper.issueNumber != null ? { issueNumber: paper.issueNumber } : {}),
        datePublished: paper.issueDate,
      },
      publisher: {
        "@type": "Organization",
        name: SITE.organization.name,
        url: base,
      },
    },
  });
}

function buildBibtex(paper: FrontierPaper): string {
  const firstAuthor = paper.authors.split(",")[0]?.trim().split(/\s+/).pop()?.toLowerCase().replace(/[^a-z]/g, "") || "author";
  const year = paper.issueDate.slice(0, 4) || "2026";
  return `@article{${firstAuthor}${year}${paper.arxivId.replace(".", "")},\n  title={${paper.titleEn}},\n  author={${paper.authors}},\n  journal={arXiv preprint arXiv:${paper.arxivId}},\n  year={${year}}\n}`;
}

export default function FrontierPaperDetailPage() {
  const { data } = useLoaderData<typeof loader>();
  const { paper, sameIssuePapers, relatedPapers, issueTotalPapers } = data;
  const locale = useLocale();
  const l = useLocalize();
  const isEn = locale === "en";
  const { isPro, openModal } = useMember();

  const [question, setQuestion] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askQuota, setAskQuota] = useState<FrontierQuotaStatus | null>(null);
  const [askProRequired, setAskProRequired] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [copiedBib, setCopiedBib] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportQuota, setExportQuota] = useState<FrontierQuotaStatus | null>(null);
  const [exportProRequired, setExportProRequired] = useState(false);
  const askInputRef = useRef<HTMLTextAreaElement>(null);

  const focusAskBox = (prefill?: string) => {
    if (prefill) setQuestion(prefill);
    const el = document.getElementById("ask-paper-box");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => askInputRef.current?.focus(), 200);
  };

  const askQuestion = async (rawQ: string) => {
    const qText = rawQ.trim();
    if (!qText || askLoading) return;
    setAskLoading(true);
    setAskError(null);
    try {
      const res = await fetch(`/api/site/frontier/papers/${encodeURIComponent(paper.slug)}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: qText, locale: isEn ? "en" : "zh" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        answer?: string;
        detail?: string;
        code?: string;
        quota?: FrontierQuotaStatus;
      };
      if (json.quota) setAskQuota(json.quota);
      if (res.status === 403 && json.code === "pro_required") {
        setAskProRequired(true);
        setAskError(null);
        return;
      }
      if (!res.ok || !json.answer) {
        throw new Error(json.detail || (isEn ? "Failed to ask question, please retry" : "提问失败，请稍后重试"));
      }
      setAskProRequired(false);
      setQaHistory((prev) => [{ q: qText, a: json.answer! }, ...prev]);
      setQuestion("");
    } catch (err: any) {
      setAskError(err?.message || (isEn ? "Request error" : "提问请求异常"));
    } finally {
      setAskLoading(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    await askQuestion(question);
  };

  const handleCopyBibtex = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(buildBibtex(paper)).catch(() => {});
    }
    setCopiedBib(true);
    setTimeout(() => setCopiedBib(false), 1800);
  };

  const handleExportMarkdown = async () => {
    if (exportLoading) return;
    setExportLoading(true);
    setExportError(null);
    setExportSuccess(null);
    try {
      const res = await fetch(
        `/api/site/frontier/papers/${encodeURIComponent(paper.slug)}/export?locale=${isEn ? "en" : "zh"}`,
        { headers: { "Cache-Control": "no-cache" } },
      );
      const json = (await res.json().catch(() => ({}))) as {
        markdown?: string;
        filename?: string;
        quota?: FrontierQuotaStatus;
        code?: string;
        detail?: string;
      };
      if (json.quota) setExportQuota(json.quota);
      if (res.status === 403 && json.code === "pro_required") {
        setExportProRequired(true);
        return;
      }
      if (!res.ok || !json.markdown) {
        throw new Error(json.detail || (isEn ? "Export failed, please retry" : "导出失败，请稍后重试"));
      }
      setExportProRequired(false);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(json.markdown).catch(() => {});
      }
      if (typeof window !== "undefined") {
        const blob = new Blob([json.markdown], { type: "text/markdown;charset=utf-8" });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = json.filename || `${paper.slug}.md`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }
      setExportSuccess(
        isEn
          ? `Copied & downloaded ${json.filename || `${paper.slug}.md`}`
          : `已复制并下载 ${json.filename || `${paper.slug}.md`}`,
      );
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      setExportError(err?.message || (isEn ? "Export request error" : "导出请求异常"));
    } finally {
      setExportLoading(false);
    }
  };

  const askQuotaBadge = isPro || askQuota?.unlimited
    ? isEn ? "PRO · Unlimited" : "PRO · 无限次"
    : askQuota
      ? isEn
        ? `Trial: ${askQuota.remaining ?? 0}/${askQuota.limit ?? FRONTIER_FREE_WEEKLY_ASK_LIMIT} left this week`
        : `本周免费试用剩余 ${askQuota.remaining ?? 0} / ${askQuota.limit ?? FRONTIER_FREE_WEEKLY_ASK_LIMIT} 次`
      : isEn
        ? `Free trial: ${FRONTIER_FREE_WEEKLY_ASK_LIMIT}/week · Unlimited with PRO`
        : `免费试用：每周 ${FRONTIER_FREE_WEEKLY_ASK_LIMIT} 次 · PRO 无限次`;

  const exportQuotaBadge = isPro || exportQuota?.unlimited
    ? isEn ? "PRO · Unlimited" : "PRO · 无限次"
    : exportQuota
      ? isEn
        ? `${exportQuota.remaining ?? 0}/${exportQuota.limit ?? FRONTIER_FREE_WEEKLY_EXPORT_LIMIT} left/wk`
        : `本周剩 ${exportQuota.remaining ?? 0}/${exportQuota.limit ?? FRONTIER_FREE_WEEKLY_EXPORT_LIMIT} 次`
      : isEn
        ? `Free ${FRONTIER_FREE_WEEKLY_EXPORT_LIMIT}/wk`
        : `免费 ${FRONTIER_FREE_WEEKLY_EXPORT_LIMIT} 次/周`;

  const sameTopicInternalLinks = (() => {
    const merged: FrontierPaper[] = [];
    const seen = new Set<string>([paper.slug]);
    for (const candidate of [...relatedPapers, ...sameIssuePapers]) {
      if (seen.has(candidate.slug)) continue;
      seen.add(candidate.slug);
      merged.push(candidate);
      if (merged.length >= 5) break;
    }
    return merged;
  })();

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
      {/* Top Breadcrumbs / Kicker Bar (.ph-kicker) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={l("/frontier")} className="text-ink-3 transition-colors hover:text-accent">
            ← {isEn ? "All papers" : "全部前沿论文"}
          </Link>
          <span>/</span>
          <Link to={l(`/frontier?date=${encodeURIComponent(paper.issueDate)}`)} className="text-ink-3 transition-colors hover:text-accent">
            {isEn
              ? `Daily Issue ${paper.issueNumber ?? ""} · ${paper.issueDate}`
              : `每日精选第 ${paper.issueNumber ?? 1} 期 · ${paper.issueDate}`}
          </Link>
        </div>
        <span className="tabular-nums">
          {isEn
            ? `Paper ${paper.issueOrder} of ${issueTotalPapers}`
            : `第 ${paper.issueOrder} / ${issueTotalPapers} 篇`}
        </span>
      </div>

      {/* Two-Column Article Grid (.ph-article) */}
      <div className="grid grid-cols-1 gap-10 pt-8 lg:grid-cols-[1fr_320px] lg:gap-14">
        {/* Left Main Article Column */}
        <article className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em]">
            <span className="text-hot">{isEn ? paper.topicLabelEn : paper.topicLabelZh}</span>
            {paper.primaryCategory && <span className="text-ink-4">· {paper.primaryCategory}</span>}
          </div>

          <h1 className="mt-2.5 font-serif text-[34px] leading-[1.12] tracking-tight text-ink sm:text-[42px]">
            {isEn ? paper.titleEn : paper.titleZh}
          </h1>

          {!isEn && paper.titleEn !== paper.titleZh && (
            <p className="mt-2 font-serif text-[16px] text-ink-3">{paper.titleEn}</p>
          )}

          <p className="mt-3.5 text-[15px] text-ink-3">{paper.authors}</p>
          {paper.affiliations && (
            <p className="mt-1 font-mono text-[12px] text-ink-2">{paper.affiliations}</p>
          )}

          <div className="mt-5 mb-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => focusAskBox()}
              className="inline-flex cursor-pointer items-center gap-2 border border-accent bg-accent px-4 py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                <path d="M8 9h8" />
                <path d="M8 13h5" />
              </svg>
              <span>{isEn ? "Chat with Paper" : "向这篇论文提问"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportMarkdown()}
              disabled={exportLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
            >
              <span>
                {exportLoading
                  ? (isEn ? "Exporting..." : "导出中...")
                  : (isEn ? "Export Markdown / Obsidian" : "一键导出 Markdown / Obsidian")}
              </span>
              <span className="font-mono text-[10.5px] text-ink-3">({exportQuotaBadge})</span>
            </button>
            <a
              href={paper.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-ink transition-colors hover:border-line-strong"
            >
              <span>{isEn ? "Read PDF" : "阅读 PDF 原文"}</span>
              <span aria-hidden="true">↗</span>
            </a>
            {paper.githubUrl && (
              <a
                href={paper.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-ink transition-colors hover:border-line-strong"
              >
                <span>GitHub Code</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>

          {(exportSuccess || exportError || exportProRequired) && (
            <div className="mb-6">
              {exportSuccess && (
                <div className="border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  ✓ {exportSuccess}
                </div>
              )}
              {exportError && (
                <div className="border border-hot/30 bg-hot/10 px-4 py-2.5 text-[12.5px] text-hot">
                  {exportError}
                </div>
              )}
              {exportProRequired && (
                <div className="border border-gold-deep/40 bg-amber-soft/50 p-4 text-[13px] text-ink">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-gold-deep">
                        {isEn
                          ? "Weekly Free Markdown Export Trial Reached (3/3)"
                          : "本周免费 Markdown / Obsidian 导出次数已用完（3/3）"}
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-2">
                        {isEn
                          ? `Upgrade to Personal PRO (${formatUsd(PRO_PERSONAL_PRICE_USD)}/yr) for unlimited Obsidian/Notion exports, unlimited paper Q&A, and full exclusive columns.`
                          : `升级 Personal PRO 个人版（¥${PRO_PERSONAL_PRICE_CNY}/年），解锁无限次 Obsidian/Notion 一键导出、无限次论文 AI 提问与全站专栏畅读。`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={l("/pro#plans")}
                        className="inline-flex items-center bg-accent px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                      >
                        {isEn ? "Unlock Personal PRO →" : "升级 PRO 解锁无限导出 →"}
                      </Link>
                      <button
                        type="button"
                        onClick={() => openModal("key")}
                        className="border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:border-accent"
                      >
                        {isEn ? "Redeem Key" : "兑换授权码"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Full-Width First Page Paper Frame */}
          <div className="mb-8">
            <PaperPageGraphic paper={paper} size="full" isEn={isEn} />
          </div>

          {/* The Curator's Take (.ph-take) */}
          <section className="mb-7 border-l-[3px] border-accent py-1 pl-5">
            <div className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-accent">
              {isEn ? "THE CURATOR’S TAKE" : "策展人锐评"}
            </div>
            <p className="mt-2 font-serif text-[18px] leading-[1.6] text-ink">
              {isEn ? paper.curatorTakeEn : paper.curatorTakeZh}
            </p>
          </section>

          {/* Ask This Paper Interactive Composer Card */}
          <section id="ask-paper-box" className="mb-9 border border-[#D7CEF7] bg-[#F5F2FC] p-5 dark:border-accent/30 dark:bg-accent/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-accent">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <h2 className="font-serif text-[18px] font-medium text-ink">
                  {isEn ? "Ask this paper" : "基于全文切片向这篇论文提问"}
                </h2>
              </div>
              <span
                className={`border px-2.5 py-0.5 font-mono text-[11px] ${
                  askProRequired
                    ? "border-hot/40 bg-hot/10 text-hot"
                    : "border-[#D7CEF7] bg-white/80 text-ink-2 dark:border-accent/30 dark:bg-surface/60"
                }`}
              >
                {askQuotaBadge}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(isEn
                ? [
                    "What are the core contributions & baselines?",
                    "What did the ablation studies prove?",
                    "What are the compute costs and limitations?",
                  ]
                : [
                    "核心创新点与强基线对比结果是什么？",
                    "消融实验分别验证了哪些模块？",
                    "主要局限性与算力开销有哪些？",
                  ]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={askLoading}
                  onClick={() => void askQuestion(preset)}
                  className="cursor-pointer border border-[#D7CEF7] bg-white/80 px-2.5 py-1 text-[11.5px] text-ink-2 transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form onSubmit={handleAsk} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <textarea
                id="ask-paper-input"
                ref={askInputRef}
                rows={3}
                maxLength={1000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  isEn
                    ? "What baselines did they compare against, and what were the main quantitative gains?"
                    : "作者与哪些强基线做了对比？消融实验中最核心的定量结论是什么？"
                }
                className="w-full resize-none border border-line bg-surface px-3.5 py-2.5 text-[13.5px] text-ink outline-none placeholder:text-ink-4 focus:border-accent"
              />
              <button
                type="submit"
                disabled={!question.trim() || askLoading}
                className="shrink-0 cursor-pointer border border-accent bg-accent px-4 py-2.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {askLoading
                  ? isEn ? "Reading paper..." : "正在精读原文..."
                  : isEn ? "Ask Paper ↑" : "立即提问 ↑"}
              </button>
            </form>
            {askError && (
              <div className="mt-2.5 text-[12.5px] text-hot">{askError}</div>
            )}
            {askProRequired && (
              <div className="mt-3.5 border border-gold-deep/40 bg-white/95 p-4 dark:bg-surface">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-gold-deep">
                      {isEn ? "PERSONAL PRO WORKFLOW" : "PRO 个人效率工作流"}
                    </div>
                    <h3 className="mt-0.5 font-serif text-[16px] font-semibold text-ink">
                      {isEn
                        ? "You’ve used all 3 free paper Q&A trials this week"
                        : "本周 3 次免费论文提问试用已用完"}
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-3">
                      {isEn
                        ? `Unlock unlimited AI paper Q&A, unlimited Markdown / Obsidian exports, and full exclusive columns for ${formatUsd(PRO_PERSONAL_PRICE_USD)}/yr (¥${PRO_PERSONAL_PRICE_CNY}/yr).`
                        : `升级 PRO 个人版（¥${PRO_PERSONAL_PRICE_CNY}/年），即刻解锁无限次论文 AI 提问、无限次 Obsidian/Markdown 一键导出与原创专栏全文。`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      to={l("/pro#plans")}
                      className="inline-flex items-center bg-accent px-4 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      {isEn ? "Upgrade to PRO →" : "升级 PRO 解锁无限提问 →"}
                    </Link>
                    <button
                      type="button"
                      onClick={() => openModal("key")}
                      className="cursor-pointer border border-line bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:border-accent"
                    >
                      {isEn ? "Redeem Key" : "激活码兑换"}
                    </button>
                  </div>
                </div>
              </div>
            )}
            {qaHistory.length > 0 && (
              <div className="mt-4 space-y-3 border-t border-[#D7CEF7] pt-3">
                {qaHistory.map((item, idx) => (
                  <div key={idx} className="space-y-1.5 text-[13px]">
                    <div className="font-medium text-ink">Q: {item.q}</div>
                    <div className="whitespace-pre-wrap leading-relaxed text-ink-2 bg-surface/80 p-3 border border-line-soft">
                      {item.a}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Key Points 01-04 */}
          <section>
            <div className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "KEY POINTS" : "核心要点拆解"}
            </div>
            <div className="mt-3 border-t border-line-soft divide-y divide-line-soft">
              {paper.keyPoints.map((pt) => (
                <div key={pt.index} className="grid grid-cols-[36px_1fr] gap-4 py-4">
                  <span className="font-mono text-[11.5px] tabular-nums text-ink-3 pt-1">
                    {pt.index}
                  </span>
                  <p className="font-serif text-[17.5px] leading-[1.6] text-ink">
                    <em className="italic font-medium">{isEn ? pt.leadEn : pt.leadZh}</em>{" "}
                    {isEn ? pt.bodyEn : pt.bodyZh}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Collapsible Abstract */}
          <details className="mt-8 border-t border-line-soft pt-5">
            <summary className="cursor-pointer font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3 hover:text-ink">
              {isEn ? "Abstract" : "论文原版摘要 (Abstract)"}
            </summary>
            <p className="mt-3 font-serif text-[16.5px] leading-[1.65] text-ink-3">
              {isEn ? paper.abstractEn : paper.abstractZh}
            </p>
            {!isEn && paper.abstractEn && (
              <p className="mt-3 font-serif text-[14.5px] leading-[1.6] text-ink-4">
                {paper.abstractEn}
              </p>
            )}
          </details>

          {/* Same-topic internal links for readers & crawlers */}
          {sameTopicInternalLinks.length > 0 && (
            <nav
              aria-label={isEn ? "Related papers in this topic" : "同主题延伸阅读论文"}
              className="mt-10 border-t border-line pt-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                  {isEn
                    ? `MORE IN ${paper.topicLabelEn.toUpperCase()}`
                    : `同主题延伸阅读 · ${paper.topicLabelZh}`}
                </span>
                <Link
                  to={l(`/frontier?topic=${encodeURIComponent(paper.topicId)}`)}
                  className="font-mono text-[11px] text-accent hover:underline"
                >
                  {isEn ? "Browse topic archive →" : `查看全部「${paper.topicLabelZh}」论文 →`}
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
                {sameTopicInternalLinks.map((rp) => (
                  <li key={rp.slug}>
                    <Link
                      to={l(`/frontier/${rp.slug}`)}
                      className="group flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                    >
                      <span className="font-serif text-[16px] leading-snug text-ink transition-colors group-hover:text-accent">
                        {isEn ? rp.titleEn : rp.titleZh}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-4">
                        {(isEn ? rp.topicLabelEn : rp.topicLabelZh)} · {rp.issueDate}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </article>

        {/* Right Sidebar (320px) */}
        <aside className="space-y-8">
          {/* Interactive Actions (mirrors DAIR.AI top-right block without non-functional links) */}
          <div>
            <h4 className="border-b border-line pb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "INTERACT WITH PAPER" : "论文交互工具"}
            </h4>
            <div className="divide-y divide-line-soft">
              <button
                type="button"
                onClick={() => focusAskBox(isEn ? "Explain the core mechanism and main experimental takeaways simply." : "请用通俗清晰的结构拆解本文的核心机制与实验结论。")}
                className="flex w-full cursor-pointer items-center justify-between py-3 text-left font-serif text-[16px] text-ink transition-colors hover:text-accent"
              >
                <span>{isEn ? "Explain this paper" : "AI 精读拆解这篇论文"}</span>
                <span className="font-mono text-ink-3">→</span>
              </button>
              <button
                type="button"
                onClick={() => focusAskBox(isEn ? "List all key quantitative gains, baselines, and ablation results." : "列出本文与基线对比的全部关键量化指标及消融结果。")}
                className="flex w-full cursor-pointer items-center justify-between py-3 text-left font-serif text-[16px] text-ink transition-colors hover:text-accent"
              >
                <span>{isEn ? "Extract benchmarks & ablations" : "提取核心指标与消融"}</span>
                <span className="font-mono text-ink-3">→</span>
              </button>
            </div>
          </div>

          {/* Links */}
          <div>
            <h4 className="border-b border-line pb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "LINKS" : "原文、代码与引用"}
            </h4>
            <div className="divide-y divide-line-soft">
              <a
                href={paper.arxivUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-3 font-serif text-[16px] text-ink transition-colors hover:text-accent"
              >
                <span>{isEn ? "View arXiv page" : "查看 arXiv 原文页"}</span>
                <span className="font-mono text-ink-3">↗</span>
              </a>
              <a
                href={paper.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-3 font-serif text-[16px] text-ink transition-colors hover:text-accent"
              >
                <span>{isEn ? "View PDF" : "下载 / 阅读 PDF"}</span>
                <span className="font-mono text-ink-3">↗</span>
              </a>
              {paper.githubUrl && (
                <a
                  href={paper.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3 font-serif text-[16px] text-ink transition-colors hover:text-accent"
                >
                  <span>{isEn ? "View GitHub repo" : "查看 GitHub 开源代码"}</span>
                  <span className="font-mono text-ink-3">↗</span>
                </a>
              )}
              {paper.hfModelUrl && (
                <a
                  href={paper.hfModelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3 font-serif text-[16px] text-ink transition-colors hover:text-accent"
                >
                  <span>{isEn ? "Hugging Face Weights" : "Hugging Face 权重 / 数据"}</span>
                  <span className="font-mono text-ink-3">↗</span>
                </a>
              )}
              {paper.projectUrl && (
                <a
                  href={paper.projectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3 font-serif text-[16px] text-ink transition-colors hover:text-accent"
                >
                  <span>{isEn ? "Project Page" : "项目主页"}</span>
                  <span className="font-mono text-ink-3">↗</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyBibtex}
                className="flex w-full cursor-pointer items-center justify-between py-3 text-left font-serif text-[16px] text-ink transition-colors hover:text-accent"
              >
                <span>{copiedBib ? (isEn ? "BibTeX Copied" : "已复制 BibTeX") : isEn ? "Copy BibTeX" : "一键复制 BibTeX 引用"}</span>
                <span className="font-mono text-ink-3">⎘</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportMarkdown()}
                disabled={exportLoading}
                className="flex w-full cursor-pointer items-center justify-between py-3 text-left font-serif text-[16px] text-ink transition-colors hover:text-accent disabled:opacity-50"
              >
                <span>
                  {exportLoading
                    ? (isEn ? "Exporting Markdown..." : "正在导出 Markdown...")
                    : (isEn ? "Export Markdown / Obsidian" : "一键导出 Markdown / Obsidian")}
                </span>
                <span className="font-mono text-[11px] text-ink-3">{exportQuotaBadge}</span>
              </button>
            </div>
            {exportProRequired && (
              <div className="mt-3 border border-gold-deep/40 bg-amber-soft/50 p-3 text-[12px] text-ink">
                <div className="font-semibold text-gold-deep">
                  {isEn ? "Free export limit reached (3/wk)" : "本周免费导出已达上限（3 次/周）"}
                </div>
                <Link
                  to={l("/pro#plans")}
                  className="mt-2 inline-flex items-center bg-accent px-3 py-1.5 text-[11.5px] font-semibold text-white hover:opacity-90"
                >
                  {isEn ? "Upgrade to PRO →" : "升级 Personal PRO 解锁 →"}
                </Link>
              </div>
            )}
          </div>

          {/* At a glance */}
          <div>
            <h4 className="border-b border-line pb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
              {isEn ? "AT A GLANCE" : "论文概览"}
            </h4>
            <div className="divide-y divide-line-soft text-[14px]">
              {paper.affiliations && (
                <div className="flex items-start justify-between gap-3 py-3">
                  <span className="shrink-0 text-ink-3">{isEn ? "Affiliations" : "发文机构"}</span>
                  <span className="text-right font-serif text-ink">{paper.affiliations}</span>
                </div>
              )}
              <div className="flex items-center justify-between py-3">
                <span className="text-ink-3">{isEn ? "Published" : "发布时间"}</span>
                <span className="font-serif text-ink">{isEn ? paper.publishedEn : paper.publishedZh}</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-ink-3">{isEn ? "Daily Issue" : "日刊期次"}</span>
                <Link
                  to={l(`/frontier?date=${encodeURIComponent(paper.issueDate)}`)}
                  className="font-serif text-ink transition-colors hover:text-accent"
                >
                  {isEn ? `Issue ${paper.issueNumber ?? 1} · ${paper.issueDate}` : `第 ${paper.issueNumber ?? 1} 期 · ${paper.issueDate}`}
                </Link>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-ink-3">{isEn ? "Venue" : "来源收录"}</span>
                <span className="font-serif text-ink">{paper.venueLabel}</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-ink-3">{isEn ? "arXiv ID" : "论文编号"}</span>
                <span className="font-mono text-[12px] text-ink">{paper.arxivId}</span>
              </div>
              {paper.readingListIds && paper.readingListIds.length > 0 && (
                <div className="flex items-start justify-between gap-3 py-3">
                  <span className="shrink-0 text-ink-3">{isEn ? "Collections" : "所属专题"}</span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {paper.readingListIds.map((listId) => {
                      const meta = DEFAULT_READING_LISTS.find((r) => r.id === listId);
                      if (!meta) return null;
                      return (
                        <Link
                          key={listId}
                          to={l(`/frontier/collections/${listId}`)}
                          className="border border-line bg-surface px-2 py-0.5 font-serif text-[12px] text-ink transition-colors hover:border-accent hover:text-accent"
                        >
                          {isEn ? meta.shortLabelEn ?? meta.labelEn : meta.shortLabelZh ?? meta.labelZh}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* That same issue */}
          {sameIssuePapers.length > 0 && (
            <div>
              <h4 className="border-b border-line pb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "THAT SAME ISSUE" : "同期入选论文"}
              </h4>
              <div className="divide-y divide-line-soft">
                {sameIssuePapers.map((sp) => (
                  <Link
                    key={sp.slug}
                    to={l(`/frontier/${sp.slug}`)}
                    className="group flex items-baseline gap-3 py-3 transition-colors"
                  >
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-3">
                      {sp.issueOrder}
                    </span>
                    <span className="font-serif text-[15px] leading-snug text-ink transition-colors group-hover:text-accent">
                      {isEn ? sp.titleEn : sp.titleZh}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Related */}
          {relatedPapers.length > 0 && (
            <div>
              <h4 className="border-b border-line pb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                {isEn ? "RELATED" : "相关研究推荐"}
              </h4>
              <div className="divide-y divide-line-soft">
                {relatedPapers.map((rp) => (
                  <Link
                    key={rp.slug}
                    to={l(`/frontier/${rp.slug}`)}
                    className="group block py-3.5"
                  >
                    <div className="mb-2">
                      <PaperPageGraphic paper={rp} size="mini" isEn={isEn} />
                    </div>
                    <div className="font-serif text-[16px] leading-[1.25] text-ink transition-colors group-hover:text-accent">
                      {isEn ? rp.titleEn : rp.titleZh}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
