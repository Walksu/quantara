import { useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  CreateDigitalProductInput,
  DigitalProductCategory,
  DigitalProductKeyItem,
  DigitalProductListResponse,
  DigitalProductStatus,
  DigitalProductSummary,
} from "@aihot/contracts/digital-products";
import { AdminPage, Badge, Card, Stat } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";
import { IconCheck, IconCopy } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const category = url.searchParams.get("category") || "";
  const status = url.searchParams.get("status") || "";

  const qs = new URLSearchParams();
  if (category) qs.set("category", category);
  if (status) qs.set("status", status);
  qs.set("limit", "100");

  let data: DigitalProductListResponse = { items: [], total: 0 };
  try {
    data = await adminGet<DigitalProductListResponse>(
      request,
      `/api/admin/digital-products?${qs.toString()}`
    );
  } catch {
    // Fallback
  }

  const items = data.items || [];
  const totalSales = items.reduce((acc, it) => acc + (it.salesCount || 0), 0);
  const totalDownloads = items.reduce((acc, it) => acc + (it.downloadCount || 0), 0);
  const totalRevenue = items.reduce((acc, it) => acc + (it.salesCount || 0) * it.priceCny, 0);

  return {
    items,
    total: data.total || 0,
    totalSales,
    totalDownloads,
    totalRevenue,
  };
}

export const meta = () => [{ title: `白皮书与数字资产 · ${SITE.nameZh}后台` }];

export default function AdminDigitalProductsPage() {
  const { items, total, totalSales, totalDownloads, totalRevenue } = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  // Create / Edit State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DigitalProductSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [formSlug, setFormSlug] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formSubtitle, setFormSubtitle] = useState("");
  const [formCategory, setFormCategory] = useState<DigitalProductCategory>("whitepaper");
  const [formPriceCny, setFormPriceCny] = useState(199);
  const [formOriginalPriceCny, setFormOriginalPriceCny] = useState(399);
  const [formIsProFree, setFormIsProFree] = useState(true);
  const [formCoverUrl, setFormCoverUrl] = useState("");
  const [formFileUrl, setFormFileUrl] = useState("");
  const [formFileName, setFormFileName] = useState("");
  const [formFileFormat, setFormFileFormat] = useState("pdf");
  const [formFileSizeBytes, setFormFileSizeBytes] = useState(25000000);
  const [formAbstract, setFormAbstract] = useState("");
  const [formHighlightsText, setFormHighlightsText] = useState("");
  const [formSampleMarkdown, setFormSampleMarkdown] = useState("");
  const [formFullMarkdown, setFormFullMarkdown] = useState("");
  const [formReadingMinutes, setFormReadingMinutes] = useState(60);
  const [formStatus, setFormStatus] = useState<DigitalProductStatus>("published");

  // Key Generation State
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [genTargetProduct, setGenTargetProduct] = useState<DigitalProductSummary | null>(null);
  const [genCount, setGenCount] = useState(5);
  const [genNote, setGenNote] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [generatedKeys, setGeneratedKeys] = useState<DigitalProductKeyItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Key List Drawer
  const [keyListOpen, setKeyListOpen] = useState(false);
  const [keyListProduct, setKeyListProduct] = useState<DigitalProductSummary | null>(null);
  const [keysList, setKeysList] = useState<DigitalProductKeyItem[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);

  const resetForm = () => {
    setEditingItem(null);
    setFormSlug("");
    setFormTitle("");
    setFormSubtitle("");
    setFormCategory("whitepaper");
    setFormPriceCny(199);
    setFormOriginalPriceCny(399);
    setFormIsProFree(true);
    setFormCoverUrl("");
    setFormFileUrl("");
    setFormFileName("");
    setFormFileFormat("pdf");
    setFormFileSizeBytes(25000000);
    setFormAbstract("");
    setFormHighlightsText("");
    setFormSampleMarkdown("");
    setFormFullMarkdown("");
    setFormReadingMinutes(60);
    setFormStatus("published");
  };

  const openCreateModal = () => {
    resetForm();
    setFormCoverUrl("https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80");
    setFormSampleMarkdown("# 样例试读标题\n\n这里是公开试读正文...");
    setFormFullMarkdown("# 完整报告标题\n\n这里是全量报告全文...");
    setModalOpen(true);
  };

  const openEditModal = (item: DigitalProductSummary) => {
    setEditingItem(item);
    setFormSlug(item.slug);
    setFormTitle(item.title);
    setFormSubtitle(item.subtitle || "");
    setFormCategory(item.category);
    setFormPriceCny(item.priceCny);
    setFormOriginalPriceCny(item.originalPriceCny);
    setFormIsProFree(item.isProFree);
    setFormCoverUrl(item.coverUrl);
    setFormFileUrl("");
    setFormFileName(item.fileName || "");
    setFormFileFormat(item.fileFormat || "pdf");
    setFormFileSizeBytes(item.fileSizeBytes || 0);
    setFormAbstract(item.abstract);
    setFormHighlightsText(item.highlights ? item.highlights.join("\n") : "");
    setFormSampleMarkdown("");
    setFormFullMarkdown("");
    setFormReadingMinutes(item.readingMinutes);
    setFormStatus(item.status);
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formSlug.trim()) {
      alert("请填写标题和 Slug");
      return;
    }

    setSubmitting(true);
    const highlights = formHighlightsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingItem) {
        // Update
        const payload: any = {
          slug: formSlug.trim().toLowerCase(),
          title: formTitle.trim(),
          subtitle: formSubtitle.trim() || null,
          category: formCategory,
          priceCny: formPriceCny,
          originalPriceCny: formOriginalPriceCny,
          isProFree: formIsProFree,
          coverUrl: formCoverUrl.trim(),
          fileName: formFileName.trim() || null,
          fileFormat: formFileFormat,
          fileSizeBytes: formFileSizeBytes,
          abstract: formAbstract.trim(),
          highlights,
          readingMinutes: formReadingMinutes,
          status: formStatus,
        };
        if (formFileUrl.trim()) payload.fileUrl = formFileUrl.trim();
        if (formSampleMarkdown.trim()) payload.sampleMarkdown = formSampleMarkdown;
        if (formFullMarkdown.trim()) payload.fullMarkdown = formFullMarkdown;

        const res = await fetch(`/api/admin/digital-products/${editingItem.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("保存失败");
      } else {
        // Create
        const payload: CreateDigitalProductInput = {
          slug: formSlug.trim().toLowerCase(),
          title: formTitle.trim(),
          subtitle: formSubtitle.trim() || null,
          category: formCategory,
          priceCny: formPriceCny,
          originalPriceCny: formOriginalPriceCny,
          isProFree: formIsProFree,
          coverUrl: formCoverUrl.trim(),
          fileUrl: formFileUrl.trim() || null,
          fileName: formFileName.trim() || null,
          fileFormat: formFileFormat,
          fileSizeBytes: formFileSizeBytes,
          abstract: formAbstract.trim(),
          highlights,
          sampleMarkdown: formSampleMarkdown || "# 试读正文",
          fullMarkdown: formFullMarkdown || "# 完整正文",
          readingMinutes: formReadingMinutes,
          status: formStatus,
        };

        const res = await fetch("/api/admin/digital-products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("创建失败");
      }

      setModalOpen(false);
      window.location.reload();
    } catch (err: any) {
      alert("提交失败: " + String(err.message || err));
    } finally {
      setSubmitting(false);
    }
  };

  // Open Key Gen Modal
  const openGenModal = (product: DigitalProductSummary) => {
    setGenTargetProduct(product);
    setGenCount(5);
    setGenNote("");
    setGeneratedKeys([]);
    setGenModalOpen(true);
  };

  const handleGenerateKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genTargetProduct) return;
    setGenLoading(true);

    try {
      const res = await fetch(
        `/api/admin/digital-products/${genTargetProduct.id}/generate-keys`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ count: genCount, note: genNote.trim() || undefined }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "生成失败");
      setGeneratedKeys(data.items || []);
    } catch (err: any) {
      alert("生成激活码失败: " + String(err.message || err));
    } finally {
      setGenLoading(false);
    }
  };

  // Open Key List Drawer
  const openKeyList = async (product: DigitalProductSummary) => {
    setKeyListProduct(product);
    setKeyListOpen(true);
    setKeysLoading(true);
    try {
      const res = await fetch(`/api/admin/digital-products/${product.id}/keys`);
      const data = await res.json();
      setKeysList(data.items || []);
    } catch {
      setKeysList([]);
    } finally {
      setKeysLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(text);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <AdminPage
      title="白皮书与数字资产管理"
      subtitle="全站高客单价报告、工作流资产包、评测数据集及专属兑换码管控中枢"
      actions={
        <button
          onClick={openCreateModal}
          className="rounded-button bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-contrast shadow-xs transition hover:bg-accent/90"
        >
          + 新建数字商品 / 白皮书
        </button>
      }
    >
      {/* Top Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="数字资产总数" value={total} hint="已上架与草稿总计" />
        <Stat label="累计销售/兑换" value={totalSales} hint="次获得人次" tone="ok" />
        <Stat label="累计安全下载" value={totalDownloads} hint="次鉴权流式分发" tone="ok" />
        <Stat
          label="累计成交估值"
          value={`¥${totalRevenue.toLocaleString()}`}
          hint="基于单品标价与兑换量"
          tone="warn"
        />
      </div>

      {/* Main Table */}
      <div className="mt-6">
        <Card title={`数字商品列表 (${items.length})`} pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line-soft bg-surface-2 text-[12px] text-ink-3 uppercase">
                <tr>
                  <th className="px-4 py-3">商品 / 封面</th>
                  <th className="px-4 py-3">分类</th>
                  <th className="px-4 py-3">售价 / 划线价</th>
                  <th className="px-4 py-3">PRO 权益</th>
                  <th className="px-4 py-3">销量 / 下载量</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-2/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.coverUrl}
                          alt=""
                          className="size-11 rounded-lg object-cover border border-line-soft"
                        />
                        <div className="min-w-0 max-w-xs">
                          <Link
                            to={`/reports/${item.slug}`}
                            target="_blank"
                            className="font-medium text-ink hover:text-accent truncate block"
                          >
                            {item.title}
                          </Link>
                          <p className="text-[11.5px] text-ink-4 truncate">
                            /{item.slug} · 约 {item.readingMinutes} 分钟
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-ink-2">
                        {item.category === "whitepaper"
                          ? "白皮书"
                          : item.category === "workflow_pack"
                          ? "工作流"
                          : "数据集"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <span className="text-gold-deep font-semibold">¥{item.priceCny}</span>
                      {item.originalPriceCny > item.priceCny && (
                        <span className="ml-1 text-[11px] text-ink-4 line-through">
                          ¥{item.originalPriceCny}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {item.isProFree ? (
                        <Badge tone="accent">👑 0 元畅读</Badge>
                      ) : (
                        <Badge tone="muted">需单买</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-2 font-mono">
                      <span>{item.salesCount} 获</span> / <span>{item.downloadCount} 载</span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={item.status === "published" ? "ok" : "warn"}>
                        {item.status === "published" ? "已发布" : "草稿"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openGenModal(item)}
                          className="rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-surface-3"
                          title="批量生成激活码"
                        >
                          + 生成激活码
                        </button>
                        <button
                          onClick={() => openKeyList(item)}
                          className="rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-surface-3"
                          title="查看激活码"
                        >
                          激活码
                        </button>
                        <button
                          onClick={() => openEditModal(item)}
                          className="rounded-lg bg-surface-3 px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-surface-4"
                        >
                          编辑
                        </button>
                        <Link
                          to={`/reports/${item.slug}`}
                          target="_blank"
                          className="text-[12px] text-accent hover:underline"
                        >
                          前台 ↗
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Modal 1: Create / Edit Product */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="font-serif text-[19px] font-bold text-ink">
              {editingItem ? "编辑数字商品 / 白皮书" : "新建数字商品 / 白皮书"}
            </h3>

            <form onSubmit={handleSaveProduct} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">标题 *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">Slug URL 标识 *</label>
                  <input
                    type="text"
                    required
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    placeholder="code-agent-architecture-2026"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">副标题</label>
                <input
                  type="text"
                  value={formSubtitle}
                  onChange={(e) => setFormSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">分类</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as any)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  >
                    <option value="whitepaper">年度白皮书</option>
                    <option value="workflow_pack">工作流资产包</option>
                    <option value="eval_dataset">评测数据集</option>
                    <option value="architecture_kit">架构设计包</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">售价 (¥)</label>
                  <input
                    type="number"
                    value={formPriceCny}
                    onChange={(e) => setFormPriceCny(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">原价 (¥)</label>
                  <input
                    type="number"
                    value={formOriginalPriceCny}
                    onChange={(e) => setFormOriginalPriceCny(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div className="flex flex-col justify-center pt-4">
                  <label className="flex items-center gap-2 text-[13px] text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsProFree}
                      onChange={(e) => setFormIsProFree(e.target.checked)}
                      className="rounded"
                    />
                    <span>PRO 0元全量畅读</span>
                  </label>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">封面海报 URL</label>
                  <input
                    type="text"
                    value={formCoverUrl}
                    onChange={(e) => setFormCoverUrl(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">受保护下载文件 URL</label>
                  <input
                    type="text"
                    value={formFileUrl}
                    onChange={(e) => setFormFileUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">下载文件名</label>
                  <input
                    type="text"
                    value={formFileName}
                    onChange={(e) => setFormFileName(e.target.value)}
                    placeholder="Quantara_2026_Report.pdf"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">通读分钟数</label>
                  <input
                    type="number"
                    value={formReadingMinutes}
                    onChange={(e) => setFormReadingMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">发布状态</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  >
                    <option value="published">公开已发布</option>
                    <option value="draft">草稿</option>
                    <option value="archived">已归档</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">执行摘要 *</label>
                <textarea
                  rows={3}
                  required
                  value={formAbstract}
                  onChange={(e) => setFormAbstract(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3 mb-1">
                  核心看点亮点列表 (每行一条)
                </label>
                <textarea
                  rows={2}
                  value={formHighlightsText}
                  onChange={(e) => setFormHighlightsText(e.target.value)}
                  placeholder="186 页高清工业级深度实测&#10;48 项端到端复杂工程 Benchmark"
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                />
              </div>

              {!editingItem && (
                <>
                  <div>
                    <label className="block text-[12px] font-medium text-ink-3 mb-1">
                      公开试读 Markdown 正文 *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={formSampleMarkdown}
                      onChange={(e) => setFormSampleMarkdown(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-ink-3 mb-1">
                      完整全文 Markdown *
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={formFullMarkdown}
                      onChange={(e) => setFormFullMarkdown(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink focus:outline-hidden"
                    />
                  </div>
                </>
              )}

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-line-soft pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-[13px] text-ink-3 hover:bg-surface-3"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-accent px-5 py-2 text-[13px] font-medium text-accent-contrast shadow-xs transition hover:bg-accent/90 disabled:opacity-60"
                >
                  {submitting ? "保存中..." : "确认保存"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Batch Generate Keys */}
      {genModalOpen && genTargetProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              批量生成激活兑换码
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              为《{genTargetProduct.title}》生成专属核销码
            </p>

            {generatedKeys.length > 0 ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-ink">
                    成功生成 {generatedKeys.length} 个激活码
                  </span>
                  <button
                    onClick={() =>
                      copyToClipboard(generatedKeys.map((k) => k.keyCode).join("\n"))
                    }
                    className="inline-flex items-center gap-1 text-[12px] text-accent font-semibold"
                  >
                    <IconCopy className="size-3.5" />
                    <span>{copiedKey ? "已复制！" : "复制全部"}</span>
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-line bg-surface-2 p-3 font-mono text-[13px] space-y-1">
                  {generatedKeys.map((k) => (
                    <div key={k.id} className="flex justify-between items-center text-ink">
                      <span>{k.keyCode}</span>
                      <button
                        onClick={() => copyToClipboard(k.keyCode)}
                        className="text-[11px] text-ink-4 hover:text-ink"
                      >
                        复制
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setGenModalOpen(false)}
                  className="w-full rounded-xl bg-ink py-2.5 text-[13px] font-medium text-bg shadow-xs"
                >
                  完成并关闭
                </button>
              </div>
            ) : (
              <form onSubmit={handleGenerateKeys} className="mt-5 space-y-4">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">
                    生成数量 (1 ~ 50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={genCount}
                    onChange={(e) => setGenCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">
                    合作机构 / 商务备注
                  </label>
                  <input
                    type="text"
                    value={genNote}
                    onChange={(e) => setGenNote(e.target.value)}
                    placeholder="例如：商汤架构团队团购采购"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:outline-hidden"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setGenModalOpen(false)}
                    className="rounded-xl px-4 py-2 text-[13px] text-ink-3"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={genLoading}
                    className="rounded-xl bg-accent px-5 py-2 text-[13px] font-medium text-accent-contrast shadow-xs transition hover:bg-accent/90 disabled:opacity-60"
                  >
                    {genLoading ? "生成中..." : "立即生成"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Drawer 3: View Keys List */}
      {keyListOpen && keyListProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-[18px] font-bold text-ink">
                  激活码明细
                </h3>
                <p className="text-[12px] text-ink-3 truncate max-w-sm">
                  《{keyListProduct.title}》
                </p>
              </div>
              <button
                onClick={() => setKeyListOpen(false)}
                className="rounded-xl p-1.5 text-ink-3 hover:bg-surface-3"
              >
                ✕
              </button>
            </div>

            <div className="mt-5">
              {keysLoading ? (
                <p className="py-8 text-center text-[13px] text-ink-3">加载激活码中...</p>
              ) : keysList.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-ink-3">该商品暂未生成激活码</p>
              ) : (
                <div className="space-y-2">
                  {keysList.map((k) => (
                    <div
                      key={k.id}
                      className="flex items-center justify-between rounded-xl border border-line-soft bg-surface-2 p-3 text-[12.5px]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-ink">{k.keyCode}</span>
                          <Badge tone={k.status === "unused" ? "ok" : "muted"}>
                            {k.status === "unused" ? "未使用" : "已核销"}
                          </Badge>
                        </div>
                        {k.note && <p className="text-[11px] text-ink-4 mt-0.5">{k.note}</p>}
                      </div>
                      <div className="text-right">
                        {k.redeemedAt && (
                          <span className="text-[11px] text-ink-4 block">
                            核销于 {beijingDate(k.redeemedAt)}
                          </span>
                        )}
                        <button
                          onClick={() => copyToClipboard(k.keyCode)}
                          className="text-[11.5px] text-accent font-medium hover:underline"
                        >
                          {copiedKey === k.keyCode ? "已复制" : "复制"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
