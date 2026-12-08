import { useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import type { Route } from "./+types/report-item";
import { SITE } from "@aihot/industry/site";
import type {
  DigitalProductDetail,
  TocItem,
} from "@aihot/contracts/digital-products";
import type { MemberProfile } from "@aihot/contracts/pro";
import { apiGet, loadOr404 } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { pageMeta } from "../lib/seo";
import { IconCheck, IconDoc } from "../components/icons";
import { CnPayCheckout } from "../features/payments/CnPayCheckout";
import { PayPalCheckout } from "../features/payments/PayPalCheckout";
import { StripeLinkCheckout } from "../features/payments/StripeLinkCheckout";
import { CheckoutLegalNotice } from "../features/payments/CheckoutLegalNotice";
import { PRO_PERSONAL_PRICE_USD, formatUsd } from "@aihot/contracts/pricing";
import { localeFromPathname } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";
import { useMember } from "../lib/member";

export async function loader({ params, request }: Route.LoaderArgs) {
  const cookie = request.headers.get("cookie") || "";
  const product = await loadOr404<DigitalProductDetail>(
    `/api/site/digital-products/${encodeURIComponent(params.slug)}`,
    {
      signal: request.signal,
      responseHeaders: new Headers(),
      request,
    }
  );

  let member: MemberProfile | null = null;
  try {
    const authRes = await apiGet<{ member: MemberProfile | null }>("/api/site/auth/me", {
      signal: request.signal,
      headers: { cookie },
    });
    member = authRes.member;
  } catch {
    // Non-blocking
  }

  return { product, member };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  const product = loaderData?.product;
  return pageMeta({
    title: isEn
      ? product ? `${product.title} — Research Whitepaper — ${SITE.name}` : "Digital Assets & Whitepapers"
      : product ? `${product.title} — 白皮书研报 — ${SITE.nameZh}` : "数字资产与白皮书",
    description: product?.abstract || product?.title || (isEn ? `${SITE.name} Authoritative Whitepapers` : `${SITE.nameZh}权威白皮书`),
    path: isEn
      ? product ? `/en/reports/${product.slug}` : "/en/reports"
      : product ? `/reports/${product.slug}` : "/reports",
  });
}

export function headers() {
  return { "Cache-Control": "private, no-cache, no-store, must-revalidate" };
}

export default function ReportItemPage() {
  const { product, member: initialMember } = useLoaderData<typeof loader>();
  const { member: clientMember, isPro: clientIsPro, isTeam: clientIsTeam } = useMember();
  const member = clientMember || initialMember;
  const isTeam = Boolean(clientIsTeam || member?.tier === "pro_team");
  const isPro = Boolean(clientIsPro || member?.isPro || isTeam);
  const navigate = useNavigate();
  const locale = useLocale();
  const isEn = locale === "en";

  const [hasAccess, setHasAccess] = useState(product.hasAccess);
  const [activeTab, setActiveTab] = useState<"reading" | "toc">("reading");
  const [keyCode, setKeyCode] = useState("");
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [proUnlockLoading, setProUnlockLoading] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [watermark, setWatermark] = useState(product.watermarkText);

  // One-click PRO 0-yuan unlock
  const handleUnlockWithPro = async () => {
    if (!member) {
      alert(isEn ? "Please log in first" : "请先登录或初始化读者身份");
      return;
    }
    if (!member.isPro) {
      navigate(isEn ? "/en/pro" : "/pro");
      return;
    }

    setProUnlockLoading(true);
    try {
      const res = await fetch(`/api/site/digital-products/${product.id}/unlock-pro`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || data.message || (isEn ? "Failed to unlock" : "领取失败"));
      }
      setHasAccess(true);
      if (data.entitlement?.watermarkText) {
        setWatermark(data.entitlement.watermarkText);
      }
      window.location.reload();
    } catch (err: any) {
      alert((isEn ? "Unlock failed: " : "解锁失败: ") + String(err.message || err));
    } finally {
      setProUnlockLoading(false);
    }
  };

  // License Key Redeem
  const handleRedeemKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyCode.trim()) return;
    setRedeemLoading(true);
    setRedeemError(null);

    try {
      const res = await fetch(`/api/site/digital-products/${product.id}/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyCode: keyCode.trim().toUpperCase() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || data.message || (isEn ? "Redemption failed" : "兑换失败"));
      }
      setHasAccess(true);
      if (data.entitlement?.watermarkText) {
        setWatermark(data.entitlement.watermarkText);
      }
      window.location.reload();
    } catch (err: any) {
      setRedeemError(err.message || (isEn ? "Failed to redeem code, please check if entered correctly" : "激活兑换失败，请检查兑换码是否输入正确"));
    } finally {
      setRedeemLoading(false);
    }
  };

  // Secure Download with Watermark
  const handleDownload = async () => {
    setDownloadLoading(true);
    try {
      const res = await fetch(`/api/site/digital-products/${product.id}/download`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || data.message || (isEn ? "Failed to authorize download" : "获取下载授权失败"));
      }
      if (data.downloadUrl) {
        window.open(data.downloadUrl, "_blank");
      } else {
        alert(isEn ? "File not yet configured. Please contact support." : "文件暂未配置，请联系主理人获取专属副本");
      }
    } catch (err: any) {
      alert((isEn ? "Download failed: " : "下载失败: ") + String(err.message || err));
    } finally {
      setDownloadLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-[12.5px] text-ink-4">
        <Link to={isEn ? "/en/reports" : "/reports"} className="font-medium text-ink-3 hover:text-ink">
          {isEn ? "Whitepapers & Reports" : "白皮书研报"}
        </Link>
        <span>/</span>
        <span className="truncate max-w-xs text-ink-2">{product.title}</span>
      </nav>

      {/* Header Showcase Section */}
      <div className="rounded-3xl border border-line-soft bg-surface-1 p-6 sm:p-8 lg:p-10 shadow-sm">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Column: 3D Cover Mockup */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative group w-full max-w-[280px]">
              {/* 3D Depth Shadow */}
              <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-gold-deep/20 via-amber-500/10 to-purple-500/20 blur-xl opacity-75 group-hover:opacity-100 transition duration-500" />
              <div className="relative overflow-hidden rounded-2xl border border-line shadow-2xl bg-black aspect-3/4">
                <img
                  src={product.coverUrl}
                  alt={product.title}
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute top-3 left-3">
                  <span className="rounded-full bg-black/60 border border-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-md">
                    {product.fileFormat.toUpperCase()} {isEn ? "Authoritative Report" : "权威报告"}
                  </span>
                </div>
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                    Quantara Industry Report
                  </p>
                  <p className="mt-1 font-serif text-[15px] font-bold leading-snug line-clamp-2">
                    {product.title}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Title, Metadata, Abstract */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gold-deep/15 border border-gold-deep/30 px-3 py-0.5 text-[12px] font-semibold text-gold-deep">
                {product.category === "whitepaper"
                  ? isEn ? "Annual Whitepaper" : "年度重磅白皮书"
                  : product.category === "workflow_pack"
                  ? isEn ? "Architecture & Workflow Pack" : "工程架构资产包"
                  : isEn ? "Benchmark Dataset" : "评测基准数据集"}
              </span>
              {product.isProFree && (
                <span className="rounded-full bg-amber-soft px-3 py-0.5 text-[12px] font-bold text-gold-deep">
                  {isEn ? "Free with PRO" : "PRO 会员免费"}
                </span>
              )}
              {product.publishedAt && (
                <span className="text-[12px] text-ink-4">
                  {isEn ? "Published " : "发布于 "}{beijingDate(product.publishedAt)}
                </span>
              )}
            </div>

            <h1 className="mt-3.5 font-serif text-[26px] font-bold leading-[1.3] text-ink sm:text-[32px] xl:text-[36px]">
              {product.title}
            </h1>

            {product.subtitle && (
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-3">
                {product.subtitle}
              </p>
            )}

            {/* Executive Abstract Box */}
            <div className="mt-5 rounded-2xl border border-line-soft bg-surface-2 p-4.5 text-[13.5px] leading-relaxed text-ink-2">
              <strong className="block text-[12px] font-semibold tracking-wider text-gold-deep uppercase mb-1">
                {isEn ? "Executive Abstract & Key Theses" : "执行摘要与核心论点"}
              </strong>
              {product.abstract}
            </div>

            {/* Meta Row: Reading time / Size / Sales */}
            <div className="mt-5 flex flex-wrap items-center gap-4 text-[12.5px] text-ink-3 border-t border-line-soft pt-4">
              <span>{isEn ? `Est. read time: ~${product.readingMinutes} min` : `通读时长：约 ${product.readingMinutes} 分钟`}</span>
              <span>·</span>
              <span>
                {isEn ? "File size: " : "文件大小："}{(product.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB ({product.fileFormat.toUpperCase()})
              </span>
              <span>·</span>
              <span className="text-gold-deep font-semibold">
                {isEn ? `${product.salesCount} purchases` : `累计已获 ${product.salesCount} 人次`}
              </span>
            </div>

            {/* Quick Unlocked Status or Pricing Bar */}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {hasAccess ? (
                <div className="flex flex-wrap items-center gap-3">
                  <div className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13.5px] font-semibold ${
                    isTeam
                      ? "bg-sky-500/15 border-sky-500/30 text-sky-600 dark:text-sky-400"
                      : "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  }`}>
                    <span>
                      {isTeam
                        ? (isEn ? "💎 Team Edition Unlocked" : "💎 企业团队版全量免除授权")
                        : (isEn ? "Full Access Granted" : "已获得全量授权")}
                    </span>
                  </div>
                  <button
                    onClick={handleDownload}
                    disabled={downloadLoading}
                    className="inline-flex items-center gap-2 rounded-xl bg-gold-deep px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition hover:bg-gold-deep/90 disabled:opacity-60"
                  >
                    <span>{downloadLoading ? (isEn ? "Preparing secure stream..." : "准备安全流中...") : (isEn ? "Download Offline PDF Report" : "下载高清离线 PDF 报告")}</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-baseline gap-3">
                  <span className="font-serif text-[28px] font-bold text-gold-deep">
                    {isEn ? formatUsd(product.priceUsd) : `¥${product.priceCny}`}
                  </span>
                  {product.originalPriceCny > product.priceCny && (
                    <span className="text-[15px] text-ink-4 line-through">
                      ¥{product.originalPriceCny}
                    </span>
                  )}
                  <span className="text-[12px] text-ink-3">
                    {isEn ? "(or get free with PRO Annual Membership)" : "（或升级 PRO 年卡免费获得全部研报）"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Highlights Grid */}
      {product.highlights && product.highlights.length > 0 && (
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {product.highlights.map((hl, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2.5 rounded-2xl border border-line-soft bg-surface-1 p-3.5 shadow-xs"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gold-deep/15 text-gold-deep">
                <IconCheck className="size-4" />
              </div>
              <span className="text-[13px] font-medium text-ink leading-tight">{hl}</span>
            </div>
          ))}
        </div>
      )}

      {/* TOC & Reading Tabs */}
      <div className="mt-10 border-b border-line flex items-center gap-6">
        <button
          onClick={() => setActiveTab("reading")}
          className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 ${
            activeTab === "reading"
              ? "border-ink text-ink"
              : "border-transparent text-ink-4 hover:text-ink"
          }`}
        >
          {hasAccess
            ? isEn ? "Full Report Body" : "完整报告正文"
            : isEn ? "Executive Abstract & Preview" : "执行摘要与第一章试读"}
        </button>
        <button
          onClick={() => setActiveTab("toc")}
          className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 ${
            activeTab === "toc"
              ? "border-ink text-ink"
              : "border-transparent text-ink-4 hover:text-ink"
          }`}
        >
          {isEn
            ? `Table of Contents (${product.tableOfContents?.length || 0} Chapters)`
            : `结构化章节目录 (${product.tableOfContents?.length || 0} 章)`}
        </button>
      </div>

      {/* Tab 1: TOC View */}
      {activeTab === "toc" && (
        <div className="mt-6 rounded-2xl border border-line bg-surface-1 p-6">
          <h3 className="font-serif text-[17px] font-bold text-ink mb-4">
            {isEn ? "Full Table of Contents Index" : "报告完整目录索引"}
          </h3>
          <div className="space-y-4">
            {product.tableOfContents?.map((chapter) => (
              <div
                key={chapter.id}
                className="rounded-xl border border-line-soft bg-surface-2 p-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-[14.5px] font-semibold text-ink">
                    {chapter.title}
                  </h4>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      chapter.isFreePreview
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-surface-3 text-ink-4"
                    }`}
                  >
                    {chapter.isFreePreview ? (isEn ? "Free Preview" : "公开试读") : (isEn ? "PRO / Paid" : "付费解锁")}
                  </span>
                </div>

                {chapter.children && chapter.children.length > 0 && (
                  <div className="mt-3 pl-4 border-l border-line-soft space-y-2">
                    {chapter.children.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between text-[13px] text-ink-3"
                      >
                        <span>{sub.title}</span>
                        {sub.pageNumber && (
                          <span className="text-[11px] text-ink-4">
                            {isEn ? `p. ${sub.pageNumber}` : `第 ${sub.pageNumber} 页`}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Reading View */}
      {activeTab === "reading" && (
        <div className="mt-6">
          {hasAccess ? (
            /* Unlocked Full Reading Mode */
            <div className="rounded-2xl border border-line bg-surface-1 p-6 sm:p-10 shadow-xs">
              {/* Floating Access Header */}
              <div className={`mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border p-4 text-[13px] ${
                isTeam
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              }`}>
                <div className="flex items-center gap-2 font-medium">
                  <span>
                    {isTeam
                      ? (isEn ? "💎 Team Edition Unlocked · " : "💎 企业团队版专属解锁 · ")
                      : (isEn ? "Full report unlocked · " : "完整白皮书正文已解锁 · ")}
                    {watermark || (isEn ? "Quantara VIP Authorized Copy" : "Quantara VIP 授权副本")}
                  </span>
                </div>
                <button
                  onClick={handleDownload}
                  disabled={downloadLoading}
                  className="rounded-lg bg-ink px-4 py-2 text-[12.5px] font-semibold text-bg shadow-xs transition hover:opacity-90 disabled:opacity-60 text-center"
                >
                  {downloadLoading ? (isEn ? "Generating signed link..." : "生成签名中...") : (isEn ? "Download Offline PDF Report" : "下载离线 PDF 报告")}
                </button>
              </div>

              {/* Render Full Content */}
              {product.fullHtml ? (
                <div
                  className="prose prose-compact leading-relaxed lg:prose-base max-w-none"
                  dangerouslySetInnerHTML={{ __html: product.fullHtml }}
                />
              ) : (
                <div className="prose prose-compact whitespace-pre-wrap leading-relaxed lg:prose-base max-w-none">
                  {product.fullMarkdown || product.sampleMarkdown}
                </div>
              )}
            </div>
          ) : (
            /* Locked Preview Mode with Dual Conversion Card */
            <div className="relative">
              {/* Sample Content */}
              <div className="relative rounded-2xl border border-line bg-surface-1 p-6 sm:p-10 shadow-xs overflow-hidden">
                {product.sampleHtml ? (
                  <div
                    className="prose prose-compact leading-relaxed lg:prose-base max-w-none"
                    dangerouslySetInnerHTML={{ __html: product.sampleHtml }}
                  />
                ) : (
                  <div className="prose prose-compact whitespace-pre-wrap leading-relaxed lg:prose-base max-w-none">
                    {product.sampleMarkdown}
                  </div>
                )}

                {/* Fadeout Gradient Mask */}
                <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-surface-1 via-surface-1/90 to-transparent pointer-events-none" />
              </div>

              {/* Dual Conversion Paywall Card */}
              <div className="mt-8 rounded-3xl border-2 border-gold-deep/50 bg-gradient-to-b from-surface-1 to-surface-2 p-6 sm:p-8 lg:p-10 shadow-xl">
                <div className="text-center">
                  <span className="inline-flex items-center gap-1 rounded-full bg-gold-deep/15 border border-gold-deep/30 px-3 py-1 text-[12px] font-bold text-gold-deep">
                    {isEn ? "Preview Ended · Unlock full content and offline PDF package" : "试读已结束 · 解锁完整内容与离线 PDF 资产包"}
                  </span>
                  <h3 className="mt-3 font-serif text-[22px] font-bold text-ink sm:text-[26px]">
                    {isEn ? "Choose Your Preferred Access Option" : "选择适合您的解锁方式"}
                  </h3>
                  <p className="mt-2 text-[14px] text-ink-3">
                    {isEn
                      ? "Access via PRO annual membership, direct purchase, or partner redemption code"
                      : "支持开通 PRO 年费会员免费直通、单品买断永久阅读或输入合作机构激活码"}
                  </p>
                </div>

                <div className="mt-8 grid gap-6 md:grid-cols-2">
                  {/* Option 1: PRO Membership 0-Yuan (Recommended) */}
                  <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-gold-deep bg-gradient-to-b from-amber-500/10 via-surface-1 to-surface-1 p-6 shadow-md">
                    <div className="absolute top-0 right-0 rounded-bl-xl bg-gold-deep px-3 py-1 text-[11px] font-bold text-white uppercase tracking-wider">
                      {isEn ? "Best Value" : "超值强烈推荐"}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="flex size-7 items-center justify-center rounded-full bg-gold-deep text-[13px] text-white font-bold">
                          PRO
                        </span>
                        <h4 className="font-serif text-[18px] font-bold text-ink">
                          {isEn ? "PRO Annual Membership" : "开通 PRO 年卡会员"}
                        </h4>
                      </div>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="font-serif text-[28px] font-bold text-gold-deep">
                          {isEn ? "$39" : "¥229"}
                        </span>
                        <span className="text-[13px] text-ink-3">{isEn ? "/ yr" : "/ 年"}</span>
                      </div>
                      <p className="mt-1 text-[12px] text-ink-4">
                        {isEn ? "¥229/yr via WeChat/Alipay" : `海外 PayPal ${formatUsd(PRO_PERSONAL_PRICE_USD)} / 年`}
                      </p>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">
                        {isEn
                          ? "Purchasing 2 whitepapers covers an entire year of PRO. Save $180+ and unlock all research assets."
                          : "买 2 份报告 (¥398+) 不如开通一年 PRO (¥229)。立省 ¥1,200+，一站式获得全站技术前沿与资产。"}
                      </p>
                      <ul className="mt-4 space-y-2 border-t border-line-soft pt-4 text-[12.5px] text-ink-2">
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-gold-deep" />
                          <span>{isEn ? <><b>Free full access to all whitepapers</b> & download source code</> : <><b>免费畅读全部历年白皮书</b>与下载附件源码</>}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-gold-deep" />
                          <span>{isEn ? "52 weekly exclusive in-depth PRO intelligence briefs" : "全年 52 期独家深度 PRO 内参专栏"}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-gold-deep" />
                          <span>{isEn ? "Complimentary DaaS / MCP API Key for individual developers" : "赠送 DaaS / MCP Feed 个人开发者 API Key"}</span>
                        </li>
                      </ul>
                    </div>

                    <div className="mt-6">
                      {member?.isPro ? (
                        <button
                          onClick={handleUnlockWithPro}
                          disabled={proUnlockLoading}
                          className="w-full rounded-xl bg-gold-deep py-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-gold-deep/90 disabled:opacity-60"
                        >
                          {proUnlockLoading
                            ? (isEn ? "Granting ownership..." : "正在入库拥有权...")
                            : (isEn ? "PRO Member 1-Click 0-Yuan Unlock" : "PRO 读者一键 0 元领取此报告")}
                        </button>
                      ) : (
                        <Link
                          to={isEn ? "/en/pro?tab=membership#pricing" : "/pro?tab=membership#pricing"}
                          className="block w-full text-center rounded-xl bg-gold-deep py-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-gold-deep/90"
                        >
                          {isEn ? "Upgrade to PRO & Unlock for $0 ($39/yr) →" : "升级 PRO 会员立享 0 元畅读 (¥229/年) →"}
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Option 2: Single Product Direct Purchase */}
                  <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface-1 p-6">
                    <div>
                      <h4 className="font-serif text-[18px] font-bold text-ink">
                        {isEn ? "Single Asset Direct Purchase" : "单品独立买断"}
                      </h4>
                      <div className="mt-3 flex items-baseline gap-2">
                        <span className="font-serif text-[28px] font-bold text-ink">
                          {isEn ? formatUsd(product.priceUsd) : `¥${product.priceCny}`}
                        </span>
                        {product.originalPriceCny > product.priceCny && (
                          <span className="text-[14px] text-ink-4 line-through">
                            ¥{product.originalPriceCny}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-4">
                        {isEn ? `¥${product.priceCny} via WeChat/Alipay` : `海外 PayPal ${formatUsd(product.priceUsd)}`}
                      </p>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-ink-3">
                        {isEn
                          ? "Permanent digital ownership and offline reading rights for this specific asset."
                          : "针对仅需本专题的个人或机构，永久买断此单份数字资产的使用与阅读权。"}
                      </p>
                      <ul className="mt-4 space-y-2 border-t border-line-soft pt-4 text-[12.5px] text-ink-3">
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-ink" />
                          <span>{isEn ? "Permanent online reading access to the complete report" : "永久在线阅读完整报告正文"}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-ink" />
                          <span>{isEn ? "Download high-res offline PDF & source assets" : "下载高清未压缩离线 PDF 与配套源文件"}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <IconCheck className="size-4 shrink-0 text-ink" />
                          <span>{isEn ? "Embedded forensic de-identified watermark" : "嵌入购买者脱敏数字防伪盲水印"}</span>
                        </li>
                      </ul>
                    </div>

                    <div className="mt-6">
                      <CnPayCheckout sku="product" productId={product.id} amountCny={product.priceCny} />
                      <div className="mt-3">
                        <StripeLinkCheckout sku="product" productId={product.id} amountUsd={product.priceUsd} />
                      </div>
                      <div className="mt-3">
                        <PayPalCheckout sku="product" productId={product.id} amountUsd={product.priceUsd} />
                      </div>
                      <CheckoutLegalNotice />
                    </div>
                  </div>
                </div>

                {/* Option 3: License Key Redeem Drawer / Box */}
                <div className="mt-8 rounded-2xl border border-line-soft bg-surface-1 p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h5 className="text-[14px] font-semibold text-ink">
                        {isEn ? "Have a Redemption Code or Corporate License?" : "拥有专属兑换码 / 机构企业采购赠码？"}
                      </h5>
                      <p className="text-[12.5px] text-ink-3">
                        {isEn
                          ? "Enter your 16-character license key (e.g., QTR-RPT-88FA-991B) to redeem instant access."
                          : "请输入 16 位大写激活码（形如 QTR-RPT-88FA-991B），立即核销拥有权。"}
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleRedeemKey} className="mt-4 flex gap-2">
                    <input
                      type="text"
                      value={keyCode}
                      onChange={(e) => setKeyCode(e.target.value.toUpperCase())}
                      placeholder="QTR-RPT-XXXX-YYYY"
                      className="flex-1 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] font-mono tracking-wider uppercase text-ink focus:border-gold-deep focus:outline-hidden"
                    />
                    <button
                      type="submit"
                      disabled={redeemLoading || !keyCode.trim()}
                      className="rounded-xl bg-surface-3 px-5 py-2 text-[13px] font-semibold text-ink transition hover:bg-surface-4 disabled:opacity-50"
                    >
                      {redeemLoading
                        ? (isEn ? "Verifying..." : "核销中...")
                        : (isEn ? "Redeem & Unlock" : "兑换解锁")}
                    </button>
                  </form>

                  {redeemError && (
                    <p className="mt-2 text-[12px] font-medium text-rose-500">
                      {redeemError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}