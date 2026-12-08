import { SITE } from "@aihot/industry/site";
import { useNavigate } from "react-router";
import type { LibraryAdminRow } from "@aihot/contracts/library";
import type { Route } from "./+types/library";
import { Badge, ButtonLink, Card, DataTable, FilterChips, Time } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";

const STATUS: Record<LibraryAdminRow["status"], { label: string; tone: "muted" | "ok" | "warn" }> = {
  draft: { label: "草稿", tone: "muted" },
  published: { label: "已发布", tone: "ok" },
  withdrawn: { label: "已撤回", tone: "warn" },
};

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "";
  const locale = url.searchParams.get("locale") ?? "";
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (locale) params.set("locale", locale);
  const query = params.toString() ? `?${params.toString()}` : "";
  return adminGet<{ rows: LibraryAdminRow[] }>(request, `/api/admin/library${query}`);
}

export const meta: Route.MetaFunction = () => [{ title: `文章库 · ${SITE.nameZh}后台` }];

export default function AdminLibraryPage({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-serif text-[22px] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[26px]">文章库</h1>
        <ButtonLink to="/admin/library/new" tone="primary">新建</ButtonLink>
      </header>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          param="status"
          options={[
            { value: "", label: "全部状态" },
            { value: "draft", label: "草稿" },
            { value: "published", label: "已发布" },
            { value: "withdrawn", label: "已撤回" },
          ]}
        />
        <FilterChips
          param="locale"
          options={[
            { value: "", label: "全部语言" },
            { value: "zh", label: "中文 (ZH)" },
            { value: "en", label: "English (EN)" },
          ]}
        />
      </div>
      <Card pad={false}>
        <DataTable
          rows={loaderData.rows}
          rowKey={(row) => row.id}
          empty="还没有文章"
          onRowClick={(row) => navigate(`/admin/library/${row.id}`)}
          columns={[
            {
              key: "title",
              label: "标题",
              render: (row) => (
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{row.title}</span>
                  {row.author === "Quantara 雷达猎手" && <Badge tone="accent">雷达来源</Badge>}
                </div>
              ),
            },
            {
              key: "locale",
              label: "语言",
              render: (row) => (
                <Badge tone={row.locale === "en" ? "accent" : "muted"}>
                  {row.locale === "en" ? "EN" : "ZH"}
                </Badge>
              ),
            },
            { key: "kind", label: "种类", render: (row) => (row.kind === "pdf" ? "PDF" : "文章") },
            { key: "slug", label: "地址", render: (row) => <span className="num text-ink-3">{row.slug}</span> },
            {
              key: "translation",
              label: "对照翻译",
              render: (row) => (
                row.translationTitle ? (
                  <div className="flex items-center gap-1.5 text-xs text-ink-2">
                    <span className="font-mono text-[10px] uppercase px-1 py-0.5 rounded bg-ink/5 text-ink-3">
                      {row.translationLocale?.toUpperCase()}
                    </span>
                    <span className="truncate max-w-[130px] text-ink-3" title={row.translationTitle}>
                      {row.translationTitle}
                    </span>
                    <span
                      className={`inline-block w-1.5 h-1.5 rounded-full ${row.translationStatus === "published" ? "bg-emerald-500" : "bg-amber-400"}`}
                      title={row.translationStatus === "published" ? "已发布" : "草稿/未发布"}
                    />
                  </div>
                ) : (
                  <span className="text-xs text-ink-4">未关联</span>
                )
              ),
            },
            { key: "status", label: "状态", render: (row) => <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge> },
            { key: "date", label: "读者日期", render: (row) => (row.publishedAt ? <span className="num">{beijingDate(row.publishedAt)}</span> : <span className="text-ink-4">—</span>) },
            { key: "updated", label: "更新", render: (row) => <Time at={row.updatedAt} /> },
          ]}
        />
      </Card>
    </div>
  );
}
