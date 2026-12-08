import type { DossierEventType, DossierTimelineEvent } from "@aihot/contracts/library";
import { beijingDate } from "../../lib/format";

interface LivingTimelineCardProps {
  events?: DossierTimelineEvent[];
  className?: string;
}

const EVENT_TYPE_LABELS: Record<
  DossierEventType,
  { label: string; badgeClass: string; dotClass: string }
> = {
  milestone: {
    label: "架构里程碑",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    dotClass: "bg-emerald-500",
  },
  release: {
    label: "重大发布",
    badgeClass: "bg-accent-soft text-accent border-accent/20",
    dotClass: "bg-accent",
  },
  benchmark_shift: {
    label: "基准漂移",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    dotClass: "bg-indigo-500",
  },
  caveat: {
    label: "工程局限警示",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    dotClass: "bg-amber-500",
  },
  deprecation: {
    label: "弃用宣告",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    dotClass: "bg-rose-500",
  },
};

export function LivingTimelineCard({
  events = [],
  className = "",
}: LivingTimelineCardProps) {
  if (!events || events.length === 0) {
    return (
      <section
        className={`rounded-panel border border-line-soft bg-surface/50 p-5 ${className}`}
        aria-label="活体研报时间轴"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-tight text-ink">
            活体演进时间轴
          </h2>
          <span className="text-[11px] font-medium text-ink-4">持续巡检中</span>
        </div>
        <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">
          研报守护者持续探针跟踪该技术在 GitHub 与行业基准的最新异动。当前未检出颠覆性版本或争议断代。
        </p>
      </section>
    );
  }

  return (
    <section
      className={`rounded-panel border border-line-soft bg-surface p-5 lg:p-6 ${className}`}
      aria-label="活体研报时间轴"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3.5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">
            活体演进时间轴
          </h2>
          <p className="mt-0.5 text-[12px] text-ink-4">
            由哨兵特工跨周期巡检捕获的真实工程异动与架构声明
          </p>
        </div>
        <span className="rounded-full bg-bg-sunk px-2.5 py-0.5 text-[11px] font-medium text-ink-3">
          共 {events.length} 次关键演进
        </span>
      </div>

      <div className="relative mt-5 pl-4">
        {/* 垂直连接轴线 */}
        <div className="absolute bottom-2 left-[5px] top-2 w-[1.5px] bg-line-soft" aria-hidden="true" />

        <div className="space-y-6">
          {events.map((evt) => {
            const conf = EVENT_TYPE_LABELS[evt.eventType] || EVENT_TYPE_LABELS.release;
            return (
              <div key={evt.id} className="relative pl-5">
                {/* 时间轴节点圆点 */}
                <div
                  className={`absolute -left-[14.5px] top-1.5 size-2.5 rounded-full ring-4 ring-surface ${conf.dotClass}`}
                  aria-hidden="true"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium leading-none ${conf.badgeClass}`}
                  >
                    {conf.label}
                  </span>
                  <time
                    dateTime={evt.createdAt}
                    className="text-[11.5px] font-medium text-ink-4"
                  >
                    {beijingDate(evt.createdAt)}
                  </time>
                  {evt.sourceUrl ? (
                    <a
                      href={evt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-accent transition-colors hover:underline"
                    >
                      <span>查看源头</span>
                      <svg className="size-3" viewBox="0 0 16 16" fill="currentColor">
                        <path
                          fillRule="evenodd"
                          d="M8.636 3.5a.5.5 0 00-.5-.5H1.5A1.5 1.5 0 000 4.5v10A1.5 1.5 0 001.5 16h10a1.5 1.5 0 001.5-1.5V7.864a.5.5 0 00-1 0V14.5a.5.5 0 01-.5.5h-10a.5.5 0 01-.5-.5v-10a.5.5 0 01.5-.5h6.636a.5.5 0 00.5-.5z"
                        />
                        <path
                          fillRule="evenodd"
                          d="M16 .5a.5.5 0 00-.5-.5h-5a.5.5 0 000 1h3.793L6.146 9.146a.5.5 0 10.708.708L15 1.707V5.5a.5.5 0 001 0v-5z"
                        />
                      </svg>
                    </a>
                  ) : null}
                </div>

                <h3 className="mt-1.5 text-[14px] font-semibold text-ink leading-snug">
                  {evt.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.65] text-ink-3">
                  {evt.summaryZh}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
