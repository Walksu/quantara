import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import type { Route } from "./+types/council-portal";
import { SITE } from "@aihot/industry/site";
import type {
  CouncilAdvisoryBookingItem,
  CouncilMemberProfile,
  CouncilMemoDetail,
  CouncilMemoSummary,
  CouncilSessionItem,
} from "@aihot/contracts/council";
import { apiGet } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { beijingDate } from "../lib/format";
import { IconCheck, IconDoc } from "../components/icons";
import { localeFromPathname } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";

export async function loader({ request }: Route.LoaderArgs) {
  const cookie = request.headers.get("cookie") || "";
  let profile: CouncilMemberProfile | null = null;
  let isCouncilMember = false;
  let sessions: CouncilSessionItem[] = [];
  let memos: CouncilMemoSummary[] = [];
  let advisoryBookings: CouncilAdvisoryBookingItem[] = [];

  try {
    const [profRes, sessRes, memoRes, advRes] = await Promise.all([
      apiGet<{ isCouncilMember: boolean; profile: CouncilMemberProfile | null }>(
        "/api/site/council/profile",
        { signal: request.signal, headers: { cookie } }
      ).catch(() => ({ isCouncilMember: false, profile: null })),
      apiGet<{ items: CouncilSessionItem[] }>("/api/site/council/sessions/upcoming", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => ({ items: [] })),
      apiGet<{ items: CouncilMemoSummary[] }>("/api/site/council/memos", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => ({ items: [] })),
      apiGet<{ items: CouncilAdvisoryBookingItem[] }>("/api/site/council/advisory", {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => ({ items: [] })),
    ]);

    profile = profRes.profile;
    isCouncilMember = profRes.isCouncilMember;
    sessions = sessRes.items || [];
    memos = memoRes.items || [];
    advisoryBookings = advRes.items || [];
  } catch {
    // Non-blocking
  }

  return { profile, isCouncilMember, sessions, memos, advisoryBookings };
}

export function meta({ location }: { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  return pageMeta({
    title: isEn
      ? `Member Executive Portal — ${SITE.name}`
      : `理事专属尊享门户 — ${SITE.nameZh}`,
    description: isEn
      ? `Quantara Private Council executive portal, featuring closed-door RSVP, 1-on-1 architecture advisory reservations, and unredacted confidential memo reading room.`
      : `量子基态 Private Council 理事会专属管控门户，含闭门席位确认、主理人 1-on-1 架构咨询预约与绝密战略备忘录阅览室。`,
    path: isEn ? "/en/council/portal" : "/council/portal",
  });
}

export function headers() {
  return { "Cache-Control": "private, no-cache, no-store, must-revalidate" };
}

export default function CouncilPortalPage() {
  const { profile, isCouncilMember, sessions, memos, advisoryBookings: initialBookings } =
    useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";

  const [activeTab, setActiveTab] = useState<"sessions" | "advisory" | "memos">("sessions");
  const [bookings, setBookings] = useState<CouncilAdvisoryBookingItem[]>(initialBookings);

  // RSVP Modal State
  const [rsvpModalOpen, setRsvpModalOpen] = useState(false);
  const [targetSession, setTargetSession] = useState<CouncilSessionItem | null>(null);
  const [dietary, setDietary] = useState("");
  const [specialTopics, setSpecialTopics] = useState("");
  const [rsvpLoading, setRsvpLoading] = useState(false);

  // Advisory Booking Form State
  const [advTopic, setAdvTopic] = useState("");
  const [advDates, setAdvDates] = useState("");
  const [advFormat, setAdvFormat] = useState<"online" | "in_person">("online");
  const [advHours, setAdvHours] = useState(1);
  const [advLoading, setAdvLoading] = useState(false);

  // Memo Detail Modal State
  const [selectedMemo, setSelectedMemo] = useState<CouncilMemoDetail | null>(null);
  const [memoLoading, setMemoLoading] = useState(false);

  // Handle RSVP
  const handleOpenRsvp = (sess: CouncilSessionItem) => {
    setTargetSession(sess);
    setDietary("");
    setSpecialTopics("");
    setRsvpModalOpen(true);
  };

  const handleConfirmRsvp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSession) return;
    setRsvpLoading(true);

    try {
      const res = await fetch(`/api/site/council/sessions/${targetSession.id}/rsvp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dietaryRequirements: dietary.trim() || undefined,
          specialDiscussionTopics: specialTopics.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || (isEn ? "Failed to lock seat" : "席位锁定失败"));
      setRsvpModalOpen(false);
      alert(isEn ? "Seat locked successfully! We look forward to seeing you at the closed-door salon." : "席位锁定成功！期待您拨冗莅临本次闭门研讨。");
      window.location.reload();
    } catch (err: any) {
      alert((isEn ? "Reservation failed: " : "席位锁定失败: ") + String(err.message || err));
    } finally {
      setRsvpLoading(false);
    }
  };

  // Handle Advisory Booking
  const handleBookAdvisory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (profile.advisoryHoursRemaining < advHours) {
      alert(isEn ? "Insufficient remaining advisory hours" : "剩余可用咨询工时不足");
      return;
    }
    setAdvLoading(true);

    try {
      const res = await fetch("/api/site/council/advisory/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedTopic: advTopic.trim(),
          preferredDates: advDates.trim(),
          meetingFormat: advFormat,
          hoursDeducted: advHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || (isEn ? "Booking failed" : "预约提交失败"));
      if (data.booking) {
        setBookings((prev) => [data.booking, ...prev]);
        setAdvTopic("");
        setAdvDates("");
        alert(isEn ? "1-on-1 advisory booking submitted! Our secretariat will confirm final scheduling shortly." : "1-on-1 咨询预约已提交！秘书处将尽快与您微信确认最终日程。");
      }
    } catch (err: any) {
      alert((isEn ? "Booking failed: " : "预约失败: ") + String(err.message || err));
    } finally {
      setAdvLoading(false);
    }
  };

  // Read Memo Detail
  const handleReadMemo = async (slug: string) => {
    setMemoLoading(true);
    try {
      const res = await fetch(`/api/site/council/memos/${slug}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || (isEn ? "Failed to load memo" : "加载失败"));
      setSelectedMemo(data);
    } catch (err: any) {
      alert((isEn ? "Failed to fetch memo: " : "获取纪要失败: ") + String(err.message || err));
    } finally {
      setMemoLoading(false);
    }
  };

  // Non-member Fallback Guard
  if (!isCouncilMember || !profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-amber-500/20 text-3xl border border-amber-500/40">
          🔒
        </div>
        <h1 className="mt-5 font-serif text-[24px] font-bold text-ink sm:text-[28px]">
          {isEn ? "Restricted to Verified Council Members" : "仅限智囊团理事高管鉴权访问"}
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-ink-3">
          {isEn
            ? "Quantara Private Council operates under strict application review and Chatham House Rule confidentiality. If you are a CTO, AI unicorn founder, or tech investment partner, you are welcome to apply."
            : "量子基态 Private Council 实行严格的申请审核制与查塔姆公约保密准入。如果您是 CTO、AI 独角兽创始人或科技投资机构合伙人，欢迎提交准入审核。"}
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            to={isEn ? "/en/council" : "/council"}
            className="rounded-xl bg-gold-deep px-6 py-3 text-[14px] font-bold text-white shadow-sm hover:bg-gold-deep/90 transition-transform"
          >
            {isEn ? "View Council Overview & Apply →" : "查阅理事会介绍与申请准入 →"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Executive Member Identity Banner */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-gold-deep/50 bg-gradient-to-r from-stone-900 via-neutral-900 to-black p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-gold-deep text-2xl font-bold text-white shadow-md">
              👑
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-[22px] font-bold text-white sm:text-[26px]">
                  {profile.companyName} · {profile.title}
                </h1>
                <span className="rounded-full bg-gold-deep px-3 py-0.5 text-[11px] font-bold text-white uppercase tracking-wider">
                  {profile.seatTier === "advisory_partner"
                    ? (isEn ? "Advisory Partner" : "战略顾问年框")
                    : profile.seatTier === "corporate"
                    ? (isEn ? "Corporate Seat" : "机构企业理事")
                    : (isEn ? "Fellow Seat" : "资深专家理事")}
                </span>
              </div>
              <p className="mt-1.5 text-[12.5px] text-stone-300">
                {isEn ? "Council Seat ID: " : "专属理事席位 ID："}
                <span className="font-mono text-amber-300">{profile.id}</span>
                <span className="mx-2">·</span>
                {isEn ? "Valid until: " : "有效期至："}{beijingDate(profile.validUntil)}
                <span className="mx-2">·</span>
                <span className="text-emerald-400 font-medium">
                  {isEn ? "Chatham House Rule Signed" : "已签署查塔姆保密协议"}
                </span>
              </p>
            </div>
          </div>

          {/* Advisory Hours Counter Box */}
          <div className="shrink-0 rounded-2xl border border-stone-700 bg-stone-800/80 p-4 text-center">
            <span className="text-[12px] text-stone-400 uppercase tracking-wider font-semibold">
              {isEn ? "Remaining Advisory Hours" : "剩余可用咨询工时"}
            </span>
            <div className="mt-1 flex items-baseline justify-center gap-1">
              <span className="font-serif text-[32px] font-bold text-amber-400">
                {profile.advisoryHoursRemaining}
              </span>
              <span className="text-[14px] text-stone-400">
                {isEn ? `/ ${profile.advisoryHoursTotal} Hours` : `/ ${profile.advisoryHoursTotal} 小时`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="mt-8 border-b border-line flex items-center gap-6">
        <button
          onClick={() => setActiveTab("sessions")}
          className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 ${
            activeTab === "sessions"
              ? "border-ink text-ink"
              : "border-transparent text-ink-4 hover:text-ink"
          }`}
        >
          {isEn ? `🍷 Closed-Door Salons (${sessions.length})` : `🍷 闭门私享沙龙席位 (${sessions.length})`}
        </button>
        <button
          onClick={() => setActiveTab("advisory")}
          className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 ${
            activeTab === "advisory"
              ? "border-ink text-ink"
              : "border-transparent text-ink-4 hover:text-ink"
          }`}
        >
          {isEn ? "⏱️ 1-on-1 Advisory Booking" : "⏱️ 1-on-1 架构咨询预约"}
        </button>
        <button
          onClick={() => setActiveTab("memos")}
          className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 ${
            activeTab === "memos"
              ? "border-ink text-ink"
              : "border-transparent text-ink-4 hover:text-ink"
          }`}
        >
          {isEn ? `📜 Confidential Memos (${memos.length})` : `📜 绝密战略 Memo 阅览室 (${memos.length})`}
        </button>
      </div>

      {/* Tab 1: Sessions & RSVP */}
      {activeTab === "sessions" && (
        <div className="mt-6 space-y-6">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="rounded-2xl border border-line bg-surface-1 p-6 sm:p-8 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-gold-deep px-3 py-0.5 text-[11.5px] font-bold text-white">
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
                      ? isEn ? "🟢 Open for RSVP" : "🟢 席位开放预约"
                      : isEn ? "Concluded" : "已结束"}
                  </span>
                </div>
                <span className="text-[12.5px] text-ink-4">
                  {beijingDate(sess.scheduledAt)} · {sess.location}
                </span>
              </div>

              <h3 className="mt-3 font-serif text-[20px] font-bold text-ink">
                {sess.title}
              </h3>
              <p className="mt-1.5 text-[13.5px] text-ink-2">
                <b>{isEn ? "Key Topic: " : "研讨重点："}</b>{sess.topic}
              </p>

              <div className="mt-6 border-t border-line-soft pt-4 flex flex-wrap items-center justify-between gap-4">
                <div className="text-[13px] text-ink-3">
                  {isEn ? "Confirmed Attendance: " : "当前确认出席："}
                  <b>{sess.confirmedSeats} / {sess.maxSeats} {isEn ? "Seats" : "席"}</b>
                </div>

                {sess.isRsvped ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2 text-[13px] font-bold text-emerald-600 dark:text-emerald-400">
                    <IconCheck className="size-4" />
                    <span>{isEn ? "Attendance Confirmed & Locked" : "您已成功锁定出席席位"}</span>
                  </span>
                ) : sess.status === "upcoming" ? (
                  <button
                    onClick={() => handleOpenRsvp(sess)}
                    className="rounded-xl bg-gold-deep px-5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-gold-deep/90 transition-transform"
                  >
                    {isEn ? "Lock Attendance (RSVP) →" : "一键锁定出席席位 (RSVP) →"}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Advisory Bookings */}
      {activeTab === "advisory" && (
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          {/* Booking Form (5 Cols) */}
          <div className="lg:col-span-5 rounded-2xl border border-line bg-surface-1 p-6 shadow-xs">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              {isEn ? "Request 1-on-1 Architecture Advisory" : "发起 1-on-1 架构咨询预约"}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              {isEn ? "Remaining Advisory Hours: " : "当前剩余可用工时："}
              <b className="text-gold-deep">
                {profile.advisoryHoursRemaining} {isEn ? "Hours" : "小时"}
              </b>
            </p>

            <form onSubmit={handleBookAdvisory} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">
                  {isEn ? "Advisory Topic & Technical Bottlenecks *" : "咨询议题与技术关切 *"}
                </label>
                <textarea
                  rows={3}
                  required
                  value={advTopic}
                  onChange={(e) => setAdvTopic(e.target.value)}
                  placeholder={isEn ? "e.g. In-house multi-agent state machine design review and scaling tuning" : "例如：自研多 Agent 编排状态机设计评审与性能调优建议"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">
                  {isEn ? "Preferred Time Slots (2-3 options) *" : "期望沟通时段 (提供 2~3 个备选时间) *"}
                </label>
                <input
                  type="text"
                  required
                  value={advDates}
                  onChange={(e) => setAdvDates(e.target.value)}
                  placeholder={isEn ? "e.g. Next Tuesday 2:00 PM or Thursday 8:00 PM" : "例如：下周二下午 14:00 或周四晚上 20:00"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">
                    {isEn ? "Meeting Format" : "会议形式"}
                  </label>
                  <select
                    value={advFormat}
                    onChange={(e) => setAdvFormat(e.target.value as any)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  >
                    <option value="online">{isEn ? "Online Encrypted Call" : "线上加密连线"}</option>
                    <option value="in_person">{isEn ? "In-Person Closed Door" : "线下当面闭门"}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">
                    {isEn ? "Deduct Hours" : "拟扣工时"}
                  </label>
                  <select
                    value={advHours}
                    onChange={(e) => setAdvHours(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  >
                    <option value={1}>{isEn ? "1 Hour" : "1 小时"}</option>
                    <option value={2}>{isEn ? "2 Hours" : "2 小时"}</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={advLoading || profile.advisoryHoursRemaining < advHours}
                className="w-full rounded-xl bg-gold-deep py-2.5 text-[13.5px] font-bold text-white shadow-xs hover:bg-gold-deep/90 transition disabled:opacity-50"
              >
                {advLoading
                  ? (isEn ? "Submitting..." : "正在提交...")
                  : (isEn ? "Submit Advisory Request" : "提交咨询预约")}
              </button>
            </form>
          </div>

          {/* Bookings List (7 Cols) */}
          <div className="lg:col-span-7 rounded-2xl border border-line bg-surface-1 p-6 shadow-xs">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              {isEn ? "Consultation Records & Schedule" : "咨询记录与排期进度"}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              {isEn ? "Audit log of past advisory sessions and architecture reviews" : "历次技术问诊与架构方案评审台账"}
            </p>

            <div className="mt-5 space-y-4">
              {bookings.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-ink-3 border border-dashed border-line rounded-xl">
                  {isEn
                    ? "No advisory appointments yet. Submit a request on the left anytime."
                    : "暂未发起任何咨询预约，随时可在左侧提交需求"}
                </div>
              ) : (
                bookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="rounded-xl border border-line-soft bg-surface-2 p-4 text-[13px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">{bk.requestedTopic}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          bk.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : bk.status === "confirmed"
                            ? "bg-blue-500/15 text-blue-600"
                            : "bg-amber-500/15 text-amber-600"
                        }`}
                      >
                        {bk.status === "completed"
                          ? isEn ? "Completed" : "已完成"
                          : bk.status === "confirmed"
                          ? isEn ? "Scheduled & Locked" : "已排期锁定"
                          : isEn ? "Pending Confirmation" : "预约待确认"}
                      </span>
                    </div>

                    <div className="mt-2 text-[12px] text-ink-3 flex items-center gap-3">
                      <span>{isEn ? `Format: ${bk.meetingFormat === "online" ? "Online Encrypted" : "In-Person"}` : `形式：${bk.meetingFormat === "online" ? "线上加密" : "线下当面"}`}</span>
                      <span>·</span>
                      <span>{isEn ? `Hours Deducted: ${bk.hoursDeducted}h` : `扣减工时：${bk.hoursDeducted} 小时`}</span>
                      <span>·</span>
                      <span>{isEn ? `Preferred: ${bk.preferredDates}` : `期望时段：${bk.preferredDates}`}</span>
                    </div>

                    {bk.meetingLink && (
                      <div className="mt-2 rounded-lg bg-surface-3 p-2 text-[12px] text-accent font-mono">
                        {isEn ? "Meeting Link: " : "会议链接："}{bk.meetingLink}
                      </div>
                    )}

                    {bk.curatorSummary && (
                      <div className="mt-2.5 border-t border-line-soft pt-2 text-[12.5px] text-ink-2">
                        <b>{isEn ? "Principal Summary & Takeaways: " : "主理人总结与建议："}</b>{bk.curatorSummary}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Confidential Memos */}
      {activeTab === "memos" && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {memos.map((memo) => (
            <div
              key={memo.id}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface-1 p-6 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between text-[12px] text-ink-4">
                  <span>{isEn ? "📑 Internal Confidential Memo" : "📑 内部绝密备忘录"}</span>
                  <span>{isEn ? `~${memo.readingMinutes} min` : `约 ${memo.readingMinutes} 分钟`}</span>
                </div>
                <h3 className="mt-2 font-serif text-[18px] font-bold text-ink leading-snug">
                  {memo.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
                  {memo.summary}
                </p>

                {memo.keyTakeaways && (
                  <div className="mt-4 space-y-1.5 border-t border-line-soft pt-3 text-[12px] text-ink-2">
                    {memo.keyTakeaways.map((tk, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <IconCheck className="size-3.5 shrink-0 text-gold-deep" />
                        <span className="truncate">{tk}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 border-t border-line-soft pt-4 flex items-center justify-between">
                <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-medium">
                  {isEn ? "Forensic watermark embedded" : "已嵌入专属防伪水印"}
                </span>
                <button
                  onClick={() => handleReadMemo(memo.slug)}
                  disabled={memoLoading}
                  className="rounded-xl bg-gold-deep px-4 py-1.5 text-[12.5px] font-bold text-white shadow-xs hover:bg-gold-deep/90"
                >
                  {isEn ? "Read Full Memo & Minutes →" : "阅读全文与纪要 →"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RSVP Modal */}
      {rsvpModalOpen && targetSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              {isEn ? "Lock Closed-Door Salon Seat (RSVP)" : "锁定闭门沙龙出席席位 (RSVP)"}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              《{targetSession.title}》
            </p>

            <form onSubmit={handleConfirmRsvp} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">
                  {isEn ? "Dinner Dietary Preferences / Restrictions (if any)" : "晚宴餐饮偏好 / 禁忌 (如有)"}
                </label>
                <input
                  type="text"
                  value={dietary}
                  onChange={(e) => setDietary(e.target.value)}
                  placeholder={isEn ? "e.g. Vegetarian / Halal / No seafood / None" : "例如：不吃海鲜 / 素食 / 无特殊偏好"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">
                  {isEn ? "Specific Topics for Closed-Door Discussion" : "希望现场闭门深入推演的特定话题"}
                </label>
                <textarea
                  rows={2}
                  value={specialTopics}
                  onChange={(e) => setSpecialTopics(e.target.value)}
                  placeholder={isEn ? "e.g. Mitigating hallucination propagation in multi-agent collaboration" : "例如：大模型在多 Agent 协作时防止幻觉扩散的工程解法"}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setRsvpModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-[13px] text-ink-3"
                >
                  {isEn ? "Cancel" : "取消"}
                </button>
                <button
                  type="submit"
                  disabled={rsvpLoading}
                  className="rounded-xl bg-gold-deep px-5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-gold-deep/90 disabled:opacity-60"
                >
                  {rsvpLoading ? (isEn ? "Locking..." : "锁定中...") : (isEn ? "Confirm & Lock Attendance" : "确认出席锁定席位")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Memo Reader Modal with Watermark */}
      {selectedMemo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 sm:p-10 shadow-2xl">
            <button
              onClick={() => setSelectedMemo(null)}
              className="absolute top-5 right-5 rounded-full p-2 text-ink-3 hover:bg-surface-3"
            >
              ✕
            </button>

            {/* Dynamic Watermark Banner */}
            <div className="rounded-xl border border-gold-deep/40 bg-amber-500/10 p-3 text-center text-[12px] font-semibold text-gold-deep mb-6">
              🛡️ {selectedMemo.watermarkText || (isEn ? "Quantara Council Confidential Internal Copy · Do Not Disclose" : "Quantara Council 绝密内部副本 · 严禁外传")}
            </div>

            <h2 className="font-serif text-[24px] font-bold text-ink sm:text-[28px]">
              {selectedMemo.title}
            </h2>

            <div className="mt-6 border-t border-line-soft pt-6">
              {selectedMemo.contentHtml ? (
                <div
                  className="prose prose-compact leading-relaxed lg:prose-base max-w-none"
                  dangerouslySetInnerHTML={{ __html: selectedMemo.contentHtml }}
                />
              ) : (
                <div className="prose prose-compact whitespace-pre-wrap leading-relaxed lg:prose-base max-w-none">
                  {selectedMemo.contentMarkdown}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}