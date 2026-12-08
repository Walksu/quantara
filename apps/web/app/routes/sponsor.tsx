import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { SponsorInquiryBudget, SponsorInquiryInput } from "@aihot/contracts/products";
import type { HeadlineSponsorSlotItem } from "@aihot/contracts/pro";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/locale";

export async function loader({ request }: { request: Request }) {
  try {
    const data = await apiGet<{ items: HeadlineSponsorSlotItem[] }>("/api/site/pro/headline/slots", {
      signal: request.signal,
    });
    return { slots: data?.items || [] };
  } catch {
    return { slots: [] };
  }
}

export function meta({ location }: { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  return pageMeta({
    title: isEn ? `Media Kit & Partnerships — ${SITE.name}` : `商务合作与媒体手册 — ${SITE.nameZh}`,
    description: isEn
      ? `Quantara deep dive sponsorships, architecture dissections, and benchmark testing for tier-1 AI infrastructure and developer tools.`
      : `面向顶级 AI 基础设施、模型云平台与开发者工具的主理人深度实测与架构拆解合作刊例。拒绝通稿伪装，坚持实测先行。`,
    path: isEn ? "/en/sponsor" : "/sponsor",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

const METRICS_ZH = [
  { value: "120,000+", label: "月度高意向产研访客", sub: "精准辐射一线技术决策者" },
  { value: "3,500+", label: "企业飞书/微信晨会群", sub: "直通技术负责人与 CTO 桌面" },
  { value: "4分48秒", label: "深度拆解篇均阅读时长", sub: "高信噪比，拒绝浮躁速览" },
  { value: "68.4%", label: "读者决策层/资深架构师占比", sub: "具备极高 B2B 工具采购影响力" },
];

const METRICS_EN = [
  { value: "120,000+", label: "Monthly High-Intent Visitors", sub: "Reaching frontline tech decision-makers" },
  { value: "3,500+", label: "Enterprise Standup Groups", sub: "Direct to Tech Lead and CTO desks" },
  { value: "4m 48s", label: "Average Read Duration", sub: "High signal-to-noise ratio, deep reads" },
  { value: "68.4%", label: "Architects & Decision-Makers", sub: "High B2B tool procurement authority" },
];

const TIERS_ZH = [
  {
    key: "single" as SponsorInquiryBudget,
    name: "标准期 · 深度架构拆解",
    price: "¥15,000",
    unit: "/ 期",
    tagline: "单篇硬核技术剖析与全渠道精准渗透",
    recommended: false,
    features: [
      "主理人单篇 3,000~5,000 字全真技术实测与架构解析",
      "量子基态网站全站永久收录与 SEO 长期自然权重",
      "文首顶奢独立客观披露 + 文末专属福利通道挂载",
      "全渠道矩阵推送（飞书早报、技术周刊、社群矩阵）",
      "高清报刊风联合署名海报生成与朋友圈长图分发",
      "结案交付数据报告（PV、专属外链点击、受众留存）",
    ],
  },
  {
    key: "quarterly" as SponsorInquiryBudget,
    name: "旗舰定制 · 场景实测与视频解剖",
    price: "¥25,000",
    unit: "/ 期",
    tagline: "最受欢迎 · 深度复现代码与动态演示",
    recommended: true,
    features: [
      "包含「标准期」全部基础权益与全渠道分发",
      "提供开源可运行 Demo 或 Benchmark 压测复现代码仓库",
      "动态 GIF / 视频级交互解剖与工程陷阱深度避坑指南",
      "量子基态首页焦点精选置顶推荐 7 天",
      "飞书周报 Headline 独家联合赞助专栏曝光",
      "赠送主理人朋友圈技术推荐一条",
    ],
  },
  {
    key: "launchpad" as SponsorInquiryBudget,
    name: "季度战略 · 演进专栏战略席位",
    price: "¥60,000",
    unit: "/ 季度 (3期)",
    tagline: "连续 3 期技术专题，建立长期心智壁垒",
    recommended: false,
    features: [
      "连续 3 期渐进式技术拆解（从单点工具到全流程落地）",
      "量子基态 DaaS / MCP Feed 内部私有 Agent 优先收录推荐",
      "优先受邀参与量子基态闭门技术智囊团（高管私享会）",
      "支持自定义排期窗口与发布节奏规划",
      "专属主理人沟通通道与季度 ROI 增长复盘",
    ],
  },
];

const TIERS_EN = [
  {
    key: "single" as SponsorInquiryBudget,
    name: "Standard · Deep Architectural Dissection",
    price: "$2,200",
    unit: "/ issue",
    tagline: "In-depth technical analysis and multi-channel penetration",
    recommended: false,
    features: [
      "3,000~5,000 word genuine sandbox test & architecture analysis",
      "Permanent placement on Quantara with long-term SEO authority",
      "Prominent objective editorial disclosure & custom reader benefits",
      "Multi-channel distribution (Feishu/Slack morning briefs & newsletter)",
      "High-res co-branded editorial cards and social infographics",
      "Full analytics report (PV, outbound clicks, retention)",
    ],
  },
  {
    key: "quarterly" as SponsorInquiryBudget,
    name: "Flagship · Scenario Stress-Test & Interactive Demo",
    price: "$3,600",
    unit: "/ issue",
    tagline: "Most Popular · Reproducible code & live benchmark demo",
    recommended: true,
    features: [
      "All standard tier benefits and omni-channel distribution",
      "Open-source runnable demo or reproducible benchmark repository",
      "Interactive GIFs/video dissections and engineering pitfall guides",
      "Quantara homepage top pinned spotlight for 7 days",
      "Exclusive Headline sponsorship placement in weekly executive brief",
      "Featured tech recommendation by chief editor",
    ],
  },
  {
    key: "launchpad" as SponsorInquiryBudget,
    name: "Strategic Quarter · 3-Part Progressive Series",
    price: "$8,800",
    unit: "/ quarter (3 issues)",
    tagline: "Continuous 3-part technical series, establishing lasting mindshare",
    recommended: false,
    features: [
      "3-part progressive technical series (from tooling to enterprise production)",
      "Priority recommendation in Quantara private DaaS & MCP agent feeds",
      "Priority invitation to Quantara Private Executive Council",
      "Flexible schedule reservation and custom release cadence",
      "Dedicated editor channel and quarterly ROI review",
    ],
  },
];

const PRINCIPLES_ZH = [
  {
    title: "原则一：主理人 100% 独立实测权",
    desc: "我们绝不接受任何公关通稿照搬。所有测评拆解必须基于真实 API、真实代码运行与全真压测。若存在架构瓶颈或适配局限，主理人团队将客观如实指出，协助读者做出最理性的工程选型。",
  },
  {
    title: "原则二：完全透明的商业披露",
    desc: "100% 公开透明是保护平台信誉与客户品牌声誉的唯一底线。所有商业赞助拆解文首均显式挂载独立客观声明卡片，绝不把广告伪装成独立收录，让读者的每一次阅读都充满确定性信任。",
  },
  {
    title: "原则三：读者专属确定性收益",
    desc: "合作方必须为量子基态社区技术读者提供切实的专属权益（如开发者算力礼包、专属折扣额度、优先内测白名单等），形成「平台深度背书 - 品牌精准获客 - 读者实质受益」的三方正向飞轮。",
  },
];

const PRINCIPLES_EN = [
  {
    title: "Principle 1: 100% Independent Hands-On Testing",
    desc: "Zero recycled PR copy. Every breakdown is built on real APIs, runnable code, and live pressure tests. If architectural bottlenecks or trade-offs exist, we state them objectively to help engineers make sound decisions.",
  },
  {
    title: "Principle 2: Uncompromising Transparent Disclosure",
    desc: "Full transparency is our bedrock. Every sponsored article features an explicit editorial disclosure header. We never disguise sponsored analyses as organic news, ensuring enduring reader trust.",
  },
  {
    title: "Principle 3: Tangible Benefits for Readers",
    desc: "Sponsors must provide meaningful benefits to developers (such as free compute credits, exclusive discounts, or early whitelist access), creating a healthy flywheel of platform credibility and client conversion.",
  },
];

export default function SponsorPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const metrics = isEn ? METRICS_EN : METRICS_ZH;
  const tiers = isEn ? TIERS_EN : TIERS_ZH;
  const principles = isEn ? PRINCIPLES_EN : PRINCIPLES_ZH;
  const { slots } = useLoaderData<typeof loader>();

  const [formData, setFormData] = useState<SponsorInquiryInput>({
    companyName: "",
    brandProduct: "",
    contactName: "",
    contactRole: "",
    contactEmail: "",
    contactWechat: "",
    budgetRange: "single",
    targetTimeline: "",
    briefNotes: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!formData.companyName.trim() || !formData.brandProduct.trim() || !formData.contactName.trim() || !formData.contactEmail.trim()) {
      setErrorMsg(isEn ? "Please fill in company name, product, contact name, and work email." : "请填写完整的企业名称、推广产品、联系人与工作邮箱");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/site/sponsor/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || (isEn ? "Submission failed, please try again later" : "提交意向失败，请稍后重试"));
      }

      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? "Network error. Please try again or email us directly." : "网络异常，请重试或直接通过商务邮箱联系"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-12">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-line-soft bg-surface p-6 sm:p-10 shadow-xs">
        <div className="inline-flex items-center rounded-full border border-gold-deep/30 bg-amber-soft/50 px-3.5 py-1 text-[11.5px] font-bold text-gold-deep tracking-wider uppercase">
          <span>{isEn ? "For Tier-1 AI Infrastructure & Developer Tools" : "面向顶级 AI 基础设施与开发者工具"}</span>
        </div>

        <h1 className="mt-4 font-serif text-[28px] font-bold leading-tight text-ink sm:text-[36px]">
          {isEn ? "Deep Technical Breakdowns · Media Kit & Business Partnerships" : "主理人独家深度拆解 · 商务合作与媒体手册"}
        </h1>

        <p className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-ink-3 sm:text-[15.5px]">
          {isEn ? (
            <>
              Zero superficial PR fluff. We insist on <strong className="text-ink">real sandbox stress-tests, architectural principles, and tangible developer benefits</strong> to bring maximum credibility and conversion depth to world-class AI models and developer platforms.
            </>
          ) : (
            <>
              我们拒绝粗制滥造的商业公关通稿，坚持以<strong className="text-ink">「全真环境实测 + 架构原理解析 + 读者专属实惠」</strong>为核心，为全球顶级大模型与开发者工具提供极具公信力与转化深度的专业技术拆解。
            </>
          )}
        </p>

        {/* Metric Highlights (4-Card Dashboard) */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-line-soft bg-surface-2/60 p-4"
            >
              <div className="font-serif text-[22px] font-bold text-gold-deep sm:text-[26px]">
                {m.value}
              </div>
              <div className="mt-1 text-[12.5px] font-semibold text-ink">
                {m.label}
              </div>
              <div className="mt-0.5 text-[11px] text-ink-4">
                {m.sub}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Editorial Principles */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-[22px] font-bold text-ink sm:text-[24px]">
            {isEn ? "Three Core Editorial Principles (Foundation of Trust)" : "三大核心编辑铁律（公信力基石）"}
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-3">
            {isEn
              ? "When B2B technical brands sponsor Quantara, they invest in genuine engineering authority and objective expertise. These three tenets keep our signal-to-noise ratio uncompromised:"
              : "B2B 技术品牌支付单期商业赞助，买的是主理人的权威背书与客观专业度。坚持三大铁律是我们内容保持高信噪比的立足之本："}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {principles.map((p) => (
            <div
              key={p.title}
              className="rounded-2xl border border-line-soft bg-surface p-5 sm:p-6 shadow-2xs"
            >
              <h3 className="font-serif text-[16px] font-bold text-ink">
                {p.title}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
                {p.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Sponsorship Tiers */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[18px]">🏷️</span>
            <h2 className="font-serif text-[22px] font-bold text-ink sm:text-[24px]">
              {isEn ? "Sponsorship Tiers & Rate Card" : "合作档位与刊例价格"}
            </h2>
          </div>
          <span className="text-[12px] text-ink-4">
            {isEn ? "Transparent pricing · Strictly capped slots per month" : "透明明码标价 · 严格控制单月排期数量"}
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {tiers.map((tier) => (
            <div
              key={tier.key}
              className={`relative flex flex-col justify-between rounded-2xl p-6 transition-all ${
                tier.recommended
                  ? "border-2 border-gold-deep bg-surface shadow-md"
                  : "border border-line-soft bg-surface shadow-xs"
              }`}
            >
              {tier.recommended && (
                <span className="absolute -top-3 right-5 rounded-full bg-gold-deep px-3 py-0.5 text-[11px] font-bold text-white shadow-xs">
                  {isEn ? "🌟 Top Choice for Most Partners" : "🌟 绝大多数合作伙伴首选"}
                </span>
              )}

              <div>
                <h3 className="font-serif text-[18px] font-bold text-ink">
                  {tier.name}
                </h3>
                <p className="mt-1 text-[12.5px] text-ink-3">
                  {tier.tagline}
                </p>

                <div className="my-4 flex items-baseline gap-1 border-b border-line-soft pb-4">
                  <span className="font-serif text-[28px] font-bold text-gold-deep">
                    {tier.price}
                  </span>
                  <span className="text-[13px] text-ink-4 font-medium">{tier.unit}</span>
                </div>

                <ul className="space-y-2.5 text-[12.5px] text-ink-2">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <span className="mt-0.5 text-accent shrink-0 font-bold">✓</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => {
                    setFormData((prev) => ({ ...prev, budgetRange: tier.key }));
                    const el = document.getElementById("inquiry-form");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`w-full rounded-xl py-2.5 text-[13px] font-semibold transition-all ${
                    tier.recommended
                      ? "bg-accent text-accent-contrast shadow-xs hover:opacity-90"
                      : "border border-line bg-surface-2 text-ink hover:bg-surface"
                  }`}
                >
                  {isEn ? "Select This Plan" : "选择此合作方案"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Feishu Newsletter Headline Monopoly Showcase */}
      <section className="relative overflow-hidden rounded-2xl border border-line-soft bg-surface p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="font-serif text-[20px] font-bold text-ink sm:text-[22px]">
            {isEn ? "Executive Brief Headline Monopoly (Prime Visibility)" : "飞书周报 Headline 独家冠名（黄金信噪比席位）"}
          </h2>
          <div className="inline-flex items-center rounded-full border border-gold-deep/30 bg-amber-soft/50 px-3 py-1 text-[11px] font-bold text-gold-deep">
            <span>{isEn ? "Only 1 Partner Per Month · Strict Exclusivity" : "单月仅限 1 家独家伙伴 · 绝对排他"}</span>
          </div>
        </div>

        <p className="mt-3 text-[13.5px] leading-relaxed text-ink-3 max-w-3xl">
          {isEn
            ? "Every Monday at 8:30 AM, reach 3,500+ enterprise morning standup channels and CTO desks at the premier Fold-1 position of our interactive card, establishing immediate mindshare among high-level technical decision-makers."
            : "每周一早上 8:30，在 3,500+ 企业飞书晨会群与 CTO 桌面的飞书交互卡片第一视觉落点（Fold-1 黄金位置），以独家技术联合呈现形态精准穿透高层技术决策者心智。"}
        </p>

        {/* Pricing & Key Highlights Grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-line-soft bg-surface-2/60 p-4">
            <div className="text-[12px] font-medium text-ink-4">{isEn ? "Monthly Headline" : "月度独家冠名刊例"}</div>
            <div className="mt-1 font-serif text-[24px] font-bold text-gold-deep">{isEn ? "$3,600" : "¥25,000"} <span className="text-[13px] font-normal text-ink-3">{isEn ? "/ month (4 issues)" : "/ 月 (4期)"}</span></div>
            <p className="mt-1 text-[11.5px] text-ink-3">{isEn ? "4 consecutive weeks of standup top co-branding, total monthly exclusivity" : "连续 4 周晨会群置顶联合呈现，单月垄断心智"}</p>
          </div>
          <div className="rounded-xl border border-line-soft bg-surface-2/60 p-4">
            <div className="text-[12px] font-medium text-ink-4">{isEn ? "Quarterly Strategic Monopoly" : "季度战略独家冠名"}</div>
            <div className="mt-1 font-serif text-[24px] font-bold text-gold-deep">{isEn ? "$9,800" : "¥68,000"} <span className="text-[13px] font-normal text-ink-3">{isEn ? "/ quarter (13 issues)" : "/ 季度 (13期)"}</span></div>
            <p className="mt-1 text-[11.5px] text-ink-3">{isEn ? "Uninterrupted quarterly endorsement + 1 complimentary deep dive dissection" : "全季度无断档技术背书，赠送 1 期主理人架构深度拆解"}</p>
          </div>
          <div className="rounded-xl border border-line-soft bg-surface-2/60 p-4">
            <div className="text-[12px] font-medium text-ink-4">{isEn ? "Full-Funnel Delivery Assurance" : "四重全链路交付保障"}</div>
            <div className="mt-1 text-[13px] font-semibold text-ink">{isEn ? "Card + Web + Attribution + Report" : "卡片 + 网页 + 归因 + 结案"}</div>
            <p className="mt-1 text-[11.5px] text-ink-3">{isEn ? "Dual-end click verification with monthly executive reach audit" : "双端独立点击防刷审计，月度提供高管触达分析报告"}</p>
          </div>
        </div>

        {/* Live Slots Schedule Calendar */}
        <div className="mt-7 border-t border-line-soft pt-5">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <h3 className="font-serif text-[15px] font-bold text-ink flex items-center gap-1.5">
              <span>🗓️</span>
              <span>{isEn ? "Upcoming Schedule & Slot Availability" : "未来档期席位实时排期"}</span>
            </h3>
            <span className="text-[11.5px] text-ink-4">
              {isEn ? "To protect editorial integrity, locked slots admit no competitive promos" : "为确保高信噪比，已锁定档期不可插入任何竞品商业推广"}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            {slots.length > 0 ? (
              slots.map((s) => {
                const isActive = s.status === "active";
                const isReserved = s.status === "reserved";
                const isAvailable = s.status === "available";

                return (
                  <div
                    key={s.slotKey}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all ${
                      isActive
                        ? "border-amber-500/40 bg-amber-500/5"
                        : isReserved
                          ? "border-zinc-500/30 bg-zinc-500/5"
                          : "border-emerald-500/40 bg-emerald-500/5 hover:border-emerald-500/60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[13px] font-bold text-ink">
                          {s.slotKey}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            isActive
                              ? "bg-amber-500/20 text-amber-500"
                              : isReserved
                                ? "bg-zinc-500/20 text-zinc-500"
                                : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {isActive
                            ? (isEn ? "Active · Filled" : "履约中 · 已满席")
                            : isReserved
                              ? (isEn ? "Reserved" : "商务锁定中")
                              : (isEn ? "Available" : "开放抢订")}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[11px] text-ink-3">
                        {isActive && s.sponsor
                          ? (isEn ? `Co-presented with ${s.sponsor.name}` : `已由 ${s.sponsor.name} 独家联合呈现`)
                          : isReserved
                            ? (isEn ? "Reserved by partner brand" : "已有意向品牌锁定商务排期")
                            : (isEn ? `$${Math.round(s.priceCny / 7)} · 4-week run` : `刊例 ¥${s.priceCny.toLocaleString()} · 4周连推`)}
                      </div>
                    </div>

                    <div className="mt-3">
                      {isAvailable ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              budgetRange: s.periodType === "quarterly" ? "launchpad" : "quarterly",
                              targetTimeline: s.slotKey,
                              briefNotes: isEn ? `Reserve Headline Slot: ${s.slotKey}` : `拟预订【飞书周报 Headline 独家冠名】档期：${s.slotKey}`,
                            }));
                            const el = document.getElementById("inquiry-form");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="w-full rounded-lg bg-emerald-600 py-1.5 text-[11.5px] font-semibold text-white transition-all hover:bg-emerald-500 shadow-xs"
                        >
                          {isEn ? "Reserve Slot ↗" : "立即抢订此档期 ↗"}
                        </button>
                      ) : (
                        <div className="text-center text-[11px] text-ink-4 py-1">
                          {isEn ? "Slot Locked" : "席位已锁定"}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-full py-4 text-center text-[12px] text-ink-4">
                {isEn ? "No public slots listed. Contact us via inquiry form below." : "暂无公开排期，请直接在下方意向表单咨询商务排期"}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. Partnership Process (4-Step Pipeline) */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-[22px] font-bold text-ink sm:text-[24px]">
            {isEn ? "Partnership Process" : "合作对接与交付全流程"}
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-3">
            {isEn ? "Transparent 4-step workflow from initial evaluation to multi-channel deployment." : "从技术预审到全渠道分发的标准化透明对接体系"}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line-soft bg-surface p-5 shadow-2xs">
            <span className="font-mono text-[14px] font-bold text-accent">01.</span>
            <h3 className="mt-2 text-[15px] font-bold text-ink">{isEn ? "Submit Inquiry" : "在线提交意向"}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
              {isEn ? "Complete the inquiry form below with product specs and target schedule." : "填写本页表单，明确技术产品特性与期望发布排期。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-5 shadow-2xs">
            <span className="font-mono text-[14px] font-bold text-accent">02.</span>
            <h3 className="mt-2 text-[15px] font-bold text-ink">{isEn ? "Review & Sandbox Access" : "技术预审与环境对接"}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
              {isEn ? "Chief editor connects within 24h to connect sandbox environment and APIs." : "主理人将在 24 小时内加微沟通，提供开发者实测环境或 API Key。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-5 shadow-2xs">
            <span className="font-mono text-[14px] font-bold text-accent">03.</span>
            <h3 className="mt-2 text-[15px] font-bold text-ink">{isEn ? "Hands-On Stress Test" : "全真环境实测撰写"}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
              {isEn ? "Editorial team constructs real test scenarios, architecture charts and review." : "由主理人团队独立构建场景实测、梳理架构图并撰写深度拆解稿。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-5 shadow-2xs">
            <span className="font-mono text-[14px] font-bold text-accent">04.</span>
            <h3 className="mt-2 text-[15px] font-bold text-ink">{isEn ? "Publication & Analytics" : "审校发布与数据交付"}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
              {isEn ? "Report is distributed across all channels with full tracking analytics report." : "技术事实确认后全渠道分发，结案提供完整 ROI 点击追踪报表。"}
            </p>
          </div>
        </div>
      </section>

      {/* 6. Balanced Bottom Grid: Inquiry Form (7 cols) + Direct Contact (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Inquiry Form */}
        <div id="inquiry-form" className="lg:col-span-7 rounded-2xl border border-line-soft bg-surface p-6 sm:p-8 shadow-xs scroll-mt-10">
          <h2 className="font-serif text-[22px] font-bold text-ink sm:text-[24px]">
            {isEn ? "Submit Partnership Inquiry" : "提交商业合作意向"}
          </h2>
          <p className="mt-1.5 text-[13px] text-ink-3">
            {isEn
              ? "Fill out the form below. The curator will connect via WeChat or email within 24 hours to coordinate."
              : "填写下方表单，主理人团队将在 24 小时内通过微信或工作邮箱与您取得联系。"}
          </p>

          {submitted ? (
            <div className="mt-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
              <div className="text-[28px] mb-2">🎉</div>
              <h3 className="font-serif text-[18px] font-bold text-emerald-800 dark:text-emerald-200">
                {isEn ? "Inquiry Received Successfully!" : "合作意向已成功送达！"}
              </h3>
              <p className="mt-2 text-[13px] text-ink-2 max-w-md mx-auto">
                {isEn
                  ? "Thank you for reaching out. Our team will review the product details and contact you via WeChat/email within 24 hours."
                  : "感谢您的信任！主理人团队将尽快完成产品技术预审，并在 24 小时内通过微信与您沟通排期与实测环境对接。"}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {errorMsg && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[12.5px] text-red-600 dark:text-red-400">
                  {errorMsg}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Company / Organization " : "企业 / 机构全称 "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isEn ? "e.g. Cloudflare, Inc." : "如：智谱清言、云端网络"}
                    value={formData.companyName}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Product to Break Down " : "拟推广 / 拆解产品 "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isEn ? "e.g. Workers AI, Milvus 2.4" : "如：Workers AI, Milvus 2.4"}
                    value={formData.brandProduct}
                    onChange={(e) => setFormData({ ...formData, brandProduct: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Contact Name " : "联系人称谓 "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isEn ? "e.g. Sarah / Alex Lee" : "如：李先生 / Sarah"}
                    value={formData.contactName}
                    onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Title / Role" : "职务 / 角色"}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? "e.g. Head of DevRel / CMO" : "如：市场总监 / 开发者负责人"}
                    value={formData.contactRole || ""}
                    onChange={(e) => setFormData({ ...formData, contactRole: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Messaging ID (WeChat / Telegram)" : "微信号 (首选推荐)"}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? "For instant follow-up" : "方便主理人快速对接"}
                    value={formData.contactWechat || ""}
                    onChange={(e) => setFormData({ ...formData, contactWechat: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Work Email " : "工作邮箱 "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={formData.contactEmail}
                    onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    {isEn ? "Preferred Plan" : "合作档位意向"}
                  </label>
                  <select
                    value={formData.budgetRange}
                    onChange={(e) => setFormData({ ...formData, budgetRange: e.target.value as SponsorInquiryBudget })}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  >
                    <option value="single">{isEn ? "Standard · Deep Architectural Dissection ($2,200 / ¥15,000)" : "标准期 · 深度架构拆解 (¥15,000)"}</option>
                    <option value="quarterly">{isEn ? "Flagship · Hands-On Stress Test ($3,600 / ¥25,000)" : "旗舰定制 · 场景实测与视频解剖 (¥25,000)"}</option>
                    <option value="launchpad">{isEn ? "Quarterly Strategic Monopoly ($8,800 / ¥60,000)" : "季度战略 · 演进专栏战略席位 (¥60,000)"}</option>
                    <option value="custom">{isEn ? "Custom Enterprise Solution" : "定制非标合作需求"}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink mb-1">
                  {isEn ? "Desired Release Window" : "期望发布时间窗口"}
                </label>
                <input
                  type="text"
                  placeholder={isEn ? "e.g. Mid-November, post-launch week" : "如：11月中旬、新品发布会次周"}
                  value={formData.targetTimeline || ""}
                  onChange={(e) => setFormData({ ...formData, targetTimeline: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink mb-1">
                  {isEn ? "Additional Notes & Requirements" : "合作需求与侧重点补充说明"}
                </label>
                <textarea
                  rows={3}
                  placeholder={isEn ? "e.g. Highlight concurrency throughput, migration comparison, or developer free compute credits..." : "如：重点突出高并发吞吐能力、与旧架构的迁移对比、或希望向读者提供专属算力礼包等..."}
                  value={formData.briefNotes || ""}
                  onChange={(e) => setFormData({ ...formData, briefNotes: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span className="text-[12px] text-ink-4">
                  {isEn ? "* Submission confirms agreement to independent testing & disclosure" : "* 提交即视为认可主理人独立实测权与透明披露原则"}
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-accent px-6 py-2.5 text-[13.5px] font-bold text-accent-contrast shadow-sm transition-all hover:opacity-90 active:scale-95 disabled:opacity-50"
                >
                  {submitting ? (isEn ? "Submitting..." : "提交中...") : (isEn ? "Submit Inquiry →" : "提交合作意向 →")}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right Column: Direct Contact & Why Quantara */}
        <div className="lg:col-span-5 space-y-6">
          {/* Direct Contact Card */}
          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs">
            <h3 className="font-serif text-[17px] font-bold text-ink">
              {isEn ? "Direct Business Contact" : "商务直通车"}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              {isEn ? "Direct channels to the Quantara editorial and business team." : "主理人商务直达通道，欢迎加微或邮件沟通。"}
            </p>

            <div className="mt-5 space-y-3.5 text-[13px]">
              <div className="rounded-xl border border-line-soft bg-surface-2/60 p-3">
                <div className="text-[11.5px] font-medium text-ink-4">{isEn ? "Business Email:" : "商务工作邮箱："}</div>
                <div className="mt-0.5 font-mono text-[14px] font-bold text-accent selection:bg-accent-soft">
                  sponsor@quantara.ai
                </div>
              </div>

              <div className="rounded-xl border border-line-soft bg-surface-2/60 p-3">
                <div className="text-[11.5px] font-medium text-ink-4">{isEn ? "Curator WeChat:" : "主理人商务微信："}</div>
                <div className="mt-0.5 font-mono text-[14px] font-bold text-ink selection:bg-amber-soft">
                  quantara_partner
                </div>
                <div className="mt-1 text-[11px] text-ink-4">
                  {isEn ? "(Please include 'Brand + Sponsorship' in request)" : "（添加时请注明「品牌名称 + 赞助咨询」）"}
                </div>
              </div>
            </div>
          </div>

          {/* Why Quantara Card */}
          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs">
            <h3 className="font-serif text-[17px] font-bold text-ink">
              {isEn ? "Why Top Teams Choose Quantara" : "为什么顶级团队选择量子基态？"}
            </h3>
            <div className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-ink-3">
              <p>
                {isEn
                  ? "We never publish generic PR wire copy. Every analysis is produced directly by senior engineers diving into raw technical mechanics."
                  : "我们不做“泛泛而谈”的快讯通稿，每篇拆解都由实战经验丰富的工程师主理人亲自操刀，深挖技术本质。"}
              </p>
              <p className="border-t border-line-soft pt-2.5 text-[12px] text-ink-4">
                {isEn
                  ? "Our high signal-to-noise ratio attracts senior architects and engineering leads with purchasing power, helping outstanding infrastructure tools find their core technical believers."
                  : "高信噪比的内容调性吸引了真正具有工程选型权与采购决策权的高净值受众，帮助优秀的基础设施工具找到第一批忠实技术信徒。"}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
