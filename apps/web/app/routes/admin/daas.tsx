import { useState } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { DaasApiKey, DaasPlanTier } from "@aihot/contracts/daas";
import { AdminPage, Badge, Card, DataTable } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { CopyButton } from "../../components/CodeBlock";

interface AdminDaasStats {
  totalKeys: number;
  activeKeys: number;
  todayCalls: number;
  planCounts: Record<string, number>;
  topTools: Array<{ tool: string; count: number }>;
}

export async function loader({ request }: { request: Request }) {
  const [keysRes, statsRes] = await Promise.all([
    adminGet<{ items: DaasApiKey[] }>(request, "/api/admin/daas/keys").catch(() => ({ items: [] })),
    adminGet<AdminDaasStats>(request, "/api/admin/daas/stats").catch(() => ({
      totalKeys: 0,
      activeKeys: 0,
      todayCalls: 0,
      planCounts: {},
      topTools: [],
    })),
  ]);

  return {
    items: keysRes.items || [],
    stats: statsRes,
  };
}

export const meta = () => [{ title: `DaaS 与 API 凭据管控 · ${SITE.nameZh}后台` }];

export default function AdminDaasPage() {
  const { items: initialItems, stats } = useLoaderData<typeof loader>();
  const [items, setItems] = useState<DaasApiKey[]>(initialItems);

  // Issue modal
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [clientName, setClientName] = useState("");
  const [planTier, setPlanTier] = useState<DaasPlanTier>("team");
  const [rateLimit, setRateLimit] = useState(300);
  const [dailyQuota, setDailyQuota] = useState(50000);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newIssuedKey, setNewIssuedKey] = useState<{ rawKey: string; key: DaasApiKey } | null>(null);

  const handleIssueKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/admin/daas/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: clientName.trim(),
          planTier,
          rateLimitPerMin: Number(rateLimit),
          dailyQuota: Number(dailyQuota),
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.rawKey && data.key) {
        setItems([data.key, ...items]);
        setNewIssuedKey(data);
        setClientName("");
        setNotes("");
      } else {
        alert(data.error?.message || "创建失败");
      }
    } catch (err) {
      alert("签发失败: " + String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm("确认吊销此凭据？吊销后该凭据将立即无法调用 API。")) return;
    try {
      const res = await fetch(`/api/admin/daas/keys/${id}`, { method: "DELETE" });
      if (res.ok) {
        setItems(items.map((it) => (it.id === id ? { ...it, status: "revoked" } : it)));
      }
    } catch (err) {
      alert("操作失败: " + String(err));
    }
  };

  return (
    <AdminPage
      title="DaaS 与智能体 API 凭据管控"
      subtitle="管理面向个人开发者与大客户的 API Key 凭据、用量配额、QPM 流控及全站调用热度。"
      actions={
        <button
          type="button"
          onClick={() => {
            setNewIssuedKey(null);
            setShowIssueModal(true);
          }}
          className="rounded-mark bg-ink px-3 py-1.5 text-[13px] font-medium text-bg hover:opacity-90"
        >
          + 签发大客户/企业专属 Key
        </button>
      }
    >
      {/* 概览统计卡片 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card title="总 API 凭据数">
          <div className="text-[28px] font-bold font-mono text-ink">{stats.totalKeys}</div>
          <div className="mt-1 text-[12px] text-ink-4">生效中凭据: {stats.activeKeys}</div>
        </Card>
        <Card title="今日全站总请求数">
          <div className="text-[28px] font-bold font-mono text-accent">
            {stats.todayCalls.toLocaleString()}
          </div>
          <div className="mt-1 text-[12px] text-ink-4">原子计数聚合</div>
        </Card>
        <Card title="套餐分布">
          <div className="space-y-1 text-[12px] text-ink-2">
            <div className="flex justify-between">
              <span>企业旗舰/专属:</span>
              <span className="font-mono font-semibold">{(stats.planCounts as Record<string, number>)?.enterprise || 0}</span>
            </div>
            <div className="flex justify-between">
              <span>团队版 (Team):</span>
              <span className="font-mono font-semibold">{(stats.planCounts as Record<string, number>)?.team || 0}</span>
            </div>
            <div className="flex justify-between">
              <span>个人专业 (Developer):</span>
              <span className="font-mono font-semibold">{(stats.planCounts as Record<string, number>)?.developer || 0}</span>
            </div>
          </div>
        </Card>
        <Card title="近7天热门 Tool Top 3">
          <div className="space-y-1 text-[12px]">
            {stats.topTools.slice(0, 3).map((t, idx) => (
              <div key={t.tool} className="flex justify-between truncate text-ink-2">
                <span className="truncate">{idx + 1}. {t.tool}</span>
                <span className="font-mono text-ink-4">{t.count}</span>
              </div>
            ))}
            {stats.topTools.length === 0 && (
              <div className="text-ink-4">暂无调用日志</div>
            )}
          </div>
        </Card>
      </div>

      {/* 凭据管理列表 */}
      <div className="mt-6">
        <DataTable<DaasApiKey>
          columns={[
            {
              key: "client",
              label: "客户端 / 企业",
              render: (k) => (
                <div>
                  <div className="font-semibold text-ink">{k.clientName}</div>
                  {k.notes && <div className="text-[11px] text-ink-4">{k.notes}</div>}
                </div>
              ),
            },
            {
              key: "prefix",
              label: "公开前缀",
              render: (k) => (
                <code className="font-mono text-[12px] text-ink-3">{k.keyPrefix}...</code>
              ),
            },
            {
              key: "tier",
              label: "套餐级别",
              render: (k) => {
                const tone =
                  k.planTier === "enterprise"
                    ? "accent"
                    : k.planTier === "team"
                    ? "warn"
                    : "ok";
                return <Badge tone={tone}>{k.planTier.toUpperCase()}</Badge>;
              },
            },
            {
              key: "rate",
              label: "速率 / 每日配额",
              render: (k) => (
                <div className="text-[12px]">
                  <div>{k.rateLimitPerMin} QPM</div>
                  <div className="text-ink-4">{k.dailyQuota.toLocaleString()} 次/日</div>
                </div>
              ),
            },
            {
              key: "calls",
              label: "累计调用",
              render: (k) => (
                <span className="font-mono text-[12px]">{k.totalCalls.toLocaleString()}</span>
              ),
            },
            {
              key: "status",
              label: "状态",
              render: (k) => (
                <Badge tone={k.status === "active" ? "ok" : "bad"}>
                  {k.status === "active" ? "正常" : "已吊销"}
                </Badge>
              ),
            },
            {
              key: "actions",
              label: "操作",
              align: "right",
              render: (k) => (
                <div>
                  {k.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.id)}
                      className="text-[12px] text-hot hover:underline"
                    >
                      吊销
                    </button>
                  ) : (
                    <span className="text-[12px] text-ink-4">不可用</span>
                  )}
                </div>
              ),
            },
          ]}
          rows={items}
          rowKey={(k) => k.id}
          empty="暂无 API Key 凭据"
        />
      </div>

      {/* 签发弹窗 */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-card border border-line bg-surface p-6 shadow-xl">
            <h3 className="text-[16px] font-bold text-ink">签发企业 / 大客户 API Key</h3>

            {newIssuedKey ? (
              <div className="mt-4 space-y-4">
                <div className="rounded border-2 border-ok bg-ok/5 p-4">
                  <div className="text-[13px] font-bold text-ok">
                    ✅ 凭据生成成功！请务必立即复制并交付客户（明文仅显示一次）
                  </div>
                  <div className="mt-2 flex items-center gap-2 rounded bg-surface border border-line p-2">
                    <code className="min-w-0 flex-1 font-mono text-[12.5px] font-bold text-ink select-all">
                      {newIssuedKey.rawKey}
                    </code>
                    <CopyButton text={newIssuedKey.rawKey} label="复制" />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowIssueModal(false)}
                    className="rounded-mark bg-ink px-4 py-1.5 text-[13px] text-bg font-medium"
                  >
                    完成
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleIssueKey} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-[12px] font-medium text-ink-2">企业/客户端名称</label>
                  <input
                    type="text"
                    required
                    placeholder="如：某量化投研部, ByteDance AI Lab"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="mt-1 w-full rounded border border-line bg-bg px-3 py-1.5 text-[13px] text-ink"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-ink-2">套餐等级</label>
                    <select
                      value={planTier}
                      onChange={(e) => {
                        const p = e.target.value as DaasPlanTier;
                        setPlanTier(p);
                        if (p === "enterprise") {
                          setRateLimit(1000);
                          setDailyQuota(500000);
                        } else if (p === "team") {
                          setRateLimit(300);
                          setDailyQuota(50000);
                        } else {
                          setRateLimit(60);
                          setDailyQuota(5000);
                        }
                      }}
                      className="mt-1 w-full rounded border border-line bg-bg px-2.5 py-1.5 text-[13px] text-ink"
                    >
                      <option value="developer">Developer 个人版 (60 QPM / 5K 次)</option>
                      <option value="team">Team 团队版 (300 QPM / 50K 次)</option>
                      <option value="enterprise">Enterprise 旗舰版 (1000 QPM / 500K 次)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-ink-2">速率限制 (QPM)</label>
                    <input
                      type="number"
                      required
                      min={5}
                      value={rateLimit}
                      onChange={(e) => setRateLimit(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-line bg-bg px-3 py-1.5 text-[13px] text-ink"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-ink-2">每日配额 (次/日)</label>
                  <input
                    type="number"
                    required
                    min={100}
                    value={dailyQuota}
                    onChange={(e) => setDailyQuota(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-line bg-bg px-3 py-1.5 text-[13px] text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-ink-2">商务备注 / 合同编号</label>
                  <input
                    type="text"
                    placeholder="如：年付合同 2026-Q4-089"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full rounded border border-line bg-bg px-3 py-1.5 text-[13px] text-ink"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowIssueModal(false)}
                    className="rounded-mark border border-line px-3 py-1.5 text-[13px] text-ink-3 hover:text-ink"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-mark bg-ink px-4 py-1.5 text-[13px] font-medium text-bg hover:opacity-90 disabled:opacity-50"
                  >
                    {isSubmitting ? "签发中..." : "立即签发"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
