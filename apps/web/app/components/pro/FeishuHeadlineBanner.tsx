import type { IssueHeadlineMetadata } from "@aihot/contracts/pro";

interface FeishuHeadlineBannerProps {
  sponsor: IssueHeadlineMetadata;
  issueId: string;
}

export function FeishuHeadlineBanner({ sponsor, issueId }: FeishuHeadlineBannerProps) {
  const clickUrl = `/api/site/pro/headline-click/${encodeURIComponent(issueId)}`;

  return (
    <div className="relative overflow-hidden my-6 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-950/20 via-zinc-900 to-amber-950/10 p-5 shadow-sm transition-all hover:border-amber-500/50">
      {/* Background Accent Glow */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-amber-500/10 blur-2xl" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Brand & Tagline */}
        <div className="flex items-start gap-3.5">
          {sponsor.sponsorLogoUrl ? (
            <img
              src={sponsor.sponsorLogoUrl}
              alt={sponsor.sponsorName}
              className="h-11 w-11 shrink-0 rounded-xl border border-amber-500/20 bg-zinc-950/60 p-1.5 object-contain shadow-xs"
              loading="lazy"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 font-bold text-amber-400">
              {sponsor.sponsorName.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-300">
                <span>🌟</span>
                <span>飞书周报 Headline 独家联合呈现</span>
              </span>
              <span className="font-semibold text-zinc-100 text-[14px]">
                {sponsor.sponsorName}
              </span>
            </div>

            <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-300">
              {sponsor.tagline}
            </p>
          </div>
        </div>

        {/* Right: CTA Action */}
        <div className="shrink-0 pt-1 sm:pt-0">
          <a
            href={clickUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-[13px] font-bold text-zinc-950 shadow-sm transition-all hover:from-amber-400 hover:to-amber-500 hover:shadow-md active:scale-98"
          >
            <span>{sponsor.ctaText || "了解详情"}</span>
            <span className="text-[11px]">↗</span>
          </a>
        </div>
      </div>

      {/* Trust & Channel Footnote */}
      <div className="mt-3.5 border-t border-amber-500/15 pt-2.5 text-[11.5px] text-zinc-400 flex items-center justify-between flex-wrap gap-2">
        <span>
          每周一晨会直达 <strong>3,500+ 企业决策群与 CTO 桌面</strong>
        </span>
        <span className="text-zinc-500">
          感谢 {sponsor.sponsorName} 对前沿技术客观内参的独家支持
        </span>
      </div>
    </div>
  );
}
