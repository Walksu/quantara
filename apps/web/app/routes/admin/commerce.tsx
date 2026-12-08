import { useState } from "react";
import { useLoaderData, useNavigate, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  CommerceKpiOverview,
  CommerceMemberItem,
  CommerceMembersResponse,
  CommerceOrderItem,
  CommerceOrdersResponse,
} from "@aihot/contracts";
import {
  AdminPage,
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  Input,
  Select,
  Stat,
  Time,
  type Column,
} from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { toast } from "../../features/admin/toast";
import { IconCheck, IconCopy } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") || "orders";
  const q = url.searchParams.get("q") || "";
  const provider = url.searchParams.get("provider") || "all";
  const status = url.searchParams.get("status") || "all";
  const tier = url.searchParams.get("tier") || "all";
  const page = url.searchParams.get("page") || "1";

  const [kpi, ordersData, membersData] = await Promise.all([
    adminGet<CommerceKpiOverview>(request, "/api/admin/commerce/kpi").catch(() => null),
    tab === "orders"
      ? adminGet<CommerceOrdersResponse>(
          request,
          `/api/admin/commerce/orders?q=${encodeURIComponent(q)}&provider=${provider}&status=${status}&page=${page}&pageSize=20`
        ).catch(() => ({ items: [], total: 0, page: 1, pageSize: 20 }))
      : null,
    tab === "members"
      ? adminGet<CommerceMembersResponse>(
          request,
          `/api/admin/commerce/members?q=${encodeURIComponent(q)}&tier=${tier}&page=${page}&pageSize=20`
        ).catch(() => ({ items: [], total: 0, page: 1, pageSize: 20 }))
      : null,
  ]);

  return {
    tab,
    q,
    provider,
    status,
    tier,
    page: Number(page) || 1,
    kpi: kpi || {
      totalRevenueCny: 0,
      monthRevenueCny: 0,
      todayRevenueCny: 0,
      channelBreakdown: { alipayCny: 0, wechatCny: 0, paypalCny: 0, stripeCny: 0 },
      totalMembers: 0,
      activeProMembers: 0,
      expiringProMembers: 0,
      freeMembers: 0,
      recent30DaysTrend: [],
    },
    orders: ordersData,
    members: membersData,
  };
}

export const meta = () => [{ title: `会员与订单 · ${SITE.nameZh}后台` }];

export default function AdminCommercePage() {
  const { tab, q, provider, status, tier, page, kpi, orders, members } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Manual Adjust Modal State
  const [adjustTarget, setAdjustTarget] = useState<CommerceMemberItem | null>(null);
  const [adjustAction, setAdjustAction] = useState<"grant_days" | "set_tier" | "revoke">("grant_days");
  const [adjustDays, setAdjustDays] = useState(365);
  const [adjustTier, setAdjustTier] = useState<"free" | "pro_personal" | "pro_team">("pro_personal");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast("已复制到剪贴板", "ok");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSyncOrder = async (orderId: string) => {
    setSyncingId(orderId);
    try {
      const res = await fetch(`/api/admin/commerce/orders/${orderId}/sync`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        toast(`核账完成：当前订单状态为 [${data.status}]`, "ok");
        navigate(".", { replace: true });
      } else {
        toast(data.detail || "同步对账失败", "error");
      }
    } catch {
      toast("网络请求异常", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    if (!adjustReason.trim()) {
      toast("请填写调整原因以便审计留痕", "error");
      return;
    }
    setAdjustSubmitting(true);
    try {
      const res = await fetch(`/api/admin/commerce/members/${adjustTarget.id}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: adjustAction,
          days: adjustAction === "grant_days" ? adjustDays : undefined,
          tier: adjustAction === "set_tier" ? adjustTier : undefined,
          reason: adjustReason.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast("会员权益已更新并完成审计记录", "ok");
        setAdjustTarget(null);
        setAdjustReason("");
        navigate(".", { replace: true });
      } else {
        toast(data.detail || "操作失败", "error");
      }
    } catch {
      toast("提交网络异常", "error");
    } finally {
      setAdjustSubmitting(false);
    }
  };

  // 30 days max value for bar chart height calculation
  const maxDayRev = Math.max(1, ...kpi.recent30DaysTrend.map((d) => d.revenueCny));

  // Orders Table Columns
  const orderColumns: Column<CommerceOrderItem>[] = [
    {
      key: "id",
      label: "订单流水号",
      render: (r) => (
        <div className="flex items-center gap-1.5 font-mono text-[12px]">
          <span className="text-ink font-medium">{r.id}</span>
          <button
            type="button"
            onClick={() => handleCopy(r.id, r.id)}
            className="text-ink-4 hover:text-ink transition-colors p-0.5"
            title="复制订单号"
          >
            {copiedId === r.id ? <IconCheck className="size-3 text-ok" /> : <IconCopy className="size-3" />}
          </button>
        </div>
      ),
    },
    {
      key: "member",
      label: "购买读者",
      render: (r) => (
        <div className="flex items-center gap-2">
          {r.memberAvatarUrl ? (
            <img src={r.memberAvatarUrl} alt="" className="size-6 rounded-full border border-line-soft object-cover" />
          ) : (
            <div className="size-6 rounded-full bg-surface-2 border border-line-soft text-[10px] flex items-center justify-center font-medium text-ink-2">
              {r.memberNickname.slice(0, 1)}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink truncate">{r.memberNickname}</div>
            {r.memberEmail && <div className="text-[11px] text-ink-4 truncate">{r.memberEmail}</div>}
          </div>
        </div>
      ),
    },
    {
      key: "sku",
      label: "订购商品",
      render: (r) => (
        <div className="text-[13px] text-ink-2">
          {r.description}
          {r.sku === "pro_personal" && (
            <span className="ml-1.5 inline-block text-[10.5px] px-1.5 py-0.2 rounded bg-surface-2 text-ink-3">PRO</span>
          )}
        </div>
      ),
    },
    {
      key: "provider",
      label: "支付渠道",
      render: (r) => {
        if (r.provider === "alipay") {
          return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#1677ff]/10 text-[#1677ff]">支付宝</span>;
        }
        if (r.provider === "wechat") {
          return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#07c160]/10 text-[#07c160]">微信支付</span>;
        }
        if (r.provider === "stripe") {
          return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#00D66F]/15 text-[#047857]">Stripe / Link</span>;
        }
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#003087]/10 text-[#003087]">PayPal</span>;
      },
    },
    {
      key: "amount",
      label: "金额 (CNY)",
      align: "right",
      render: (r) => (
        <span className="num font-semibold text-[13.5px] text-ink">
          ¥{r.amountCny.toFixed(2)}
        </span>
      ),
    },
    {
      key: "tradeNo",
      label: "官方交易号",
      render: (r) =>
        r.providerTradeNo ? (
          <div className="flex items-center gap-1 font-mono text-[11px] text-ink-3">
            <span className="truncate max-w-[130px]" title={r.providerTradeNo}>{r.providerTradeNo}</span>
            <button
              type="button"
              onClick={() => handleCopy(r.providerTradeNo!, r.id + "_trade")}
              className="text-ink-4 hover:text-ink transition-colors"
            >
              {copiedId === r.id + "_trade" ? <IconCheck className="size-3 text-ok" /> : <IconCopy className="size-3" />}
            </button>
          </div>
        ) : (
          <span className="text-ink-4 text-[12px]">—</span>
        ),
    },
    {
      key: "status",
      label: "状态",
      render: (r) => {
        const tone = r.status === "paid" ? "ok" : r.status === "created" ? "warn" : r.status === "refunded" ? "bad" : "muted";
        const label = r.status === "paid" ? "已支付" : r.status === "created" ? "待支付" : r.status === "refunded" ? "已退款" : r.status === "closed" ? "已关闭" : "失败";
        return <Badge tone={tone}>{label}</Badge>;
      },
    },
    {
      key: "time",
      label: "时间",
      render: (r) => (
        <div className="text-[12px] text-ink-3">
          <Time at={r.paidAt || r.createdAt} />
        </div>
      ),
    },
    {
      key: "actions",
      label: "操作",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {r.status === "created" && (
            <button
              type="button"
              disabled={syncingId === r.id}
              onClick={() => handleSyncOrder(r.id)}
              className="text-[11.5px] px-2 py-0.5 rounded border border-line-soft bg-surface text-ink-2 hover:text-ink hover:border-line-strong transition-colors disabled:opacity-50"
            >
              {syncingId === r.id ? "对账中..." : "核账"}
            </button>
          )}
        </div>
      ),
    },
  ];

  // Members Table Columns
  const memberColumns: Column<CommerceMemberItem>[] = [
    {
      key: "member",
      label: "读者档案",
      render: (r) => (
        <div className="flex items-center gap-2.5">
          {r.avatarUrl ? (
            <img src={r.avatarUrl} alt="" className="size-7 rounded-full border border-line-soft object-cover" />
          ) : (
            <div className="size-7 rounded-full bg-surface-2 border border-line-soft text-[11px] flex items-center justify-center font-medium text-ink-2">
              {r.nickname.slice(0, 1)}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink flex items-center gap-1.5">
              <span>{r.nickname}</span>
              {r.hasWechat && <span className="text-[10px] px-1 py-0.2 rounded bg-[#07c160]/10 text-[#07c160]">微信</span>}
              {r.hasGoogle && <span className="text-[10px] px-1 py-0.2 rounded bg-surface-2 text-ink-3">Google</span>}
            </div>
            <div className="text-[11px] text-ink-4 truncate font-mono">{r.email || r.id}</div>
          </div>
        </div>
      ),
    },
    {
      key: "tier",
      label: "会员等级",
      render: (r) => {
        if (r.tier === "pro_team") return <Badge tone="ok">Pro 团队版</Badge>;
        if (r.tier === "pro_personal") return <Badge tone="accent">Pro 个人版</Badge>;
        return <Badge tone="muted">普通读者</Badge>;
      },
    },
    {
      key: "validity",
      label: "有效期与剩余天数",
      render: (r) => {
        if (!r.validUntil) return <span className="text-ink-4 text-[12px]">永久免费</span>;
        if (!r.isPro) return <span className="text-ink-4 text-[12px]">已过期 ({r.validUntil.slice(0, 10)})</span>;
        const isExpiring = r.remainingDays <= 7;
        return (
          <div className="text-[12.5px]">
            <span className={`font-medium ${isExpiring ? "text-amber" : "text-ink"}`}>
              还剩 {r.remainingDays} 天
            </span>
            <span className="text-ink-4 text-[11px] ml-1.5">({r.validUntil.slice(0, 10)})</span>
            {isExpiring && <span className="ml-1 text-[10px] px-1 py-0.2 rounded bg-amber/10 text-amber">临期</span>}
          </div>
        );
      },
    },
    {
      key: "spent",
      label: "累计消费 (LTV)",
      align: "right",
      render: (r) => (
        <div className="text-right">
          <div className="num font-semibold text-[13px] text-ink">¥{r.totalSpentCny}</div>
          <div className="text-[11px] text-ink-4">{r.paidOrderCount} 笔已支付订单</div>
        </div>
      ),
    },
    {
      key: "joined",
      label: "注册时间",
      render: (r) => (
        <div className="text-[12px] text-ink-3">
          <Time at={r.createdAt} />
        </div>
      ),
    },
    {
      key: "actions",
      label: "操作",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setAdjustTarget(r);
              setAdjustAction("grant_days");
              setAdjustDays(365);
              setAdjustTier(r.tier === "pro_team" ? "pro_team" : "pro_personal");
              setAdjustReason("");
            }}
            className="text-[12px] px-2.5 py-1 rounded border border-line-soft bg-surface text-ink hover:border-line-strong hover:bg-surface-2 transition-colors"
          >
            调整权益
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminPage
      title="会员与订单"
      subtitle="全天候监控平台商业营收、支付对账流水与会员全生命周期"
      actions={
        <div className="flex items-center gap-2">
          <Button
            tone={tab === "orders" ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              searchParams.set("tab", "orders");
              searchParams.set("page", "1");
              setSearchParams(searchParams);
            }}
          >
            交易订单流水
          </Button>
          <Button
            tone={tab === "members" ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              searchParams.set("tab", "members");
              searchParams.set("page", "1");
              setSearchParams(searchParams);
            }}
          >
            用户与会员花名册
          </Button>
        </div>
      }
    >
      {/* 4 大核心 KPI 指标卡片 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <Stat
          label="累计总营收 (CNY)"
          value={`¥${kpi.totalRevenueCny.toLocaleString()}`}
          hint={`本月入账 ¥${kpi.monthRevenueCny.toLocaleString()} · 今日 ¥${kpi.todayRevenueCny}`}
          tone="ok"
        />
        <Stat
          label="活跃 PRO 会员"
          value={`${kpi.activeProMembers} 位`}
          hint={`全站注册读者 ${kpi.totalMembers} 位 · 免费 ${kpi.freeMembers}`}
          tone="accent"
        />
        <Stat
          label="7天内临期会员"
          value={`${kpi.expiringProMembers} 位`}
          hint="到期预警需跟进续期维护"
          tone={kpi.expiringProMembers > 0 ? "warn" : "ok"}
        />
        <Stat
          label="支付宝渠道收入"
          value={`¥${kpi.channelBreakdown.alipayCny.toLocaleString()}`}
          hint={`微信 ¥${kpi.channelBreakdown.wechatCny.toLocaleString()} · PayPal ¥${kpi.channelBreakdown.paypalCny.toLocaleString()} · Link/Stripe ¥${(kpi.channelBreakdown.stripeCny ?? 0).toLocaleString()}`}
        />
      </div>

      {/* 近 30 天每日营收走势水墨柱状图 */}
      {kpi.recent30DaysTrend.length > 0 && (
        <Card title="近 30 天营收走势 (流水趋势图)" className="mb-6">
          <div className="flex items-end gap-1.5 h-28 pt-4 pb-2 px-1 overflow-x-auto">
            {kpi.recent30DaysTrend.map((d) => {
              const heightPct = Math.max(4, Math.round((d.revenueCny / maxDayRev) * 100));
              return (
                <div key={d.date} className="flex-1 min-w-3 flex flex-col items-center group relative">
                  {/* Tooltip on hover */}
                  <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-ink text-bg text-[11px] px-2 py-1 rounded shadow-md pointer-events-none whitespace-nowrap z-20">
                    <div className="font-semibold">{d.date}</div>
                    <div>¥{d.revenueCny} ({d.orderCount} 笔)</div>
                  </div>
                  {/* Bar */}
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t transition-all ${
                      d.revenueCny > 0 ? "bg-ink hover:bg-accent" : "bg-line-soft"
                    }`}
                  />
                  <span className="text-[9px] text-ink-4 mt-1 block truncate w-full text-center">
                    {d.date.slice(8)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Tab 1: 交易订单流水 */}
      {tab === "orders" && orders && (
        <Card
          title={
            <div className="flex items-center gap-3">
              <span>交易订单流水</span>
              <span className="text-[12px] font-normal text-ink-4">共 {orders.total} 笔记录</span>
            </div>
          }
          right={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="搜索订单号 / 流水号 / 昵称..."
                defaultValue={q}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    searchParams.set("q", (e.target as HTMLInputElement).value);
                    searchParams.set("page", "1");
                    setSearchParams(searchParams);
                  }
                }}
                className="w-48 sm:w-60 text-[12.5px] px-2.5 py-1 rounded border border-line-soft bg-surface text-ink placeholder:text-ink-4 focus:outline-none focus:border-line-strong"
              />
              <select
                value={provider}
                onChange={(e) => {
                  searchParams.set("provider", e.target.value);
                  searchParams.set("page", "1");
                  setSearchParams(searchParams);
                }}
                className="text-[12.5px] px-2 py-1 rounded border border-line-soft bg-surface text-ink focus:outline-none"
              >
                <option value="all">所有渠道</option>
                <option value="alipay">支付宝</option>
                <option value="wechat">微信支付</option>
                <option value="stripe">Stripe / Link</option>
                <option value="paypal">PayPal</option>
              </select>
              <select
                value={status}
                onChange={(e) => {
                  searchParams.set("status", e.target.value);
                  searchParams.set("page", "1");
                  setSearchParams(searchParams);
                }}
                className="text-[12.5px] px-2 py-1 rounded border border-line-soft bg-surface text-ink focus:outline-none"
              >
                <option value="all">所有状态</option>
                <option value="paid">已支付</option>
                <option value="created">待支付</option>
                <option value="refunded">已退款</option>
                <option value="closed">已关闭</option>
              </select>
            </div>
          }
          pad={false}
        >
          <DataTable
            rows={orders.items}
            columns={orderColumns}
            rowKey={(r) => r.id}
            empty="暂无匹配的订单流水记录"
          />
          {orders.total > orders.pageSize && (
            <div className="flex items-center justify-between p-4 border-t border-line-soft text-[12.5px] text-ink-3">
              <span>第 {page} 页 / 共 {Math.ceil(orders.total / orders.pageSize)} 页</span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={page <= 1}
                  onClick={() => {
                    searchParams.set("page", String(page - 1));
                    setSearchParams(searchParams);
                  }}
                >
                  上一页
                </Button>
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={page * orders.pageSize >= orders.total}
                  onClick={() => {
                    searchParams.set("page", String(page + 1));
                    setSearchParams(searchParams);
                  }}
                >
                  下一页
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: 用户与会员花名册 */}
      {tab === "members" && members && (
        <Card
          title={
            <div className="flex items-center gap-3">
              <span>用户与会员花名册</span>
              <span className="text-[12px] font-normal text-ink-4">共 {members.total} 位读者</span>
            </div>
          }
          right={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="搜索读者昵称 / 邮箱 / ID..."
                defaultValue={q}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    searchParams.set("q", (e.target as HTMLInputElement).value);
                    searchParams.set("page", "1");
                    setSearchParams(searchParams);
                  }
                }}
                className="w-48 sm:w-60 text-[12.5px] px-2.5 py-1 rounded border border-line-soft bg-surface text-ink placeholder:text-ink-4 focus:outline-none focus:border-line-strong"
              />
              <select
                value={tier}
                onChange={(e) => {
                  searchParams.set("tier", e.target.value);
                  searchParams.set("page", "1");
                  setSearchParams(searchParams);
                }}
                className="text-[12.5px] px-2 py-1 rounded border border-line-soft bg-surface text-ink focus:outline-none"
              >
                <option value="all">全部读者</option>
                <option value="pro">仅有效 PRO</option>
                <option value="expiring">7天内临期</option>
                <option value="free">免费读者</option>
              </select>
            </div>
          }
          pad={false}
        >
          <DataTable
            rows={members.items}
            columns={memberColumns}
            rowKey={(r) => r.id}
            empty="未找到符合条件的读者"
          />
          {members.total > members.pageSize && (
            <div className="flex items-center justify-between p-4 border-t border-line-soft text-[12.5px] text-ink-3">
              <span>第 {page} 页 / 共 {Math.ceil(members.total / members.pageSize)} 页</span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={page <= 1}
                  onClick={() => {
                    searchParams.set("page", String(page - 1));
                    setSearchParams(searchParams);
                  }}
                >
                  上一页
                </Button>
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={page * members.pageSize >= members.total}
                  onClick={() => {
                    searchParams.set("page", String(page + 1));
                    setSearchParams(searchParams);
                  }}
                >
                  下一页
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 手动调整会员权益弹窗 (Modal) */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-panel border border-line-soft bg-surface p-5 shadow-2xl">
            <h3 className="text-[16px] font-semibold text-ink mb-1">调整会员权益</h3>
            <p className="text-[12.5px] text-ink-3 mb-4">
              目标读者：<span className="font-medium text-ink">{adjustTarget.nickname}</span> ({adjustTarget.id})
            </p>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <Field label="操作类型">
                <Select
                  value={adjustAction}
                  onChange={(e) => setAdjustAction(e.target.value as any)}
                >
                  <option value="grant_days">延长会员有效期 (顺延天数)</option>
                  <option value="set_tier">直接修改会员等级</option>
                  <option value="revoke">撤销会员 (重置为免费)</option>
                </Select>
              </Field>

              {adjustAction === "grant_days" && (
                <Field label="延长天数" hint="在现有到期日基础上向后顺延 (不吞天数)">
                  <Input
                    type="number"
                    min={1}
                    max={3650}
                    value={adjustDays}
                    onChange={(e) => setAdjustDays(Number(e.target.value))}
                    required
                  />
                </Field>
              )}

              {adjustAction === "set_tier" && (
                <Field label="目标会员等级">
                  <Select
                    value={adjustTier}
                    onChange={(e) => setAdjustTier(e.target.value as any)}
                  >
                    <option value="pro_personal">Pro 个人版 (1年)</option>
                    <option value="pro_team">Pro 团队版 (1年)</option>
                    <option value="free">普通免费读者</option>
                  </Select>
                </Field>
              )}

              <Field label="调整原因 (必填审计项)" hint="将永久记录至平台审计日志">
                <Input
                  type="text"
                  placeholder="如：大客户线下对公签约、故障补偿、申诉补天..."
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  required
                />
              </Field>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  tone="secondary"
                  onClick={() => setAdjustTarget(null)}
                  disabled={adjustSubmitting}
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  tone="primary"
                  disabled={adjustSubmitting}
                >
                  {adjustSubmitting ? "保存中..." : "确认生效"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
