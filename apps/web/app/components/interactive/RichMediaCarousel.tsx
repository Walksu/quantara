import { useState, useRef } from "react";

export interface CarouselMediaItem {
  id: string;
  type?: "video" | "image" | "article";
  title: string;
  caption?: string;
  coverUrl?: string;
  duration?: string; // e.g. "1:21"
  tag?: string; // e.g. "RESPONSIBILITY & SAFETY"
  date?: string; // e.g. "14 October 2026"
  linkUrl?: string;
  expandedDetails?: {
    subtitle?: string;
    description: string;
    parameters?: Array<{ label: string; value: string }>;
  };
}

export interface RichMediaCarouselProps {
  items: CarouselMediaItem[];
  title?: string;
  subtitle?: string;
  mode?: "media_cards" | "related_articles";
  className?: string;
}

export function RichMediaCarousel({
  items,
  title,
  subtitle,
  mode = "media_cards",
  className = "",
}: RichMediaCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  if (!items || items.length === 0) return null;

  const total = items.length;
  const progressPercent = Math.min(100, Math.max(10, ((currentIndex + 1) / total) * 100));

  const handleNext = () => {
    const nextIdx = Math.min(total - 1, currentIndex + 1);
    setCurrentIndex(nextIdx);
    scrollToCard(nextIdx);
  };

  const handlePrev = () => {
    const prevIdx = Math.max(0, currentIndex - 1);
    setCurrentIndex(prevIdx);
    scrollToCard(prevIdx);
  };

  const scrollToCard = (idx: number) => {
    if (!scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    const cards = container.querySelectorAll<HTMLElement>("[data-carousel-card]");
    if (cards[idx]) {
      const card = cards[idx]!;
      container.scrollTo({
        left: card.offsetLeft - container.offsetLeft,
        behavior: "smooth",
      });
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedItemId(expandedItemId === id ? null : id);
  };

  return (
    <section
      className={`my-12 overflow-hidden rounded-3xl border border-line-soft bg-surface/40 p-5 sm:p-7 md:p-8 backdrop-blur-sm shadow-sm ${className}`}
      aria-label="富媒体轮播画廊"
    >
      {/* Title Header */}
      {(title || subtitle) && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            {title && <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">{title}</h3>}
            {subtitle && <p className="mt-1 text-sm text-ink-3 leading-relaxed">{subtitle}</p>}
          </div>
          <div className="text-xs font-mono text-ink-4">
            {currentIndex + 1} / {total}
          </div>
        </div>
      )}

      {/* Cards Scroll Container with Peek Effect */}
      <div
        ref={scrollContainerRef}
        className="flex gap-5 overflow-x-auto pb-4 pt-1 scrollbar-none snap-x snap-mandatory"
        style={{ scrollSnapType: "x mandatory" }}
      >
        {items.map((item, idx) => {
          const isExpanded = expandedItemId === item.id;
          const isRelated = mode === "related_articles" || item.type === "article";

          return (
            <div
              key={item.id || idx}
              data-carousel-card
              className="w-[82vw] sm:w-[480px] lg:w-[540px] shrink-0 snap-start rounded-2xl border border-line-soft bg-surface p-4 sm:p-5 shadow-xs transition-all duration-300 hover:shadow-md flex flex-col justify-between"
            >
              <div>
                {/* Media Cover / Image Box */}
                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-tr from-slate-900 via-neutral-900 to-slate-800 border border-line-soft/50">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-surface-soft via-surface to-accent/10">
                      <svg className="w-12 h-12 text-ink-4/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}

                  {/* Play Button & Duration Badge if video */}
                  {(item.type === "video" || item.duration) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[2px] transition-opacity hover:bg-black/40">
                      <div className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-white backdrop-blur-md border border-white/20 shadow-lg">
                        <svg className="w-4 h-4 fill-white text-white" viewBox="0 0 24 24">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                        {item.duration && (
                          <span className="font-mono text-xs font-semibold tracking-wider">
                            {item.duration}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tag badge in top left */}
                  {item.tag && (
                    <div className="absolute top-3 left-3">
                      <span className="rounded-md bg-black/70 backdrop-blur-md px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-white border border-white/10">
                        {item.tag}
                      </span>
                    </div>
                  )}
                </div>

                {/* Content Info */}
                <div className="mt-4">
                  {item.date && (
                    <div className="text-[11px] font-mono text-ink-4 uppercase tracking-wider mb-1">
                      {item.date}
                    </div>
                  )}

                  <h4 className="text-base sm:text-lg font-bold text-ink leading-snug hover:text-accent transition-colors">
                    {item.linkUrl ? (
                      <a href={item.linkUrl} target="_blank" rel="noopener noreferrer">
                        {item.title}
                      </a>
                    ) : (
                      item.title
                    )}
                  </h4>

                  {item.caption && (
                    <p className="mt-2 text-xs sm:text-sm text-ink-3 leading-relaxed">
                      {item.caption}
                    </p>
                  )}
                </div>
              </div>

              {/* Bottom Expand Toggle (+) or Read Article Link */}
              <div className="mt-4 pt-3 border-t border-line-soft/60">
                {isRelated && item.linkUrl ? (
                  <a
                    href={item.linkUrl}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                  >
                    <span>深度阅读全文</span>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </a>
                ) : item.expandedDetails ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="group/btn flex items-center justify-between w-full text-xs font-medium text-ink-3 hover:text-ink transition-colors cursor-pointer"
                    >
                      <span>{isExpanded ? "收起技术解构" : "展开硬核技术参数与推演"}</span>
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-soft text-ink-2 group-hover/btn:bg-accent group-hover/btn:text-accent-contrast transition-colors font-mono font-bold text-sm">
                        {isExpanded ? "−" : "+"}
                      </span>
                    </button>

                    {/* Expandable Technical Deep-dive Area */}
                    {isExpanded && (
                      <div className="mt-3 rounded-xl bg-surface-soft/80 p-3.5 text-xs text-ink-2 space-y-2 border border-line-soft/60 animate-fadeIn">
                        {item.expandedDetails.subtitle && (
                          <div className="font-semibold text-ink font-mono text-[11px] uppercase text-accent">
                            {item.expandedDetails.subtitle}
                          </div>
                        )}
                        <p className="leading-relaxed text-ink-3">
                          {item.expandedDetails.description}
                        </p>
                        {item.expandedDetails.parameters && (
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line-soft/40 font-mono text-[11px]">
                            {item.expandedDetails.parameters.map((p, pIdx) => (
                              <div key={pIdx}>
                                <span className="text-ink-4">{p.label}: </span>
                                <span className="text-ink font-semibold">{p.value}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {/* Carousel Footer: Left/Right Chevron Buttons + Dynamic Fill Progress Bar (DeepMind Style) */}
      <div className="mt-4 flex items-center justify-between gap-4 pt-2">
        {/* Navigation Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line-soft bg-surface text-ink hover:bg-surface-soft disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-xs"
            aria-label="上一张"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex >= total - 1}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line-soft bg-surface text-ink hover:bg-surface-soft disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-xs"
            aria-label="下一张"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        {/* Dynamic Progress Line Bar */}
        <div className="flex-1 max-w-md mx-2">
          <div className="h-1.5 w-full rounded-full bg-line-soft/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="text-xs font-mono text-ink-4 shrink-0">
          滑动探索 ›
        </div>
      </div>
    </section>
  );
}
