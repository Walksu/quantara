import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  CouncilAdvisoryBookingItem,
  CouncilAdvisoryBookingStatus,
  CouncilApplicationItem,
  CouncilApplicationStatus,
  CouncilMemberProfile,
  CouncilMemoSummary,
  CouncilSeatTier,
  CouncilSessionItem,
} from "@aihot/contracts/council";
import { AdminPage, Badge, Card, Stat } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";
import { IconCheck, IconExternal, IconUsers } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const [appsData, membersData, advisoryData, sessionsData, memosData] = await Promise.all([
    adminGet<{ items: CouncilApplicationItem[]; count: number }>(request, "/api/admin/council/applications").catch(() => ({
      items: [],
      count: 0,
    })),
    adminGet<{ items: CouncilMemberProfile[]; count: number }>(request, "/api/admin/council/members").catch(() => ({
      items: [],
      count: 0,
    })),
    adminGet<{ items: CouncilAdvisoryBookingItem[]; count: number }>(request, "/api/admin/council/advisory").catch(() => ({
      items: [],
      count: 0,
    })),
    adminGet<{ items: CouncilSessionItem[] }>(request, "/api/site/council/sessions").catch(() => ({
      items: [],
    })),
    adminGet<{ items: CouncilMemoSummary[] }>(request, "/api/site/council/memos").catch(() => ({
      items: [],
    })),
  ]);

  return {
    applications: appsData.items || [],
    members: membersData.items || [],
    advisoryBookings: advisoryData.items || [],
    sessions: sessionsData.items || [],
    memos: memosData.items || [],
  };
}

export const meta = () => [{ title: `高管闭门私享智囊团 · ${SITE.nameZh}后台` }];

const SEAT_LABELS: Record<CouncilSeatTier, { label: string; badgeTone: "accent" | "warn" | "ok" | "muted" }> = {
  advisory_partner: { label: "战略合伙人席位 (¥99,999)", badgeTone: "accent" },
  corporate: { label: "领军企业席位 (¥49,999)", badgeTone: "ok" },
  fellow: { label: "特邀智囊席位 (¥19,999)", badgeTone: "warn" },
};

const APPLICATION_STATUS_CONFIG: Record<
  CouncilApplicationStatus,
  { label: string; tone: "warn" | "accent" | "ok" | "muted" }
> = {
  submitted: { label: "待初审", tone: "warn" },
  under_review: { label: "背景复核中", tone: "accent" },
  interview_scheduled: { label: "线上会谈排期", tone: "accent" },
  approved: { label: "准入已通过", tone: "ok" },
  rejected: { label: "未达门槛", tone: "muted" },
};

const ADVISORY_STATUS_CONFIG: Record<
  CouncilAdvisoryBookingStatus,
  { label: string; tone: "warn" | "accent" | "ok" | "muted" }
> = {
  requested: { label: "待排期对接", tone: "warn" },
  confirmed: { label: "已确认议程", tone: "accent" },
  completed: { label: "已履约完成", tone: "ok" },
  cancelled: { label: "已取消退回", tone: "muted" },
};

export default function AdminCouncilPage() {
  const {
    applications: initialApps,
    members: initialMembers,
    advisoryBookings: initialBookings,
    sessions,
    memos,
  } = useLoaderData<typeof loader>();

  const [applications, setApplications] = useState<CouncilApplicationItem[]>(initialApps);
  const [members, setMembers] = useState<CouncilMemberProfile[]>(initialMembers);
  const [advisoryBookings, setAdvisoryBookings] = useState<CouncilAdvisoryBookingItem[]>(initialBookings);

  const [tab, setTab] = useState<"applications" | "members" | "advisory" | "sessions" | "memos">("applications");

  // Filter States
  const [appStatusFilter, setAppStatusFilter] = useState<string>("all");
  const [memberTierFilter, setMemberTierFilter] = useState<string>("all");

  // Application Review Modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState<CouncilApplicationItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<CouncilApplicationStatus>("under_review");
  const [reviewNotes, setReviewNotes] = useState("");
  const [createMemberOnApprove, setCreateMemberOnApprove] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(false);

  // New Member Modal
  const [newMemberModalOpen, setNewMemberModalOpen] = useState(false);
  const [newMemberForm, setNewMemberForm] = useState({
    memberId: "",
    companyName: "",
    title: "",
    industryDomain: "AI 基础设施与大模型应用",
    seatTier: "corporate" as CouncilSeatTier,
    contactPhone: "",
    contactWechat: "",
    assistantEmail: "",
    validDays: 365,
    advisoryHours: 8,
  });
  const [newMemberLoading, setNewMemberLoading] = useState(false);

  // Advisory Booking Schedule Modal
  const [advisoryModalOpen, setAdvisoryModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<CouncilAdvisoryBookingItem | null>(null);
  const [advisoryStatus, setAdvisoryStatus] = useState<CouncilAdvisoryBookingStatus>("confirmed");
  const [meetingLink, setMeetingLink] = useState("");
  const [curatorSummary, setCuratorSummary] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [advisoryLoading, setAdvisoryLoading] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // KPIs
  const pendingAppsCount = applications.filter((a) => a.status === "submitted" || a.status === "under_review").length;
  const activeMembersCount = members.filter((m) => m.status === "active").length;
  const remainingAdvisoryHours = members.reduce((acc, m) => acc + (m.advisoryHoursRemaining || 0), 0);
  const totalRsvps = sessions.reduce((acc, s) => acc + (s.confirmedSeats || 0), 0);

  // Filtered applications
  const filteredApps = applications.filter((a) => {
    if (appStatusFilter !== "all" && a.status !== appStatusFilter) return false;
    return true;
  });

  // Filtered members
  const filteredMembers = members.filter((m) => {
    if (memberTierFilter !== "all" && m.seatTier !== memberTierFilter) return false;
    return true;
  });

  // Handle Application Review Submit
  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;

    setReviewLoading(true);
    try {
      const res = await fetch(`/api/admin/council/applications/${selectedApp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: reviewStatus,
          reviewerNotes: reviewNotes,
          createMember: reviewStatus === "approved" && createMemberOnApprove,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "操作失败");
      }

      const result = await res.json();
      setApplications((prev) =>
        prev.map((app) => (app.id === selectedApp.id ? { ...app, status: reviewStatus, reviewerNotes: reviewNotes } : app))
      );

      if (result.councilProfile) {
        setMembers((prev) => [result.councilProfile, ...prev]);
        showToast("审核通过，已自动为高管开通 Council 席位并充值咨询工时！");
      } else {
        showToast(`申请状态已更新为：${APPLICATION_STATUS_CONFIG[reviewStatus].label}`);
      }

      setReviewModalOpen(false);
    } catch (err: any) {
      alert(err.message || "更新失败");
    } finally {
      setReviewLoading(false);
    }
  };

  // Handle Add Member Submit
  const handleNewMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberForm.memberId || !newMemberForm.companyName || !newMemberForm.title) {
      alert("请填写完整的理事必要信息");
      return;
    }

    setNewMemberLoading(true);
    try {
      const res = await fetch("/api/admin/council/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newMemberForm),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "新增理事失败");
      }

      const created = await res.json();
      setMembers((prev) => [created, ...prev]);
      showToast("理事席位开通成功！");
      setNewMemberModalOpen(false);
      setNewMemberForm({
        memberId: "",
        companyName: "",
        title: "",
        industryDomain: "AI 基础设施与大模型应用",
        seatTier: "corporate",
        contactPhone: "",
        contactWechat: "",
        assistantEmail: "",
        validDays: 365,
        advisoryHours: 8,
      });
    } catch (err: any) {
      alert(err.message || "提交失败");
    } finally {
      setNewMemberLoading(false);
    }
  };

  // Handle Advisory Booking Update
  const handleAdvisorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;

    setAdvisoryLoading(true);
    try {
      const res = await fetch(`/api/admin/council/advisory/${selectedBooking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: advisoryStatus,
          meetingLink: meetingLink || undefined,
          curatorSummary: curatorSummary || undefined,
          scheduledAt: scheduledAt || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "更新排期失败");
      }

      const updated = await res.json();
      setAdvisoryBookings((prev) =>
        prev.map((b) => (b.id === selectedBooking.id ? updated : b))
      );
      showToast("咨询预约调度更新完成！");
      setAdvisoryModalOpen(false);
    } catch (err: any) {
      alert(err.message || "更新失败");
    } finally {
      setAdvisoryLoading(false);
    }
  };

  return (
    <AdminPage
      title="高管闭门私享智囊团 (Private Council & Advisory)"
      subtitle="管理决策层准入审核、席位配额台账、1-on-1 架构问诊调度与闭门沙龙会期"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/council"
            target="_blank"
            className="flex items-center gap-1.5 rounded-lg border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <span>前台招募落地页</span>
            <IconExternal size={14} />
          </Link>
          <Link
            to="/council/portal"
            target="_blank"
            className="flex items-center gap-1.5 rounded-lg border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <span>理事专属门户</span>
            <IconExternal size={14} />
          </Link>
          <button
            type="button"
            onClick={() => setNewMemberModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-accent-contrast hover:bg-accent-ink"
          >
            <IconUsers size={14} />
            <span>+ 新增理事档案</span>
          </button>
        </div>
      }
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg bg-surface-2 px-4 py-3 text-[13.5px] font-medium text-ink shadow-2xl ring-1 ring-line-strong">
          <IconCheck size={16} className="text-ok" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* KPI Overview */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat
          label="待初审准入申请"
          value={pendingAppsCount}
          hint={pendingAppsCount > 0 ? "需尽快复核候选高管履历" : "所有申请均已处理"}
          tone={pendingAppsCount > 0 ? "warn" : "ok"}
        />
        <Stat
          label="现任特邀理事席位"
          value={activeMembersCount}
          hint="涵盖创始/领军/战略三大席位"
        />
        <Stat
          label="待履约咨询工时"
          value={`${remainingAdvisoryHours} 小时`}
          hint={`总预约数 ${advisoryBookings.length} 次`}
          tone="ok"
        />
        <Stat
          label="沙龙席位总 RSVP"
          value={totalRsvps}
          hint={`排期会期共 ${sessions.length} 场`}
        />
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 flex border-b border-line-soft">
        <button
          type="button"
          onClick={() => setTab("applications")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-[14px] font-medium transition-colors ${
            tab === "applications"
              ? "border-accent text-accent"
              : "border-transparent text-ink-3 hover:text-ink"
          }`}
        >
          <span>准入申请审核</span>
          {pendingAppsCount > 0 && (
            <span className="rounded-full bg-amber/20 px-2 py-0.5 text-[11px] font-semibold text-amber">
              {pendingAppsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("members")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-[14px] font-medium transition-colors ${
            tab === "members"
              ? "border-accent text-accent"
              : "border-transparent text-ink-3 hover:text-ink"
          }`}
        >
          <span>理事席位台账</span>
          <span className="text-[12px] text-ink-4">({members.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("advisory")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-[14px] font-medium transition-colors ${
            tab === "advisory"
              ? "border-accent text-accent"
              : "border-transparent text-ink-3 hover:text-ink"
          }`}
        >
          <span>1-on-1 咨询调度</span>
          <span className="text-[12px] text-ink-4">({advisoryBookings.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("sessions")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-[14px] font-medium transition-colors ${
            tab === "sessions"
              ? "border-accent text-accent"
              : "border-transparent text-ink-3 hover:text-ink"
          }`}
        >
          <span>闭门沙龙会期 ({sessions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("memos")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-[14px] font-medium transition-colors ${
            tab === "memos"
              ? "border-accent text-accent"
              : "border-transparent text-ink-3 hover:text-ink"
          }`}
        >
          <span>绝密战略 Memo ({memos.length})</span>
        </button>
      </div>

      {/* TAB 1: APPLICATIONS */}
      {tab === "applications" && (
        <Card
          title="理事会准入资格申请审核"
          right={
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-ink-3">状态筛选:</span>
              <select
                aria-label="准入申请状态筛选"
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
                className="rounded border border-line-soft bg-surface px-2.5 py-1 text-[12px] text-ink"
              >
                <option value="all">全部申请 ({applications.length})</option>
                <option value="submitted">待初审</option>
                <option value="under_review">复核中</option>
                <option value="interview_scheduled">线上会谈</option>
                <option value="approved">已批准</option>
                <option value="rejected">未达门槛</option>
              </select>
            </div>
          }
        >
          {filteredApps.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-ink-4">暂无符合条件的入会申请</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line-soft text-[12px] text-ink-4">
                    <th className="px-3 py-2.5 font-medium">申请人 / 公司</th>
                    <th className="px-3 py-2.5 font-medium">头衔职位</th>
                    <th className="px-3 py-2.5 font-medium">意向席位</th>
                    <th className="px-3 py-2.5 font-medium">联系方式</th>
                    <th className="px-3 py-2.5 font-medium">核心诉求 / 瓶颈</th>
                    <th className="px-3 py-2.5 font-medium">推荐人</th>
                    <th className="px-3 py-2.5 font-medium">状态</th>
                    <th className="px-3 py-2.5 font-medium">提交时间</th>
                    <th className="px-3 py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {filteredApps.map((app) => (
                    <tr key={app.id} className="hover:bg-bg-sunk/40 transition-colors">
                      <td className="px-3 py-3">
                        <div className="font-semibold text-ink">{app.applicantName}</div>
                        <div className="text-[12px] text-ink-3">{app.applicantCompany}</div>
                      </td>
                      <td className="px-3 py-3 text-ink-2">{app.applicantTitle}</td>
                      <td className="px-3 py-3">
                        <Badge tone={SEAT_LABELS[app.seatTierInterest]?.badgeTone || "muted"}>
                          {SEAT_LABELS[app.seatTierInterest]?.label || app.seatTierInterest}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-[12px]">
                        <div>{app.phone}</div>
                        <div className="text-ink-4">{app.workEmail}</div>
                        {app.wechat && <div className="text-ink-3">微信: {app.wechat}</div>}
                      </td>
                      <td className="px-3 py-3 max-w-[280px]">
                        <p className="line-clamp-2 text-[12px] text-ink-3" title={app.coreChallenges}>
                          {app.coreChallenges}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[12px] text-ink-3">
                        {app.referrerName || "自主申请"}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={APPLICATION_STATUS_CONFIG[app.status]?.tone || "muted"}>
                          {APPLICATION_STATUS_CONFIG[app.status]?.label || app.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-[12px] text-ink-4 whitespace-nowrap">
                        {beijingDate(app.createdAt)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedApp(app);
                            setReviewStatus(app.status);
                            setReviewNotes(app.reviewerNotes || "");
                            setReviewModalOpen(true);
                          }}
                          className="rounded border border-line-strong bg-surface px-2.5 py-1 text-[12px] font-medium text-ink-2 hover:border-accent hover:text-accent transition-colors"
                        >
                          审核 / 处理
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: MEMBERS LEDGER */}
      {tab === "members" && (
        <Card
          title="智囊团理事席位名册与工时台账"
          right={
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-ink-3">席位级别:</span>
              <select
                aria-label="席位级别筛选"
                value={memberTierFilter}
                onChange={(e) => setMemberTierFilter(e.target.value)}
                className="rounded border border-line-soft bg-surface px-2.5 py-1 text-[12px] text-ink"
              >
                <option value="all">全部级别 ({members.length})</option>
                <option value="advisory_partner">战略合伙人席位</option>
                <option value="corporate">领军企业席位</option>
                <option value="fellow">特邀智囊席位</option>
              </select>
            </div>
          }
        >
          {filteredMembers.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-ink-4">暂无特邀理事记录</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line-soft text-[12px] text-ink-4">
                    <th className="px-3 py-2.5 font-medium">企业机构</th>
                    <th className="px-3 py-2.5 font-medium">高管代表</th>
                    <th className="px-3 py-2.5 font-medium">席位类别</th>
                    <th className="px-3 py-2.5 font-medium">行业领域</th>
                    <th className="px-3 py-2.5 font-medium">咨询工时余额</th>
                    <th className="px-3 py-2.5 font-medium">NDA 保密协议</th>
                    <th className="px-3 py-2.5 font-medium">有效期至</th>
                    <th className="px-3 py-2.5 font-medium">席位状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {filteredMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-bg-sunk/40 transition-colors">
                      <td className="px-3 py-3">
                        <div className="font-semibold text-ink">{member.companyName}</div>
                        <div className="text-[11px] text-ink-4 font-mono">{member.memberId}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-ink-2">{member.title}</div>
                        {member.contactPhone && (
                          <div className="text-[11px] text-ink-4">{member.contactPhone}</div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={SEAT_LABELS[member.seatTier]?.badgeTone || "muted"}>
                          {SEAT_LABELS[member.seatTier]?.label || member.seatTier}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-ink-3 text-[12px]">
                        {member.industryDomain || "AI 算力与基础设施"}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-ink">
                          {member.advisoryHoursRemaining}{" "}
                          <span className="text-[11px] font-normal text-ink-4">
                            / {member.advisoryHoursTotal} 小时
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-line-soft">
                          <div
                            className="h-full bg-accent"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (member.advisoryHoursRemaining / Math.max(1, member.advisoryHoursTotal)) * 100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {member.ndaSigned ? (
                          <span className="inline-flex items-center gap-1 text-[12px] text-ok">
                            <IconCheck size={14} />
                            <span>已签署</span>
                          </span>
                        ) : (
                          <span className="text-[12px] text-amber">待签署</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[12px] text-ink-3 whitespace-nowrap">
                        {beijingDate(member.validUntil)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={member.status === "active" ? "ok" : "muted"}>
                          {member.status === "active" ? "正常履约中" : member.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: ADVISORY BOOKINGS */}
      {tab === "advisory" && (
        <Card
          title="1-on-1 战略架构问诊与咨询工时调度"
          right={<span className="text-[12px] text-ink-3">总排期工单: {advisoryBookings.length} 次</span>}
        >
          {advisoryBookings.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-ink-4">暂定理事咨询预约排期</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line-soft text-[12px] text-ink-4">
                    <th className="px-3 py-2.5 font-medium">理事编号</th>
                    <th className="px-3 py-2.5 font-medium">交流形式</th>
                    <th className="px-3 py-2.5 font-medium">问诊议题</th>
                    <th className="px-3 py-2.5 font-medium">期望沟通时间段</th>
                    <th className="px-3 py-2.5 font-medium">扣减工时</th>
                    <th className="px-3 py-2.5 font-medium">状态</th>
                    <th className="px-3 py-2.5 font-medium">确认排期</th>
                    <th className="px-3 py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {advisoryBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-bg-sunk/40 transition-colors">
                      <td className="px-3 py-3 font-mono text-[12px] text-ink-3">
                        {b.councilMemberId.slice(0, 16)}...
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone="muted">
                          {b.meetingFormat === "online" ? "线上机密会议" : "线下闭门问诊"}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 max-w-[260px]">
                        <p className="line-clamp-2 text-[12px] text-ink-2" title={b.requestedTopic}>
                          {b.requestedTopic}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[12px] text-ink-3 max-w-[180px]">
                        {b.preferredDates}
                      </td>
                      <td className="px-3 py-3 font-semibold text-ink">
                        {b.hoursDeducted} 小时
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={ADVISORY_STATUS_CONFIG[b.status]?.tone || "muted"}>
                          {ADVISORY_STATUS_CONFIG[b.status]?.label || b.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-[12px] text-ink-3 whitespace-nowrap">
                        {b.scheduledAt ? beijingDate(b.scheduledAt) : "尚未排期"}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBooking(b);
                            setAdvisoryStatus(b.status);
                            setMeetingLink(b.meetingLink || "");
                            setCuratorSummary(b.curatorSummary || "");
                            setScheduledAt(b.scheduledAt ? b.scheduledAt.slice(0, 16) : "");
                            setAdvisoryModalOpen(true);
                          }}
                          className="rounded border border-line-strong bg-surface px-2.5 py-1 text-[12px] font-medium text-ink-2 hover:border-accent hover:text-accent transition-colors"
                        >
                          调度排期 / 结案
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: SESSIONS */}
      {tab === "sessions" && (
        <Card
          title="季度闭门私享沙龙会期排期 (Chatham House Rule)"
          right={<span className="text-[12px] text-ink-3">每期严格限额 16~18 席</span>}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="rounded-panel border border-line-soft bg-surface-2 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <Badge tone={sess.status === "upcoming" ? "accent" : "muted"}>
                      {sess.status === "upcoming" ? "即将召开" : "已顺利举办"}
                    </Badge>
                    <span className="text-[12px] text-ink-4">
                      {sess.format === "offline_dinner"
                        ? "高管私享晚宴"
                        : sess.format === "closed_door_webinar"
                        ? "闭门机密研讨"
                        : "年度理事峰会"}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[16px] font-bold text-ink">{sess.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{sess.topic}</p>
                  <div className="mt-4 space-y-1 text-[12.5px] text-ink-3">
                    <div>
                      📍 举办地点：<span className="text-ink font-medium">{sess.location}</span>
                    </div>
                    <div>
                      📅 举办时间：<span className="text-ink font-medium">{beijingDate(sess.scheduledAt)}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-5 border-t border-line-soft pt-4 flex items-center justify-between text-[12.5px]">
                  <div>
                    已锁定理事席位：
                    <span className="num font-bold text-accent ml-1">{sess.confirmedSeats}</span> / {sess.maxSeats} 席
                  </div>
                  <div className="text-[11px] text-ink-4">遵循《查塔姆研究所规则》</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 5: MEMOS */}
      {tab === "memos" && (
        <Card
          title="理事会绝密战略 Memo 文库"
          right={<span className="text-[12px] text-ink-3">动态注入高管公司与头衔盲水印</span>}
        >
          <div className="space-y-4">
            {memos.map((memo) => (
              <div
                key={memo.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-panel border border-line-soft bg-surface-2 p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone="bad">
                      保密级别: TOP SECRET
                    </Badge>
                    <span className="text-[11px] text-ink-4">Slug: {memo.slug}</span>
                  </div>
                  <h3 className="mt-2 text-[15px] font-semibold text-ink">{memo.title}</h3>
                  <p className="mt-1 text-[12.5px] text-ink-3 line-clamp-2">{memo.summary}</p>
                </div>
                <div className="flex sm:flex-col items-end gap-1.5 shrink-0 text-right">
                  <span className="text-[11px] text-ink-4">
                    发布时间：{memo.publishedAt ? beijingDate(memo.publishedAt) : "草稿待发布"}
                  </span>
                  <span className="text-[12px] text-accent font-medium">去标识化防伪分发</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* MODAL: Review Council Application */}
      {reviewModalOpen && selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-panel border border-line-soft bg-surface p-6 shadow-2xl">
            <h2 className="text-[18px] font-bold text-ink">审核入会申请</h2>
            <p className="mt-1 text-[13px] text-ink-3">
              候选人：{selectedApp.applicantName} ({selectedApp.applicantCompany} · {selectedApp.applicantTitle})
            </p>

            <form onSubmit={handleReviewSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">审核决定状态</label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as CouncilApplicationStatus)}
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                >
                  <option value="submitted">待初审 (Submitted)</option>
                  <option value="under_review">背景复核中 (Under Review)</option>
                  <option value="interview_scheduled">线上深度会谈排期 (Interview Scheduled)</option>
                  <option value="approved">准入通过 (Approved)</option>
                  <option value="rejected">婉拒 / 门槛未达 (Rejected)</option>
                </select>
              </div>

              {reviewStatus === "approved" && (
                <div className="rounded-md border border-accent/20 bg-accent/5 p-3">
                  <label className="flex items-center gap-2 cursor-pointer text-[13px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={createMemberOnApprove}
                      onChange={(e) => setCreateMemberOnApprove(e.target.checked)}
                      className="size-4 rounded accent-accent"
                    />
                    <span>同时为该候选人自动开通 Council 理事席位与咨询工时</span>
                  </label>
                  <p className="mt-1 pl-6 text-[11.5px] text-ink-3">
                    将根据其意向席位（{SEAT_LABELS[selectedApp.seatTierInterest]?.label}）自动注入档案并配额 365 天有效期与问诊工时。
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">内部审核备忘与履历核查笔记</label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="记录背景沟通要点、技术栈关注领域、战略痛点等..."
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  className="rounded-md border border-line-soft bg-surface px-4 py-2 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={reviewLoading}
                  className="rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-contrast hover:bg-accent-ink disabled:opacity-50"
                >
                  {reviewLoading ? "处理中..." : "保存审核决定"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Council Member */}
      {newMemberModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-panel border border-line-soft bg-surface p-6 shadow-2xl">
            <h2 className="text-[18px] font-bold text-ink">录入并开通理事席位档案</h2>
            <p className="mt-1 text-[13px] text-ink-3">为战略级合作高管直接配额席位与架构咨询工时</p>

            <form onSubmit={handleNewMemberSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">用户 Member ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="如: mem_ccl_001"
                    value={newMemberForm.memberId}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, memberId: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">席位等级 *</label>
                  <select
                    value={newMemberForm.seatTier}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, seatTier: e.target.value as CouncilSeatTier })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  >
                    <option value="advisory_partner">战略合伙人席位 (Advisory Partner - 12h)</option>
                    <option value="corporate">领军企业席位 (Corporate Board - 8h)</option>
                    <option value="fellow">特邀智囊席位 (Fellow Council - 4h)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">企业机构名称 *</label>
                  <input
                    type="text"
                    required
                    placeholder="如: 智谱大模型 / 无问芯穹"
                    value={newMemberForm.companyName}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, companyName: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">高管职位头衔 *</label>
                  <input
                    type="text"
                    required
                    placeholder="如: 联合创始人 & CTO"
                    value={newMemberForm.title}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, title: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">联系手机</label>
                  <input
                    type="text"
                    value={newMemberForm.contactPhone}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, contactPhone: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">微信号</label>
                  <input
                    type="text"
                    value={newMemberForm.contactWechat}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, contactWechat: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-2">总工时 (小时)</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newMemberForm.advisoryHours}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, advisoryHours: Number(e.target.value) })}
                    className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => setNewMemberModalOpen(false)}
                  className="rounded-md border border-line-soft bg-surface px-4 py-2 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={newMemberLoading}
                  className="rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-contrast hover:bg-accent-ink disabled:opacity-50"
                >
                  {newMemberLoading ? "正在录入..." : "确认开通席位"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Advisory Booking Schedule */}
      {advisoryModalOpen && selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-panel border border-line-soft bg-surface p-6 shadow-2xl">
            <h2 className="text-[18px] font-bold text-ink">咨询工时调度与履约</h2>
            <p className="mt-1 text-[13px] text-ink-3">
              议题：{selectedBooking.requestedTopic} (扣减工时: {selectedBooking.hoursDeducted} 小时)
            </p>

            <form onSubmit={handleAdvisorySubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">排期状态</label>
                <select
                  value={advisoryStatus}
                  onChange={(e) => setAdvisoryStatus(e.target.value as CouncilAdvisoryBookingStatus)}
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                >
                  <option value="requested">待排期对接 (Requested)</option>
                  <option value="confirmed">已排期锁定会议 (Confirmed)</option>
                  <option value="completed">已顺利履约结案 (Completed)</option>
                  <option value="cancelled">已取消 (Cancelled)</option>
                </select>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">排期时间 (北京时间)</label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">腾讯会议链接 / 闭门场地地址</label>
                <input
                  type="text"
                  placeholder="https://meeting.tencent.com/dm/... 或 望京保利国际广场..."
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink-2">主理人问诊总结 / 交付备忘</label>
                <textarea
                  rows={3}
                  value={curatorSummary}
                  onChange={(e) => setCuratorSummary(e.target.value)}
                  placeholder="在问诊完成后录入核心建议或代码架构审查纪要..."
                  className="mt-1.5 w-full rounded-md border border-line-soft bg-surface-2 px-3 py-2 text-[13px] text-ink"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => setAdvisoryModalOpen(false)}
                  className="rounded-md border border-line-soft bg-surface px-4 py-2 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={advisoryLoading}
                  className="rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-contrast hover:bg-accent-ink disabled:opacity-50"
                >
                  {advisoryLoading ? "更新中..." : "保存调度"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
