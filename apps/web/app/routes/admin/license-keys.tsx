import { useState } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { LicenseKeyItem, LicenseKeyListResponse } from "@aihot/contracts/pro";
import { AdminPage, Badge, Card, DataTable } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";
import { IconCheck, IconCopy } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "";
  const tier = url.searchParams.get("tier") || "";
  const page = url.searchParams.get("page") || "1";

  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (tier) qs.set("tier", tier);
  if (page) qs.set("page", page);
  qs.set("limit", "50");

  const data = await adminGet<LicenseKeyListResponse>(
    request,
    `/api/admin/license-keys?${qs.toString()}`
  );

  return {
    items: data.items || [],
    total: data.total || 0,
    currentStatus: status,
    currentTier: tier,
  };
}

export const meta = () => [{ title: `授权码管理 · ${SITE.nameZh}后台` }];

export default function AdminLicenseKeysPage() {
  const { items, total, currentStatus, currentTier } = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  const [createOpen, setCreateOpen] = useState(false);
  const [tier, setTier] = useState<"pro_personal" | "pro_team">("pro_personal");
  const [count, setCount] = useState(1);
  const [validDays, setValidDays] = useState(365);
  const [maxSeats, setMaxSeats] = useState(1);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleTierChange = (nextTier: "pro_personal" | "pro_team") => {
    setTier(nextTier);
    if (nextTier === "pro_team" && maxSeats === 1) {
      setMaxSeats(5);
    } else if (nextTier === "pro_personal") {
      setMaxSeats(1);
    }
  };

  const handleCreateKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/license-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          count,
          validDays,
          maxSeats,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCreateOpen(false);
        setNote("");
        navigate(".", { replace: true });
      } else {
        alert("生成授权码失败: " + (data.detail || "未知错误"));
      }
    } catch (err: any) {
      alert("请求异常: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string, keyCode: string) => {
    if (!confirm(`确定要作废授权码 ${keyCode} 吗？作废后不可恢复。`)) return;
    try {
      const res = await fetch(`/api/admin/license-keys/${id}/revoke`, {
        method: "POST",
      });
      if (res.ok) {
        navigate(".", { replace: true });
      } else {
        alert("作废失败");
      }
    } catch (err: any) {
      alert("作废请求异常: " + err.message);
    }
  };

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedKey(code);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const filterUrl = (overrides: Record<string, string | null>) => {
    const next = new URLSearchParams();
    if (currentStatus) next.set("status", currentStatus);
    if (currentTier) next.set("tier", currentTier);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const s = next.toString();
    return s ? `/admin/license-keys?${s}` : "/admin/license-keys";
  };

  const actions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setCreateOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
      >
        <span>+ 批量生成授权码</span>
      </button>
    </div>
  );

  return (
    <AdminPage
      title="PRO 授权码管理 (License Keys)"
      subtitle="生成并管理个人专业版与企业团队版 16 位激活码，监控兑换席位与有效期。"
      actions={actions}
    >
      {/* Filters bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-line-soft pb-3 text-[13px]">
        <span className="text-ink-4 mr-1">状态：</span>
        {[
          { label: "全部", val: "" },
          { label: "未使用", val: "unused" },
          { label: "已使用", val: "used" },
          { label: "已作废", val: "revoked" },
        ].map((item) => (
          <a
            key={item.val}
            href={filterUrl({ status: item.val || null })}
            className={`rounded-control px-3 py-1 font-medium transition-colors ${
              currentStatus === item.val
                ? "bg-ink font-semibold text-bg"
                : "text-ink-3 hover:text-ink hover:bg-surface-2"
            }`}
          >
            {item.label}
          </a>
        ))}

        <span className="text-ink-4 ml-4 mr-1">版本：</span>
        {[
          { label: "全部", val: "" },
          { label: "个人专业版", val: "pro_personal" },
          { label: "企业团队版", val: "pro_team" },
        ].map((item) => (
          <a
            key={item.val}
            href={filterUrl({ tier: item.val || null })}
            className={`rounded-control px-3 py-1 font-medium transition-colors ${
              currentTier === item.val
                ? "bg-ink font-semibold text-bg"
                : "text-ink-3 hover:text-ink hover:bg-surface-2"
            }`}
          >
            {item.label}
          </a>
        ))}

        <span className="ml-auto text-[12px] text-ink-4">共 {total} 个授权码</span>
      </div>

      {/* Keys Table */}
      <Card pad={false}>
        <DataTable
          rows={items}
          rowKey={(r) => r.id}
          empty="暂无授权码记录，点击右上角【+ 批量生成授权码】快速签发"
          columns={[
            {
              key: "keyCode",
              label: "16 位授权码",
              render: (r) => (
                <div className="flex items-center gap-2">
                  <code className="font-mono font-semibold text-ink text-[13.5px] bg-surface-2 px-2 py-0.5 rounded">
                    {r.keyCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(r.keyCode)}
                    className="text-ink-4 hover:text-ink transition-colors"
                    title="复制激活码"
                  >
                    {copiedKey === r.keyCode ? (
                      <span className="text-emerald-600 text-[11px] font-medium">已复制!</span>
                    ) : (
                      <IconCopy size={13} />
                    )}
                  </button>
                </div>
              ),
            },
            {
              key: "tier",
              label: "授权版本",
              render: (r) => (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
                    r.tier === "pro_team"
                      ? "bg-gold-deep text-white"
                      : "bg-amber-soft text-gold-deep"
                  }`}
                >
                  {r.tier === "pro_team" ? "企业团队版" : "个人专业版"}
                </span>
              ),
            },
            {
              key: "seats",
              label: "席位数",
              render: (r) => (
                <span className="text-[13px] text-ink-2 font-mono">
                  {r.usedSeats} / {r.maxSeats}
                </span>
              ),
            },
            {
              key: "validDays",
              label: "有效时长",
              render: (r) => <span className="text-[13px] text-ink-3">{r.validDays} 天</span>,
            },
            {
              key: "status",
              label: "状态",
              render: (r) => (
                <Badge
                  tone={
                    r.status === "unused"
                      ? "ok"
                      : r.status === "used"
                      ? "muted"
                      : "bad"
                  }
                >
                  {r.status === "unused" ? "未使用" : r.status === "used" ? "已用完" : "已作废"}
                </Badge>
              ),
            },
            {
              key: "note",
              label: "备注",
              render: (r) => (
                <span className="text-[12.5px] text-ink-3">
                  {r.note || <span className="text-ink-4">-</span>}
                </span>
              ),
            },
            {
              key: "createdAt",
              label: "生成时间",
              render: (r) => (
                <span className="text-[12px] text-ink-4">{beijingDate(r.createdAt)}</span>
              ),
            },
            {
              key: "redeemedAt",
              label: "首次兑换",
              render: (r) => (
                <span className="text-[12px] text-ink-4">
                  {r.redeemedAt ? beijingDate(r.redeemedAt) : "尚未兑换"}
                </span>
              ),
            },
            {
              key: "actions",
              label: "操作",
              render: (r) => (
                <div>
                  {r.status !== "revoked" ? (
                    <button
                      type="button"
                      onClick={() => handleRevoke(r.id, r.keyCode)}
                      className="text-[12px] text-hot hover:underline"
                    >
                      作废
                    </button>
                  ) : (
                    <span className="text-[12px] text-ink-4">已作废</span>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Batch Create Dialog */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-line-soft bg-surface p-6 shadow-2xl text-ink">
            <h3 className="font-serif text-[20px] font-bold">批量生成 PRO 授权码</h3>
            <p className="mt-1 text-[13px] text-ink-3">
              系统将根据配置规则生成高安全性 16 位大写激活码（形如 QTR-PRO-XXXX-XXXX）。
            </p>

            <form onSubmit={handleCreateKeys} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12.5px] font-semibold text-ink-2 mb-1.5">
                  授权版本
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTierChange("pro_personal")}
                    className={`rounded-xl border py-2.5 text-[13px] font-medium transition-all ${
                      tier === "pro_personal"
                        ? "border-gold-deep bg-amber-soft text-gold-deep font-semibold"
                        : "border-line bg-surface-2 text-ink-3 hover:text-ink"
                    }`}
                  >
                    个人专业版 (1 席位)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTierChange("pro_team")}
                    className={`rounded-xl border py-2.5 text-[13px] font-medium transition-all ${
                      tier === "pro_team"
                        ? "border-gold-deep bg-amber-soft text-gold-deep font-semibold"
                        : "border-line bg-surface-2 text-ink-3 hover:text-ink"
                    }`}
                  >
                    企业团队席位 (多席位)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12.5px] font-semibold text-ink-2 mb-1">
                    生成数量 (个)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-ink-2 mb-1">
                    有效天数 (天)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    required
                    value={validDays}
                    onChange={(e) => setValidDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {tier === "pro_team" && (
                <div>
                  <label className="block text-[12.5px] font-semibold text-ink-2 mb-1">
                    企业团队席位共享上限 (人)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={maxSeats}
                    onChange={(e) => setMaxSeats(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              )}

              <div>
                <label className="block text-[12.5px] font-semibold text-ink-2 mb-1">
                  主理人备注 (选填)
                </label>
                <input
                  type="text"
                  placeholder="例如：经纬张总团队年度赠码、红杉闭门会专用"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-accent px-5 py-2 text-[13px] font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                >
                  {submitting ? "正在签发..." : `立即生成 ${count} 个授权码`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
