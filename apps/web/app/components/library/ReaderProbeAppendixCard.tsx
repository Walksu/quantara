import type { ArticleProbeTicket, ProbeVerdict } from "@aihot/contracts/library";
import { beijingDate } from "../../lib/format";

interface ReaderProbeAppendixCardProps {
  ticket: ArticleProbeTicket;
  index?: number;
}

const VERDICT_THEME: Record<
  ProbeVerdict,
  {
    label: string;
    sublabel: string;
    borderClass: string;
    badgeClass: string;
    barClass: string;
  }
> = {
  corroborated: {
    label: "断言证实 (Corroborated)",
    sublabel: "多源代码复现与基准数据支撑原研报结论",
    borderClass: "border-emerald-500/30 bg-emerald-500/[0.02]",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    barClass: "bg-emerald-500",
  },
  boundary_clarified: {
    label: "生效边界细化 (Boundary Clarified)",
    sublabel: "特定条件成立，在大规模高并发或极端序列下存在受限失效边界",
    borderClass: "border-amber-500/30 bg-amber-500/[0.02]",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    barClass: "bg-amber-500",
  },
  refuted: {
    label: "断言证伪/夸大 (Refuted)",
    sublabel: "独立复现发现严重性能回退或机制设计缺陷，官方宣称未能在生产复现",
    borderClass: "border-rose-500/30 bg-rose-500/[0.02]",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    barClass: "bg-rose-500",
  },
  inconclusive: {
    label: "第三方证据存疑 (Inconclusive)",
    sublabel: "开源评测样本不足或信源证据彼此强冲突，保持中立观望",
    borderClass: "border-ink-4/30 bg-surface",
    badgeClass: "bg-ink-4/10 text-ink-3 border-line",
    barClass: "bg-ink-4",
  },
};

const SOURCE_TIER_LABELS: Record<string, string> = {
  peer_reviewed_paper: "同行评审论文 (权重 0.95)",
  reproducible_code: "开源复现源码 (权重 0.85)",
  community_review: "社区基准评测 (权重 0.45)",
  official_pr: "官方代码库/PR (权重 0.20)",
  unverified_claim: "传闻声明 (权重 0.10)",
};

export function ReaderProbeAppendixCard({ ticket, index }: ReaderProbeAppendixCardProps) {
  const verdict = ticket.agentVerdict || "boundary_clarified";
  const theme = VERDICT_THEME[verdict] || VERDICT_THEME.boundary_clarified;
  const confidencePercent = ticket.confidenceScore ? Math.round(ticket.confidenceScore * 100) : 65;

  return (
    <section className={`relative rounded-panel border p-5 md:p-6 transition-colors ${theme.borderClass}`}>
      {/* 顶部指示头 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="text-[12px] font-mono font-bold text-accent">
            APPENDIX #{index !== undefined ? index + 1 : ticket.id.slice(-4).toUpperCase()}
          </span>
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${theme.badgeClass}`}>
            {theme.label}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[12px] text-ink-4 font-mono">
          <span>贝叶斯后验 P(H|E) = <strong className="text-ink font-semibold">{confidencePercent}%</strong></span>
          <span>·</span>
          <span>{beijingDate(ticket.updatedAt)}</span>
        </div>
      </div>

      {/* 读者划线断言原文 */}
      <div className="mt-4 rounded-lg bg-bg-sunk/60 p-3.5 border-l-2 border-accent">
        <div className="text-[11px] font-medium uppercase tracking-wider text-ink-4">
          读者划线技术断言 (Highlighted Assertion)
        </div>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2 italic font-serif">
          “{ticket.highlightedText}”
        </p>
      </div>

      {/* 读者求证质疑 */}
      <div className="mt-3.5 flex items-start gap-2.5 text-[13px] text-ink-3">
        <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-bold text-accent">
          Q
        </div>
        <div>
          <span className="font-medium text-ink">读者技术求证：</span>
          <span className="ml-1 text-ink-2">{ticket.question}</span>
        </div>
      </div>

      {/* 特工核查延伸附录正文 */}
      {ticket.resolutionAppendixZh ? (
        <div className="mt-4 border-t border-line-soft pt-4">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-ink">
            <span className="flex h-2 w-2 rounded-full bg-accent animate-pulse" />
            <span>特工核实裁决与生效边界附录 (Epistemic Resolution)</span>
          </div>
          <div className="text-[13.5px] leading-relaxed text-ink-2 whitespace-pre-line bg-surface/80 rounded p-3.5 border border-line-soft">
            {ticket.resolutionAppendixZh}
          </div>
        </div>
      ) : null}

      {/* 交叉证据列表 */}
      {ticket.evidenceSources && ticket.evidenceSources.length > 0 ? (
        <div className="mt-4 pt-3 border-t border-line-soft">
          <div className="text-[11.5px] font-medium text-ink-4 mb-2">
            贝叶斯交叉信源证据链 (Epistemic Evidence Chain)
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {ticket.evidenceSources.map((ev, i) => (
              <a
                key={i}
                href={ev.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded border border-line bg-surface p-2.5 transition-colors hover:border-accent"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[12.5px] font-medium text-ink group-hover:text-accent line-clamp-1">
                    {ev.title}
                  </span>
                  <span className="shrink-0 text-ink-4 group-hover:text-accent text-[11px]">↗</span>
                </div>
                {ev.sourceTier ? (
                  <span className="mt-1 text-[10.5px] text-ink-4">
                    {SOURCE_TIER_LABELS[ev.sourceTier] || ev.sourceTier}
                  </span>
                ) : null}
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
