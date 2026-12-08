// New and edit screens for one hand-uploaded piece. PDF and images go up as files; Markdown is JSON.
import "katex/dist/katex.min.css";
import { useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import type { LibraryAdminDetail, LibraryImage, LibraryKind, LibraryPreview, LibraryStatus } from "@aihot/contracts/library";
import { beijingDate } from "../../lib/format";
import { useAdminAction, useAdminMe } from "./action";
import {
  IMAGE_MAX_BYTES,
  isLibrarySlug,
  LIBRARY_AUTHOR_DEFAULT,
  MARKDOWN_MAX_BYTES,
  metaFromPdfFilename,
  resolveMarkdownFields,
  UNTOUCHED,
  uploadSlug,
  type FieldTouch,
  type UploadMeta,
} from "./library-meta";
import { toast } from "./toast";
import { Badge, Button, ButtonLink, Card, Field, Input, Textarea } from "./ui";

const STATUS_LABEL: Record<LibraryStatus, string> = { draft: "草稿", published: "已发布", withdrawn: "已撤回" };
const STATUS_TONE: Record<LibraryStatus, "muted" | "ok" | "warn"> = { draft: "muted", published: "ok", withdrawn: "warn" };

export function LibraryEditor({ article }: { article: LibraryAdminDetail | null }) {
  const isNew = article == null;
  const [kind, setKind] = useState<LibraryKind | null>(article?.kind ?? null);
  if (!kind) return <KindChoice onChoose={setKind} />;
  return <Editor key={article?.id ?? kind} article={article} kind={kind} isNew={isNew} onBack={isNew ? () => setKind(null) : null} />;
}

function KindChoice({ onChoose }: { onChoose: (kind: LibraryKind) => void }) {
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="mb-6">
        <h1 className="font-serif text-[22px] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[26px]">新建文章</h1>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => onChoose("markdown")} className="rounded-panel border border-line-soft bg-surface px-5 py-6 text-left transition-colors hover:border-ink-4">
          <div className="text-[16px] font-semibold text-ink">Markdown</div>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-3">上传一份 Markdown。标题、摘要、地址和日期会自动填上。配图在保存草稿后另外上传。</p>
        </button>
        <button type="button" onClick={() => onChoose("pdf")} className="rounded-panel border border-line-soft bg-surface px-5 py-6 text-left transition-colors hover:border-ink-4">
          <div className="text-[16px] font-semibold text-ink">PDF</div>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-3">上传一份 PDF。标题用文件名，不从文件里抽取文字。摘要需要自己写。</p>
        </button>
      </div>
    </div>
  );
}

function Editor({ article, kind, isNew, onBack }: { article: LibraryAdminDetail | null; kind: LibraryKind; isNew: boolean; onBack: (() => void) | null }) {
  const { run, busy } = useAdminAction();
  const me = useAdminMe();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [markdown, setMarkdown] = useState(article?.markdown ?? "");
  const [filename, setFilename] = useState<string | null>(null);
  const [title, setTitle] = useState(article?.title ?? "");
  const [summary, setSummary] = useState(article?.summary ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [slugStamp, setSlugStamp] = useState<string | null>(null);
  const [date, setDate] = useState(article?.displayOn ?? (article ? "" : beijingDate(Date.now())));
  const [author, setAuthor] = useState(article?.author ?? (article ? "" : LIBRARY_AUTHOR_DEFAULT));
  const [locale, setLocale] = useState<"zh" | "en">(article?.locale ?? "zh");
  const [touch, setTouch] = useState<FieldTouch>(() => ({
    title: article != null,
    summary: article != null,
    slug: article != null,
    date: article != null,
    author: article != null,
  }));
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [preview, setPreview] = useState<LibraryPreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncFeishu, setSyncFeishu] = useState(true);
  const status = article?.status ?? "draft";
  const slugLocked = status !== "draft";

  function mark(key: keyof FieldTouch) {
    setTouch((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }

  function current(): UploadMeta {
    return { title, summary, slug, date, author };
  }

  function applyMeta(next: UploadMeta) {
    setTitle(next.title);
    setSummary(next.summary);
    setSlug(next.slug);
    setDate(next.date);
    setAuthor(next.author);
  }

  async function deriveMarkdown(fileWins: boolean, source = markdown, name = filename): Promise<{ result: LibraryPreview; next: UploadMeta } | null> {
    const fillingSlug = !slugLocked && (fileWins || !touch.slug);
    const autoSlug = fillingSlug ? (fileWins || !slugStamp ? uploadSlug(Date.now()) : slugStamp) : slug;
    if (fillingSlug) setSlugStamp(autoSlug);
    const result = await run<LibraryPreview>("POST", "/api/admin/library/preview", {
      markdown: source,
      filename: name,
      title: fileWins || !touch.title ? "" : title,
      summary: fileWins || !touch.summary ? "" : summary,
      slug: slugLocked ? slug : autoSlug,
      date: fileWins || !touch.date ? "" : date,
      author: fileWins || !touch.author ? "" : author,
      articleId: article?.id ?? null,
    }, { revalidate: false });
    if (!result) return null;
    const base: UploadMeta = fileWins
      ? { title: "", summary: "", slug: slugLocked ? slug : "", date, author }
      : current();
    const next = resolveMarkdownFields(result, base, fileWins ? UNTOUCHED : touch, {
      slugLocked,
      today: beijingDate(Date.now()),
      uploadSlug: fillingSlug ? autoSlug : undefined,
    });
    applyMeta(next);
    setPreview(result);
    return { result, next };
  }

  async function readMd(file: File) {
    if (file.size > MARKDOWN_MAX_BYTES) {
      toast("Markdown 最大 5MB。", "error");
      return;
    }
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      toast("文件不是 UTF-8 文本。", "error");
      return;
    }
    setMarkdown(text);
    setFilename(file.name);
    const derived = await deriveMarkdown(true, text, file.name);
    if (!derived) return;
    if (!derived.next.title) toast("缺少标题。请在文首写 title，或写一个一级标题。", "error");
    else if (!slugLocked && !derived.next.slug) toast(derived.result.slugError ?? "请填写地址（slug）。", "error");
    else if (derived.result.dateError) toast(derived.result.dateError, "error");
  }

  async function saveMarkdown(): Promise<LibraryAdminDetail | null> {
    if (new TextEncoder().encode(markdown).byteLength > MARKDOWN_MAX_BYTES) {
      toast("Markdown 最大 5MB。", "error");
      return null;
    }
    const needsResolve = !touch.title || !touch.summary || !touch.slug || !touch.date || !touch.author;
    let next = current();
    if (needsResolve) {
      const derived = await deriveMarkdown(false);
      if (!derived) return null;
      next = derived.next;
      if (!next.title) {
        toast("缺少标题。请在文首写 title，或写一个一级标题。", "error");
        return null;
      }
      if (!slugLocked && !isLibrarySlug(next.slug)) {
        toast(derived.result.slugError ?? "请填写地址（slug）。", "error");
        return null;
      }
      if (derived.result.dateError && !touch.date) {
        toast(derived.result.dateError, "error");
        return null;
      }
    }
    const body = { ...next, markdown, filename, locale };
    if (isNew || !article) {
      return run<LibraryAdminDetail>("POST", "/api/admin/library", body, { revalidate: false });
    }
    return run<LibraryAdminDetail>("PUT", `/api/admin/library/${article.id}`, body, { success: status === "published" ? "已保存" : "已保存草稿" });
  }

  async function savePdf(): Promise<LibraryAdminDetail | null> {
    if (isNew || !article) {
      if (!pdfFile) {
        toast("请上传 PDF 文件。", "error");
        return null;
      }
      const form = pdfForm(pdfFile);
      const created = await postForm<LibraryAdminDetail>("/api/admin/library", form, me.csrf);
      if (created) toast("已保存草稿", "ok");
      return created;
    }
    const saved = await run<LibraryAdminDetail>("PUT", `/api/admin/library/${article.id}`, { title, summary, slug, date, author, locale }, { revalidate: !pdfFile, success: pdfFile ? undefined : "已保存" });
    if (!saved || !pdfFile) return saved;
    const replaced = await postForm<LibraryAdminDetail>("/api/admin/library", pdfForm(pdfFile), me.csrf);
    if (replaced) {
      toast("已保存", "ok");
      setPdfFile(null);
      revalidator.revalidate();
    }
    return replaced;
  }

  function pdfForm(file: File) {
    const form = new FormData();
    form.set("kind", "pdf");
    form.set("title", title);
    form.set("summary", summary);
    form.set("slug", slug);
    form.set("date", date);
    form.set("author", author);
    form.set("locale", locale);
    form.set("file", file);
    return form;
  }

  async function save(thenPublish: boolean) {
    setSaving(true);
    try {
      let saved = kind === "markdown" ? await saveMarkdown() : await savePdf();
      if (!saved) return;
      if (kind === "markdown" && pendingImages.length) {
        const failed = await uploadQueued(saved.id, pendingImages);
        if (failed.length) {
          toast(`这些配图没传上：${failed.join("、")}。草稿已保存。`, "error");
          if (isNew) navigate(`/admin/library/${saved.id}`);
          return;
        }
        setPendingImages([]);
        toast("配图已上传", "ok");
        const refreshed = await saveMarkdown();
        if (!refreshed) {
          if (isNew) navigate(`/admin/library/${saved.id}`);
          return;
        }
        saved = refreshed;
      }
      if (thenPublish) {
        const publishUrl = `/api/admin/library/${saved.id}/publish?syncFeishu=${syncFeishu}`;
        const published = await run<LibraryAdminDetail>("POST", publishUrl, {}, { revalidate: !isNew, success: "已发布" });
        if (!published) {
          if (isNew) navigate(`/admin/library/${saved.id}`);
          return;
        }
      }
      if (isNew) navigate(`/admin/library/${saved.id}`);
    } finally {
      setSaving(false);
    }
  }

  function queueImages(files: File[]) {
    const room = 30 - (article?.images.length ?? 0) - pendingImages.length;
    const accepted: File[] = [];
    for (const file of files) {
      if (file.size > IMAGE_MAX_BYTES) {
        toast(`「${file.name}」超过 8MB。`, "error");
        continue;
      }
      if (accepted.length >= room) {
        toast("一篇最多 30 张配图。", "error");
        break;
      }
      accepted.push(file);
    }
    if (!accepted.length) return;
    setPendingImages((prev) => {
      const names = new Set(accepted.map((file) => file.name));
      return [...prev.filter((file) => !names.has(file.name)), ...accepted];
    });
  }

  async function uploadOne(articleId: string, file: File): Promise<boolean> {
    if (file.size > IMAGE_MAX_BYTES) {
      toast(`「${file.name}」超过 8MB。`, "error");
      return false;
    }
    const form = new FormData();
    form.set("file", file);
    const image = await postForm<LibraryImage>(`/api/admin/library/${articleId}/images`, form, me.csrf);
    return image != null;
  }

  async function uploadQueued(articleId: string, files: File[]): Promise<string[]> {
    setUploading(true);
    const failed: string[] = [];
    try {
      for (const file of files) {
        if (!(await uploadOne(articleId, file))) failed.push(file.name);
      }
    } finally {
      setUploading(false);
    }
    return failed;
  }

  async function onPickImages(list: FileList | null) {
    const files = list ? [...list] : [];
    if (!files.length) return;
    if (!article) {
      queueImages(files);
      return;
    }
    setUploading(true);
    const failed: string[] = [];
    try {
      for (const file of files) {
        if (!(await uploadOne(article.id, file))) failed.push(file.name);
      }
    } finally {
      setUploading(false);
    }
    if (failed.length) toast(`这些配图没传上：${failed.join("、")}`, "error");
    else toast(files.length > 1 ? `已上传 ${files.length} 张配图` : "配图已上传", "ok");
    revalidator.revalidate();
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <div className="sticky top-16 z-30 -mx-4 mb-4 flex flex-wrap items-center justify-end gap-2 border-b border-line-soft bg-bg/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {article?.status === "published" && (
            <ButtonLink to={locale === "en" ? `/en/library/${article.slug}` : `/library/${article.slug}`} tone="ghost">
              查看
            </ButtonLink>
          )}
          {article?.status === "draft" && (
            <Button
              tone="danger"
              disabled={busy}
              onClick={() => {
                if (!window.confirm("删除这篇草稿？配图和文件会一起删掉。")) return;
                void run("DELETE", `/api/admin/library/${article.id}`, undefined, { revalidate: false, success: "已删除草稿" }).then((ok) => {
                  if (ok) navigate("/admin/library");
                });
              }}
            >
              删除
            </Button>
          )}
          {article?.status === "published" && (
            <Button
              disabled={busy}
              onClick={() => {
                if (!window.confirm("撤回后读者将打不开这篇文章。文件仍会保留。")) return;
                void run("POST", `/api/admin/library/${article.id}/withdraw`, {}, { success: "已撤回" });
              }}
            >
              撤回
            </Button>
          )}
          <Button tone="secondary" busy={busy || uploading || saving} disabled={busy || uploading || saving} onClick={() => void save(false)}>
            {status === "draft" ? "保存草稿" : "保存"}
          </Button>
          {status !== "published" && (
            <Button tone="primary" busy={busy || uploading || saving} disabled={busy || uploading || saving} onClick={() => void save(true)}>发布</Button>
          )}
      </div>
      <header className="mb-6">
        <div className="mb-2 flex items-center gap-2">
          {onBack && <button type="button" onClick={onBack} className="text-[13px] text-ink-4 hover:text-ink">返回</button>}
          {article && <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>}
          <span className="text-[12px] text-ink-4">{kind === "pdf" ? "PDF" : "Markdown"}</span>
        </div>
        <h1 className="font-serif text-[22px] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[26px]">{article ? article.title : "新建文章"}</h1>
      </header>

      {article?.author === "Quantara 雷达猎手" && (
        <div className="mb-6 rounded-panel border border-accent/20 bg-accent/5 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Badge tone="accent">雷达来源</Badge>
              <span className="text-[13.5px] font-medium text-ink">
                由量子基态原生全网雷达猎手特工自动嗅探成稿（已完成多轮 ReAct 深度探查）。请主理人审阅后发布。
              </span>
            </div>
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncFeishu}
                onChange={(e) => setSyncFeishu(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent focus:ring-accent"
              />
              <span>同步推送至飞书群 Webhook</span>
            </label>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {kind === "markdown" ? (
            <Card title="正文" right={<span>最大 5MB，UTF-8</span>}>
              <input
                type="file"
                accept=".md,text/markdown,text/plain"
                className="mb-3 block text-[13px] text-ink-3"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readMd(file);
                  event.target.value = "";
                }}
              />
              <Textarea value={markdown} onChange={(event) => setMarkdown(event.target.value)} className="min-h-[360px] font-mono text-[13px]" spellCheck={false} aria-label="Markdown 正文" />
              <div className="mt-3">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    void deriveMarkdown(false);
                  }}
                >
                  预览
                </Button>
              </div>
            </Card>
          ) : (
            <Card title="PDF 文件">
              {article?.pdfOriginalName && (
                <p className="mb-3 text-[13.5px] text-ink-2">
                  当前文件：<a className="text-accent" href={`/api/admin/library/${article.id}/file`} target="_blank" rel="noreferrer">{article.pdfOriginalName}</a>
                  {article.pdfBytes != null && <span className="num text-ink-4"> · {formatBytes(article.pdfBytes)}</span>}
                </p>
              )}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="block text-[13px] text-ink-3"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setPdfFile(file);
                  if (!file) return;
                  const stamp = uploadSlug(Date.now());
                  if (!slugLocked) setSlugStamp(stamp);
                  const next = metaFromPdfFilename(file.name, current(), { slugLocked, today: beijingDate(Date.now()), uploadSlug: stamp });
                  applyMeta(next);
                }}
              />
              {pdfFile && <p className="mt-2 text-[12.5px] text-ink-4">待上传：{pdfFile.name} · {formatBytes(pdfFile.size)}</p>}
              {article && (
                <iframe title="PDF 预览" src={`/api/admin/library/${article.id}/file`} className="mt-4 h-[50vh] w-full rounded-panel border border-line-soft bg-bg lg:h-[70vh]" />
              )}
            </Card>
          )}
          {preview && <PreviewPane preview={preview} selfId={article?.id ?? null} />}
        </div>

        <div className="space-y-4">
          <Card title="信息">
            <div className="space-y-3">
              <Field label="标题" hint={kind === "markdown" ? "上传后自动填入：文内 title，或第一个一级标题" : "上传后用文件名"}>
                <Input value={title} onChange={(event) => { setTitle(event.target.value); mark("title"); }} />
              </Field>
              <Field label="摘要" hint={kind === "markdown" ? "上传后自动填入：文内 summary，或第一段，最多 160 字" : "不从 PDF 里抽取，需要自己写"}>
                <Textarea value={summary} onChange={(event) => { setSummary(event.target.value); mark("summary"); }} className="min-h-[84px]" />
              </Field>
              <Field label="地址" hint={slugLocked ? "发布之后不能再改" : "上传时按北京时间自动填写，19:40 写成 202610041940"}>
                <Input value={slug} onChange={(event) => { setSlug(event.target.value); mark("slug"); }} disabled={slugLocked} autoComplete="off" spellCheck={false} />
              </Field>
              <Field label="日期" hint="默认今天（北京时间）。文内日期优先。清空且文内也没有日期时，第一次发布用当时的时间">
                <Input type="date" value={date} onChange={(event) => { setDate(event.target.value); mark("date"); }} />
              </Field>
              <Field label="作者" hint="默认 Nadia。Markdown 文内 author 优先">
                <Input value={author} onChange={(event) => { setAuthor(event.target.value); mark("author"); }} />
              </Field>
              <Field label="语言版本" hint="中文与英文版本独立发布，各自维护草稿与附件">
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 text-[13px] font-medium text-ink cursor-pointer select-none">
                    <input
                      type="radio"
                      name="locale"
                      value="zh"
                      checked={locale === "zh"}
                      onChange={() => setLocale("zh")}
                      className="text-accent focus:ring-accent"
                    />
                    <span>中文 (ZH)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-[13px] font-medium text-ink cursor-pointer select-none">
                    <input
                      type="radio"
                      name="locale"
                      value="en"
                      checked={locale === "en"}
                      onChange={() => setLocale("en")}
                      className="text-accent focus:ring-accent"
                    />
                    <span>English (EN)</span>
                  </label>
                </div>
              </Field>
            </div>
          </Card>

          {article && (
            <Card title="双语对照关联">
              {article.translation ? (
                <div className="space-y-3">
                  <div className="rounded-control border border-line-soft bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold uppercase px-1.5 py-0.5 rounded bg-accent/10 text-accent">
                        {article.translation.locale.toUpperCase()} 对照版
                      </span>
                      <Badge tone={STATUS_TONE[article.translation.status]}>
                        {STATUS_LABEL[article.translation.status]}
                      </Badge>
                    </div>
                    <div className="mt-2 text-[13.5px] font-medium text-ink truncate" title={article.translation.title}>
                      {article.translation.title}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-ink-4">
                      /{article.translation.locale === "en" ? "en/library" : "library"}/{article.translation.slug}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ButtonLink
                      to={`/admin/library/${article.translation.id}`}
                      size="sm"
                      tone="secondary"
                    >
                      编辑对照版本
                    </ButtonLink>
                    <Button
                      size="sm"
                      tone="ghost"
                      disabled={busy}
                      onClick={async () => {
                        if (!window.confirm("解除与对照版本的双向关联？不会删除任何文章。")) return;
                        const ok = await run("POST", `/api/admin/library/${article.id}/link`, { peerId: null }, { success: "已解除关联" });
                        if (ok) revalidator.revalidate();
                      }}
                    >
                      解绑
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-[13px] text-ink-3">
                  <p className="leading-relaxed">
                    当前文章尚未关联{locale === "zh" ? "英文版" : "中文版"}对照文章。
                  </p>
                  <div className="flex flex-col gap-2">
                    <Button
                      size="sm"
                      tone="secondary"
                      disabled={busy}
                      onClick={async () => {
                        const peer = await run<LibraryAdminDetail>("POST", `/api/admin/library/${article.id}/peer`, {}, { success: "已生成对应语言草稿" });
                        if (peer) {
                          navigate(`/admin/library/${peer.id}`);
                        }
                      }}
                    >
                      一键创建{locale === "zh" ? "英文版 (EN)" : "中文版 (ZH)"}草稿
                    </Button>
                    <Button
                      size="sm"
                      tone="ghost"
                      disabled={busy}
                      onClick={async () => {
                        const targetId = window.prompt("请输入要关联的目标文章 ID（25位字符）：");
                        if (!targetId || !targetId.trim()) return;
                        const res = await run("POST", `/api/admin/library/${article.id}/link`, { peerId: targetId.trim() }, { success: "已关联对应版本" });
                        if (res) revalidator.revalidate();
                      }}
                    >
                      关联已有文章...
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
          {kind === "markdown" && (
            <Card title="配图" right={<span>{(article?.images.length ?? 0) + pendingImages.length} / 30</span>}>
              {article && article.images.length > 0 && (
                <ul className="space-y-3">
                  {article.images.map((image) => (
                    <li key={image.originalName} className="flex items-center gap-3">
                      <img src={`/api/admin/library/${article.id}/media/${encodeURIComponent(image.originalName)}`} alt="" className="size-14 rounded-control object-cover ring-1 ring-line" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-ink">{image.originalName}</div>
                        <div className="num text-[12px] text-ink-4">{image.width}×{image.height} · {formatBytes(image.bytes)}</div>
                      </div>
                      <Button
                        size="sm"
                        tone="ghost"
                        disabled={busy || uploading}
                        onClick={() => {
                          if (!window.confirm(`删除配图「${image.originalName}」？正文还在引用时会拒绝。`)) return;
                          void run("DELETE", `/api/admin/library/${article.id}/images/${encodeURIComponent(image.originalName)}`, undefined, { success: "已删除配图" });
                        }}
                      >
                        删除
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {pendingImages.length > 0 && (
                <ul className={`${article && article.images.length > 0 ? "mt-3" : ""} space-y-2`}>
                  {pendingImages.map((file) => (
                    <li key={file.name} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-ink">{file.name}</div>
                        <div className="text-[12px] text-ink-4">待上传 · {formatBytes(file.size)}</div>
                      </div>
                      <Button size="sm" tone="ghost" disabled={uploading || saving} onClick={() => setPendingImages((prev) => prev.filter((item) => item.name !== file.name))}>移除</Button>
                    </li>
                  ))}
                </ul>
              )}
              <label className={`${(article && article.images.length > 0) || pendingImages.length > 0 ? "mt-3" : ""} inline-flex cursor-pointer`}>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  multiple
                  className="sr-only"
                  disabled={uploading || saving}
                  onChange={(event) => {
                    void onPickImages(event.target.files);
                    event.target.value = "";
                  }}
                />
                <span className="inline-flex h-9 items-center rounded-full border border-line-strong bg-surface px-3.5 text-[13.5px] font-medium text-ink-2">选择配图</span>
              </label>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-4">
                配图在这里选，和正文的 Markdown 不是同一个选择框。PNG、JPG 或 WebP，单张最大 8MB，一次可以选多张。正文里按文件名引用，例如 ![说明](配图.png)。
                {article ? "选择后立即上传。" : "选好后点上方「保存草稿」，图片会一起传上去。"}
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewPane({ preview, selfId }: { preview: LibraryPreview; selfId: string | null }) {
  const replacing = preview.existing && preview.existing.id !== selfId;
  return (
    <Card title="预览" pad>
      <div className="space-y-1 text-[13px] text-ink-3">
        <div>标题：<span className="text-ink">{preview.title || "（缺少标题）"}</span></div>
        <div>地址：<span className="text-ink">{preview.slug || "（还没有合法地址）"}</span></div>
        {preview.slugError && <p className="text-hot">{preview.slugError}</p>}
        {preview.dateError && <p className="text-hot">{preview.dateError}</p>}
        {preview.missingImages.length > 0 && <p className="text-hot">还没上传：{preview.missingImages.join("、")}</p>}
        {preview.externalImages.length > 0 && <p className="text-hot">不能使用外链图片：{preview.externalImages.join("、")}</p>}
        {replacing && <p className="text-amber">这个地址已有《{preview.existing?.title}》，保存会替换它。</p>}
      </div>
      {preview.html && <div className="prose prose-compact mt-4" dangerouslySetInnerHTML={{ __html: preview.html }} />}
    </Card>
  );
}

async function postForm<T>(path: string, form: FormData, csrf: string): Promise<T | null> {
  try {
    const res = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "x-csrf-token": csrf }, body: form });
    if (res.status === 401) {
      window.location.href = `/api/auth/login?return=${encodeURIComponent(window.location.pathname)}`;
      return null;
    }
    const text = await res.text();
    const json = text ? JSON.parse(text) as { detail?: string } : null;
    if (!res.ok) {
      toast(json?.detail ?? `请求失败（${res.status}）`, "error");
      return null;
    }
    return (json ?? {}) as T;
  } catch {
    toast("网络错误，请稍后再试", "error");
    return null;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
