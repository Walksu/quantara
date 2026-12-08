import { useMember } from "../../lib/member";
import { Link } from "react-router";

export function PaywallCard({ articleTitle }: { articleTitle?: string }) {
  const { openModal } = useMember();

  return (
    <div className="relative my-8 overflow-hidden rounded-3xl border border-gold-deep/30 bg-gradient-to-b from-cream/90 to-surface/95 p-6 backdrop-blur-md shadow-xl sm:p-8 text-ink">
      {/* Decorative background glow */}
      <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-gold-deep/10 blur-3xl" />

      <div className="relative z-10">
        {/* Badge */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 border border-line-soft px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-ink-2">
            <span>PRO 独家智库专栏</span>
          </span>
          <span className="text-[12px] font-medium text-ink-3">深度长篇拆解</span>
        </div>

        {/* Headline */}
        <h3 className="mt-3 font-serif text-[22px] font-bold leading-snug sm:text-[26px] text-ink">
          本文核心架构拆解与商业决策推演已锁定
        </h3>

        <p className="mt-2 text-[14px] leading-relaxed text-ink-3 sm:text-[14.5px]">
          {articleTitle ? `《${articleTitle}》` : "本篇"}已被收录进量子基态 PRO 独家内参专栏。我们卖的不是“泛资讯汇总”，而是为产研精英和技术决策者提供具备确定性的认知增量。
        </p>

        {/* Value Proposition List */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line-soft/80 bg-surface/70 p-3.5 shadow-2xs">
            <div className="font-mono text-[10.5px] text-ink-4 uppercase tracking-wider">01 · 深度核验</div>
            <div className="mt-1 font-semibold text-[13.5px] text-ink">真实客观拆解</div>
            <p className="mt-1 text-[12px] text-ink-3 leading-normal">
              拒绝商业通稿，深入源码细节与真实算力成本指标。
            </p>
          </div>

          <div className="rounded-xl border border-line-soft/80 bg-surface/70 p-3.5 shadow-2xs">
            <div className="font-mono text-[10.5px] text-ink-4 uppercase tracking-wider">02 · 直达晨会</div>
            <div className="mt-1 font-semibold text-[13.5px] text-ink">飞书晨会群直推</div>
            <p className="mt-1 text-[12px] text-ink-3 leading-normal">
              每周一顶级行业变量主动交付，为团队节省 90% 筛选时间。
            </p>
          </div>

          <div className="rounded-xl border border-line-soft/80 bg-surface/70 p-3.5 shadow-2xs">
            <div className="font-mono text-[10.5px] text-ink-4 uppercase tracking-wider">03 · 多端赋能</div>
            <div className="mt-1 font-semibold text-[13.5px] text-ink">50家信源关注与商业 API</div>
            <p className="mt-1 text-[12px] text-ink-3 leading-normal">
              尊享 50 家核心信源关注与定制分流；包含 5,000次/天商业 API，团队版更享无限信源与 9 大 MCP Tools。
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/pro?tab=membership#pricing"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-6 py-2.5 text-[14px] font-semibold text-bg shadow-sm transition-all hover:opacity-90 active:scale-98"
          >
            <span>立即在线开通 (¥229/年) →</span>
          </Link>

          <button
            type="button"
            onClick={() => openModal("key")}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-5 py-2.5 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface-2 cursor-pointer"
          >
            <span>我有授权码</span>
          </button>
        </div>

        <p className="mt-3.5 text-[12px] text-ink-4">
          支持微信支付、支付宝、Link 一键钱包及海外 PayPal 结算；若持有 16 位激活码可点击「我有授权码」秒级兑换解锁。
        </p>
      </div>
    </div>
  );
}
