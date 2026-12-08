import type { ResolvedLexQiaomuInfo } from "./lex-qiaomu.ts";

export interface LexDeepReadCardProps {
  info: ResolvedLexQiaomuInfo;
}

export function LexDeepReadCard({ info }: LexDeepReadCardProps) {
  return (
    <section className="mt-6 overflow-hidden rounded-panel border border-emerald-500/25 bg-gradient-to-br from-emerald-500/5 via-surface to-emerald-500/5 p-4.5 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft/80 pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            向阳乔木 · 中文深度精读
          </span>
          {info.epNumber ? (
            <span className="font-mono text-[12px] font-medium text-ink-3">
              第 {info.epNumber} 期全篇
            </span>
          ) : null}
        </div>
        <span className="text-[12px] text-ink-4">双语文稿 · 分段导读 · 核心论断剖析</span>
      </div>

      <div className="mt-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          {info.titleZh ? (
            <h3 className="font-serif text-[16px] font-bold leading-snug text-ink sm:text-[17px]">
              {info.titleZh}
            </h3>
          ) : (
            <h3 className="font-serif text-[16px] font-bold leading-snug text-ink sm:text-[17px]">
              本期 Lex Fridman 访谈万字中文深度精读
            </h3>
          )}

          {info.summaryZh ? (
            <p className="text-[13.5px] leading-relaxed text-ink-2 line-clamp-3">
              {info.summaryZh}
            </p>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-ink-3">
              已收录本期完整的中文分段长文导读、受访人论据拆解与双语对照文稿，支持免梯子沉浸式深度阅读。
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[12px] text-ink-3">
            <span className="inline-flex items-center gap-1">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> 全访谈精华脉络梳理
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> 关键技术与行业论断剖析
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> 官方音频与时间轴节点
            </span>
          </div>
        </div>

        <div className="shrink-0 pt-2 md:pt-0">
          <a
            href={info.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full md:w-auto items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4.5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all"
          >
            <span>阅读中文精读全文</span>
            <span className="text-[12px]">↗</span>
          </a>
        </div>
      </div>
    </section>
  );
}
