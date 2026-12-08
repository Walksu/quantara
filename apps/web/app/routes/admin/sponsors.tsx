import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  SponsorInquiryBudget,
  SponsorInquiryItem,
  SponsorInquiryStatus,
  SponsorRoiSummary,
} from "@aihot/contracts/products";
import { AdminPage, Badge, Card, Stat } from "../../features/admin/ui";
import { useAdminMe } from "../../features/admin/action";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") || "inquiries";
  const status = url.searchParams.get("status") || "all";

  const [inquiriesData, roiData] = await Promise.all([
    adminGet<{ items: SponsorInquiryItem[]; total: number }>(
      request,
      `/api/admin/sponsors/inquiries?status=${encodeURIComponent(status)}&limit=50`
    ).catch(() => ({ items: [], total: 0 })),
    adminGet<{ items: SponsorRoiSummary[] }>(
      request,
      "/api/admin/sponsors/roi"
    ).catch(() => ({ items: [] })),
  ]);

  return {
    inquiries: inquiriesData.items || [],
    inquiriesTotal: inquiriesData.total || 0,
    roiSummaries: roiData.items || [],
    activeTab: tab,
    currentStatus: status,
  };
}

export const meta = () => [{ title: `商业赞助与媒体合作 · ${SITE.nameZh}后台` }];

const STATUS_LABELS: Record<SponsorInquiryStatus, { label: string; tone: "warn" | "accent" | "info" | "ok" | "bad" }> = {
  pending: { label: "待跟进", tone: "warn" },
  contacted: { label: "已跟进", tone: "info" },
  negotiating: { label: "洽谈中", tone: "accent" },
  closed: { label: "已签约", tone: "ok" },
  rejected: { label: "已婉拒", tone: "bad" },
};

const BUDGET_LABELS: Record<SponsorInquiryBudget, string> = {
  single: "标准期 (¥15k)",
  quarterly: "旗舰定制 (¥25k)",
  launchpad: "季度战略 (¥60k)",
  custom: "定制非标",
};

export default function AdminSponsorsPage() {
  const { inquiries, inquiriesTotal, roiSummaries, activeTab, currentStatus } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const me = useAdminMe();

  const [leadsList, setLeadsList] = useState<SponsorInquiryItem[]>(inquiries);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesVal, setNotesVal] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const pendingCount = leadsList.filter((l) => l.status === "pending").length;
  const totalClicks = roiSummaries.reduce((acc, curr) => acc + (curr.sponsorClicks || 0), 0);
  const totalViews = roiSummaries.reduce((acc, curr) => acc + (curr.viewCount || 0), 0);
  const avgCtr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(2) : "0.00";

  const handleStatusUpdate = async (id: string, newStatus: SponsorInquiryStatus) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/admin/sponsors/inquiries/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": me.csrf,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setLeadsList((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item))
        );
      }
    } catch (err) {
      console.error("Failed to update status", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveNotes = async (id: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/admin/sponsors/inquiries/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": me.csrf,
        },
        body: JSON.stringify({ internalNotes: notesVal }),
      });
      if (res.ok) {
        setLeadsList((prev) =>
          prev.map((item) => (item.id === id ? { ...item, internalNotes: notesVal } : item))
        );
        setEditingNotesId(null);
      }
    } catch (err) {
      console.error("Failed to update notes", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const copyReport = (r: SponsorRoiSummary) => {
    const text = `### 《${r.productTitle}》商业赞助结案数据报告
- **赞助品牌**：${r.sponsorName}
- **品牌口号**：${r.sponsorTagline || "AI 基础设施技术合作"}
- **深度阅读曝光量 (PV)**：${r.viewCount} 次
- **读者启发互动量**：${r.inspiringCount} 次
- **专属落地页点击量 (Clicks)**：${r.sponsorClicks} 次
- **平均点击转化率 (CTR)**：${r.ctr}%
- **文章公网地址**：${SITE.defaultUrl || "https://quantara.ai"}/products/${r.productSlug}
- **落地页链接**：${r.sponsorCtaUrl || "未配置"}
- **数据来源**：量子基态商业审计中心（防刷量 IP 散列去重与点击流追踪）
- **报告生成时间**：${new Date().toLocaleDateString("zh-CN")}`;

    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(r.productId);
      setTimeout(() => setCopiedId(null), 2500);
    });
  };

  const actions = (
    <div className="flex items-center gap-2">
      <Link
        to="/sponsor"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-1.5 text-[12.5px] font-medium text-ink hover:bg-surface-2 transition-colors"
      >
        <span>查看公开媒体合作页 ↗</span>
      </Link>
      <Link
        to="/admin/products/new"
        className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-[12.5px] font-medium text-accent-contrast hover:opacity-90 transition-opacity"
      >
        <span>+ 新建赞助拆解</span>
      </Link>
    </div>
  );

  return (
    <AdminPage
      title="商业赞助与媒体合作管理"
      subtitle="管理主理人独家深度拆解意向线索、客户交付排期与各篇赞助内容的实时 ROI 结案数据。"
      actions={actions}
    >
      {/* Overview Stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label="累计商业合作线索" value={inquiriesTotal} hint="媒体手册在线留资" />
        <Stat
          label="待跟进咨询"
          value={pendingCount}
          hint="需在 24 小时内加微或回复"
          tone={pendingCount > 0 ? "warn" : "ok"}
        />
        <Stat label="已发布赞助拆解" value={roiSummaries.length} hint="全站深度实测期数" />
        <Stat
          label="累计读者点击引流"
          value={`${totalClicks} 次`}
          hint={`平均点击率 CTR: ${avgCtr}%`}
          tone="ok"
        />
      </div>

      {/* Primary Tab Navigation */}
      <div className="mb-6 flex items-center justify-between border-b border-line-soft pb-2">
        <div className="flex items-center gap-2">
          <Link
            to="?tab=inquiries"
            className={`rounded-control px-4 py-1.5 text-[13px] font-medium transition-colors ${
              activeTab === "inquiries"
                ? "bg-ink font-semibold text-bg"
                : "text-ink-3 hover:text-ink hover:bg-surface-2"
            }`}
          >
            商业合作咨询线索 ({inquiriesTotal})
          </Link>
          <Link
            to="?tab=roi"
            className={`rounded-control px-4 py-1.5 text-[13px] font-medium transition-colors ${
              activeTab === "roi"
                ? "bg-ink font-semibold text-bg"
                : "text-ink-3 hover:text-ink hover:bg-surface-2"
            }`}
          >
            客户交付与 ROI 结案看板 ({roiSummaries.length})
          </Link>
        </div>
      </div>

      {/* Tab 1: Inbound Commercial Leads */}
      {activeTab === "inquiries" && (
        <div className="space-y-4">
          {/* Status Sub-Filters */}
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <span className="text-ink-4 mr-1 font-medium">状态筛选：</span>
            {[
              { key: "all", label: "全部线索" },
              { key: "pending", label: "待跟进" },
              { key: "contacted", label: "已跟进" },
              { key: "negotiating", label: "洽谈中" },
              { key: "closed", label: "已签约" },
              { key: "rejected", label: "已婉拒" },
            ].map((st) => {
              const active = currentStatus === st.key;
              const next = new URLSearchParams(searchParams);
              if (st.key === "all") next.delete("status");
              else next.set("status", st.key);
              return (
                <Link
                  key={st.key}
                  to={`?${next}`}
                  className={`rounded-control px-2.5 py-1 transition-colors ${
                    active
                      ? "bg-surface-2 font-semibold text-ink border border-line"
                      : "text-ink-4 hover:text-ink"
                  }`}
                >
                  {st.label}
                </Link>
              );
            })}
          </div>

          {leadsList.length === 0 ? (
            <Card>
              <div className="py-12 text-center text-[13.5px] text-ink-3">
                暂无对应状态的商业合作咨询线索。外部客户提交表单后将实时汇入此处。
              </div>
            </Card>
          ) : (
            <div className="space-y-3">
              {leadsList.map((lead) => {
                const badgeInfo = STATUS_LABELS[lead.status] || { label: lead.status, tone: "info" };
                const isEditingThisNotes = editingNotesId === lead.id;

                return (
                  <Card key={lead.id} className="transition-all hover:border-line-strong">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      {/* Left: Lead Details */}
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif text-[16px] font-bold text-ink">
                            {lead.companyName}
                          </span>
                          <span className="text-ink-4">/</span>
                          <span className="font-semibold text-[14px] text-accent">
                            {lead.brandProduct}
                          </span>
                          <Badge tone={badgeInfo.tone}>{badgeInfo.label}</Badge>
                          <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-3">
                            {BUDGET_LABELS[lead.budgetRange] || lead.budgetRange}
                          </span>
                        </div>

                        {/* Contact Info Row */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-3">
                          <div>
                            <span className="text-ink-4">联系人：</span>
                            <span className="font-medium text-ink">{lead.contactName}</span>
                            {lead.contactRole && <span className="text-ink-4"> ({lead.contactRole})</span>}
                          </div>
                          <div>
                            <span className="text-ink-4">工作邮箱：</span>
                            <a href={`mailto:${lead.contactEmail}`} className="text-accent hover:underline font-mono">
                              {lead.contactEmail}
                            </a>
                          </div>
                          {lead.contactWechat && (
                            <div>
                              <span className="text-ink-4">微信：</span>
                              <span className="font-mono font-medium text-ink bg-amber-soft/50 px-1.5 py-0.2 rounded">
                                {lead.contactWechat}
                              </span>
                            </div>
                          )}
                          {lead.targetTimeline && (
                            <div>
                              <span className="text-ink-4">期望排期：</span>
                              <span className="text-ink">{lead.targetTimeline}</span>
                            </div>
                          )}
                          <div>
                            <span className="text-ink-4">提交时间：</span>
                            <time dateTime={lead.createdAt}>{beijingDate(lead.createdAt)}</time>
                          </div>
                        </div>

                        {/* Brief Notes */}
                        {lead.briefNotes && (
                          <div className="rounded-xl bg-surface-2 p-3 text-[12.5px] leading-relaxed text-ink-3 border border-line-soft">
                            <span className="font-semibold text-ink-2 mr-1">客户需求描述：</span>
                            {lead.briefNotes}
                          </div>
                        )}

                        {/* Internal Notes */}
                        <div className="text-[12.5px]">
                          {isEditingThisNotes ? (
                            <div className="mt-2 space-y-2">
                              <textarea
                                rows={2}
                                value={notesVal}
                                onChange={(e) => setNotesVal(e.target.value)}
                                placeholder="输入主理人/销售跟进记录与进展..."
                                className="w-full rounded-control border border-line bg-surface p-2 text-[12.5px] text-ink focus:border-accent focus:outline-hidden"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={updatingId === lead.id}
                                  onClick={() => handleSaveNotes(lead.id)}
                                  className="rounded bg-accent px-2.5 py-1 text-[11.5px] font-medium text-accent-contrast hover:opacity-90"
                                >
                                  {updatingId === lead.id ? "保存中..." : "保存备注"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNotesId(null)}
                                  className="rounded border border-line px-2.5 py-1 text-[11.5px] text-ink-3 hover:text-ink"
                                >
                                  取消
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-ink-4">
                              <span>内部跟进备注：</span>
                              <span className="text-ink-2 italic">
                                {lead.internalNotes || "（暂无备注）"}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNotesId(lead.id);
                                  setNotesVal(lead.internalNotes || "");
                                }}
                                className="text-accent hover:underline text-[11.5px]"
                              >
                                编辑备注
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Status Action Select */}
                      <div className="shrink-0 flex sm:flex-col items-center sm:items-end gap-2 pt-1 border-t lg:border-t-0 border-line-soft">
                        <label className="text-[11.5px] font-medium text-ink-4">状态流转：</label>
                        <select
                          value={lead.status}
                          disabled={updatingId === lead.id}
                          onChange={(e) => handleStatusUpdate(lead.id, e.target.value as SponsorInquiryStatus)}
                          className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-[12.5px] text-ink focus:border-accent focus:outline-hidden"
                        >
                          <option value="pending">待跟进 (Pending)</option>
                          <option value="contacted">已跟进 (Contacted)</option>
                          <option value="negotiating">洽谈中 (Negotiating)</option>
                          <option value="closed">已签约 (Closed)</option>
                          <option value="rejected">已婉拒 (Rejected)</option>
                        </select>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: ROI Delivery Summaries */}
      {activeTab === "roi" && (
        <div className="space-y-4">
          {roiSummaries.length === 0 ? (
            <Card>
              <div className="py-12 text-center text-[13.5px] text-ink-3 space-y-3">
                <p>暂无已发布的商业赞助拆解内容。</p>
                <Link
                  to="/admin/products/new"
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-[13px] font-medium text-accent-contrast hover:opacity-90"
                >
                  <span>立即新建并发布商业赞助拆解 →</span>
                </Link>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {roiSummaries.map((summary) => {
                const isCopied = copiedId === summary.productId;

                return (
                  <Card key={summary.productId} className="flex flex-col justify-between">
                    <div className="space-y-3">
                      {/* Sponsor Header */}
                      <div className="flex items-start justify-between gap-3 border-b border-line-soft pb-3">
                        <div className="flex items-center gap-2.5">
                          {summary.sponsorLogoUrl ? (
                            <img
                              src={summary.sponsorLogoUrl}
                              alt={summary.sponsorName}
                              className="size-8 rounded-md object-contain bg-surface-2 p-0.5 border border-line-soft"
                            />
                          ) : (
                            <span className="flex size-8 items-center justify-center rounded-md bg-amber-500/10 text-[14px]">
                              ⚡
                            </span>
                          )}
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-[14px] text-ink">
                              <span>{summary.sponsorName}</span>
                              <span className="rounded bg-amber-500/10 px-1.5 py-0.2 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                特邀拆解
                              </span>
                            </div>
                            {summary.sponsorTagline && (
                              <p className="line-clamp-1 text-[11.5px] text-ink-4">
                                {summary.sponsorTagline}
                              </p>
                            )}
                          </div>
                        </div>

                        {summary.publishedAt && (
                          <span className="text-[11.5px] text-ink-4">
                            {beijingDate(summary.publishedAt)}
                          </span>
                        )}
                      </div>

                      {/* Product Title */}
                      <h3 className="font-serif text-[16px] font-bold leading-snug text-ink hover:text-accent transition-colors">
                        <Link to={`/products/${summary.productSlug}`} target="_blank" rel="noopener noreferrer">
                          {summary.productTitle}
                        </Link>
                      </h3>

                      {/* ROI Metric Grid */}
                      <div className="grid grid-cols-4 gap-2 rounded-xl bg-surface-2 p-3 text-center border border-line-soft">
                        <div>
                          <div className="text-[11px] text-ink-4">阅读曝光 (PV)</div>
                          <div className="font-serif font-bold text-ink text-[16px] mt-0.5">
                            {summary.viewCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-ink-4">启发互动 💡</div>
                          <div className="font-serif font-bold text-gold-deep text-[16px] mt-0.5">
                            {summary.inspiringCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-ink-4">专属点击 (Clicks)</div>
                          <div className="font-serif font-bold text-accent text-[16px] mt-0.5">
                            {summary.sponsorClicks}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-ink-4">转化率 (CTR)</div>
                          <div className="font-serif font-bold text-emerald-600 dark:text-emerald-400 text-[16px] mt-0.5">
                            {summary.ctr}%
                          </div>
                        </div>
                      </div>

                      {/* CTA & Tracking Info */}
                      <div className="space-y-1 text-[12px] text-ink-3">
                        <div className="flex items-center gap-1 truncate">
                          <span className="text-ink-4">福利文案：</span>
                          <span className="truncate">{summary.sponsorCtaText || "未设置福利引导"}</span>
                        </div>
                        <div className="flex items-center gap-1 truncate">
                          <span className="text-ink-4">落地页：</span>
                          {summary.sponsorCtaUrl ? (
                            <a
                              href={summary.sponsorCtaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-accent truncate hover:underline"
                            >
                              {summary.sponsorCtaUrl}
                            </a>
                          ) : (
                            <span className="text-ink-4">无</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="mt-4 pt-3 border-t border-line-soft flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/products/${summary.productSlug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] text-ink-3 hover:text-ink hover:underline"
                        >
                          前台查看 ↗
                        </Link>
                        <span className="text-ink-4">·</span>
                        <Link
                          to={`/admin/products/${summary.productId}`}
                          className="text-[12px] text-accent hover:underline"
                        >
                          编辑配置
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => copyReport(summary)}
                        className={`inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-[12px] font-medium transition-all ${
                          isCopied
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold"
                            : "border border-line bg-surface-2 text-ink hover:bg-surface active:scale-95"
                        }`}
                      >
                        <span>{isCopied ? "✓ 报告已复制" : "📋 复制结案报告"}</span>
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AdminPage>
  );
}
