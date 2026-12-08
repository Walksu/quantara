import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import type { Route } from "./+types/council";
import { SITE } from "@aihot/industry/site";
import type {
  CouncilApplicationInput,
  CouncilMemoSummary,
  CouncilSeatTier,
  CouncilSessionItem,
} from "@aihot/contracts/council";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { beijingDate } from "../lib/format";
import { IconCheck, IconDoc, IconUsers } from "../components/icons";
import { localeFromPathname } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";

export async function loader({ request }: Route.LoaderArgs) {
  const cookie = request.headers.get("cookie") || "";
  let sessions: CouncilSessionItem[] = [];
  let memos: CouncilMemoSummary[] = [];
  let isCouncilMember = false;

  try {
    const [sessRes, memoRes, profRes] = await Promise.all([
      apiGet<{ items: CouncilSessionItem[] }>("/api/site/council/sessions/upcoming", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => ({ items: [] })),
      apiGet<{ items: CouncilMemoSummary[]; isCouncilMember: boolean }>(
        "/api/site/council/memos",
        {
          signal: request.signal,
          headers: { cookie },
        }
      ).catch(() => ({ items: [], isCouncilMember: false })),
      apiGet<{ isCouncilMember: boolean }>("/api/site/council/profile", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => ({ isCouncilMember: false })),
    ]);

    sessions = sessRes.items || [];
    memos = memoRes.items || [];
    isCouncilMember = Boolean(profRes.isCouncilMember);
  } catch {
    // Non-blocking fallback
  }

  return { sessions, memos, isCouncilMember };
}

export function meta({ location }: { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  return pageMeta({
    title: isEn
      ? `Executive Private Council & Advisory — ${SITE.name}`
      : `高管闭门私享智囊团 (Private Council) — ${SITE.nameZh}`,
    description: isEn
      ? `Exclusive closed-door advisory network for CTOs, AI unicorn founders, cloud VPs, and venture partners. Strictly adheres to the Chatham House Rule.`
      : `面向 CTO、AI 独角兽创始人、算力大厂 VP 与投资机构合伙人的专属私享智囊网络。严格遵循《查塔姆研究所公约 (Chatham House Rule)》，专注深水区技术选型避坑与战略推演。`,
    path: isEn ? "/en/council" : "/council",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

export default function CouncilPage() {
  const { sessions, memos, isCouncilMember } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";

  // Application form state
  const [applicantName, setApplicantName] = useState("");
  const [applicantCompany, setApplicantCompany] = useState("");
  const [applicantTitle, setApplicantTitle] = useState("");
  const [seatTierInterest, setSeatTierInterest] = useState<CouncilSeatTier>("corporate");
  const [phone, setPhone] = useState("");
  const [wechat, setWechat] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [referrerName, setReferrerName] = useState("");
  const [coreChallenges, setCoreChallenges] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    const payload: CouncilApplicationInput = {
      applicantName: applicantName.trim(),
      applicantCompany: applicantCompany.trim(),
      applicantTitle: applicantTitle.trim(),
      seatTierInterest,
      phone: phone.trim(),
      wechat: wechat.trim() || undefined,
      workEmail: workEmail.trim(),
      referrerName: referrerName.trim() || undefined,
      coreChallenges: coreChallenges.trim(),
    };

    try {
      const res = await fetch("/api/site/council/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || data.message || (isEn ? "Failed to submit application" : "申请提交失败"));
      }
      setSubmittedAppId(data.application?.id || "capp_confirmed");
    } catch (err: any) {
      setSubmitError(err.message || (isEn ? "Network request failed, please retry" : "网络请求异常，请稍后重试"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Council Member Portal Direct Access Bar (if already member) */}
      {isCouncilMember && (
        <div className="mb-8 flex items-center justify-between rounded-2xl border border-gold-deep/50 bg-gradient-to-r from-amber-500/20 via-surface-1 to-surface-1 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-[14px] font-bold text-ink">
                {isEn ? "Welcome Back, Distinguished Council Member" : "尊敬的智囊团理事，欢迎回来"}
              </p>
              <p className="text-[12px] text-ink-3">
                {isEn
                  ? "You have one-click seat locking, 1-on-1 architecture advisory reservations, and unredacted confidential memo access."
                  : "您享有闭门席位一键锁定、主理人 1-on-1 架构咨询预约与绝密 Memo 全文阅览权限"}
              </p>
            </div>
          </div>
          <Link
            to={isEn ? "/en/council/portal" : "/council/portal"}
            className="rounded-xl bg-gold-deep px-4 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-gold-deep/90 transition-transform"
          >
            {isEn ? "Enter Council Portal →" : "进入理事专属门户 →"}
          </Link>
        </div>
      )}

      {/* Hero Showcase (Refined Editorial Quiet Luxury) */}
      <div className="relative overflow-hidden rounded-2xl border border-line-soft bg-surface p-8 sm:p-12 lg:p-14 text-center shadow-xs">
        {/* Subtle decorative background ambient glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 size-96 rounded-full bg-gold-deep/5 blur-3xl" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold-deep/30 bg-amber-soft/50 px-3.5 py-1 text-[11.5px] font-bold text-gold-deep tracking-wider uppercase">
            <span>Quantara Private Council & Executive Advisory</span>
          </div>

          <h1 className="mt-5 font-serif text-[30px] font-bold tracking-tight text-ink sm:text-[40px] lg:text-[46px] leading-[1.25] max-w-4xl mx-auto">
            {isEn ? "Executive Private Council & Technical Strategy Advisory" : "高管闭门私享智囊团与技术战略顾问"}
          </h1>

          <p className="mx-auto mt-4 max-w-3xl text-[14.5px] leading-relaxed text-ink-3 sm:text-[16px]">
            {isEn
              ? "A top-tier confidential network for enterprise CTOs, AI unicorn founders, hyperscaler VPs, and venture partners. Moving beyond PR fluff and leaderboard noise to tackle real-world cluster failure rates, multi-agent deadlocks, and architecture pitfalls."
              : "面向科技企业 CTO、AI 独角兽创始人、算力大厂 VP 与科技投资机构合伙人的顶层闭门网络。拒绝公关通稿与浮躁刷榜，专注推演万卡集群真实掉线率、多 Agent 生产死锁断层与前沿架构避坑。"}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <a
              href="#apply-section"
              className="rounded-xl bg-accent px-6 py-3 text-[13.5px] font-semibold text-accent-contrast shadow-xs transition-opacity hover:opacity-90"
            >
              {isEn ? "Apply for Council Seat →" : "申请准入席位 (Apply for Council) →"}
            </a>
            <a
              href="#sessions-section"
              className="rounded-xl border border-line bg-surface-2 px-5 py-3 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface hover:border-line-strong"
            >
              {isEn ? "View Upcoming Sessions" : "查阅闭门会期排期"}
            </a>
          </div>
        </div>
      </div>

      {/* Chatham House Rule Pact Card (Authoritative Security Seal) */}
      <div className="mt-8 overflow-hidden rounded-2xl border border-gold-deep/30 bg-surface p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-gold-deep font-serif font-bold text-[18px]">
            §
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-serif text-[17px] font-bold text-ink">
                {isEn ? "Chatham House Rule" : "查塔姆研究所规则 (Chatham House Rule)"}
              </span>
              <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-deep">
                {isEn ? "Strict Confidentiality Pact" : "绝对保密公约"}
              </span>
            </div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2 italic font-serif">
              {isEn
                ? "“Participants are free to use the information received, but neither the identity nor the affiliation of the speaker(s), nor that of any other participant, may be revealed.”"
                : "“参会人员可以自由使用闭门讨论中所获取的行业洞察与技术见解，但绝对不得透露任何发言者及其所属机构的身份信息。”"}
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-4">
              {isEn
                ? "Recording devices are strictly prohibited during closed-door salons. Internal strategic memos are de-identified with unique forensic steganographic watermarks per member."
                : "闭门沙龙全程禁止录音录像，内部战略 Memo 统一去标识化，并嵌入每位理事专属数字防伪盲水印。"}
            </p>
          </div>
        </div>
      </div>

      {/* 4 Core Pillars Matrix */}
      <div className="mt-14">
        <div className="text-center">
          <h2 className="font-serif text-[24px] font-bold text-ink sm:text-[28px]">
            {isEn ? "Four Core Council Privileges" : "智囊团四大核心专属权益"}
          </h2>
          <p className="mt-1.5 text-[13.5px] text-ink-3">
            {isEn
              ? "Providing 24/7 strategic backing for technology leaders through intellectual leverage, confidential salons, and executive advisory."
              : "以智力杠杆、保密沙龙与决策背书为核心，为技术领袖提供全天候战略护航"}
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs transition-all hover:border-line-strong hover:shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-soft text-gold-deep text-[16px] mb-3">
              🍷
            </div>
            <h3 className="font-serif text-[16.5px] font-bold text-ink">
              {isEn ? "Quarterly Closed-Door Salons" : "季度线下闭门私享沙龙"}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              {isEn
                ? "Held quarterly as private dinners or scenario simulations. Strictly capped at 16–18 seats for unfiltered peer debriefs."
                : "每季度一期，线下私密晚宴或闭门推演。严格限额 16~18 席，同行高管无保留拆解选型血泪。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs transition-all hover:border-line-strong hover:shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-soft text-gold-deep text-[16px] mb-3">
              📑
            </div>
            <h3 className="font-serif text-[16.5px] font-bold text-ink">
              {isEn ? "Confidential Strategic Memos" : "绝密闭门战略 Memo"}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              {isEn
                ? "Unpublished executive memos revealing real compute utilization benchmarks, cost reduction models, and multi-agent topologies."
                : "不对外公开发行的内部决策参考备忘录，披露真实的算力利用率底牌、降本模型与多 Agent 架构图。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs transition-all hover:border-line-strong hover:shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-soft text-gold-deep text-[16px] mb-3">
              ⏱️
            </div>
            <h3 className="font-serif text-[16.5px] font-bold text-ink">
              {isEn ? "1-on-1 Architecture Advisory" : "1-on-1 架构咨询工时"}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              {isEn
                ? "4–12 annual hours of direct consultations with chief architects, agent pipeline audits, and technical diligence."
                : "全年 4~12 小时主理人及特邀首席架构师一对一深度问诊、自研 Agent 流程代码审查与技术尽调。"}
            </p>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-6 shadow-xs transition-all hover:border-line-strong hover:shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-soft text-gold-deep text-[16px] mb-3">
              🤝
            </div>
            <h3 className="font-serif text-[16.5px] font-bold text-ink">
              {isEn ? "Executive Decision Network" : "决策者高保真私享网络"}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              {isEn
                ? "A high-trust nexus across hyperscalers and unicorns for GPU capacity syndication, tech leadership referrals, and joint DD."
                : "跨越大厂与独角兽的高阶人脉中枢，算力卡资源拆借互通、团队技术合伙人引介与联合尽调。"}
            </p>
          </div>
        </div>
      </div>

      {/* Closed-Door Sessions Section */}
      <div id="sessions-section" className="mt-20">
        <div className="flex items-baseline justify-between border-b border-line pb-4">
          <div>
            <h2 className="font-serif text-[24px] font-bold text-ink">
              {isEn ? "Closed-Door Sessions & Agenda Schedule" : "闭门研讨会期排期与议题大纲"}
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">
              {isEn ? "Strictly capped closed simulations, restricted to verified council members." : "严格限额封闭式推演，仅限已核准席位的高管出席"}
            </p>
          </div>
          <span className="text-[12px] text-ink-4">
            {isEn ? `${sessions.length} Sessions Total` : `共 ${sessions.length} 期会期`}
          </span>
        </div>

        <div className="mt-6 space-y-6">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="rounded-2xl border border-line bg-surface-1 p-6 sm:p-8 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full bg-gold-deep px-3 py-0.5 text-[12px] font-bold text-white">
                    SESSION #{sess.sessionNo}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      sess.status === "upcoming"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-surface-3 text-ink-4"
                    }`}
                  >
                    {sess.status === "upcoming"
                      ? isEn ? "🟢 Seats Open" : "🟢 席位开放中"
                      : isEn ? "Concluded" : "已圆满结束"}
                  </span>
                </div>
                <div className="text-[13px] text-ink-3">
                  📍 {sess.location} · {isEn ? "Scheduled: " : "召开时间："}{beijingDate(sess.scheduledAt)}
                </div>
              </div>

              <h3 className="mt-3 font-serif text-[20px] font-bold text-ink sm:text-[22px]">
                {sess.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
                <b>{isEn ? "Core Topic: " : "核心议题："}</b>{sess.topic}
              </p>

              {/* Agenda items */}
              {sess.agenda && sess.agenda.length > 0 && (
                <div className="mt-5 rounded-xl border border-line-soft bg-surface-2 p-4">
                  <h4 className="text-[12px] font-bold text-gold-deep uppercase tracking-wider mb-2">
                    {isEn ? "Session Simulation Agenda" : "闭门日程推演安排"}
                  </h4>
                  <div className="space-y-1.5 text-[12.5px] text-ink-2">
                    {sess.agenda.map((ag, idx) => (
                      <div key={idx} className="flex items-start gap-3">
                        <span className="font-mono text-ink-4 shrink-0">{ag.time}</span>
                        <span>{ag.activity} {ag.speaker ? `(${ag.speaker})` : ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Seat reservation status */}
              <div className="mt-5 flex flex-wrap items-center justify-between border-t border-line-soft pt-4 gap-4">
                <div className="text-[13px] text-ink-3">
                  {isEn ? "Seat Limit: " : "席位限额："}
                  <span className="font-bold text-ink">
                    {sess.confirmedSeats} / {sess.maxSeats} {isEn ? "Seats" : "席"}
                  </span>
                  {sess.status === "upcoming" && (
                    <span className="ml-2 text-gold-deep font-semibold">
                      {isEn
                        ? `(${sess.maxSeats - sess.confirmedSeats} seats remaining)`
                        : `(仅余 ${sess.maxSeats - sess.confirmedSeats} 席)`}
                    </span>
                  )}
                </div>

                {isCouncilMember ? (
                  <Link
                    to={isEn ? "/en/council/portal" : "/council/portal"}
                    className="rounded-xl bg-gold-deep px-4 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-gold-deep/90"
                  >
                    {isEn ? "Lock Attendance in Portal →" : "在理事门户锁定出席席位 →"}
                  </Link>
                ) : (
                  <a
                    href="#apply-section"
                    className="rounded-xl bg-ink px-4 py-2 text-[13px] font-medium text-bg shadow-xs hover:opacity-90"
                  >
                    {isEn ? "Apply for Admission →" : "申请准入资格 →"}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Confidential Memos Preview with Blur Lock */}
      <div className="mt-20">
        <div className="text-center">
          <span className="rounded-full bg-gold-deep/15 border border-gold-deep/30 px-3 py-1 text-[11px] font-bold text-gold-deep">
            CONFIDENTIAL MEMORANDUMS
          </span>
          <h2 className="mt-3 font-serif text-[24px] font-bold text-ink sm:text-[30px]">
            {isEn ? "Confidential Strategic Memo Archives" : "绝密战略 Memo 内部归档"}
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-3">
            {isEn
              ? "Compiled from core takeaways of executive salons, restricted to verified council members."
              : "基于历届闭门私享研讨核心结论编撰，仅限通过资格审查的智囊团理事鉴权阅读"}
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {memos.map((memo) => (
            <div
              key={memo.id}
              className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface-1 p-6 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between text-[12px] text-ink-4">
                  <span>{isEn ? "Internal Confidential Memo" : "内部绝密备忘录"}</span>
                  <span>{isEn ? `~${memo.readingMinutes} min read` : `约 ${memo.readingMinutes} 分钟通读`}</span>
                </div>
                <h3 className="mt-2 font-serif text-[18px] font-bold text-ink leading-snug">
                  {memo.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-3 line-clamp-3">
                  {memo.summary}
                </p>

                {/* Key takeaways pills */}
                {memo.keyTakeaways && memo.keyTakeaways.length > 0 && (
                  <div className="mt-4 space-y-1.5 border-t border-line-soft pt-3">
                    {memo.keyTakeaways.slice(0, 2).map((tk, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-[12px] text-ink-2">
                        <IconCheck className="size-3.5 shrink-0 text-gold-deep" />
                        <span className="truncate">{tk}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Locked Blur / Action bar */}
              <div className="mt-6 border-t border-line-soft pt-4 flex items-center justify-between">
                <span className="text-[12px] text-ink-4">
                  {isEn ? "Protected by Chatham House Rule" : "受查塔姆公约保护"}
                </span>
                {isCouncilMember ? (
                  <Link
                    to={isEn ? "/en/council/portal" : "/council/portal"}
                    className="text-[13px] font-bold text-gold-deep hover:underline"
                  >
                    {isEn ? "Enter Portal to Read Full Memo →" : "进入门户阅读全文 →"}
                  </Link>
                ) : (
                  <span className="text-[12px] font-semibold text-gold-deep">
                    {isEn ? "Member Verification Required" : "仅限理事鉴权"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Seat Tier Pricing Matrix */}
      <div className="mt-20">
        <div className="text-center">
          <h2 className="font-serif text-[26px] font-bold text-ink sm:text-[32px]">
            {isEn ? "Council Seats & Annual Memberships" : "智囊团席位与年框方案"}
          </h2>
          <p className="mt-2 text-[14px] text-ink-3">
            {isEn
              ? "Annual capacity is strictly capped to guarantee high signal-to-noise ratio and peer purity."
              : "每年严格限制席位总数，保障闭门研讨的最高信噪比与同行认知纯度"}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {/* Plan 1: Fellow */}
          <div className="flex flex-col justify-between rounded-3xl border border-line bg-surface-1 p-7 shadow-xs">
            <div>
              <span className="rounded-full bg-surface-3 px-3 py-1 text-[12px] font-bold text-ink">
                {isEn ? "Fellow Seat (Individual Expert)" : "个人专家理事 (Fellow)"}
              </span>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-serif text-[32px] font-bold text-ink">
                  {isEn ? "$2,999" : "¥19,999"}
                </span>
                <span className="text-[13px] text-ink-4">{isEn ? "/ yr" : "/ 年"}</span>
              </div>
              <p className="mt-2 text-[13px] text-ink-3">
                {isEn
                  ? "For distinguished technology leaders, independent principal architects, and senior AI scientists."
                  : "面向知名技术领袖、独立首席架构师与资深算法科学家个人。"}
              </p>

              <ul className="mt-6 space-y-3 text-[13px] text-ink-2 border-t border-line-soft pt-4">
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "1 seat at 4 annual offline closed-door salons & private dinners" : "全年 4 场线下闭门私享沙龙晚宴单人席位"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "Full access to all confidential strategic memos & internal reports" : "历期绝密战略 Memo 内部报告阅览权限"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? <><b>4 annual hours</b> of 1-on-1 architecture advisory</> : <>每年 <b>4 小时</b> 主理人 1-on-1 架构问诊工时</>}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "Complimentary PRO Annual Membership included" : "全量赠送 PRO 个人版年卡会员权益"}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              <a
                href="#apply-section"
                onClick={() => setSeatTierInterest("fellow")}
                className="block w-full text-center rounded-xl bg-surface-3 py-3 text-[13px] font-semibold text-ink hover:bg-surface-4 transition-colors"
              >
                {isEn ? "Apply for Fellow Seat" : "申请此席位"}
              </a>
            </div>
          </div>

          {/* Plan 2: Corporate (Recommended) */}
          <div className="relative flex flex-col justify-between rounded-3xl border-2 border-gold-deep bg-gradient-to-b from-amber-500/10 via-surface-1 to-surface-1 p-7 shadow-xl">
            <div className="absolute top-0 right-0 rounded-bl-xl bg-gold-deep px-3 py-1 text-[11px] font-bold text-white uppercase tracking-wider">
              {isEn ? "Most Popular for Executives" : "高管企业首选"}
            </div>
            <div>
              <span className="rounded-full bg-gold-deep/20 border border-gold-deep/30 px-3 py-1 text-[12px] font-bold text-gold-deep">
                {isEn ? "Corporate Seat (Institutional)" : "机构企业理事 (Corporate Seat)"}
              </span>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-serif text-[32px] font-bold text-gold-deep">
                  {isEn ? "$7,499" : "¥49,999"}
                </span>
                <span className="text-[13px] text-ink-4">{isEn ? "/ yr" : "/ 年"}</span>
              </div>
              <p className="mt-2 text-[13px] text-ink-3">
                {isEn
                  ? "For AI unicorn executives, tech public company leaders, and core engineering directors."
                  : "面向 AI 独角兽、科技上市公司高管及技术中台核心决策层。"}
              </p>

              <ul className="mt-6 space-y-3 text-[13px] text-ink-2 border-t border-line-soft pt-4">
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-gold-deep" />
                  <span>{isEn ? <><b>2 executive seats</b> at quarterly closed-door salons</> : <>每季度 <b>2 位高管</b> 闭门私享沙龙出席席位</>}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-gold-deep" />
                  <span>{isEn ? "Full team access to all annual research whitepapers & packs" : "全团队畅读历年全部重磅白皮书与资产包"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-gold-deep" />
                  <span>{isEn ? <><b>8 annual hours</b> of 1-on-1 architecture review & deep dive</> : <>每年 <b>8 小时</b> 主理人 1-on-1 架构深度评审工时</>}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-gold-deep" />
                  <span>{isEn ? "Enterprise DaaS / MCP API Key included (100 QPM)" : "赠送企业级 DaaS / MCP API 最高权限 Key (100 QPM)"}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              <a
                href="#apply-section"
                onClick={() => setSeatTierInterest("corporate")}
                className="block w-full text-center rounded-xl bg-gold-deep py-3 text-[13px] font-bold text-white hover:bg-gold-deep/90 transition-transform shadow-sm"
              >
                {isEn ? "Apply for Corporate Seat" : "优先申请企业席位"}
              </a>
            </div>
          </div>

          {/* Plan 3: Advisory Partner */}
          <div className="flex flex-col justify-between rounded-3xl border border-line bg-surface-1 p-7 shadow-xs">
            <div>
              <span className="rounded-full bg-surface-3 px-3 py-1 text-[12px] font-bold text-ink">
                {isEn ? "Advisory Partner (Strategic Retainer)" : "战略顾问年框 (Advisory Partner)"}
              </span>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-serif text-[32px] font-bold text-ink">
                  {isEn ? "$14,999+" : "¥99,999+"}
                </span>
                <span className="text-[13px] text-ink-4">{isEn ? "/ yr" : "/ 年"}</span>
              </div>
              <p className="mt-2 text-[13px] text-ink-3">
                {isEn
                  ? "Deep strategic alignment providing continuous architecture oversight and ecosystem incubation."
                  : "深度战略绑定，为主理人与机构提供持续架构监督与生态孵化支持。"}
              </p>

              <ul className="mt-6 space-y-3 text-[13px] text-ink-2 border-t border-line-soft pt-4">
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? <><b>12 annual hours</b> of dedicated advisory (tech DD / architecture review)</> : <>每年 <b>12 小时</b> 专属顾问工时 (技术尽调 / 方案评审)</>}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "1 customized on-site corporate closed-door workshop" : "定制企业内训闭门研讨场次 (1 场专场)"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "Priority sponsor alignment & ecosystem co-announcements" : "全域媒体手册赞助优先推荐与生态联合发版"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <IconCheck className="size-4 shrink-0 text-ink" />
                  <span>{isEn ? "Direct VIP advisory channel with instant response" : "专属微信战略顾问 VIP 智囊小群实时答疑"}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              <a
                href="#apply-section"
                onClick={() => setSeatTierInterest("advisory_partner")}
                className="block w-full text-center rounded-xl bg-surface-3 py-3 text-[13px] font-semibold text-ink hover:bg-surface-4 transition-colors"
              >
                {isEn ? "Request Advisory Consultation" : "定制战略顾问沟通"}
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Online Application Form Section */}
      <div id="apply-section" className="mt-24 rounded-3xl border border-line bg-surface-1 p-8 sm:p-12 shadow-sm">
        <div className="max-w-2xl mx-auto text-center">
          <span className="text-2xl">✍️</span>
          <h2 className="mt-2 font-serif text-[26px] font-bold text-ink sm:text-[30px]">
            {isEn ? `Apply to Join ${SITE.name} Private Council` : "申请加入量子基态私享智囊团"}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-3">
            {isEn
              ? "Please provide verified enterprise credentials and technical focus areas. Our secretariat will conduct verification within 1 business day and contact you."
              : "请真实填写您的企业职务与当前技术关切。主理人团队将在 1 个工作日内完成背景核实，并由秘书处专人与您取得联络。"}
          </p>
        </div>

        {submittedAppId ? (
          <div className="mt-8 max-w-lg mx-auto rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-8 text-center">
            <span className="text-4xl">🎉</span>
            <h3 className="mt-3 font-serif text-[20px] font-bold text-emerald-700 dark:text-emerald-300">
              {isEn ? "Application Successfully Received" : "入会意向申请已成功受理"}
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
              {isEn ? "Application Reference: " : "申请受理编号："}
              <span className="font-mono font-bold text-ink">{submittedAppId}</span>
            </p>
            <p className="mt-2 text-[13px] text-ink-3">
              {isEn
                ? "Our executive secretariat will reach out within 24 hours via phone/email for qualification review."
                : "主理人秘书处将在 24 小时内通过电话/微信与您对接资质审核与闭门会期安排。"}
            </p>
            <div className="mt-6">
              <Link
                to={isEn ? "/en" : "/"}
                className="rounded-xl bg-ink px-6 py-2.5 text-[13px] font-semibold text-bg shadow-xs"
              >
                {isEn ? "Return Home" : "返回首页"}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitApplication} className="mt-10 max-w-2xl mx-auto space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Full Legal Name *" : "申请人真实姓名 *"}
                </label>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder={isEn ? "e.g. Alex Zhang" : "例如：张海明"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Company / Institution Full Name *" : "所属企业 / 机构全称 *"}
                </label>
                <input
                  type="text"
                  required
                  value={applicantCompany}
                  onChange={(e) => setApplicantCompany(e.target.value)}
                  placeholder={isEn ? "e.g. Autonomous AI Unicorn" : "例如：某头部自动驾驶独角兽"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Job Title & Role *" : "担任职务与头衔 *"}
                </label>
                <input
                  type="text"
                  required
                  value={applicantTitle}
                  onChange={(e) => setApplicantTitle(e.target.value)}
                  placeholder={isEn ? "e.g. CTO / VP of Engineering" : "例如：CTO / 研发副总裁"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Target Seat Tier *" : "申请意向席位类型 *"}
                </label>
                <select
                  value={seatTierInterest}
                  onChange={(e) => setSeatTierInterest(e.target.value as any)}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                >
                  <option value="fellow">
                    {isEn ? "Fellow Seat ($2,999 or ¥19,999/yr)" : "个人专家理事 (¥19,999/年)"}
                  </option>
                  <option value="corporate">
                    {isEn ? "Corporate Seat ($7,499 or ¥49,999/yr)" : "机构企业理事 (¥49,999/年)"}
                  </option>
                  <option value="advisory_partner">
                    {isEn ? "Advisory Partner ($14,999+ or ¥99,999+/yr)" : "战略顾问年框 (¥99,999+/年)"}
                  </option>
                </select>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Phone Number *" : "手机号码 *"}
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={isEn ? "+1 555-0199 or 13800000000" : "13800000000"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "WeChat ID (Preferred)" : "微信号 (优先联系)"}
                </label>
                <input
                  type="text"
                  value={wechat}
                  onChange={(e) => setWechat(e.target.value)}
                  placeholder="WeChat ID"
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                  {isEn ? "Work Email *" : "企业工作邮箱 *"}
                </label>
                <input
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                {isEn ? "Referrer (If referred by existing member or principal)" : "推荐人 (如有理事会现有成员或主理人推荐，请填写)"}
              </label>
              <input
                type="text"
                value={referrerName}
                onChange={(e) => setReferrerName(e.target.value)}
                placeholder={isEn ? "e.g. Partner at Matrix Partners / AI Founder" : "例如：经纬张总 / 某大模型创始人推荐"}
                className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-ink-2 mb-1.5">
                {isEn ? "Core Technical Challenges & Discussion Topics *" : "当前核心技术挑战与闭门探讨关切 *"}
              </label>
              <textarea
                rows={4}
                required
                value={coreChallenges}
                onChange={(e) => setCoreChallenges(e.target.value)}
                placeholder={isEn ? "Briefly describe your most critical technical bottlenecks in architecture scaling, agent deployment, or topics you wish to explore with peers..." : "请简述您企业目前在技术选型、架构扩展或 Agent 落地中遇到的最棘手问题，或希望在闭门私享会上与同行推演的议题..."}
                className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink focus:border-gold-deep focus:outline-hidden"
              />
            </div>

            {submitError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[13px] text-rose-500">
                ⚠️ {submitError}
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gold-deep py-3 text-[14px] font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-gold-deep/90 disabled:opacity-60"
              >
                {submitting
                  ? (isEn ? "Submitting Application..." : "正在提交审核中...")
                  : (isEn ? "Submit Council Application (Strict Review)" : "提交准入席位申请 (严格审核)")}
              </button>
              <p className="mt-2 text-center text-[11.5px] text-ink-4">
                {isEn
                  ? "Submission constitutes agreement to adhere to the Chatham House Rule confidentiality covenant."
                  : "提交即视为同意签署遵守《查塔姆研究所规则 (Chatham House Rule)》保密公约"}
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
