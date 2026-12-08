import { useEffect, useState } from "react";
import { SITE } from "@aihot/industry/site";
import { Form, Link, useNavigate, useSearchParams } from "react-router";
import type { Route } from "./+types/sources";
import type { ProposalsListResponse, SourceProposalItem } from "@aihot/contracts/proposals";
import { adminGet } from "../../lib/admin.server";
import { useAdminAction } from "../../features/admin/action";
import { num } from "../../features/admin/format";
import { HEALTH_LABEL, KIND_LABEL, MODE_LABEL } from "../../features/admin/labels";
import { AdminPage, Badge, ButtonLink, Card, DataTable, Dot, FilterChips, healthTone, Input, Pager, Select, Stat, Time } from "../../features/admin/ui";

interface SourceRow {
  id: string;
  name: string;
  kind: string;
  tier: string;
  participation_mode: string;
  enabled: boolean;
  health: string;
  fail_count: number;
  interval_minutes: number;
  last_ok_at: string | null;
  last_fetch_at: string | null;
  last_error: string | null;
  first_party: boolean;
  next_fetch_at: string | null;
  items_7d: number;
  selected_30d: number;
}

interface SourcesData {
  page: number;
  rows: SourceRow[];
  totals: { total: number; enabled: number; failing: number; degraded: number };
  proposals: ProposalsListResponse;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const [sourcesData, proposalsData] = await Promise.all([
    adminGet<{ page: number; rows: SourceRow[]; totals: { total: number; enabled: number; failing: number; degraded: number } }>(
      request,
      `/api/admin/sources${url.search}`
    ),
    adminGet<ProposalsListResponse>(request, `/api/admin/proposals?status=pending_review`).catch(() => ({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      counts: { pending: 0, approved: 0, rejected: 0, total: 0 },
    })),
  ]);
  return { ...sourcesData, proposals: proposalsData };
}

export const meta: Route.MetaFunction = () => [{ title: `信源 · ${SITE.nameZh}后台` }];

export default function Sources({ loaderData }: Route.ComponentProps) {
  const { rows, totals, page, proposals } = loaderData;
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const { run } = useAdminAction();

  const [pendingList, setPendingList] = useState<SourceProposalItem[]>(proposals.items || []);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    setPendingList(proposals.items || []);
  }, [proposals.items]);

  const handleApproveProposal = async (proposalId: string, tier: "T1" | "T2" = "T2") => {
    setProcessingId(proposalId);
    try {
      const res = await run(
        "POST",
        `/api/admin/proposals/${encodeURIComponent(proposalId)}/approve`,
        { tier, notes: `管理后台直接审核批准并入库 (${tier})` },
        { success: `信源已成功批准并作为 ${tier} 加入监测库！后台已调度立即抓取。` }
      );
      if (res) {
        setPendingList((prev) => prev.filter((p) => p.id !== proposalId));
        setActionMessage(`信源已成功批准并作为 ${tier} 加入监测库！后台已调度立即抓取。`);
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    const reason = prompt("请输入驳回原因（可选）:", "技术相关度不足或暂不符合收录标准");
    if (reason === null) return;
    setProcessingId(proposalId);
    try {
      const res = await run(
        "POST",
        `/api/admin/proposals/${encodeURIComponent(proposalId)}/reject`,
        { notes: reason },
        { success: "已驳回该提案。" }
      );
      if (res) {
        setPendingList((prev) => prev.filter((p) => p.id !== proposalId));
        setActionMessage("已驳回该提案。");
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <AdminPage
      title="信源"
      subtitle="列表按健康度排序：失败的在最前。点进详情可以预览抓取、手动采集、调整频率与参与方式。"
      actions={
        <div className="flex items-center gap-2">
          <ButtonLink to="/admin/sources/new" tone="primary">新建信源</ButtonLink>
          <ButtonLink to="/sources?tab=proposals">共建提案广场 ↗</ButtonLink>
        </div>
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="全部" value={num(totals.total)} />
        <Stat label="启用" value={num(totals.enabled)} />
        <Stat label="失败" value={num(totals.failing)} tone={totals.failing ? "bad" : "ok"} />
        <Stat label="不稳定" value={num(totals.degraded)} tone={totals.degraded ? "warn" : undefined} />
        <Stat
          label="发现与待审提案"
          value={num(pendingList.length)}
          tone={pendingList.length > 0 ? "warn" : "ok"}
        />
      </div>

      {actionMessage && (
        <div className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-[13px] text-emerald-700 flex items-center justify-between">
          <span>{actionMessage}</span>
          <button type="button" onClick={() => setActionMessage(null)} className="text-emerald-700 font-bold ml-2">✕</button>
        </div>
      )}

      {/* Pending Source Discoveries & Community Proposals Panel */}
      {pendingList.length > 0 && (
        <div className="mb-6 rounded-2xl border border-accent/25 bg-accent/5 p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-accent/15">
            <div className="flex items-center gap-2">
              <span className="text-[18px]">🧭</span>
              <h2 className="font-serif text-[16px] font-bold text-ink">
                信源发现与共建待审 ({pendingList.length})
              </h2>
            </div>
            <Link to="/sources?tab=proposals" target="_blank" className="text-[12px] text-accent hover:underline">
              在前台广场查看社区共建 →
            </Link>
          </div>

          <div className="mt-3 divide-y divide-accent/10">
            {pendingList.map((p) => {
              const isWorking = processingId === p.id;
              const isAgent = p.origin === "agent_discovery";
              const suggestedTier = (p.probeDetails?.suggestedTier as "T1" | "T2") || "T2";

              return (
                <div key={p.id} className="py-3.5 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[15px] text-ink">{p.name}</span>
                      {isAgent ? (
                        <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 border border-sky-500/25">
                          🤖 特工拓荒发现
                        </span>
                      ) : (
                        <span className="rounded bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">
                          👤 社区提案
                        </span>
                      )}
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        评分: {p.probeScore ?? "--"}/100
                      </span>
                      {p.probeDetails?.suggestedTier && (
                        <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[11px] font-medium text-purple-700">
                          建议: {p.probeDetails.suggestedTier}
                        </span>
                      )}
                      {!isAgent && <span className="text-[11.5px] text-ink-4">获票: {p.voteCount}</span>}
                    </div>

                    <div className="mt-1.5 text-[12px] text-ink-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <div>
                        <span className="text-ink-4">官网: </span>
                        <a href={p.url} target="_blank" rel="noreferrer" className="text-accent underline font-mono">
                          {p.url}
                        </a>
                      </div>
                      {p.feedUrl && (
                        <div className="font-mono text-[11.5px] text-emerald-700 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 select-all">
                          📡 Feed: {p.feedUrl}
                        </div>
                      )}
                    </div>

                    <div className="mt-1.5 text-[12.5px] text-ink-2 bg-surface/75 rounded-lg p-2.5 border border-line-soft">
                      <span className="font-medium text-ink-3">{p.submitterName}：</span>
                      <span>“{p.reason}”</span>
                    </div>

                    {p.probeSummary && (
                      <div className="mt-1 text-[12px] text-ink-3 leading-relaxed">
                        💡 <strong className="font-medium text-ink-2">AI 研判定位：</strong>{p.probeSummary}
                      </div>
                    )}

                    {p.referringArticleIds && p.referringArticleIds.length > 0 && (
                      <div className="mt-1 text-[11.5px] text-ink-4">
                        📌 关联触发资讯：共溯源自 {p.referringArticleIds.length} 篇站内最新入库资讯
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => handleApproveProposal(p.id, suggestedTier)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                      title={`以 ${suggestedTier} 级别一键采纳入库并立即开始采集`}
                    >
                      {isWorking ? "处理中..." : `✅ 采纳为 ${suggestedTier}`}
                    </button>
                    {suggestedTier !== "T1" && (
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => handleApproveProposal(p.id, "T1")}
                        className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50 transition-colors"
                        title="采纳为顶级 T1 核心信源"
                      >
                        ⭐ 升为 T1
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => handleRejectProposal(p.id)}
                      className="rounded-lg border border-line-soft bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink-3 hover:text-rose-600 hover:border-rose-300 disabled:opacity-50 transition-colors"
                    >
                      忽略
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <Card pad={false}>
        <div className="flex flex-col gap-3 border-b border-line p-3 lg:flex-row lg:items-center lg:justify-between">
          <Form method="get" className="flex w-full max-w-md gap-2" preventScrollReset>
            {["kind", "health", "mode"].map((k) => sp.get(k) && <input key={k} type="hidden" name={k} value={sp.get(k)!} />)}
            <Input name="q" defaultValue={sp.get("q") ?? ""} placeholder="名称、ID 或地址" aria-label="搜索信源" />
          </Form>
          <div className="flex flex-wrap items-center gap-3">
            <FilterChips param="health" options={[{ value: "", label: "全部" }, { value: "failing", label: "失败" }, { value: "degraded", label: "不稳定" }, { value: "paused", label: "暂停" }]} />
            <Select
              aria-label="类型"
              className="!w-auto"
              value={sp.get("kind") ?? ""}
              onChange={(e) => {
                const next = new URLSearchParams(sp);
                if (e.target.value) next.set("kind", e.target.value);
                else next.delete("kind");
                next.delete("page");
                navigate(`?${next}`, { preventScrollReset: true });
              }}
            >
              <option value="">全部类型</option>
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </div>
        </div>
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/admin/sources/${encodeURIComponent(r.id)}`)}
          columns={[
            {
              key: "name",
              label: "信源",
              render: (r) => (
                <div className="min-w-[220px]">
                  <Link to={`/admin/sources/${encodeURIComponent(r.id)}`} className="font-medium text-ink hover:text-accent" onClick={(e) => e.stopPropagation()}>
                    {r.name}
                  </Link>
                  <div className="font-mono text-[11.5px] text-ink-4">{r.id}</div>
                  {r.health === "failing" && r.last_error && <div className="mt-1 line-clamp-1 text-[12px] text-hot">{r.last_error}</div>}
                </div>
              ),
            },
            { key: "kind", label: "类型", render: (r) => <Badge>{KIND_LABEL[r.kind] ?? r.kind}</Badge> },
            {
              key: "mode",
              label: "参与",
              render: (r) => (
                <div className="flex gap-1">
                  <Badge tone={r.participation_mode === "editorial" ? "accent" : "muted"}>{MODE_LABEL[r.participation_mode] ?? r.participation_mode}</Badge>
                  <Badge tone="info">{r.tier.replace("_", ".")}</Badge>
                  {r.first_party && <Badge tone="ok">一手</Badge>}
                </div>
              ),
            },
            {
              key: "health",
              label: "健康",
              render: (r) => (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Dot tone={r.enabled ? healthTone(r.health) : "muted"} />
                  {r.enabled ? HEALTH_LABEL[r.health] ?? r.health : "已暂停"}
                  {r.fail_count > 0 && <span className="num text-[11.5px] text-ink-4">×{r.fail_count}</span>}
                </span>
              ),
            },
            { key: "ok", label: "上次成功", render: (r) => <Time at={r.last_ok_at} /> },
            { key: "interval", label: "频率", align: "right", render: (r) => `${r.interval_minutes} 分` },
            { key: "items", label: "7 天条目", align: "right", render: (r) => num(r.items_7d) },
            { key: "sel", label: "30 天精选", align: "right", render: (r) => num(r.selected_30d) },
          ]}
        />
      </Card>
      <Pager page={page} hasMore={rows.length === 100} />
    </AdminPage>
  );
}
