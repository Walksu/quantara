import { useState } from "react";
import { Link, useNavigate, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  ProductInsightDetail,
  ProductMediaType,
  ProductSourceType,
  ProductStatus,
} from "@aihot/contracts/products";
import { AdminPage, Badge, Card } from "../../features/admin/ui";
import { useAdminMe } from "../../features/admin/action";
import { adminGet } from "../../lib/admin.server";
import { IconCheck, IconTrash } from "../../components/icons";

export async function loader({ params, request }: { params: { id?: string }; request: Request }) {
  const isNew = !params.id || params.id === "new";

  if (isNew) {
    const newId = `prod-${Date.now()}`;
    return {
      isNew: true,
      item: {
        id: newId,
        slug: newId,
        title: "",
        sourceType: "original" as ProductSourceType,
        mediaType: "article" as ProductMediaType,
        author: "主理人",
        authorTitle: "",
        sourceName: "",
        originalUrl: "",
        videoPlatform: null,
        videoId: "",
        videoEmbedUrl: "",
        videoDuration: "",
        coverUrl: "",
        summary: "",
        curatorComment: "",
        contentMarkdown: "",
        contentHtml: "",
        readingMinutes: 5,
        productTags: [],
        category: "AI应用",
        status: "draft" as ProductStatus,
        isFeatured: false,
        featuredOrder: 0,
        isProExclusive: false,
        isSponsored: false,
        sponsorName: "",
        sponsorLogoUrl: "",
        sponsorTagline: "",
        sponsorCtaText: "",
        sponsorCtaUrl: "",
        sponsorDisclosure: "",
        sponsorClicks: 0,
        viewCount: 0,
        inspiringCount: 0,
        publishedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as ProductInsightDetail,
    };
  }

  const data = await adminGet<{ item: ProductInsightDetail }>(
    request,
    `/api/admin/products/${encodeURIComponent(params.id!)}`
  );
  return {
    isNew: false,
    item: data.item,
  };
}

export const meta = () => [{ title: `编辑行业产品内容 · ${SITE.nameZh}后台` }];

export default function AdminProductEditPage() {
  const { isNew, item } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const me = useAdminMe();

  const [title, setTitle] = useState(item.title);
  const [slug, setSlug] = useState(item.slug || item.id);
  const [sourceType, setSourceType] = useState<ProductSourceType>(item.sourceType);
  const [mediaType, setMediaType] = useState<ProductMediaType>(item.mediaType);
  const [author, setAuthor] = useState(item.author || "主理人");
  const [authorTitle, setAuthorTitle] = useState(item.authorTitle || "");
  const [sourceName, setSourceName] = useState(item.sourceName || "");
  const [originalUrl, setOriginalUrl] = useState(item.originalUrl || "");
  const [videoEmbedUrl, setVideoEmbedUrl] = useState(item.videoEmbedUrl || "");
  const [videoDuration, setVideoDuration] = useState(item.videoDuration || "");
  const [coverUrl, setCoverUrl] = useState(item.coverUrl || "");
  const [summary, setSummary] = useState(item.summary || "");
  const [curatorComment, setCuratorComment] = useState(item.curatorComment || "");
  const [contentMarkdown, setContentMarkdown] = useState(item.contentMarkdown || "");
  const [tagsStr, setTagsStr] = useState((item.productTags || []).join(", "));
  const [category, setCategory] = useState(item.category || "AI应用");
  const [status, setStatus] = useState<ProductStatus>(item.status);
  const [isFeatured, setIsFeatured] = useState(item.isFeatured || false);
  const [isProExclusive, setIsProExclusive] = useState(item.isProExclusive || false);
  const [isSponsored, setIsSponsored] = useState(item.isSponsored || false);
  const [sponsorName, setSponsorName] = useState(item.sponsorName || "");
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState(item.sponsorLogoUrl || "");
  const [sponsorTagline, setSponsorTagline] = useState(item.sponsorTagline || "");
  const [sponsorCtaText, setSponsorCtaText] = useState(item.sponsorCtaText || "");
  const [sponsorCtaUrl, setSponsorCtaUrl] = useState(item.sponsorCtaUrl || "");
  const [sponsorDisclosure, setSponsorDisclosure] = useState(item.sponsorDisclosure || "");

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const [clipUrl, setClipUrl] = useState("");
  const [clipping, setClipping] = useState(false);
  const [clipStatus, setClipStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const handleClip = async () => {
    if (!clipUrl.trim()) return;
    setClipping(true);
    setClipStatus(null);
    try {
      const res = await fetch("/api/admin/products/clip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": me.csrf,
        },
        body: JSON.stringify({ url: clipUrl.trim() }),
      });
      const json = await res.json();
      if (res.ok && json.item) {
        const it = json.item;
        if (it.title) setTitle(it.title);
        if (it.author) setAuthor(it.author);
        if (it.authorTitle) setAuthorTitle(it.authorTitle);
        if (it.sourceName) setSourceName(it.sourceName);
        if (it.url) setOriginalUrl(it.url);
        if (it.sourceType) setSourceType(it.sourceType);
        if (it.mediaType) setMediaType(it.mediaType);
        if (it.videoEmbedUrl) setVideoEmbedUrl(it.videoEmbedUrl);
        if (it.videoDuration) setVideoDuration(it.videoDuration);
        if (it.coverUrl) setCoverUrl(it.coverUrl);
        if (it.summary) setSummary(it.summary);
        if (it.category) setCategory(it.category);
        if (Array.isArray(it.productTags) && it.productTags.length > 0) {
          setTagsStr(it.productTags.join(", "));
        }
        if (it.contentMarkdown) setContentMarkdown(it.contentMarkdown);
        setClipStatus({ text: `✓ 成功解析并填入内容: ${it.title}`, isError: false });
      } else {
        setClipStatus({ text: `解析失败: ${json.detail || "请检查链接是否可访问"}`, isError: true });
      }
    } catch (err: any) {
      setClipStatus({ text: `请求异常: ${err.message}`, isError: true });
    } finally {
      setClipping(false);
    }
  };

  const handleSave = async (targetStatus?: ProductStatus) => {
    if (!title.trim()) {
      alert("请填写内容标题");
      return;
    }

    setSaving(true);
    setMsg("");
    const finalStatus = targetStatus || status;

    const tags = tagsStr
      .split(/[,，\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      id: item.id,
      slug: slug.trim() || item.id,
      title: title.trim(),
      sourceType,
      mediaType,
      author: author.trim() || "主理人",
      authorTitle: authorTitle.trim() || null,
      sourceName: sourceName.trim() || null,
      originalUrl: originalUrl.trim() || null,
      videoEmbedUrl: videoEmbedUrl.trim() || null,
      videoDuration: videoDuration.trim() || null,
      coverUrl: coverUrl.trim() || null,
      summary: summary.trim(),
      curatorComment: curatorComment.trim() || null,
      contentMarkdown: contentMarkdown.trim(),
      productTags: tags,
      category: category.trim() || "AI应用",
      status: finalStatus,
      isFeatured,
      isProExclusive,
      isSponsored,
      sponsorName: isSponsored ? sponsorName.trim() || null : null,
      sponsorLogoUrl: isSponsored ? sponsorLogoUrl.trim() || null : null,
      sponsorTagline: isSponsored ? sponsorTagline.trim() || null : null,
      sponsorCtaText: isSponsored ? sponsorCtaText.trim() || null : null,
      sponsorCtaUrl: isSponsored ? sponsorCtaUrl.trim() || null : null,
      sponsorDisclosure: isSponsored ? sponsorDisclosure.trim() || null : null,
    };

    try {
      let res;
      if (isNew) {
        res = await fetch("/api/admin/products", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": me.csrf,
          },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch(`/api/admin/products/${item.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": me.csrf,
          },
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json();
      if (res.ok && json.item) {
        setMsg("已成功保存！");
        setStatus(finalStatus);
        if (isNew) {
          navigate(`/admin/products/${json.item.id}`);
        }
      } else {
        alert("保存失败: " + (json.detail || json.message || "未知错误"));
      }
    } catch (err: any) {
      alert("请求异常: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("确定要删除这条内容吗？删除后不可恢复。")) return;
    try {
      const res = await fetch(`/api/admin/products/${item.id}`, {
        method: "DELETE",
        headers: { "x-csrf-token": me.csrf },
      });
      if (res.ok) {
        navigate("/admin/products");
      } else {
        alert("删除失败");
      }
    } catch (err: any) {
      alert("异常: " + err.message);
    }
  };

  return (
    <AdminPage
      title={isNew ? "新建行业产品内容" : `编辑: ${item.title || item.id}`}
      subtitle="左侧配置属性与正文，右侧实时查看前台卡片预览效果。"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/admin/products"
            className="rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-3 transition-colors hover:text-ink hover:bg-surface-2"
          >
            返回列表
          </Link>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("draft")}
            className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <IconCheck size={14} />
            <span>保存草稿</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("published")}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-1.5 text-[13px] font-medium text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <span>{status === "published" ? "保存已发布修改" : "正式发布"}</span>
          </button>
        </div>
      }
    >
      {msg && (
        <div className="mb-4 rounded-lg bg-ok/10 border border-ok/20 px-4 py-2.5 text-[13px] text-ok">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Editor Form (7 cols) */}
        <div className="space-y-4 lg:col-span-7">
          {/* Smart Clip Card */}
          <div className="rounded-xl border border-line-soft bg-surface-2 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-md bg-amber-soft text-[13px] text-gold-deep font-bold">
                  ⚡
                </span>
                <div>
                  <h4 className="text-[13.5px] font-semibold text-ink">Smart Clip 极速采编</h4>
                  <p className="text-[11.5px] text-ink-4">粘贴 YouTube / B站 / 任意文章 URL，一键嗅探元数据与 AI 提取草稿</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="url"
                placeholder="粘贴文章或视频链接，例如 https://www.bilibili.com/video/BV... 或 YouTube / 博客链接"
                value={clipUrl}
                onChange={(e) => setClipUrl(e.target.value)}
                disabled={clipping}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleClip();
                  }
                }}
                className="flex-1 rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleClip}
                disabled={clipping || !clipUrl.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-control bg-accent px-4 py-1.5 text-[12.5px] font-medium text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {clipping ? (
                  <>
                    <span className="animate-spin text-[12px]">⏳</span>
                    <span>解析中...</span>
                  </>
                ) : (
                  <>
                    <span>⚡</span>
                    <span>一键解析</span>
                  </>
                )}
              </button>
            </div>
            {clipStatus && (
              <div className={`mt-2 text-[12px] ${clipStatus.isError ? "text-danger" : "text-ok"}`}>
                {clipStatus.text}
              </div>
            )}
          </div>

          {/* 1. Basic Info */}
          <Card title="基本属性与来源定义">
            <div className="space-y-3.5">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-3">标题 *</label>
                <input
                  type="text"
                  required
                  placeholder="例如：深入拆解 Cursor 背后的人机协同范式"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13.5px] text-ink focus:border-accent focus:outline-hidden font-medium"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">来源属性</label>
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as ProductSourceType)}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  >
                    <option value="original">原创出品 ⭐（主理人独家）</option>
                    <option value="curated">精选收录 📖（优质推荐）</option>
                    <option value="dynamic">动态雷达 ⚡（产品发版/简讯）</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">媒体形态</label>
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as ProductMediaType)}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  >
                    <option value="article">深度图文 📄</option>
                    <option value="video">视频解说 🎬</option>
                    <option value="brief">短讯速递 📌</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">作者署名</label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="原创默认为主理人，精选为原作者"
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">作者头衔 / 机构（选填）</label>
                  <input
                    type="text"
                    value={authorTitle}
                    onChange={(e) => setAuthorTitle(e.target.value)}
                    placeholder="例如：AI 架构师 / 前 OpenAI 科学家"
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              {sourceType === "curated" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg bg-surface-2 p-3 border border-line-soft">
                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">出处 / 平台名称</label>
                    <input
                      type="text"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      placeholder="例如：Latent Space / X / 微信公众号"
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">原文链接 (URL)</label>
                    <input
                      type="url"
                      value={originalUrl}
                      onChange={(e) => setOriginalUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {mediaType === "video" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg bg-surface-2 p-3 border border-line-soft">
                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">视频链接 / 嵌入地址</label>
                    <input
                      type="text"
                      value={videoEmbedUrl}
                      onChange={(e) => setVideoEmbedUrl(e.target.value)}
                      placeholder="可填 B站视频链接/BV号 或 YouTube 链接"
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">视频时长（如 18:24）</label>
                    <input
                      type="text"
                      value={videoDuration}
                      onChange={(e) => setVideoDuration(e.target.value)}
                      placeholder="例如：24:18"
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* 2. Taxonomy & Tags */}
          <Card title="标签与导读">
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">赛道分类</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="AI应用 / 编程助手 / Agent生态 / 多模态"
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-ink-3">产品标签 (英文逗号分隔)</label>
                  <input
                    type="text"
                    value={tagsStr}
                    onChange={(e) => setTagsStr(e.target.value)}
                    placeholder="Cursor, Claude, VS Code"
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink-3">封面图 URL（选填）</label>
                <input
                  type="url"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://... 建议 16:9 高清图"
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-ink-3">核心摘要导读 (Summary)</label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="简述本篇产品分析或动态的核心要点..."
                  className="mt-1 w-full rounded-control border border-line bg-surface p-2.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-gold-deep">
                  💡 主理人推荐语 / 核心点评 (Curator Comment)
                </label>
                <textarea
                  rows={3}
                  value={curatorComment}
                  onChange={(e) => setCuratorComment(e.target.value)}
                  placeholder="精选好文或视频时强烈建议填写：阐述您推荐本文的核心理由与启发..."
                  className="mt-1 w-full rounded-control border border-gold-deep/30 bg-surface p-2.5 text-[13px] text-ink focus:border-gold-deep focus:outline-hidden"
                />
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="featuredCheck"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="size-4 rounded border-line text-accent"
                  />
                  <label htmlFor="featuredCheck" className="text-[13px] font-medium text-ink cursor-pointer">
                    设为前台置顶焦点推荐 (Featured Focus Hero)
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="proExclusiveCheck"
                    checked={isProExclusive}
                    onChange={(e) => setIsProExclusive(e.target.checked)}
                    className="size-4 rounded border-line text-gold-deep"
                  />
                  <label htmlFor="proExclusiveCheck" className="text-[13px] font-semibold text-gold-deep cursor-pointer flex items-center gap-1">
                    <span>👑</span>
                    <span>设为 PRO 独家专栏（全网独家拆解，非会员试读 20% 付费墙）</span>
                  </label>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. Sponsorship Configuration */}
          <Card title="⚡ 商业赞助与品牌联合呈现 (Sponsorship Settings)">
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 p-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[14px]">⚡</span>
                    <span className="text-[13.5px] font-bold text-amber-900 dark:text-amber-200">
                      启用商业赞助标识与专属权益
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-amber-800/80 dark:text-amber-300/80">
                    勾选后将自动挂载文首独立客观声明、文末专属福利跳转按钮，并在分享海报中印制品牌联合署名。
                  </p>
                </div>
                <input
                  type="checkbox"
                  id="sponsoredCheck"
                  checked={isSponsored}
                  onChange={(e) => setIsSponsored(e.target.checked)}
                  className="size-5 rounded border-amber-500 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
              </div>

              {isSponsored && (
                <div className="space-y-3.5 pt-1">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        赞助商名称 *
                      </label>
                      <input
                        type="text"
                        placeholder="例如：Cloudflare, Zilliz"
                        value={sponsorName}
                        onChange={(e) => setSponsorName(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        赞助商 Logo 图标 URL
                      </label>
                      <input
                        type="url"
                        placeholder="https://.../logo.png (建议透明背景)"
                        value={sponsorLogoUrl}
                        onChange={(e) => setSponsorLogoUrl(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">
                      赞助商硬核口号 / 定位标语
                    </label>
                    <input
                      type="text"
                      placeholder="例如：为全球 AI 开发者提供极致低延迟 Serverless GPU 推理集群"
                      value={sponsorTagline}
                      onChange={(e) => setSponsorTagline(e.target.value)}
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        文末读者福利引导文案
                      </label>
                      <input
                        type="text"
                        placeholder="例如：量子基态读者专属：领取 $50 算力券与优先内测"
                        value={sponsorCtaText}
                        onChange={(e) => setSponsorCtaText(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        专属落地页链接 (CTA URL)
                      </label>
                      <input
                        type="url"
                        placeholder="https://client.com/landing?code=quantara"
                        value={sponsorCtaUrl}
                        onChange={(e) => setSponsorCtaUrl(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">
                      独立客观声明自定义（选填，留空则采用平台标准公信力声明）
                    </label>
                    <textarea
                      rows={2}
                      placeholder="留空则使用默认：「本期拆解由 {品牌} 赞助呈现。量子基态主理人团队坚持实测先行，拥有 100% 独立写作权与评价自由...」"
                      value={sponsorDisclosure}
                      onChange={(e) => setSponsorDisclosure(e.target.value)}
                      className="mt-1 w-full rounded-control border border-line bg-surface p-2.5 text-[12.5px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>

                  {!isNew && (
                    <div className="rounded-xl border border-line-soft bg-surface-2 p-3 text-[12px] flex items-center justify-between text-ink-3">
                      <div className="flex items-center gap-2">
                        <span>📊 专属福利点击统计：</span>
                        <span className="font-mono font-bold text-accent text-[14px]">
                          {item.sponsorClicks || 0}
                        </span>
                        <span>次点击</span>
                      </div>
                      <span className="text-ink-4">
                        跳转重定向接口：/api/site/sponsor/click/{item.slug || item.id}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* 4. Markdown Content Editor */}
          {mediaType !== "brief" && (
            <Card title="正文内容 (Markdown)">
              <textarea
                rows={18}
                value={contentMarkdown}
                onChange={(e) => setContentMarkdown(e.target.value)}
                placeholder="## 核心拆解&#10;&#10;输入正文内容，支持完整 Markdown 语法..."
                className="w-full font-mono rounded-control border border-line bg-surface p-3 text-[13px] leading-relaxed text-ink focus:border-accent focus:outline-hidden"
              />
            </Card>
          )}

          {!isNew && (
            <div className="flex justify-between items-center pt-2">
              <span className="text-[12px] text-ink-4">ID: {item.id}</span>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1 text-[12.5px] text-red-500 hover:underline"
              >
                <IconTrash size={13} />
                <span>删除此内容</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Live Card Preview Simulator (5 cols) */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 space-y-4">
            <Card title="前台卡片实时模拟器 (Live Card Preview)">
              <p className="mb-3 text-[12px] text-ink-4">
                以下为您在左侧编辑时，读者在前台列表与详情页看到的实时渲染效果：
              </p>

              {/* Card Container Preview */}
              <div className="overflow-hidden rounded-xl border border-line-soft bg-surface p-5 shadow-xs">
                {coverUrl && (
                  <div className="relative mb-3 aspect-video w-full overflow-hidden rounded-lg bg-surface-2">
                    <img src={coverUrl} alt="Cover preview" className="size-full object-cover" />
                    {videoDuration && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white">
                        🎬 {videoDuration}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11.5px]">
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      sourceType === "original"
                        ? "bg-amber-soft text-gold-deep"
                        : sourceType === "curated"
                        ? "bg-accent-soft text-accent"
                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {sourceType === "original" ? "原创" : sourceType === "curated" ? "精选" : "动态"}
                  </span>
                  <span className="rounded bg-surface-2 px-1.5 py-0.5 text-ink-4">
                    {mediaType === "article" ? "图文" : mediaType === "video" ? "视频" : "短讯"}
                  </span>
                  {isProExclusive && (
                    <span className="rounded-full bg-amber-soft border border-gold-deep/30 px-2 py-0.5 text-[10.5px] font-bold text-gold-deep flex items-center gap-1">
                      <span>👑</span>
                      <span>PRO 独家</span>
                    </span>
                  )}
                  {isSponsored && (
                    <span className="rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <span>⚡</span>
                      <span>赞助拆解 · {sponsorName || "赞助商"}</span>
                    </span>
                  )}
                  {category && <span className="text-ink-4">· {category}</span>}
                </div>

                <h3 className="mt-2.5 font-serif text-[17px] font-semibold text-ink leading-snug">
                  {title || "（请输入标题）"}
                </h3>

                <p className="mt-2 line-clamp-2 text-[13px] text-ink-3 leading-relaxed">
                  {summary || "（暂无导读摘要）"}
                </p>

                {curatorComment && (
                  <div className="mt-3 rounded-lg border-l-2 border-gold-deep bg-surface-2 p-2.5 text-[12px] text-cream-ink">
                    <span className="font-semibold text-gold-deep">点评：</span>
                    <span>{curatorComment}</span>
                  </div>
                )}

                <div className="mt-4 border-t border-line-soft pt-3 flex items-center justify-between text-[12px] text-ink-4">
                  <span>{author || "主理人"}</span>
                  <span>刚刚</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
