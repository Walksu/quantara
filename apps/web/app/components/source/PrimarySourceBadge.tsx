import { memo } from "react";
import type { PrimarySourceTrace, PrimarySourceArchetype } from "@aihot/contracts/site";
import { IconDoc, IconCode, IconGlobe, IconArrowUpRight } from "../icons";

interface PrimarySourceBadgeProps {
  trace?: PrimarySourceTrace | null;
  isEn?: boolean;
  className?: string;
}

const ARCHETYPE_CONFIG: Record<
  PrimarySourceArchetype,
  {
    zh: string;
    en: string;
    icon: typeof IconDoc;
    badgeStyle: string;
  }
> = {
  paper: {
    zh: "学术论文",
    en: "Paper",
    icon: IconDoc,
    badgeStyle: "bg-indigo-50/90 text-indigo-700 border-indigo-200/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/40",
  },
  open_source: {
    zh: "开源代码",
    en: "Open Source",
    icon: IconCode,
    badgeStyle: "bg-emerald-50/90 text-emerald-700 border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40",
  },
  model_release: {
    zh: "模型权重",
    en: "Weights",
    icon: IconGlobe,
    badgeStyle: "bg-purple-50/90 text-purple-700 border-purple-200/60 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40",
  },
  official_announcement: {
    zh: "官方公告",
    en: "Official",
    icon: IconGlobe,
    badgeStyle: "bg-blue-50/90 text-blue-700 border-blue-200/60 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40",
  },
  deep_dive: {
    zh: "一手复盘",
    en: "Deep Dive",
    icon: IconDoc,
    badgeStyle: "bg-teal-50/90 text-teal-700 border-teal-200/60 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/40",
  },
};

export const PrimarySourceBadge = memo(function PrimarySourceBadge({
  trace,
  isEn = false,
  className = "",
}: PrimarySourceBadgeProps) {
  if (!trace) return null;

  const conf = ARCHETYPE_CONFIG[trace.archetype] || ARCHETYPE_CONFIG.deep_dive;
  const Icon = conf.icon;
  const firstLink = trace.links?.[0]?.url;
  const score = trace.confidenceScore ?? 90;

  const content = (
    <span
      className={`inline-flex items-center gap-1 rounded-mark border px-1.5 py-0.5 text-[11px] font-medium leading-none transition-all hover:opacity-90 ${conf.badgeStyle} ${className}`}
      title={`${isEn ? "Primary Source Trace" : "一手信源溯源"}：${trace.title} (${score}% ${isEn ? "confidence" : "置信度"})`}
    >
      <Icon size={11} className="shrink-0 opacity-80" />
      <span className="font-sans">{isEn ? conf.en : conf.zh}</span>
      <span className="font-mono text-[10px] opacity-75">{score}%</span>
      {firstLink && (
        <IconArrowUpRight size={10} className="shrink-0 opacity-60 transition-transform group-hover/badge:-translate-y-0.5 group-hover/badge:translate-x-0.5" />
      )}
    </span>
  );

  if (firstLink) {
    return (
      <a
        href={firstLink}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="group/badge relative z-20 inline-flex items-center"
      >
        {content}
      </a>
    );
  }

  return <span className="relative z-20 inline-flex items-center">{content}</span>;
});
