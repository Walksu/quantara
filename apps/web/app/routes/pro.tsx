import { useState, useEffect } from "react";
import { Link, redirect, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { MemberProfile, ProIssueListResponse } from "@aihot/contracts/pro";
import type { ProductListResponse } from "@aihot/contracts/products";
import { EmptyState } from "../components/ui/Page";
import { Pagination } from "../features/feed/DayList";
import { apiGet, loadOr404, queryString } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { listPath, pageMeta } from "../lib/seo";
import { localeFromPathname, localizedPath } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";
import { useMember } from "../lib/member";
import { CnPayCheckout } from "../features/payments/CnPayCheckout";
import { PayPalCheckout } from "../features/payments/PayPalCheckout";
import { StripeLinkCheckout } from "../features/payments/StripeLinkCheckout";
import { CheckoutLegalNotice } from "../features/payments/CheckoutLegalNotice";
import {
  FRONTIER_FREE_WEEKLY_ASK_LIMIT,
  FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
  PRO_PERSONAL_PRICE_CNY,
  PRO_PERSONAL_PRICE_USD,
  PRO_TEAM_PRICE_CNY,
  PRO_TEAM_PRICE_USD,
  formatUsd,
} from "@aihot/contracts/pricing";
import {
  IconCheck,
  IconDoc,
  IconMail,
  IconSend,
  IconUsers,
} from "../components/icons";
import { DailyMailCard } from "../components/member/DailyMailCard";
import { PersonalSandboxPanel } from "../components/pro/PersonalSandboxPanel";
import { TeamFeishuPanel } from "../components/pro/TeamFeishuPanel";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const cookie = request.headers.get("cookie") || "";
  const requested = Math.max(
    1,
    Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1
  );
  const tab = url.searchParams.get("tab") || "digest";

  let member: MemberProfile | null = null;
  if (cookie) {
    try {
      const meRes = await apiGet<{ member?: MemberProfile }>("/api/site/auth/me", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => null);
      if (meRes?.member) {
        member = meRes.member;
      }
    } catch {
      // Ignore auth check error during SSR
    }
  }

  const [issuesData, productsData] = await Promise.all([
    loadOr404<ProIssueListResponse>(
      `/api/site/pro/issues${queryString({ page: requested, limit: 10 })}`,
      { signal: request.signal }
    ),
    loadOr404<ProductListResponse>(
      `/api/site/products?limit=30`,
      { signal: request.signal }
    ).catch(() => ({ items: [], total: 0, page: 1, pageCount: 1, availableTags: [] })),
  ]);

  if (requested > issuesData.pageCount && issuesData.pageCount > 0) {
    throw redirect(localizedPath(request, issuesData.pageCount <= 1 ? "/pro" : `/pro?page=${issuesData.pageCount}`));
  }

  // Filter out exclusive articles for Tab 2
  const exclusiveItems = productsData.items.filter((p) => p.isProExclusive);

  const feishuInviteUrl = process.env.FEISHU_PRO_GROUP_INVITE_URL || "";
  const feishuQrUrl = process.env.FEISHU_PRO_GROUP_QRCODE_URL || "";

  return {
    issuesData,
    exclusiveItems,
    currentTab: tab,
    feishuInviteUrl,
    feishuQrUrl,
    initialMember: member,
  };
}

export function meta({ loaderData, location }: { loaderData?: { issuesData: ProIssueListResponse }; location?: { pathname: string } }) {
  const page = loaderData?.issuesData?.page ?? 1;
  const isEn = location ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn
      ? `Quantara PRO · Intelligence Briefs & Membership — ${SITE.name}`
      : "PRO 内参 · 专栏与会员中心",
    description: isEn
      ? `Actionable, high-signal AI infrastructure briefs and architecture dissections for engineering leaders and decision-makers.`
      : `${SITE.nameZh} PRO 行业内参 · 为产研精英与决策者提供确定性的认知增量，直达飞书。`,
    path: isEn
      ? listPath("/en/pro", { page: page > 1 ? page : null })
      : listPath("/pro", { page: page > 1 ? page : null }),
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

export default function ProHubPage() {
  const {
    issuesData,
    exclusiveItems,
    currentTab,
    feishuInviteUrl,
    feishuQrUrl,
    initialMember,
  } = useLoaderData<typeof loader>();

  const locale = useLocale();
  const isEn = locale === "en";

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || currentTab || "digest";

  const {
    member: clientMember,
    isPro: clientIsPro,
    remainingDays: clientRemainingDays,
    openModal,
    redeemKey,
    logout,
  } = useMember();

  const member = clientMember || initialMember;
  const isTeam = Boolean(member?.tier === "pro_team");
  const isPro = Boolean(clientIsPro || member?.isPro || isTeam);
  const remainingDays = member?.remainingDays ?? clientRemainingDays ?? 0;

  // Webhook subscription state
  const [webhookUrl, setWebhookUrl] = useState("");
  const [groupName, setGroupName] = useState("");
  const [subKeyCode, setSubKeyCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subStatus, setSubStatus] = useState<"idle" | "success" | "error">("idle");
  const [subMsg, setSubMsg] = useState("");
  const [showQr, setShowQr] = useState(false);

  // Quick Key Redeem on Membership tab
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemSuccess, setRedeemSuccess] = useState("");
  const [redeemError, setRedeemError] = useState("");

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookUrl.trim()) return;

    setSubmitting(true);
    setSubStatus("idle");
    setSubMsg("");

    try {
      const res = await fetch("/api/site/pro/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          name: groupName.trim() || undefined,
          keyCode: subKeyCode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setSubStatus("success");
        setSubMsg(isEn ? "Subscribed successfully! New issues will be pushed automatically." : "订阅成功！系统发布新期内参时将自动推送到您的飞书群。");
        setWebhookUrl("");
        setGroupName("");
        setSubKeyCode("");
      } else {
        setSubStatus("error");
        setSubMsg(json.detail || json.message || (isEn ? "Subscription failed, please verify webhook format" : "订阅失败，请检查 Webhook 格式是否正确"));
      }
    } catch (err: any) {
      setSubStatus("error");
      setSubMsg(err.message || (isEn ? "Network request failed, please retry" : "网络请求异常，请稍后重试"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleInlineRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeemLoading(true);
    setRedeemSuccess("");
    setRedeemError("");

    try {
      const res = await redeemKey(redeemCode.trim().toUpperCase());
      setRedeemSuccess(res.message);
      setRedeemCode("");
    } catch (err: any) {
      setRedeemError(err.message || (isEn ? "Activation failed, please verify code" : "激活兑换失败，请核对授权码"));
    } finally {
      setRedeemLoading(false);
    }
  };

  const switchTab = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", tab);
    if (tab !== "digest") {
      next.delete("page");
    }
    setSearchParams(next);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (hash !== "#plans" && hash !== "#pricing") return;
    if (activeTab !== "membership") {
      const next = new URLSearchParams(searchParams);
      next.set("tab", "membership");
      next.delete("page");
      setSearchParams(next, { replace: true });
      return;
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(hash.slice(1)) || document.getElementById("plans") || document.getElementById("pricing");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [activeTab, searchParams, setSearchParams]);

  return (
    <div className="pb-16 pt-5 lg:pt-2">
      {/* 1. Header Masthead */}
      <section className="relative overflow-hidden rounded-2xl border border-line-soft bg-surface p-6 sm:p-8 lg:p-10 shadow-xs">
        {/* Subtle decorative background gradient */}
        <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-gold-deep/5 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 -bottom-20 size-72 rounded-full bg-accent/5 blur-3xl" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-3 py-1 text-[11.5px] font-bold text-gold-deep tracking-wider uppercase">
                {isEn ? SITE.name : SITE.nameZh} PRO
              </span>
              <span className="text-[12.5px] text-ink-3">· {isEn ? "Intelligence Network for Tech Leaders" : "产研精英与决策者内参体系"}</span>
            </div>

            {member && isPro ? (
              <div className="flex items-center gap-2 rounded-full border border-gold-deep/40 bg-amber-soft/50 px-3.5 py-1 text-[12px] font-semibold text-gold-deep shadow-2xs">
                <span>{member.tier === "pro_team" ? (isEn ? "💎 Team Edition" : "💎 企业团队版") : (isEn ? "Personal PRO" : "个人专业版")}</span>
                <span className="opacity-80">· {remainingDays > 10000 ? (isEn ? "Long-term VIP" : "长期有效 (至 2099 年)") : (isEn ? `${remainingDays} days remaining` : `剩余 ${remainingDays} 天`)}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openModal("key")}
                className="inline-flex items-center gap-1.5 rounded-full border border-gold-deep/40 bg-surface px-3.5 py-1 text-[12px] font-semibold text-gold-deep transition-all hover:bg-gold-deep hover:text-white"
              >
                <span>{isEn ? "Redeem 16-Char License Key" : "兑换 16 位授权码"}</span>
              </button>
            )}
          </div>

          <h1 className="mt-4 font-serif text-[26px] font-bold leading-tight sm:text-[32px] lg:text-[36px] text-ink max-w-4xl">
            {isEn
              ? "Eliminate 90% of Daily AI Noise & Gain Deterministic Cognitive Edge"
              : "为产研决策每天节省 90% 噪音时间，提供确定性的认知增量"}
          </h1>

          <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-ink-3 sm:text-[15px]">
            {isEn
              ? "We reject generic summaries and low-signal marketing fluff. Quantara PRO zeroes in on core inflection points in enterprise AI infrastructure and commercial deployment, delivered straight to your workflow."
              : "我们拒绝泛资讯汇总与粗劣营销通稿。量子基态 PRO 聚焦前沿 AI 基础设施与商业落地的核心变量，通过每周飞书内参卡片与独家架构拆解专栏直达决策层。"}
          </p>
        </div>
      </section>

      {/* 2. Modern Segmented Tab Controller */}
      <div className="mt-6 flex overflow-x-auto no-scrollbar gap-2 rounded-2xl border border-line-soft bg-surface-2/70 p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => switchTab("digest")}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            activeTab === "digest"
              ? "bg-surface text-ink shadow-xs border border-line-soft"
              : "text-ink-3 hover:text-ink hover:bg-surface/50"
          }`}
        >
          <IconMail size={15} />
          <span>{isEn ? "Weekly Briefs & Feed" : "飞书周报与推送"}</span>
          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-mono ${
            activeTab === "digest" ? "bg-ink text-bg font-bold" : "bg-surface text-ink-3"
          }`}>
            {issuesData.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("exclusive")}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            activeTab === "exclusive"
              ? "bg-surface text-ink shadow-xs border border-line-soft"
              : "text-ink-3 hover:text-ink hover:bg-surface/50"
          }`}
        >
          <IconDoc size={15} />
          <span>{isEn ? "Exclusive Columns" : "独家智库专栏"}</span>
          <span className="rounded-full bg-amber-soft text-gold-deep border border-gold-deep/30 px-2 py-0.5 text-[10px] font-bold">
            {isEn ? "PRO" : "独家"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("membership")}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            activeTab === "membership"
              ? "bg-surface text-ink shadow-xs border border-line-soft"
              : "text-ink-3 hover:text-ink hover:bg-surface/50"
          }`}
        >
          <IconUsers size={15} />
          <span>{isEn ? "Membership & Plans" : "会员中心与席位方案"}</span>
          {isTeam ? (
            <span className="rounded-full bg-accent text-white px-2 py-0.5 text-[10px] font-bold">
              {isEn ? "Team" : "团队"}
            </span>
          ) : isPro ? (
            <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold">
              PRO
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => switchTab("sandbox")}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            activeTab === "sandbox"
              ? "bg-surface text-ink shadow-xs border border-line-soft"
              : "text-ink-3 hover:text-ink hover:bg-surface/50"
          }`}
        >
          <span>{isEn ? "Personal Radar" : "私人情报雷达"}</span>
          <span className="rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-mono text-ink-4">
            Sandbox
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("teamFeishu")}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            activeTab === "teamFeishu"
              ? "bg-surface text-ink shadow-xs border border-line-soft"
              : "text-ink-3 hover:text-ink hover:bg-surface/50"
          }`}
        >
          <span>{isEn ? "Team Feishu Sync" : "飞书 4小时专线"}</span>
          <span className="rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 px-2 py-0.5 text-[10px] font-bold">
            {isEn ? "4h Sync" : "团队专享"}
          </span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: 飞书周报与推送 (Digest)                                            */}
      {/* ========================================================================= */}
      {activeTab === "digest" && (
        <section className="mt-8 space-y-10">
          {/* Channel Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Channel A: Official Feishu Group with Real Feishu Card Mockup */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-line-soft bg-surface p-6 sm:p-7 shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-[#3370ff]/10 text-[#3370ff]">
                      <IconMail size={16} />
                    </span>
                    <h3 className="font-semibold text-ink text-[16.5px]">
                      {isEn ? "Official Feishu Standup Group" : "官方飞书读者晨会群"}
                    </h3>
                  </div>
                  <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {isEn ? "🟢 Real-time Push" : "🟢 每周一定时推送"}
                  </span>
                </div>

                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-3">
                  {isEn
                    ? "Join the reader group for instant rich card digests whenever new weekly issues are published."
                    : "加入官方读者群，每周一早 08:30 群机器人将第一时间推送精编富文本卡片。"}
                </p>

                {/* Feishu Card Mockup (Physical Tangible Preview) */}
                <div className="mt-4 overflow-hidden rounded-xl border border-[#3370ff]/25 bg-gradient-to-b from-[#3370ff]/5 via-surface-2/40 to-surface-2/70 p-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-line-soft pb-2.5 text-[11px]">
                    <div className="flex items-center gap-2">
                      <div className="size-4.5 rounded-full bg-[#3370ff] text-white flex items-center justify-center font-bold text-[9px]">
                        Q
                      </div>
                      <span className="font-semibold text-ink">量子基态 · 晨会机器人</span>
                      <span className="rounded bg-[#3370ff]/15 px-1 py-0.2 text-[9.5px] font-medium text-[#3370ff]">BOT</span>
                    </div>
                    <span className="text-ink-4 font-mono">周一 08:30</span>
                  </div>

                  <div className="pt-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-gold-deep">
                      <span>⚡ ISSUE #{issuesData.items[0]?.issueNo || "1"}</span>
                      <span>·</span>
                      <span>本周技术变量与深度决策内参</span>
                    </div>
                    <h4 className="mt-1 text-[13.5px] font-bold leading-snug text-ink line-clamp-1">
                      {issuesData.items[0]?.title || "第 1 期 · 本周技术变量与深度对话周报"}
                    </h4>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-3 line-clamp-2">
                      {issuesData.items[0]?.summary || "本期内参汇总了过去一周 8 条高分精选动态、5 篇专家访谈及深度研报精粹，全面拆解生产落地变量。"}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-line-soft/80 pt-2 text-[11px]">
                      <span className="text-ink-4">8条动态 · 5篇访谈 · 独家拆解</span>
                      <span className="font-semibold text-[#3370ff] flex items-center gap-0.5">
                        <span>点击阅览完整图文</span>
                        <span>→</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 pt-3 border-t border-line-soft">
                {feishuInviteUrl ? (
                  <a
                    href={feishuInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-[13px] font-semibold text-accent-contrast shadow-xs transition-opacity hover:opacity-90"
                  >
                    {isEn ? "Join Feishu Group →" : "一键加入飞书群 →"}
                  </a>
                ) : null}

                {feishuQrUrl ? (
                  <button
                    type="button"
                    onClick={() => setShowQr(!showQr)}
                    className="inline-flex items-center justify-center rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
                  >
                    {showQr ? (isEn ? "Hide QR Code" : "收起二维码") : (isEn ? "扫码进群" : "扫码进群")}
                  </button>
                ) : (
                  !feishuInviteUrl && (
                    <span className="text-[12.5px] text-ink-4">
                      {isEn ? "(Channel opening, welcome to configure team webhook)" : "（通道开启中，欢迎右侧配置团队 Webhook）"}
                    </span>
                  )
                )}
              </div>

              {showQr && feishuQrUrl && (
                <div className="mt-4 flex flex-col items-center rounded-xl border border-line-soft bg-surface-2 p-4">
                  <img src={feishuQrUrl} alt="Feishu QR Code" className="h-44 w-44 rounded-md object-contain" />
                  <p className="mt-2 text-[12px] text-ink-4">{isEn ? "Scan with Feishu app to join" : "打开手机飞书扫一扫进群"}</p>
                </div>
              )}
            </div>

            {/* Channel B: Team Webhook with License Key support */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-line-soft bg-surface p-6 sm:p-7 shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-amber-soft text-gold-deep">
                      <IconSend size={15} />
                    </span>
                    <h3 className="font-semibold text-ink text-[16.5px]">
                      {isEn ? "Team Webhook Feed" : "企业群 Webhook 直推"}
                    </h3>
                  </div>
                  <span className="rounded-full bg-amber-soft border border-gold-deep/20 px-2.5 py-0.5 text-[11px] font-semibold text-gold-deep">
                    {isEn ? "💎 Team Spec" : "💎 团队特权"}
                  </span>
                </div>

                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-3">
                  {isEn
                    ? "Enter your team's bot webhook URL to automatically push new issues to your standup channel."
                    : "填入企业群飞书机器人的 Webhook 地址，新期内参将自动同步至产研与投资决策群。"}
                </p>

                <form onSubmit={handleSubscribe} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-[12px] font-medium text-ink-3 mb-1">
                      {isEn ? "Feishu Webhook URL" : "飞书 Webhook 机器人地址"}
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[12.5px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11.5px] text-ink-4 mb-1">
                        {isEn ? "Channel Remark (Optional)" : "群名称备注（选填）"}
                      </label>
                      <input
                        type="text"
                        placeholder={isEn ? "e.g. AI Infra Team" : "如：算法产研晨会群"}
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] text-ink-4 mb-1">
                        {isEn ? "Team Key (Optional)" : "企业授权码（选填）"}
                      </label>
                      <input
                        type="text"
                        placeholder="QTR-PRO-..."
                        value={subKeyCode}
                        onChange={(e) => setSubKeyCode(e.target.value.toUpperCase())}
                        className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink font-mono uppercase placeholder:normal-case placeholder:text-ink-4 focus:border-gold-deep focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[13px] font-semibold text-accent-contrast shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50 mt-1"
                  >
                    <IconSend size={14} />
                    <span>{submitting ? (isEn ? "Configuring Feed..." : "正在配置推送...") : (isEn ? "Confirm Feishu Subscription" : "确认订阅飞书推送")}</span>
                  </button>
                </form>

                {subMsg && (
                  <p
                    className={`mt-2 text-[12px] ${
                      subStatus === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"
                    }`}
                  >
                    {subMsg}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-line-soft text-[11.5px] text-ink-4 flex items-center justify-between">
                <span>安全保障：Webhook 仅用于主动发送内参卡片</span>
                <span className="text-gold-deep">支持多群分发</span>
              </div>
            </div>
          </div>

          {/* Issues Archive List */}
          <div>
            <div className="flex items-baseline justify-between border-b border-line pb-3">
              <div>
                <h2 className="font-serif text-[20px] font-bold text-ink">
                  {isEn ? "Previous Issues Archive" : "往期内参归档"}
                </h2>
                <p className="mt-0.5 text-[13px] text-ink-3">
                  {isEn ? "Click any issue to read the full illustrated briefing or export cards." : "点击期数即可在网页端阅读完整精编图文并导出卡片。"}
                </p>
              </div>
              <span className="text-[12px] font-medium text-ink-4">
                {isEn ? `${issuesData.total} Issues Total` : `共 ${issuesData.total} 期`}
              </span>
            </div>

            {issuesData.items.length === 0 ? (
              <div className="mt-6">
                <EmptyState title={isEn ? "No Issues Published Yet" : "暂无已发布期数"}>
                  {isEn
                    ? "The inaugural PRO issue is being curated. Subscribe to receive instant updates!"
                    : "第一期 PRO 内参正在积极汇编筹备中，欢迎订阅飞书第一时间接收推送！"}
                </EmptyState>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {issuesData.items.map((item) => (
                  <article
                    key={item.id}
                    className="group rounded-2xl border border-line-soft bg-surface p-5 sm:p-6 shadow-2xs transition-all hover:border-line-strong hover:shadow-xs"
                  >
                    <Link to={isEn ? `/en/pro/${item.id}` : `/pro/${item.id}`} prefetch="intent" className="block">
                      <div className="flex flex-wrap items-center gap-2 text-[12px]">
                        <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2.5 py-0.5 font-bold text-gold-deep">
                          ISSUE #{item.issueNo}
                        </span>
                        <time dateTime={item.publishedAt || item.createdAt} className="text-ink-4">
                          {beijingDate(item.publishedAt || item.createdAt)}
                        </time>
                        <span className="text-ink-4">·</span>
                        <span className="text-ink-4">{isEn ? `~${item.readingMinutes} min read` : `约 ${item.readingMinutes} 分钟深度通读`}</span>
                      </div>

                      <h3 className="mt-2.5 font-serif text-[18px] font-bold leading-snug text-ink transition-colors group-hover:text-accent sm:text-[20px]">
                        {item.title}
                      </h3>

                      {item.summary && (
                        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3 line-clamp-2">
                          {item.summary}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between border-t border-line-soft pt-3 text-[12.5px]">
                        <span className="text-ink-4">量子基态编辑部 · 核心决策周报</span>
                        <span className="font-semibold text-accent flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          <span>{isEn ? "Read Full Issue" : "阅读本期完整图文"}</span>
                          <span>→</span>
                        </span>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>
            )}

            {issuesData.pageCount > 1 && (
              <div className="mt-8 flex justify-center">
                <Pagination
                  page={issuesData.page}
                  pageCount={issuesData.pageCount}
                  href={(p: number) => isEn ? `/en/pro?tab=digest&page=${p}` : `/pro?tab=digest&page=${p}`}
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: 独家智库专栏 (Exclusive Deep Dives)                                */}
      {/* ========================================================================= */}
      {activeTab === "exclusive" && (
        <section className="mt-8">
          <div className="flex items-baseline justify-between border-b border-line pb-3">
            <div>
              <h2 className="font-serif text-[20px] font-semibold text-ink">
                {isEn ? "PRO Exclusive Column Library" : "PRO 独家专栏智库"}
              </h2>
              <p className="mt-0.5 text-[13px] text-ink-3">
                {isEn
                  ? "Deep architectural dissections of production deployments and breakthroughs. Unabridged for members."
                  : "面向重大架构突破与前沿工程落地的深度拆解，会员畅享未删节全文。"}
              </p>
            </div>
            <span className="text-[12px] font-medium text-ink-4">
              {isEn ? `${exclusiveItems.length} Deep Dives` : `共 ${exclusiveItems.length} 篇深度研报`}
            </span>
          </div>

          {exclusiveItems.length === 0 ? (
            <div className="mt-6">
              <EmptyState title={isEn ? "Exclusive Columns Updating" : "独家专栏正在更新中"}>
                {isEn ? "In-depth architecture dissections coming soon!" : "主理人深度拆解即将上线，敬请期待！"}
              </EmptyState>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {exclusiveItems.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col justify-between rounded-2xl border border-line-soft bg-surface p-5 shadow-2xs transition-all hover:border-gold-deep/60 hover:shadow-sm"
                >
                  <div>
                    {item.coverUrl ? (
                      <div className="relative mb-3.5 aspect-video w-full overflow-hidden rounded-xl bg-surface-2">
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-103"
                        />
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-deep">
                        {isEn ? "Exclusive" : "PRO 独家"}
                      </span>
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-ink-4">
                        {isEn ? `~${item.readingMinutes} min` : `约 ${item.readingMinutes} 分钟`}
                      </span>
                      {item.category && (
                        <span className="text-ink-4">· {item.category}</span>
                      )}
                    </div>

                    <h3 className="mt-2.5 font-serif text-[17px] font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                      <Link to={isEn ? `/en/products/${item.slug || item.id}` : `/products/${item.slug || item.id}`} prefetch="intent">
                        {item.title}
                      </Link>
                    </h3>

                    {item.summary && (
                      <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-ink-3">
                        {item.summary}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-line-soft flex items-center justify-between">
                    <span className="text-[12px] text-ink-4">{item.author}</span>
                    <Link
                      to={isEn ? `/en/products/${item.slug || item.id}` : `/products/${item.slug || item.id}`}
                      className="text-[12.5px] font-semibold text-accent hover:underline flex items-center gap-1"
                    >
                      <span>{isPro ? (isEn ? "Read Full Text" : "阅读全文") : (isEn ? "Preview & Unlock" : "试读与解锁")}</span>
                      <span>→</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: 会员中心与激活 (Membership Hub & Pricing)                          */}
      {/* ========================================================================= */}
      {activeTab === "membership" && (
        <section className="mt-8 space-y-10">
          {/* Member Status Card */}
          <div className="rounded-2xl border border-gold-deep/30 bg-surface p-6 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="grid size-13 place-items-center rounded-xl bg-gold-deep text-white text-[20px] font-bold shadow-xs">
                  {member ? member.nickname.slice(0, 1) : "Q"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[17px] font-bold text-ink">
                      {member ? member.nickname : (isEn ? "Not Logged In / Anonymous" : "尚未登录 / 匿名读者")}
                    </h3>
                    <span className="rounded-full bg-gold-deep px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                      {member?.tier === "pro_team"
                        ? (isEn ? "💎 Team Edition" : "💎 企业团队版")
                        : isPro
                        ? (isEn ? "Personal PRO" : "个人专业版")
                        : (isEn ? "Standard Reader" : "普通读者")}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-ink-3">
                    {member?.tier === "pro_team"
                      ? (isEn
                          ? "💎 Team Edition active · Feishu Webhook & 4h Line · 5,000 req/day API · Multi-seat sharing"
                          : "💎 企业团队版特权生效中 · 飞书群 Webhook / 4小时专线 / 5,000 次/日 API / 多席位共享")
                      : isPro
                      ? isEn
                        ? `PRO valid until: ${new Date(member!.validUntil!).toLocaleDateString("en-US")} (${remainingDays} days remaining)`
                        : `PRO 有效期至：${new Date(member!.validUntil!).toLocaleDateString("zh-CN")}（剩余 ${remainingDays} 天）`
                      : (isEn ? "PRO benefits not yet activated. Redeem a 16-char code or upgrade below." : "当前账号未开通 PRO 特权，可通过 16 位激活码立即开通")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {member ? (
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-[12.5px] font-medium text-ink-3 hover:text-hot transition-colors"
                  >
                    {isEn ? "Log Out" : "退出登录"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openModal("wechat")}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-[12.5px] font-medium text-ink hover:bg-surface-2 transition-colors"
                  >
                    {isEn ? "Sign In" : "微信快捷登录"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openModal("key")}
                  className="rounded-xl bg-accent px-5 py-2 text-[13px] font-semibold text-accent-contrast shadow-xs hover:opacity-90 transition-opacity"
                >
                  {isEn ? "Redeem Code" : "激活码兑换"}
                </button>
              </div>
            </div>

            {/* Quick Inline Key Redeem Box */}
            <form onSubmit={handleInlineRedeem} className="mt-5 pt-4 border-t border-line-soft">
              <div className="flex flex-col sm:flex-row items-center gap-2.5">
                <input
                  type="text"
                  required
                  placeholder={isEn ? "Enter 16-character license key (e.g. QTR-PRO-8F2A-99E1)" : "输入 16 位授权码（例如：QTR-PRO-8F2A-99E1）"}
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                  className="w-full sm:flex-1 rounded-xl border border-line bg-surface-2/60 px-4 py-2 text-[13px] font-mono uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-4 focus:border-gold-deep focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={redeemLoading || !redeemCode.trim()}
                  className="w-full sm:w-auto shrink-0 rounded-xl bg-gold-deep px-6 py-2 text-[13px] font-semibold text-white shadow-xs hover:opacity-90 transition-opacity disabled:opacity-40"
                >
                  {redeemLoading ? (isEn ? "Activating..." : "正在激活...") : (isEn ? "Activate / Extend" : "立即激活 / 续期")}
                </button>
              </div>

              {redeemError && (
                <p className="mt-2 text-[12px] text-red-600 dark:text-red-400 font-medium">
                  {redeemError}
                </p>
              )}
              {redeemSuccess && (
                <p className="mt-2 text-[12px] text-emerald-600 dark:text-emerald-400 font-medium">
                  {redeemSuccess}
                </p>
              )}
            </form>
          </div>

          <DailyMailCard />

          {/* Pricing & Tiers Comparison */}
          <div id="pricing" className="scroll-mt-10">
            <div id="plans" className="scroll-mt-10 text-center max-w-2xl mx-auto">
              <h2 className="font-serif text-[24px] font-bold text-ink sm:text-[28px]">
                {isEn ? "Free vs Personal PRO vs Team Plans" : "Free 免费版 / PRO 个人版 / Team 团队版对比"}
              </h2>
              <p className="mt-1.5 text-[13.5px] text-ink-3">
                {isEn
                  ? "Decoupled around real usage: start free with weekly trials, upgrade to Personal PRO for unlimited personal workflows, or choose Team for shared Feishu & API infrastructure."
                  : "按真实工作流分层：免费版支持每周试用，PRO 个人版聚焦个人效率工作流，Team 团队版提供飞书专线、API 与多席位基础设施。"}
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3 max-w-6xl mx-auto">
              {/* Plan 1: Free 免费版 */}
              <div className={`relative flex flex-col justify-between rounded-2xl p-6 sm:p-7 transition-all ${
                !isPro
                  ? "border border-line-strong bg-surface shadow-xs"
                  : "border border-line-soft bg-surface/80 opacity-90"
              }`}>
                {!isPro && (
                  <div className="absolute -top-3 right-6 rounded-full border border-line bg-surface-2 px-3 py-0.5 text-[11px] font-semibold text-ink-2">
                    {isEn ? "Current Plan" : "当前方案"}
                  </div>
                )}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[12px] font-bold text-ink-2">
                      {isEn ? "Free" : "Free 免费版"}
                    </span>
                    <span className="text-[12px] text-ink-4">{isEn ? "Trial & Reading" : "日常阅读与试用"}</span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-[28px] font-bold text-ink sm:text-[34px]">
                      {isEn ? "$0" : "¥0"}
                    </span>
                    <span className="text-[13px] text-ink-4">{isEn ? "/ forever" : "/ 永久免费"}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-ink-4">
                    {isEn ? "No credit card required · Instant reading & weekly trial" : "无需付费 · 每日精选免费读，核心 AI 工具每周试用"}
                  </p>

                  <p className="mt-3 text-[13px] text-ink-3">
                    {isEn
                      ? "Best for daily AI signal tracking and evaluating Quantara's paper reading tools."
                      : "适合日常追踪 AI 精选动态、AI 日报与轻度试用前沿论文工具。"}
                  </p>

                  <div className="mt-5 rounded-xl border border-line-soft bg-surface-2/50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">
                    {isEn ? "Trial & Public Access" : "公开阅读与周度试用"}
                  </div>

                  <ul className="mt-4 space-y-3 text-[13.5px] text-ink-2">
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Daily curated AI feed & AI Daily briefings" : "全站每日精选动态 & AI 日报免费阅读"}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {isEn
                          ? `Frontier Paper AI Q&A trial (${FRONTIER_FREE_WEEKLY_ASK_LIMIT} asks / week)`
                          : `前沿论文 AI 提问试用（每周 ${FRONTIER_FREE_WEEKLY_ASK_LIMIT} 次）`}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {isEn
                          ? `Markdown / Obsidian paper export trial (${FRONTIER_FREE_WEEKLY_EXPORT_LIMIT} / week)`
                          : `一键导出 Markdown / Obsidian 试用（每周 ${FRONTIER_FREE_WEEKLY_EXPORT_LIMIT} 次）`}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Summaries & previews for Deep Dive columns" : "原创深度拆解专栏与研报摘要试读"}</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-4 border-t border-line-soft space-y-2.5">
                  <Link
                    to={isEn ? "/en/frontier" : "/frontier"}
                    className="block w-full rounded-2xl border border-line bg-surface-2 py-2.5 text-center text-[13px] font-semibold text-ink transition-colors hover:border-accent hover:text-accent"
                  >
                    {isEn ? "Try Frontier Papers Free →" : "免费体验前沿论文工具 →"}
                  </Link>
                  {!member && (
                    <button
                      type="button"
                      onClick={() => openModal("wechat")}
                      className="w-full rounded-2xl border border-line-soft bg-surface py-2 text-[12.5px] font-medium text-ink-3 transition-colors hover:text-ink"
                    >
                      {isEn ? "Sign in to sync reading preferences" : "免费登录同步偏好与试用配额"}
                    </button>
                  )}
                </div>
              </div>

              {/* Plan 2: PRO 个人版 (¥229/年) */}
              <div className={`relative flex flex-col justify-between rounded-2xl p-6 sm:p-7 transition-all ${
                !isTeam && isPro
                  ? "border-2 border-emerald-500/70 bg-surface shadow-md"
                  : isTeam
                  ? "border border-line-soft bg-surface/85 opacity-95"
                  : "border-2 border-accent/70 bg-surface shadow-md"
              }`}>
                {!isTeam && isPro ? (
                  <div className="absolute -top-3 right-6 rounded-full bg-emerald-600 px-3 py-0.5 text-[11px] font-bold text-white shadow-xs">
                    {isEn ? "✓ Current Active Plan" : "✓ 当前生效计划"}
                  </div>
                ) : !isTeam ? (
                  <div className="absolute -top-3 right-6 rounded-full bg-accent px-3 py-0.5 text-[11px] font-bold text-white shadow-xs">
                    {isEn ? "Most Popular · Personal" : "个人研究者首选"}
                  </div>
                ) : null}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-3 py-1 text-[12px] font-bold text-gold-deep">
                        {isEn ? "Personal PRO" : "PRO 个人版"}
                      </span>
                      {isTeam ? (
                        <span className="rounded-full bg-accent/15 border border-accent/30 px-2 py-0.5 text-[11px] font-bold text-accent">
                          {isEn ? "💎 Included in Team" : "💎 团队版已包含"}
                        </span>
                      ) : isPro ? (
                        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {isEn ? `✓ Active (${remainingDays}d)` : `✓ 生效中 (${remainingDays} 天)`}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[12px] text-ink-4">{isEn ? "Single License" : "单人授权"}</span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-[28px] font-bold text-ink sm:text-[34px]">
                      {isEn ? formatUsd(PRO_PERSONAL_PRICE_USD) : `¥${PRO_PERSONAL_PRICE_CNY}`}
                    </span>
                    <span className="text-[13px] text-ink-4">{isEn ? "/ yr" : "/ 年"}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-ink-4">
                    {isEn
                      ? `¥${PRO_PERSONAL_PRICE_CNY}/yr (${formatUsd(PRO_PERSONAL_PRICE_USD)}/yr) · ~¥19/mo`
                      : `年付 ¥${PRO_PERSONAL_PRICE_CNY}（约 ¥19/月）· 海外 ${formatUsd(PRO_PERSONAL_PRICE_USD)} / 年`}
                  </p>

                  <p className="mt-3 text-[13px] text-ink-3">
                    {isEn
                      ? "Built for researchers, engineers, and builders who want an uninterrupted personal AI workflow."
                      : "面向 AI 工程师、研究者与独立开发者的完整个人效率工作流。"}
                  </p>

                  <div className="mt-5 rounded-xl border border-accent/25 bg-accent/8 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                    {isEn ? "Personal Efficiency Workflows" : "Personal Efficiency Workflows · 个人效率工作流"}
                  </div>

                  <ul className="mt-4 space-y-3 text-[13.5px] text-ink-2">
                    <li className="flex items-start gap-2.5 font-medium">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Unlimited AI paper Q&A grounded in full paper sections" : "无限次论文提问（基于全文切片深度问答）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5 font-medium">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Unlimited one-click Export to Markdown / Obsidian (YAML + BibTeX)" : "一键导出 Markdown / Obsidian（含 YAML 与 BibTeX，无限次）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-gold-deep shrink-0" />
                      <span className="font-semibold text-gold-deep">
                        {isEn
                          ? "Full access to all original Deep Dive columns & whitepapers"
                          : "原创专栏全文畅读 + 历年重磅白皮书与数字资产 0 元解锁"}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Full-site historical archive search across all channels" : "全站历史检索（全周期动态、论文与专题归档）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Private Radar (Personal Sandbox) & official Feishu digest group" : "私有雷达（Personal Sandbox）+ 官方飞书读者晨会群"}</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-4 border-t border-line-soft space-y-3">
                  {(isTeam || isPro) && (
                    <div className="rounded-xl border border-line-soft bg-surface-2/60 p-3 text-[12px] text-ink-3">
                      {isTeam ? (
                        <span>💎 当前账号尊享团队版顶配特权。您仍可在此为他人购买个人版或在线延长个人会员有效期。</span>
                      ) : (
                        <span>✓ PRO 个人版特权生效中（剩余 {remainingDays} 天）。可直接在此在线续费 1 年（有效期自动累加顺延）。</span>
                      )}
                    </div>
                  )}

                  <div>
                    <CnPayCheckout sku="pro_personal" amountCny={PRO_PERSONAL_PRICE_CNY} />
                  </div>
                  <div>
                    <StripeLinkCheckout sku="pro_personal" amountUsd={PRO_PERSONAL_PRICE_USD} />
                  </div>
                  <div>
                    <PayPalCheckout sku="pro_personal" amountUsd={PRO_PERSONAL_PRICE_USD} />
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal("key")}
                    className="w-full rounded-2xl bg-surface-2 border border-line py-2.5 text-[13px] font-semibold text-ink hover:bg-surface hover:border-gold-deep transition-colors"
                  >
                    {isEn ? "Redeem 16-Digit License Key" : "输入 16 位授权码激活 / 续期"}
                  </button>
                  <CheckoutLegalNotice />
                </div>
              </div>

              {/* Plan 3: Team 团队版 (¥1,299/年) */}
              <div className={`relative flex flex-col justify-between rounded-2xl p-6 sm:p-7 transition-all ${
                isTeam
                  ? "border-2 border-accent bg-accent/5 shadow-md"
                  : "border-2 border-gold-deep bg-surface shadow-md"
              }`}>
                <div className={`absolute -top-3 right-6 rounded-full px-3 py-0.5 text-[11px] font-bold text-white shadow-xs ${
                  isTeam ? "bg-accent" : "bg-gold-deep"
                }`}>
                  {isTeam ? (isEn ? "💎 Currently Active Plan" : "💎 当前尊享生效中") : isPro ? (isEn ? "🚀 Team Upgrade" : "🚀 团队基础设施升级") : (isEn ? "For Teams & Orgs" : "企业产研团队推荐")}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-amber-soft px-3 py-1 text-[12px] font-bold text-gold-deep">
                        {isEn ? "Team Edition" : "Team 团队版"}
                      </span>
                      {isTeam && (
                        <span className="rounded-full bg-accent text-white px-2 py-0.5 text-[11px] font-bold shadow-xs">
                          {isEn ? "Active" : "当前尊享中"}
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] font-semibold text-gold-deep">{isEn ? "Multi-Seat Sharing" : "多席位共享"}</span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-[28px] font-bold text-ink sm:text-[34px]">
                      {isEn ? formatUsd(PRO_TEAM_PRICE_USD) : `¥${PRO_TEAM_PRICE_CNY.toLocaleString("en-US")}`}
                    </span>
                    <span className="text-[13px] text-ink-4">{isEn ? "/ yr" : "/ 年"}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-ink-4">
                    {isEn
                      ? `¥${PRO_TEAM_PRICE_CNY.toLocaleString("en-US")}/yr · Includes full Personal PRO for every seat`
                      : `年付 ¥${PRO_TEAM_PRICE_CNY.toLocaleString("en-US")} · 含全员个人效率工作流 + 团队基础设施`}
                  </p>

                  <p className="mt-3 text-[13px] text-ink-3">
                    {isEn
                      ? "Shared intelligence delivery, API automation, and multi-seat governance for AI teams."
                      : "面向 AI 研发团队、实验室与投资机构的团队级情报分发与数据基础设施。"}
                  </p>

                  <div className="mt-5 rounded-xl border border-gold-deep/30 bg-amber-soft/50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-deep">
                    {isEn ? "Team Infrastructure" : "Team Infrastructure · 团队基础设施"}
                  </div>

                  <ul className="mt-4 space-y-3 text-[13.5px] text-ink-2">
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{isEn ? "Everything in Personal PRO for all team seats" : "包含 PRO 个人版全部个人效率工作流（无限提问/导出/专栏/雷达）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5 font-medium">
                      <IconCheck size={16} className="mt-0.5 text-gold-deep shrink-0" />
                      <span>{isEn ? "Feishu group Webhook direct briefing delivery" : "飞书群 Webhook 专属直推（自动同步内参富文本卡片）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5 font-medium">
                      <IconCheck size={16} className="mt-0.5 text-gold-deep shrink-0" />
                      <span>{isEn ? "4-Hour Team Feishu Intelligence Line (real-time sync)" : "4 小时专线（团队飞书高频实时情报变量同步）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5 font-medium">
                      <IconCheck size={16} className="mt-0.5 text-gold-deep shrink-0" />
                      <span>{isEn ? "5,000 req/day Commercial DaaS & MCP API quota (300 QPM)" : "5,000 次/日 API（商业级 DaaS / MCP 接口与 300 QPM 团队流控）"}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <IconCheck size={16} className="mt-0.5 text-gold-deep shrink-0" />
                      <span>{isEn ? "Multi-seat license sharing, corporate contracts & VAT invoices" : "多席位共享激活（5~20 成员）· 支持对公转账与正规专票"}</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-4 border-t border-line-soft">
                  {isTeam ? (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-accent/30 bg-accent/10 p-3.5 text-center sm:text-left">
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-bold text-accent">
                            💎 团队版基础设施生效中
                          </span>
                          <span className="rounded-full bg-accent text-white px-2 py-0.5 text-[10px] font-semibold">
                            5,000 次/日 API
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] text-ink-3">
                          包含飞书群 Webhook、4 小时专线、5,000 次/日 API（300 QPM）与多席位共享支持。
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <Link
                          to={isEn ? "/en/developer" : "/developer"}
                          className="flex-1 text-center rounded-2xl bg-accent py-2.5 text-[13px] font-semibold text-white shadow-xs hover:opacity-95 transition-opacity"
                        >
                          {isEn ? "Manage Team API Keys ↗" : "管理团队 API 凭据 ↗"}
                        </Link>
                        <button
                          type="button"
                          onClick={() => openModal("key")}
                          className="rounded-2xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-surface-2 transition-colors"
                        >
                          {isEn ? "Add Seats / Key" : "增席 / 团队码"}
                        </button>
                      </div>
                    </div>
                  ) : isPro ? (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-gold-deep/30 bg-amber-soft/20 p-3 text-center sm:text-left text-[12px] text-ink-3">
                        🚀 <strong>支持差价补齐升级：</strong>现有个人版剩余有效期可折算补齐差价，升级至 ¥1,299/年 团队基础设施版。
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Link
                          to={isEn ? "/en/sponsor" : "/sponsor"}
                          className="flex-1 text-center rounded-2xl bg-gold-deep py-2.5 text-[13.5px] font-semibold text-white shadow-xs hover:opacity-95 transition-opacity"
                        >
                          {isEn ? "Upgrade to Team Edition ↗" : "申请升级为 Team 团队版 ↗"}
                        </Link>
                        <button
                          type="button"
                          onClick={() => openModal("key")}
                          className="rounded-2xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-surface-2 transition-colors"
                        >
                          {isEn ? "Redeem Team Key" : "输入团队码"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openModal("key")}
                        className="w-full rounded-2xl bg-gold-deep py-2.5 text-[13.5px] font-semibold text-white shadow-xs hover:opacity-95 transition-opacity"
                      >
                        {isEn ? "Activate with Team License Key" : "企业授权码激活"}
                      </button>
                      <div className="mt-2 text-center">
                        <Link
                          to={isEn ? "/en/sponsor" : "/sponsor"}
                          className="text-[12.5px] font-semibold text-accent hover:underline"
                        >
                          {isEn ? "Team Procurement & Corporate Invoicing ↗" : "对公采购与发票专票 ↗"}
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Corporate Procurement Contact */}
            <div className="mt-8 rounded-2xl border border-line-soft bg-surface-2/60 p-5 max-w-6xl mx-auto text-center sm:text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h4 className="font-semibold text-[14.5px] text-ink">
                  {isEn ? "Need corporate procurement or customized contracts?" : "需要企业采购洽谈或定制合同发票？"}
                </h4>
                <p className="mt-1 text-[13px] text-ink-3">
                  {isEn
                    ? "Contact the curator for requirement assessment, corporate agreements, and compliance workflows."
                    : "欢迎联系主理人微信进行需求评估，我们提供完整的对公合同与合规报销流程。"}
                </p>
              </div>
              <Link
                to={isEn ? "/en/about" : "/about"}
                className="shrink-0 rounded-full border border-line bg-surface px-5 py-2 text-[13px] font-medium text-ink hover:bg-surface-2 transition-colors text-center"
              >
                {isEn ? "Contact Curator →" : "联系主理人微信 →"}
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: 私人专属情报雷达 (Personal Sandbox)                                  */}
      {/* ========================================================================= */}
      {activeTab === "sandbox" && (
        <section>
          <PersonalSandboxPanel />
        </section>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: 团队飞书 4小时专线 (Team Feishu 4-Hour Intelligence Line)              */}
      {/* ========================================================================= */}
      {activeTab === "teamFeishu" && (
        <section>
          <TeamFeishuPanel />
        </section>
      )}
    </div>
  );
}