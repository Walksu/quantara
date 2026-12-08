import { memo, useState } from "react";
import type { EntityDossierProfile, EntityEventType, EntityTimelineEvent } from "@aihot/contracts/entity-dossier";
import { IconArrowUpRight, IconGlobe, IconCode, IconDoc } from "../icons";

interface EntityDossierTimelineProps {
  dossier: EntityDossierProfile;
  isEn?: boolean;
  className?: string;
}

const EVENT_TYPE_MAP: Record<
  EntityEventType,
  { zh: string; en: string; badgeClass: string; dotClass: string }
> = {
  milestone: {
    zh: "架构里程碑",
    en: "Architecture Milestone",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    dotClass: "bg-emerald-500",
  },
  release: {
    zh: "重大发布",
    en: "Major Release",
    badgeClass: "bg-accent/10 text-accent border-accent/20",
    dotClass: "bg-accent",
  },
  research_breakthrough: {
    zh: "科研突破",
    en: "Research Breakthrough",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    dotClass: "bg-indigo-500",
  },
  benchmark_shift: {
    zh: "基准刷新",
    en: "Benchmark Shift",
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    dotClass: "bg-blue-500",
  },
  strategic_partnership: {
    zh: "战略生态",
    en: "Strategic Partnership",
    badgeClass: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20",
    dotClass: "bg-teal-500",
  },
  funding: {
    zh: "资本运作",
    en: "Funding & Capital",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    dotClass: "bg-amber-500",
  },
  caveat: {
    zh: "局限警示",
    en: "Engineering Caveat",
    badgeClass: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20",
    dotClass: "bg-orange-500",
  },
  deprecation: {
    zh: "弃用宣告",
    en: "Deprecation",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    dotClass: "bg-rose-500",
  },
};

export const EntityDossierTimeline = memo(function EntityDossierTimeline({
  dossier,
  isEn = false,
  className = "",
}: EntityDossierTimelineProps) {
  const [expanded, setExpanded] = useState(false);
  const events = dossier.events || [];
  if (events.length === 0) return null;

  const displayEvents = expanded ? events : events.slice(0, 4);

  return (
    <section
      aria-label={isEn ? "Living Entity Evolution Radar" : "实体活体演化档案"}
      className={`mb-6 overflow-hidden rounded-panel border border-line-soft bg-surface/70 backdrop-blur-sm p-4 sm:p-5 lg:p-6 transition-all ${className}`}
    >
      {/* Header bar: Entity identity & Radar stats */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft/80 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              {isEn ? "AI Industry Radar · Living Dossier" : "AI 产业情报雷达 · 活体档案"}
            </span>
            <span className="rounded-full bg-bg-sunk px-2 py-0.5 font-mono text-[10.5px] text-ink-4">
              {dossier.stats.totalMilestones} {isEn ? "milestones" : "次关键演进"}
            </span>
          </div>
          <h2 className="text-[17px] sm:text-[18px] font-bold text-ink tracking-tight">
            {dossier.name} {isEn ? "Evolution Timeline & Evidence Radar" : "演进时间轴与一手信源溯源"}
          </h2>
          <p className="max-w-[680px] text-[12.5px] leading-relaxed text-ink-3">
            {isEn ? (dossier.summaryEn || dossier.summaryZh) : dossier.summaryZh}
          </p>
        </div>

        {/* Quick External Links (Website, GitHub) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
          {dossier.websiteUrl && (
            <a
              href={dossier.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-mark border border-line-soft bg-bg px-2 py-1 text-ink-3 transition-colors hover:text-accent hover:border-accent/40"
            >
              <IconGlobe size={11} />
              <span>{isEn ? "Website" : "官网"}</span>
              <IconArrowUpRight size={10} className="opacity-60" />
            </a>
          )}
          {dossier.githubOrg && (
            <a
              href={`https://github.com/${dossier.githubOrg}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-mark border border-line-soft bg-bg px-2 py-1 text-ink-3 transition-colors hover:text-accent hover:border-accent/40"
            >
              <IconCode size={11} />
              <span>GitHub</span>
              <IconArrowUpRight size={10} className="opacity-60" />
            </a>
          )}
        </div>
      </div>

      {/* Chronological Timeline Track */}
      <div className="relative mt-4 pl-3 sm:pl-4">
        {/* Vertical Axis Line */}
        <div
          className="absolute bottom-2 left-[5px] sm:left-[9px] top-2 w-[1.5px] bg-gradient-to-b from-accent/40 via-line-soft to-line-soft/40"
          aria-hidden="true"
        />

        <div className="space-y-4 sm:space-y-5">
          {displayEvents.map((evt) => {
            const conf = EVENT_TYPE_MAP[evt.eventType] || EVENT_TYPE_MAP.release;
            const eventTitle = isEn ? (evt.titleEn || evt.title) : evt.title;
            const eventSummary = isEn ? (evt.summaryEn || evt.summaryZh) : evt.summaryZh;

            return (
              <div key={evt.id} className="relative pl-5 sm:pl-6 group/node">
                {/* Timeline Node Dot */}
                <div
                  className={`absolute -left-[14.5px] sm:-left-[10.5px] top-1.5 size-2 sm:size-2.5 rounded-full ring-4 ring-surface transition-transform group-hover/node:scale-125 ${conf.dotClass}`}
                  aria-hidden="true"
                />

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium leading-none ${conf.badgeClass}`}
                  >
                    {isEn ? conf.en : conf.zh}
                  </span>
                  <time
                    dateTime={evt.eventDate}
                    className="font-mono text-[11.5px] font-medium text-ink-4"
                  >
                    {evt.eventDate}
                  </time>

                  {/* Primary Source Direct Citation */}
                  {evt.sourceUrl && (
                    <a
                      href={evt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-mono text-accent transition-colors hover:underline"
                    >
                      <IconDoc size={11} className="shrink-0" />
                      <span>{isEn ? "Primary Source" : "一手源头"}</span>
                      <IconArrowUpRight size={10} className="shrink-0" />
                    </a>
                  )}
                </div>

                <h3 className="mt-1 text-[13.5px] sm:text-[14px] font-semibold text-ink leading-snug group-hover/node:text-accent transition-colors">
                  {eventTitle}
                </h3>
                <p className="mt-1 text-[12px] sm:text-[12.5px] leading-relaxed text-ink-3">
                  {eventSummary}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Expand / Collapse Control */}
      {events.length > 4 && (
        <div className="mt-4 border-t border-line-soft/60 pt-3 text-center">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:underline focus:outline-none"
          >
            <span>
              {expanded
                ? (isEn ? "Show fewer milestones" : "收起部分演化节点")
                : (isEn ? `View all ${events.length} milestones` : `查看全部 ${events.length} 个演进里程碑`)}
            </span>
            <span className="font-mono text-[11px]">{expanded ? "↑" : "↓"}</span>
          </button>
        </div>
      )}
    </section>
  );
});
