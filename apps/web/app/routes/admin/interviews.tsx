import { SITE } from "@aihot/industry/site";
import { useNavigate, useLoaderData } from "react-router";
import type { InterviewAdminRow, InterviewStatus } from "@aihot/contracts/interviews";
import { AdminPage, Badge, Card, DataTable, FilterChips } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";

const STATUS_CONFIG: Record<InterviewStatus, { label: string; tone: "ok" | "warn" | "muted" }> = {
  approved: { label: "已通过", tone: "ok" },
  pending: { label: "待审核", tone: "warn" },
  rejected: { label: "已拒绝", tone: "muted" },
};

const CONFIDENCE_CONFIG: Record<string, { label: string; tone: "ok" | "info" | "muted" }> = {
  high: { label: "高", tone: "ok" },
  medium: { label: "中", tone: "info" },
  low: { label: "低", tone: "muted" },
};

export async function loader({ request }: { request: Request }) {
  const status = new URL(request.url).searchParams.get("status") ?? "";
  return adminGet<{ rows: InterviewAdminRow[] }>(
    request,
    `/api/admin/interviews${status ? `?status=${encodeURIComponent(status)}` : ""}`,
  );
}

export const meta = () => [{ title: `访谈管理 · ${SITE.nameZh}后台` }];

export default function AdminInterviewsPage() {
  const data = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  return (
    <AdminPage
      title="访谈管理"
      subtitle="从 YouTube 频道等信源自动收录的访谈节目列表。"
    >
      <div className="mb-4">
        <FilterChips
          param="status"
          options={[
            { value: "", label: "全部" },
            { value: "pending", label: "待审核" },
            { value: "approved", label: "已通过" },
            { value: "rejected", label: "已拒绝" },
          ]}
        />
      </div>

      <Card pad={false}>
        <DataTable
          rows={data.rows}
          rowKey={(row) => row.id}
          empty="还没有收录的访谈"
          onRowClick={(row) => navigate(`/admin/interviews/${row.id}`)}
          columns={[
            {
              key: "thumb",
              label: "封面",
              render: (row) => (
                <div className="aspect-video w-16 overflow-hidden rounded bg-surface ring-1 ring-line-soft">
                  {row.thumbnailUrl ? (
                    <img src={row.thumbnailUrl} alt="" className="size-full object-cover" />
                  ) : null}
                </div>
              ),
            },
            {
              key: "title",
              label: "标题 / 被访者",
              render: (row) => (
                <div className="max-w-[420px]">
                  <div className="font-medium text-ink line-clamp-1">{row.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-3">
                    {row.interviewee ? (
                      <span className="font-medium text-ink-2">{row.interviewee}</span>
                    ) : (
                      <span className="text-ink-4">未提取被访者</span>
                    )}
                    {row.intervieweeTitle ? (
                      <span className="text-ink-4 truncate">· {row.intervieweeTitle}</span>
                    ) : null}
                    {row.topic ? (
                      <span className="rounded bg-surface-2 px-1 py-0.2 text-[11px] text-ink-3">
                        {row.topic}
                      </span>
                    ) : null}
                  </div>
                </div>
              ),
            },
            {
              key: "channel",
              label: "频道 / 来源",
              render: (row) => (
                <div className="text-[13px] text-ink-2 max-w-[160px] truncate">
                  {row.channelName || row.sourceName}
                </div>
              ),
            },
            {
              key: "confidence",
              label: "模型置信度",
              render: (row) => {
                const conf = row.modelConfidence ? CONFIDENCE_CONFIG[row.modelConfidence] : null;
                return conf ? (
                  <Badge tone={conf.tone}>{conf.label}</Badge>
                ) : (
                  <span className="text-ink-4">—</span>
                );
              },
            },
            {
              key: "status",
              label: "状态",
              render: (row) => (
                <Badge tone={STATUS_CONFIG[row.status]?.tone ?? "muted"}>
                  {STATUS_CONFIG[row.status]?.label ?? row.status}
                </Badge>
              ),
            },
            {
              key: "published",
              label: "发布日期",
              render: (row) => (
                <span className="num text-[12.5px] text-ink-3">
                  {beijingDate(row.publishedAt)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </AdminPage>
  );
}
