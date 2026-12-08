import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import type { Route } from "./+types/reports";
import { SITE } from "@aihot/industry/site";
import type {
  DigitalProductCategory,
  DigitalProductListResponse,
  DigitalProductSummary,
} from "@aihot/contracts/digital-products";
import { formatUsd } from "@aihot/contracts/pricing";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { IconCheck, IconDoc } from "../components/icons";
import { localeFromPathname } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const category = url.searchParams.get("category") || "all";
  const q = url.searchParams.get("q") || "";

  let data: DigitalProductListResponse = { items: [], total: 0 };
  try {
    const params = new URLSearchParams();
    if (category && category !== "all") params.set("category", category);
    if (q) params.set("q", q);

    data = await apiGet<DigitalProductListResponse>(
      `/api/site/digital-products?${params.toString()}`,
      { signal: request.signal, request }
    );
  } catch {
    // Graceful fallback
  }

  return {
    products: data.items,
    total: data.total,
    currentCategory: category,
  };
}

export function meta({ location }: { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  return pageMeta({
    title: isEn
      ? `Annual Whitepapers & Digital Assets — ${SITE.name}`
      : `重磅年度白皮书与数字资产 — ${SITE.nameZh}`,
    description: isEn
      ? `Authoritative industry whitepapers, production-grade agent workflow packs, and unpolluted benchmark datasets. Zero PR noise, pure engineering rigour.`
      : `由主理人联合一线架构师深度实测，沉淀代码 Agent 选型、高并发 Infra 与生产级评测数据集的高价值数字资产。支持单品购买或 PRO 会员 0 元全量畅读。`,
    path: isEn ? "/en/reports" : "/reports",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

const CATEGORIES_ZH: Array<{ key: string; label: string }> = [
  { key: "all", label: "全部资产" },
  { key: "whitepaper", label: "年度重磅白皮书" },
  { key: "workflow_pack", label: "工程架构资产包" },
  { key: "eval_dataset", label: "评测基准数据集" },
];

const CATEGORIES_EN: Array<{ key: string; label: string }> = [
  { key: "all", label: "All Assets" },
  { key: "whitepaper", label: "Annual Whitepapers" },
  { key: "workflow_pack", label: "Architecture & Workflow Packs" },
  { key: "eval_dataset", label: "Benchmark Datasets" },
];

function getCategoryBadge(category: DigitalProductCategory, isEn: boolean) {
  switch (category) {
    case "whitepaper":
      return { label: isEn ? "Annual Whitepaper" : "年度白皮书", bg: "bg-blue-soft text-blue border-blue/20" };
    case "workflow_pack":
      return { label: isEn ? "Workflow Pack" : "工作流资产包", bg: "bg-purple-soft text-purple border-purple/20" };
    case "eval_dataset":
      return { label: isEn ? "Benchmark Dataset" : "评测基准数据集", bg: "bg-emerald-soft text-emerald border-emerald/20" };
    default:
      return { label: isEn ? "Digital Asset" : "数字资产", bg: "bg-surface-2 text-ink-3 border-line" };
  }
}

export default function ReportsPage() {
  const { products, total, currentCategory } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const locale = useLocale();
  const isEn = locale === "en";
  const categories = isEn ? CATEGORIES_EN : CATEGORIES_ZH;

  const handleCategoryChange = (catKey: string) => {
    const next = new URLSearchParams(searchParams);
    if (catKey === "all") {
      next.delete("category");
    } else {
      next.set("category", catKey);
    }
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Hero Header */}
      <div className="text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-gold-deep/30 bg-amber-soft/40 px-3.5 py-1 text-[12px] font-semibold text-gold-deep">
          <span>{isEn ? "QUANTARA AUTHORITATIVE RESEARCH & ASSETS" : "QUANTARA 权威研究与生产级数字资产"}</span>
        </div>
        <h1 className="mt-4 font-serif text-[30px] font-bold tracking-tight text-ink sm:text-[38px] lg:text-[44px]">
          {isEn ? "Annual Whitepapers & Digital Assets" : "重磅年度白皮书与数字资产"}
        </h1>
        <p className="mx-auto mt-3.5 max-w-3xl text-[15px] leading-relaxed text-ink-3 sm:text-[16px]">
          {isEn
            ? "Months of deep empirical benchmarks, production-grade multi-agent workflow codebases, and unpolluted evaluation datasets. For architects and engineering decision-makers: zero PR noise, pure engineering rigour."
            : "历时数月全真工业级深度实测、生产级多 Agent 工作流工程包源码与真实未污染评测基准数据集。面向架构师与技术决策者，拒绝公关宣传，专注硬核选型避坑与确定性交付。"}
        </p>
      </div>

      {/* PRO Membership Value Anchor Banner (Executive All-Access Pass) */}
      <div className="relative mt-8 overflow-hidden rounded-2xl border border-gold-deep/30 bg-surface p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-deep uppercase">
                PRO ALL-ACCESS PASS
              </span>
              <h2 className="font-serif text-[17px] font-bold text-ink sm:text-[19px]">
                {isEn
                  ? "Included in PRO: Full access to all whitepapers & packs for $0"
                  : "PRO 会员尊享：历年全部白皮书与资产包 0 元全量畅读"}
              </h2>
            </div>
            <p className="text-[13.5px] leading-relaxed text-ink-3">
              {isEn
                ? "Purchasing 2 whitepapers ($58+) covers an entire year of PRO membership ($39/yr). Enjoy all research assets, 52 weekly intelligence briefs, and a complimentary DaaS API Key."
                : "单买 2 份白皮书 (¥398+) 即可抵扣一年 PRO 会员费用 (¥229/年)。开通后不仅可免费畅读本专区所有报告与下载源码包，更包含全年 52 期 PRO 深度内参及赠送 DaaS API Key。"}
            </p>
          </div>
          <div className="shrink-0">
            <Link
              to={isEn ? "/en/pro" : "/pro"}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-[13.5px] font-semibold text-accent-contrast shadow-xs transition-opacity hover:opacity-90"
            >
              <span>{isEn ? "Upgrade to PRO & Save $180+ →" : "升级 PRO 年卡立省 ¥1,200+ →"}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Category Tabs (Segmented Controller) */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-line-soft bg-surface-2/70 p-1.5 max-w-2xl mx-auto shadow-2xs">
        {categories.map((cat) => {
          const active = currentCategory === cat.key;
          return (
            <button
              key={cat.key}
              onClick={() => handleCategoryChange(cat.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-medium transition-all ${
                active
                  ? "bg-surface text-ink font-semibold shadow-xs border border-line-soft"
                  : "text-ink-3 hover:text-ink hover:bg-surface/50"
              }`}
            >
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Products Grid */}
      {products.length === 0 ? (
        <div className="my-16 rounded-2xl border border-dashed border-line p-12 text-center bg-surface">
          <IconDoc className="mx-auto size-12 text-ink-4" />
          <h3 className="mt-4 text-[16px] font-semibold text-ink">
            {isEn ? "No Matching Digital Assets Found" : "暂未找到匹配的数字资产"}
          </h3>
          <p className="mt-1 text-[13px] text-ink-3">
            {isEn ? "Try selecting a different category or check back later." : "请尝试切换分类或稍后再来看看"}
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((item) => {
            const badge = getCategoryBadge(item.category, isEn);
            return (
              <div
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-xs transition-all duration-300 hover:border-line-strong hover:shadow-md"
              >
                {/* Cover Image Container */}
                <div className="relative aspect-16/10 w-full overflow-hidden bg-surface-2 border-b border-line-soft">
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-104"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

                  {/* Top Floating Badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${badge.bg}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {item.isProFree && (
                    <div className="absolute top-3 right-3">
                      <span className="rounded-full border border-gold-deep/40 bg-gold-deep/95 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-md shadow-xs">
                        {isEn ? "Free with PRO" : "PRO 会员 0 元"}
                      </span>
                    </div>
                  )}

                  {/* Bottom Stats on Cover */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11.5px] font-medium text-white/90">
                    <span>{isEn ? `Est. ${item.readingMinutes} min read` : `预估通读 ${item.readingMinutes} 分钟`}</span>
                    {item.fileSizeBytes > 0 && (
                      <span className="font-mono">{(item.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB ({item.fileFormat.toUpperCase()})</span>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <Link to={isEn ? `/en/reports/${item.slug}` : `/reports/${item.slug}`} className="group-hover:text-accent transition-colors">
                    <h3 className="font-serif text-[18px] font-bold leading-snug text-ink line-clamp-2">
                      {item.title}
                    </h3>
                  </Link>

                  {item.subtitle && (
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3 line-clamp-1">
                      {item.subtitle}
                    </p>
                  )}

                  <p className="mt-3 text-[13px] leading-relaxed text-ink-3 line-clamp-2">
                    {item.abstract}
                  </p>

                  {/* Key Highlights Tags */}
                  {item.highlights && item.highlights.length > 0 && (
                    <div className="mt-4 space-y-1.5 border-t border-line-soft pt-3">
                      {item.highlights.slice(0, 3).map((hl, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 text-[12px] text-ink-2">
                          <IconCheck size={14} className="shrink-0 text-gold-deep" />
                          <span className="truncate">{hl}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Footer / Pricing & CTA */}
                  <div className="mt-auto border-t border-line-soft pt-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-serif text-[20px] font-bold text-gold-deep">
                          {isEn ? formatUsd(item.priceUsd) : `¥${item.priceCny}`}
                        </span>
                        <span className="text-[12px] text-ink-4">
                          {isEn ? `(¥${item.priceCny})` : `/ PayPal ${formatUsd(item.priceUsd)}`}
                        </span>
                        {item.originalPriceCny > item.priceCny && (
                          <span className="text-[12px] text-ink-4 line-through">
                            ¥{item.originalPriceCny}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-4">
                        {isEn ? `${item.salesCount} purchases` : `累计获得 ${item.salesCount} 人次`}
                      </p>
                    </div>

                    <Link
                      to={isEn ? `/en/reports/${item.slug}` : `/reports/${item.slug}`}
                      className="rounded-xl bg-accent px-4 py-2 text-[12.5px] font-semibold text-accent-contrast shadow-xs transition-opacity hover:opacity-90"
                    >
                      {isEn ? "Read & Download →" : "阅读与下载 →"}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Trust & Guarantee Grid */}
      <div className="mt-16 rounded-2xl border border-line bg-surface-2 p-6 sm:p-8">
        <h4 className="font-serif text-center text-[18px] font-bold text-ink">
          {isEn ? "Authoritative Benchmarks & Delivery Guarantees" : "量子基态权威实测与交付保障"}
        </h4>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-center">
            <h5 className="text-[14px] font-semibold text-ink">
              {isEn ? "Empirical Verification" : "主理人一线深测"}
            </h5>
            <p className="mt-1 text-[12px] text-ink-3">
              {isEn ? "Zero PR fluff. Rigorous benchmarks across tens of thousands of real API invocations." : "绝非公关通稿，上万次工程调用与真实跑分实测"}
            </p>
          </div>
          <div className="text-center">
            <h5 className="text-[14px] font-semibold text-ink">
              {isEn ? "Reproducible Sandbox" : "代码沙箱可复现"}
            </h5>
            <p className="mt-1 text-[12px] text-ink-3">
              {isEn ? "Complete Dockerfile setups, DSL configs, and end-to-end integration test suites." : "配套提供 Dockerfile、DSL 配置与全流程测试用例"}
            </p>
          </div>
          <div className="text-center">
            <h5 className="text-[14px] font-semibold text-ink">
              {isEn ? "Forensic Steganographic Watermark" : "专属动态盲水印"}
            </h5>
            <p className="mt-1 text-[12px] text-ink-3">
              {isEn ? "De-identified member identifiers embedded in all legitimate copies to deter unauthorized leaks." : "合法副本自动嵌入拥有者脱敏身份标识，威慑盗印"}
            </p>
          </div>
          <div className="text-center">
            <h5 className="text-[14px] font-semibold text-ink">
              {isEn ? "Lifetime Updates & Errata" : "终身勘误与更新"}
            </h5>
            <p className="mt-1 text-[12px] text-ink-3">
              {isEn ? "Purchased assets automatically sync errata corrections and subsequent architectural revisions." : "已购资产自动同步主理人后续勘误修订与版本迭代"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}