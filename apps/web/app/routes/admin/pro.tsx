import { useState } from "react";
import { Link, useNavigate, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { ProIssueSummary, ProSubscriptionRow } from "@aihot/contracts/pro";
import { AdminPage, Badge, Card, DataTable } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";
import { IconBolt, IconMail, IconSend } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const [issuesData, subsData] = await Promise.all([
    adminGet<{ items: ProIssueSummary[] }>(request, "/api/admin/pro/issues"),
    adminGet<{ items: ProSubscriptionRow[] }>(request, "/api/admin/pro/subscriptions").catch(() => ({
      items: [],
    })),
  ]);

  return {
    issues: issuesData.items || [],
    subscriptions: subsData.items || [],
  };
}

export const meta = () => [{ title: `PRO 通讯管理 · ${SITE.nameZh}后台` }];

export default function AdminProPage() {
  const { issues, subscriptions } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"issues" | "subs">("issues");
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    if (!confirm("是否通过 AI 自动读取过去一周的高分动态与深度访谈，生成本期内参初稿？")) {
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/pro/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.draft) {
        // Save as draft or navigate to create page with state
        const saveRes = await fetch("/api/admin/pro/issues", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data.draft),
        });
        const saved = await saveRes.json();
        if (saveRes.ok && saved.item) {
          navigate(`/admin/pro/${saved.item.id}`);
        } else {
          alert("保存初稿失败: " + (saved.detail || "未知错误"));
        }
      } else {
        alert("生成草稿失败: " + (data.detail || "模型响应超时"));
      }
    } catch (err: any) {
      alert("请求异常: " + err.message);
    } finally {
      setGenerating(false);
    }
  };

  const actions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={generating}
        onClick={handleGenerate}
        className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
      >
        <IconBolt size={14} className="text-amber-500" />
        <span>{generating ? "AI 正在汇编初稿..." : "AI 一键汇编初稿"}</span>
      </button>

      <Link
        to="/admin/pro/new"
        className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
      >
        <span>+ 新建期刊</span>
      </Link>
    </div>
  );

  return (
    <AdminPage
      title="PRO 通讯管理"
      subtitle="管理面向飞书群推送与网页归档的高密度 AI 行业内参周刊。"
      actions={actions}
    >
      {/* Tab Switcher */}
      <div className="mb-4 flex items-center gap-2 border-b border-line-soft pb-2">
        <button
          type="button"
          onClick={() => setTab("issues")}
          className={`rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
            tab === "issues"
              ? "bg-ink font-semibold text-bg"
              : "text-ink-3 hover:text-ink hover:bg-surface-2"
          }`}
        >
          内参期数列表 ({issues.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("subs")}
          className={`rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
            tab === "subs"
              ? "bg-ink font-semibold text-bg"
              : "text-ink-3 hover:text-ink hover:bg-surface-2"
          }`}
        >
          飞书订阅群 ({subscriptions.length})
        </button>
      </div>

      {tab === "issues" ? (
        <Card pad={false}>
          <DataTable
            rows={issues}
            rowKey={(r) => r.id}
            empty="暂无内参期数，点击右上角【+ 新建期刊】或【AI 一键汇编】快速创建"
            onRowClick={(r) => navigate(`/admin/pro/${r.id}`)}
            columns={[
              {
                key: "issueNo",
                label: "期数",
                render: (r) => (
                  <span className="font-semibold text-accent">#{r.issueNo}</span>
                ),
              },
              {
                key: "title",
                label: "标题",
                render: (r) => (
                  <div>
                    <div className="font-medium text-ink hover:underline">{r.title}</div>
                    {r.summary && (
                      <div className="mt-0.5 line-clamp-1 text-[12px] text-ink-4">
                        {r.summary}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: "status",
                label: "状态",
                render: (r) => (
                  <Badge tone={r.status === "published" ? "ok" : "warn"}>
                    {r.status === "published" ? "已发布" : "草稿"}
                  </Badge>
                ),
              },
              {
                key: "time",
                label: "发布 / 创建时间",
                render: (r) => (
                  <span className="text-[12.5px] text-ink-3">
                    {beijingDate(r.publishedAt || r.createdAt)}
                  </span>
                ),
              },
              {
                key: "reading",
                label: "阅读耗时",
                render: (r) => (
                  <span className="text-[12.5px] text-ink-4">约 {r.readingMinutes} 分钟</span>
                ),
              },
              {
                key: "actions",
                label: "操作",
                render: (r) => (
                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link
                      to={`/admin/pro/${r.id}`}
                      className="text-[12.5px] text-accent hover:underline"
                    >
                      编辑
                    </Link>
                    {r.status === "published" && (
                      <a
                        href={`/pro/${r.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[12.5px] text-ink-3 hover:text-ink"
                      >
                        前台预览
                      </a>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <Card pad={false}>
          <DataTable
            rows={subscriptions}
            rowKey={(r) => r.id}
            empty="暂无自建 Webhook 订阅群记录"
            columns={[
              {
                key: "name",
                label: "群名称",
                render: (r) => <span className="font-medium text-ink">{r.name}</span>,
              },
              {
                key: "webhook",
                label: "Webhook 地址",
                render: (r) => (
                  <code className="text-[12px] text-ink-3">
                    {r.webhookUrl.slice(0, 35)}...
                  </code>
                ),
              },
              {
                key: "status",
                label: "状态",
                render: (r) => (
                  <Badge
                    tone={
                      r.status === "active" ? "ok" : r.status === "failed" ? "bad" : "muted"
                    }
                  >
                    {r.status === "active" ? "正常" : r.status === "failed" ? "异常" : "已停用"}
                  </Badge>
                ),
              },
              {
                key: "failCount",
                label: "失败计数",
                render: (r) => (
                  <span className={r.failCount > 0 ? "text-hot font-semibold" : "text-ink-4"}>
                    {r.failCount}
                  </span>
                ),
              },
              {
                key: "lastDelivered",
                label: "上次投递",
                render: (r) => (
                  <span className="text-[12px] text-ink-4">
                    {r.lastDeliveredAt ? beijingDate(r.lastDeliveredAt) : "尚未投递"}
                  </span>
                ),
              },
              {
                key: "created",
                label: "登记时间",
                render: (r) => (
                  <span className="text-[12px] text-ink-4">{beijingDate(r.createdAt)}</span>
                ),
              },
            ]}
          />
        </Card>
      )}
    </AdminPage>
  );
}
