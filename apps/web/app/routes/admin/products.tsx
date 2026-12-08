import { useState } from "react";
import { Link, useNavigate, useLoaderData, useSearchParams } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { ProductInsightSummary, ProductSourceType } from "@aihot/contracts/products";
import { AdminPage, Badge, Card, DataTable } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const sourceType = url.searchParams.get("sourceType") || "";
  const page = url.searchParams.get("page") || "1";

  const qs = new URLSearchParams();
  if (sourceType) qs.set("sourceType", sourceType);
  qs.set("page", page);
  qs.set("limit", "50");

  const data = await adminGet<{ items: ProductInsightSummary[]; total: number }>(
    request,
    `/api/admin/products?${qs}`
  ).catch(() => ({ items: [], total: 0 }));

  return {
    items: data.items || [],
    total: data.total || 0,
    currentSourceType: sourceType,
  };
}

export const meta = () => [{ title: `行业产品管理 · ${SITE.nameZh}后台` }];

export default function AdminProductsPage() {
  const { items, total, currentSourceType } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const FILTER_TABS: Array<{ value: string; label: string }> = [
    { value: "", label: "全部内容" },
    { value: "original", label: "原创专栏" },
    { value: "curated", label: "精选收录" },
    { value: "dynamic", label: "动态雷达" },
  ];

  const actions = (
    <div className="flex items-center gap-2">
      <Link
        to="/admin/products/new"
        className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-contrast transition-opacity hover:opacity-90"
      >
        <span>+ 新建产品内容</span>
      </Link>
    </div>
  );

  return (
    <AdminPage
      title="行业产品管理"
      subtitle="管理主理人原创深度文章/视频、外部精选好文以及行业产品动态。"
      actions={actions}
    >
      {/* Source Type Filter Tabs */}
      <div className="mb-4 flex items-center gap-1.5 border-b border-line-soft pb-2">
        {FILTER_TABS.map((tab) => {
          const active = currentSourceType === tab.value;
          const next = new URLSearchParams(searchParams);
          if (tab.value) next.set("sourceType", tab.value);
          else next.delete("sourceType");
          next.delete("page");
          return (
            <Link
              key={tab.value}
              to={`?${next}`}
              className={`rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-ink font-semibold text-bg"
                  : "text-ink-3 hover:text-ink hover:bg-surface-2"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
        <span className="ml-auto text-[12.5px] text-ink-4">共 {total} 篇</span>
      </div>

      <Card pad={false}>
        <DataTable
          rows={items}
          rowKey={(r) => r.id}
          empty="暂无行业产品内容，点击右上角【+ 新建产品内容】快速创建"
          onRowClick={(r) => navigate(`/admin/products/${r.id}`)}
          columns={[
            {
              key: "thumb",
              label: "封面",
              render: (r) => (
                <div className="aspect-video w-14 overflow-hidden rounded bg-surface-2 ring-1 ring-line-soft">
                  {r.coverUrl ? (
                    <img src={r.coverUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-[11px] text-ink-4">
                      {r.mediaType === "video" ? "🎬" : "📄"}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "title",
              label: "标题与导读",
              render: (r) => (
                <div className="max-w-md">
                  <div className="flex items-center gap-1.5">
                    {r.isFeatured && (
                      <span className="rounded bg-amber-soft px-1.5 py-0.2 text-[10.5px] font-semibold text-gold-deep">
                        置顶
                      </span>
                    )}
                    {r.isProExclusive && (
                      <span className="rounded bg-amber-soft border border-gold-deep/30 px-1.5 py-0.2 text-[10.5px] font-bold text-gold-deep">
                        👑 PRO独家
                      </span>
                    )}
                    <span className="font-medium text-ink hover:underline">{r.title}</span>
                  </div>
                  {r.summary && (
                    <div className="mt-0.5 line-clamp-1 text-[12px] text-ink-4">
                      {r.summary}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "source",
              label: "来源类型",
              render: (r) => (
                <Badge
                  tone={
                    r.sourceType === "original"
                      ? "warn"
                      : r.sourceType === "curated"
                      ? "accent"
                      : "ok"
                  }
                >
                  {r.sourceType === "original" ? "原创" : r.sourceType === "curated" ? "精选" : "动态"}
                </Badge>
              ),
            },
            {
              key: "media",
              label: "形态",
              render: (r) => (
                <span className="text-[12.5px] text-ink-3">
                  {r.mediaType === "article" ? "图文" : r.mediaType === "video" ? "视频" : "短讯"}
                </span>
              ),
            },
            {
              key: "status",
              label: "状态",
              render: (r) => (
                <Badge tone={r.status === "published" ? "ok" : "muted"}>
                  {r.status === "published" ? "已发布" : "草稿"}
                </Badge>
              ),
            },
            {
              key: "author",
              label: "作者 / 来源",
              render: (r) => (
                <span className="text-[12.5px] text-ink-3 truncate max-w-[120px] block">
                  {r.author}
                  {r.sourceName ? ` (${r.sourceName})` : ""}
                </span>
              ),
            },
            {
              key: "time",
              label: "发布时间",
              render: (r) => (
                <span className="text-[12px] text-ink-4">
                  {r.publishedAt ? beijingDate(r.publishedAt) : "—"}
                </span>
              ),
            },
            {
              key: "actions",
              label: "操作",
              render: (r) => (
                <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                  <Link to={`/admin/products/${r.id}`} className="text-[12.5px] text-accent hover:underline">
                    编辑
                  </Link>
                  {r.status === "published" && (
                    <a
                      href={`/products/${r.slug || r.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[12.5px] text-ink-3 hover:text-ink"
                    >
                      前台查看
                    </a>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </AdminPage>
  );
}
