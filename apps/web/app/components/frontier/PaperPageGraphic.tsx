import type { FrontierPaper } from "../../features/frontier/types";

export function PaperPageGraphic({
  paper,
  size = "card",
  isEn = false,
}: {
  paper: FrontierPaper;
  size?: "hero" | "card" | "mini" | "full";
  isEn?: boolean;
}) {
  const imgUrl = paper.firstPageImageUrl;

  if (size === "full") {
    return (
      <div className="relative border border-line bg-surface p-4 sm:p-8 shadow-[0_1px_3px_rgba(10,10,10,0.04)]">
        <span className="absolute -top-3 left-6 z-10 bg-accent px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
          {isEn ? "FIRST PAGE" : "论文首页实拍"}
        </span>
        {imgUrl ? (
          <div className="mx-auto max-w-[760px] overflow-hidden border border-line-soft bg-white">
            <img
              src={imgUrl}
              alt={`${paper.titleEn} first page`}
              className="block h-auto w-full object-contain"
              loading="eager"
            />
          </div>
        ) : (
          <div className="mx-auto max-w-[680px] text-[#111111]">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#777777]">
              <span>arXiv:{paper.arxivId} · {paper.publishedEn}</span>
              <span>Preprint</span>
            </div>
            <h3 className="mt-6 text-center font-serif text-[20px] sm:text-[24px] font-semibold leading-snug">
              {paper.titleEn}
            </h3>
            <div className="mt-4 text-center font-serif text-[12.5px] leading-relaxed text-[#333333]">
              <div className="font-medium">{paper.authors}</div>
              {paper.affiliations && <div className="text-[11px] text-[#666666]">{paper.affiliations}</div>}
            </div>
            <div className="mt-6 border-t border-b border-[#E5E2DC] py-4">
              <div className="text-center font-serif text-[11.5px] font-semibold uppercase tracking-wider">
                Abstract
              </div>
              <p className="mt-2 font-serif text-[11.5px] leading-[1.65] text-[#333333]">
                {paper.abstractEn}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (size === "hero") {
    return (
      <div className="relative border border-line bg-surface p-3 shadow-[0_1px_3px_rgba(10,10,10,0.03)]">
        <span className="absolute -top-2.5 left-4 z-10 bg-accent px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-white">
          {isEn ? "PAPER OF THE DAY" : "今日头条论文"}
        </span>
        {imgUrl ? (
          <div className="h-[320px] sm:h-[348px] w-full overflow-hidden border border-line-soft bg-white">
            <img
              src={imgUrl}
              alt={`${paper.titleEn} preview`}
              className="h-full w-full object-cover object-top"
              loading="eager"
            />
          </div>
        ) : (
          <div className="min-h-[300px] p-3">
            <div className="text-right font-mono text-[9px] text-ink-4">Preprint · arXiv:{paper.arxivId}</div>
            <div className="mt-4 text-center font-serif text-[14.5px] font-semibold leading-snug text-ink">
              {paper.titleEn}
            </div>
            <div className="mt-2.5 text-center font-serif text-[10.5px] text-ink-3">{paper.authors}</div>
            {paper.affiliations && (
              <div className="mt-1 text-center font-serif text-[9.5px] text-ink-4">{paper.affiliations}</div>
            )}
            <div className="mt-4 border-t border-line-soft pt-3 text-center font-serif text-[10px] font-semibold uppercase tracking-wider text-ink-2">
              Abstract
            </div>
            <p className="mt-1.5 line-clamp-6 font-serif text-[10px] leading-[1.6] text-ink-3">
              {paper.abstractEn}
            </p>
          </div>
        )}
      </div>
    );
  }

  if (size === "mini") {
    return (
      <div className="h-[86px] w-full overflow-hidden border border-line bg-surface">
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={paper.titleEn}
            className="h-full w-full object-cover object-top"
            loading="lazy"
          />
        ) : (
          <div className="p-2.5">
            <div className="text-center font-serif text-[9px] font-semibold leading-tight text-ink line-clamp-2">
              {paper.titleEn}
            </div>
            <div className="mt-1 text-center font-mono text-[7.5px] text-ink-4 truncate">{paper.authors}</div>
          </div>
        )}
      </div>
    );
  }

  // Card thumbnail (top-cropped first page preview)
  return (
    <div className="h-[164px] w-full overflow-hidden border border-line bg-surface transition-colors group-hover:border-ink-4">
      {imgUrl ? (
        <img
          src={imgUrl}
          alt={paper.titleEn}
          className="h-full w-full object-cover object-top"
          loading="lazy"
        />
      ) : (
        <div className="p-3">
          <div className="flex items-center justify-between font-mono text-[7.5px] text-ink-4">
            <span>arXiv:{paper.arxivId}</span>
            <span>Preprint</span>
          </div>
          <div className="mt-1.5 text-center font-serif text-[10.5px] font-semibold leading-tight text-ink line-clamp-2">
            {paper.titleEn}
          </div>
          <div className="mt-1 text-center font-serif text-[8px] text-ink-3 truncate">{paper.authors}</div>
          <div className="mt-2 border-t border-line-soft pt-1.5 font-serif text-[8px] leading-[1.4] text-ink-3 line-clamp-3">
            {paper.abstractEn}
          </div>
        </div>
      )}
    </div>
  );
}
