import { libraryDataDir } from "./library-env.ts";
import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { test } from "node:test";
import sharp from "sharp";
import { beijingMidnight } from "@aihot/contracts/time";
import { isApiOwned, resolveRedirect } from "@aihot/contracts/http-policy";
import { closeDb, sql } from "@aihot/backend/db";
import { IMAGE_MAX_BYTES, PDF_MAX_BYTES } from "@aihot/backend/library/files";
import { MARKDOWN_MAX_BYTES, parseMarkdown } from "@aihot/backend/library/parse";
import { IMAGE_MAX_BYTES as FORM_IMAGE_MAX, LIBRARY_AUTHOR_DEFAULT, MARKDOWN_MAX_BYTES as FORM_MAX_BYTES, metaFromPdfFilename, resolveMarkdownFields, UNTOUCHED, uploadSlug } from "../apps/web/app/features/admin/library-meta.ts";
import { classifyImageSrc, renderLibraryMarkdown } from "@aihot/backend/library/render";
import {
  addImage,
  adminDetail,
  deleteDraft,
  deleteImage,
  libraryArticleDir,
  librarySitemap,
  listPublished,
  previewMarkdown,
  publishArticle,
  publishedImage,
  publishedPdf,
  readPublished,
  saveMarkdown,
  savePdf,
  updateMarkdown,
  withdrawArticle,
} from "@aihot/backend/library/store";
import { buildApp } from "../apps/api/src/app.ts";

const prefix = `lib${tag()}`;
const actor = `test:${prefix}`;
const ID_RE = /^[a-z][a-z0-9]{24}$/;

function slug(name: string): string {
  return `${prefix}-${name}`;
}

async function rejects(run: () => Promise<unknown>, pattern: RegExp): Promise<void> {
  await assert.rejects(run, (error: unknown) => {
    assert.match(error instanceof Error ? error.message : String(error), pattern);
    return true;
  });
}

async function png(width: number, height: number, color: { r: number; g: number; b: number }): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();
}

test("library", async (t) => {
  const app = await buildApp();
  t.after(async () => {
    await app.close();
    await sql`DELETE FROM audit_log WHERE actor = ${actor}`;
    await sql`DELETE FROM library_articles WHERE created_by = ${actor} OR slug LIKE ${`${prefix}-%`}`;
    await rm(libraryDataDir, { recursive: true, force: true });
    await closeDb();
  });

  await t.test("front matter, filename slugs and summaries stay literal", async () => {
    const parsed = parseMarkdown(
      `---
title: "带冒号: 的标题"
summary: 手写摘要
slug: ${slug("fm")}
date: 2026-10-04
author: 作者
---
# 带冒号: 的标题

第一段说明。
`,
      {},
    );
    assert.equal(parsed.title, "带冒号: 的标题");
    assert.equal(parsed.summary, "手写摘要");
    assert.equal(parsed.slug, slug("fm"));
    assert.equal(parsed.date, "2026-10-04");
    assert.equal(parsed.author, "作者");
    assert.equal(parsed.slugError, null);
    assert.equal(parsed.body.includes("# 带冒号: 的标题"), false);

    const overridden = parseMarkdown(`---\ntitle: 文内\nslug: ${slug("inside")}\n---\n# 文内\n\n段落。\n`, { title: "表单标题" });
    assert.equal(overridden.title, "表单标题");
    assert.equal(overridden.body.includes("# 文内"), true);

    const fromName = parseMarkdown("# 笔记\n\n一段。\n", { filename: "notes.md" });
    assert.equal(fromName.slug, "notes");
    assert.equal(fromName.author, null);
    assert.equal(MARKDOWN_MAX_BYTES, 5 * 1024 * 1024);
    assert.equal(FORM_MAX_BYTES, MARKDOWN_MAX_BYTES);
    assert.equal(FORM_IMAGE_MAX, IMAGE_MAX_BYTES);
    assert.throws(() => parseMarkdown("a".repeat(MARKDOWN_MAX_BYTES + 1)), /5MB/);
    const today = "2026-10-04";
    const stamp = "202610041940";
    assert.equal(uploadSlug(new Date("2026-10-04T11:40:00.000Z")), stamp);
    assert.equal(uploadSlug(new Date("2026-10-03T16:30:00.000Z")), "202610040030");
    const blank = { title: "", summary: "", slug: "", date: today, author: LIBRARY_AUTHOR_DEFAULT };
    const filled = resolveMarkdownFields(
      { title: "文内标题", summary: "文内摘要", slug: slug("auto"), date: "2026-09-01", author: "文内作者" },
      blank,
      UNTOUCHED,
      { slugLocked: false, today, uploadSlug: stamp },
    );
    assert.deepEqual(filled, { title: "文内标题", summary: "文内摘要", slug: stamp, date: "2026-09-01", author: "文内作者" });
    const defaults = resolveMarkdownFields(
      { title: "只有标题", summary: "一段", slug: null, date: null, author: null },
      blank,
      UNTOUCHED,
      { slugLocked: false, today },
    );
    assert.equal(defaults.date, today);
    assert.equal(defaults.author, LIBRARY_AUTHOR_DEFAULT);
    assert.equal(defaults.slug, "");
    const kept = resolveMarkdownFields(
      { title: "文内标题", summary: "文内摘要", slug: slug("other"), date: "2026-09-01", author: "文内作者" },
      { title: "手改", summary: "手改摘要", slug: slug("kept"), date: "2026-08-01", author: "手改作者" },
      { title: true, summary: true, slug: true, date: true, author: true },
      { slugLocked: false, today },
    );
    assert.deepEqual(kept, { title: "手改", summary: "手改摘要", slug: slug("kept"), date: "2026-08-01", author: "手改作者" });
    const locked = resolveMarkdownFields(
      { title: "文内标题", summary: "", slug: slug("moved"), date: null, author: null },
      { ...blank, slug: slug("frozen") },
      UNTOUCHED,
      { slugLocked: true, today },
    );
    assert.equal(locked.slug, slug("frozen"));
    const badDay = resolveMarkdownFields(
      { title: "文内标题", summary: "", slug: slug("day"), date: null, dateError: "日期要写成 YYYY-MM-DD。", author: null },
      { ...blank, date: "2026-08-01" },
      UNTOUCHED,
      { slugLocked: false, today },
    );
    assert.equal(badDay.date, "2026-08-01");
    const pdfName = metaFromPdfFilename("my-note.pdf", { ...blank, summary: "留下" }, { slugLocked: false, today, uploadSlug: stamp });
    assert.deepEqual(pdfName, { title: "my-note", summary: "留下", slug: stamp, date: today, author: LIBRARY_AUTHOR_DEFAULT });
    const pdfChinese = metaFromPdfFilename("说明.pdf", blank, { slugLocked: false, today, uploadSlug: stamp });
    assert.equal(pdfChinese.title, "说明");
    assert.equal(pdfChinese.slug, stamp);
    assert.equal(pdfChinese.summary, "");
    const pdfLocked = metaFromPdfFilename("说明.pdf", { ...blank, slug: slug("kept") }, { slugLocked: true, today, uploadSlug: stamp });
    assert.equal(pdfLocked.slug, slug("kept"));
    const chinese = parseMarkdown("# 标题\n\n一段。\n", { filename: "中文标题.md" });
    assert.equal(chinese.slug, null);
    assert.match(chinese.slugError ?? "", /地址只能/);
    const mixed = parseMarkdown("# Title\n\nBody.\n", { filename: "Hello-World.md" });
    assert.equal(mixed.slug, null);
    assert.match(mixed.slugError ?? "", /地址只能/);

    const untitled = parseMarkdown("没有标题的段落。\n", { slug: slug("none") });
    assert.equal(untitled.title, "");
    const long = "段".repeat(180);
    const auto = parseMarkdown(`# 自动\n\n${long}\n`, { slug: slug("auto") });
    assert.equal(Array.from(auto.summary).length, 160);
    const explicit = parseMarkdown(`# 显式\n\n短。\n`, { slug: slug("long"), summary: "摘".repeat(200) });
    assert.equal(explicit.summary, "摘".repeat(200));
    const bom = parseMarkdown("\uFEFF# 去标记\n\n正文。\n", { slug: slug("bom") });
    assert.equal(bom.markdown.startsWith("\uFEFF"), false);
    const badDate = parseMarkdown("# 日期\n\n正文。\n", { slug: slug("date"), date: "2026-13-40" });
    assert.match(badDate.dateError ?? "", /YYYY-MM-DD/);
  });

  await t.test("render keeps safe markup and rewrites only local images", async () => {
    const known = new Map([["配图.png", { width: 12, height: 8 }]]);
    const body = [
      "# 另一标题",
      "",
      "## 第二节",
      "",
      "见[专题](/topics/openai)和[本节](#s2)。",
      "",
      "```js",
      "const x = 1;",
      "```",
      "",
      "<script>alert(1)</script>",
      "",
      "![说明](配图.png)",
      "",
      "![再看](./配图.png)",
      "",
      "![目录](images/配图.png)",
    ].join("\n");
    const rendered = renderLibraryMarkdown(body, slug("render"), known);
    assert.equal(rendered.html.includes("<h1"), false);
    assert.match(rendered.html, /id="s1"/);
    assert.match(rendered.html, /id="s2"/);
    assert.deepEqual(rendered.outline.map((item) => item.text), ["另一标题", "第二节"]);
    assert.match(rendered.html, /href="\/topics\/openai"/);
    assert.match(rendered.html, /href="#s2"/);
    assert.match(rendered.html, /<pre><code class="language-js">/);
    assert.equal(rendered.html.includes("<script"), false);
    assert.equal(rendered.html.includes("<p><figure"), false);
    assert.match(rendered.html, /<figure><img src="\/library\/[^"]+\/media\/%E9%85%8D%E5%9B%BE\.png"/);
    assert.equal(rendered.missingImages.length, 0);
    assert.equal(rendered.externalImages.length, 0);
    assert.deepEqual(classifyImageSrc("https://example.com/a.png"), { kind: "external" });
    assert.deepEqual(classifyImageSrc("//cdn.example/a.png"), { kind: "external" });

    const blocked = renderLibraryMarkdown("![外链](https://example.com/a.png)\n\n![缺](没有.png)", slug("render"), known);
    assert.equal(blocked.externalImages.length, 1);
    assert.deepEqual(blocked.missingImages, ["没有.png"]);
    assert.equal(blocked.html.includes("example.com"), false);
  });

  await t.test("reader markdown sets headings, quotes, tables, tasks, notes and math", async () => {
    const known = new Map([["配图.png", { width: 12, height: 8 }]]);
    const body = [
      "# 标题",
      "",
      "> 引用一句。",
      "",
      "质能关系 $E=mc^2$，价钱是 $100 和 $200，转义 \\$100。",
      "",
      "$$",
      "a^2+b^2=c^2",
      "$$",
      "",
      "~~删掉~~ 和 ~~**强调**~~。",
      "",
      "| 名 | 值 |",
      "| --- | ---: |",
      "| 甲 | 1 |",
      "",
      "- [ ] 未做",
      "- [x] 做好",
      "",
      "见注[^1]。",
      "",
      "[^1]: 脚注说明 <script>alert(1)</script> [专题](/topics/openai) [坏链](javascript:alert(1))",
      "",
      "```",
      "$a$",
      "```",
      "",
      "![说明](配图.png)",
      "",
      "$\\htmlClass{x}{y}$",
    ].join("\n");
    const rendered = renderLibraryMarkdown(body, slug("syntax"), known);
    assert.match(rendered.html, /<blockquote>/);
    assert.match(rendered.html, /引用一句/);
    assert.match(rendered.html, /class="katex"/);
    assert.match(rendered.html, /class="katex-display"/);
    assert.equal(/<p><span class="katex-display"/.test(rendered.html), false);
    assert.equal(rendered.html.includes("$$"), false);
    assert.match(rendered.html, /\$100 和 \$200/);
    assert.match(rendered.html, /\$100/);
    assert.match(rendered.html, /<del>删掉<\/del>/);
    assert.match(rendered.html, /<del><strong>强调<\/strong><\/del>/);
    assert.match(rendered.html, /<table>/);
    assert.match(rendered.html, /<th>名<\/th>/);
    assert.match(rendered.html, /align="right"/);
    assert.match(rendered.html, /class="task"/);
    assert.match(rendered.html, /aria-label="未完成">☐<\/span> 未做/);
    assert.match(rendered.html, /aria-label="已完成"/);
    assert.equal(rendered.html.includes("<input"), false);
    assert.match(rendered.html, /href="#fn1"/);
    assert.match(rendered.html, /id="fn1"/);
    assert.match(rendered.html, /脚注说明/);
    assert.match(rendered.html, /href="\/topics\/openai"/);
    assert.equal(rendered.html.includes("<script"), false);
    assert.equal(rendered.html.includes("href=\"javascript:"), false);
    assert.match(rendered.html, /<code>\$a\$/);
    assert.match(rendered.html, /<figure><img /);
    assert.equal(rendered.html.includes("class=\"x\""), false);
    assert.match(rendered.html, /htmlClass/);
    assert.equal(rendered.missingImages.length, 0);
  });

  await t.test("paths owned by the api stay off the page routes", () => {
    assert.equal(isApiOwned("/library/x/file"), true);
    assert.equal(isApiOwned("/library/x/media/a.png"), true);
    assert.equal(isApiOwned("/library"), false);
    assert.equal(isApiOwned("/library/x"), false);
    assert.equal(resolveRedirect("/library/", "")?.location, "/library");
  });

  await t.test("a draft stays private until publish, and the slug freezes", async () => {
    const marker = `BODY-${prefix}-secret`;
    const saved = await saveMarkdown({
      markdown: `# 发布稿\n\n${marker}\n\n## 一\n\n## 二\n\n## 三\n`,
      slug: slug("post"),
      date: "2026-10-04",
      author: "作者",
    }, actor);
    assert.match(saved.id, ID_RE);
    assert.equal(saved.status, "draft");
    assert.equal(saved.displayOn, "2026-10-04");
    assert.equal(saved.publishedAt, null);
    assert.equal(saved.createdBy, actor);
    assert.equal((await listPublished(1)).items.some((item) => item.slug === slug("post")), false);
    assert.equal(await readPublished(slug("post")), null);
    assert.equal(await publishedPdf(slug("post")), null);
    assert.equal(await publishedImage(slug("post"), "配图.png"), null);

    const published = await publishArticle(saved.id, actor);
    assert.ok(published);
    assert.equal(published.status, "published");
    assert.equal(published.publishedAt, beijingMidnight("2026-10-04").toISOString());
    const visible = await readPublished(slug("post"));
    assert.equal(visible?.title, "发布稿");
    assert.equal(visible?.html?.includes(marker), true);
    assert.equal(visible?.outline.length, 3);
    const listedPlain = (await listPublished(1)).items.find((item) => item.slug === slug("post"));
    assert.ok(listedPlain);
    assert.equal(listedPlain.cover, null);
    const map = await librarySitemap();
    assert.equal(map.some((entry) => entry.loc === "/library"), true);
    assert.equal(map.some((entry) => entry.loc === `/library/${slug("post")}`), true);

    const replaced = await saveMarkdown({
      markdown: `# 发布稿\n\n改过的正文。\n\n## 一\n\n## 二\n\n## 三\n`,
      slug: slug("post"),
      date: "2026-10-04",
    }, actor);
    assert.equal(replaced.id, saved.id);
    assert.equal(replaced.status, "published");
    assert.equal((await readPublished(slug("post")))?.html?.includes("改过的正文"), true);

    await rejects(
      () => updateMarkdown(saved.id, { markdown: "# 发布稿\n\n改过的正文。\n", slug: slug("moved") }, actor),
      /不能修改地址/,
    );
    const withdrawn = await withdrawArticle(saved.id, actor);
    assert.equal(withdrawn?.status, "withdrawn");
    assert.equal(await readPublished(slug("post")), null);
    await rejects(
      () => updateMarkdown(saved.id, { markdown: "# 发布稿\n\n改过的正文。\n", slug: slug("again") }, actor),
      /不能修改地址/,
    );
    await rejects(() => deleteDraft(saved.id, actor), /只有草稿可以删除/);

    const [audit] = await sql<{ after: unknown }[]>`
      SELECT after FROM audit_log WHERE actor = ${actor} AND action = 'library.create' AND subject = ${`library:${saved.id}`}`;
    assert.equal(JSON.stringify(audit?.after).includes(marker), false);
  });

  await t.test("markdown images, pdf files and deletes follow the rules", async () => {
    await rejects(() => saveMarkdown({ markdown: "只有段落。\n", slug: slug("notitle") }, actor), /缺少标题/);
    await rejects(
      () => saveMarkdown({ markdown: "# 外链\n\n![x](https://example.com/a.png)\n", slug: slug("ext") }, actor),
      /外链图片/,
    );
    const preview = await previewMarkdown({ markdown: "# 预览\n\n一段文字。\n\n![x](https://example.com/a.png)\n", slug: slug("preview") });
    assert.equal(preview?.title, "预览");
    assert.equal(preview?.externalImages.length, 1);
    assert.match(preview?.html ?? "", /一段文字/);
    assert.equal(preview?.html?.includes("example.com"), false);

    const missing = await saveMarkdown({ markdown: "# 缺图\n\n![x](没有.png)\n", slug: slug("miss") }, actor);
    assert.equal(missing.status, "draft");
    await rejects(() => publishArticle(missing.id, actor), /还没上传/);
    await updateMarkdown(missing.id, { markdown: "# 缺图\n\n正文。\n", slug: slug("miss") }, actor);
    assert.equal((await publishArticle(missing.id, actor))?.status, "published");
    await rejects(
      () => updateMarkdown(missing.id, { markdown: "# 缺图\n\n![x](没有.png)\n", slug: slug("miss") }, actor),
      /还没上传/,
    );

    const draft = await saveMarkdown({ markdown: "# 配图\n\n先保存。\n", slug: slug("img"), filename: "配图.md" }, actor);
    const picture = await png(8, 8, { r: 20, g: 40, b: 60 });
    const wide = await sharp({ create: { width: 3000, height: 20, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer();
    const jpeg = await sharp({ create: { width: 10, height: 10, channels: 3, background: { r: 9, g: 9, b: 9 } } }).jpeg().toBuffer();
    const webp = await sharp({ create: { width: 10, height: 12, channels: 3, background: { r: 3, g: 4, b: 5 } } }).webp().toBuffer();
    const first = await addImage(draft.id, "配图.png", picture, actor);
    assert.equal(first?.originalName, "配图.png");
    assert.equal(first?.contentType, "image/png");
    const resized = await addImage(draft.id, "宽图.png", wide, actor);
    assert.ok(resized);
    assert.ok(resized.width <= 2400 && resized.height <= 2400);
    assert.equal((await addImage(draft.id, "照片.jpg", jpeg, actor))?.contentType, "image/jpeg");
    assert.equal((await addImage(draft.id, "动图.webp", webp, actor))?.contentType, "image/webp");
    const again = await addImage(draft.id, "配图.png", await png(8, 8, { r: 200, g: 10, b: 10 }), actor);
    assert.notEqual(again?.sha256, first?.sha256);
    assert.equal((await adminDetail(draft.id))?.images.length, 4);

    await rejects(() => addImage(draft.id, "坏.txt", Buffer.from("not-an-image"), actor), /PNG|JPG|WebP|不是/);
    await rejects(() => addImage(draft.id, "太大.png", Buffer.alloc(IMAGE_MAX_BYTES + 1, 1), actor), /8MB/);

    const cited = await updateMarkdown(draft.id, {
      markdown: "# 配图\n\n![说明](配图.png)\n",
      slug: slug("img"),
    }, actor);
    assert.match(cited?.html ?? "", /\/library\/[^"]+\/media\/%E9%85%8D%E5%9B%BE\.png/);
    assert.equal(cited?.html?.includes("<p><figure"), false);
    await rejects(() => deleteImage(draft.id, "配图.png", actor), /还在引用/);
    await updateMarkdown(draft.id, { markdown: "# 配图\n\n不再引用。\n", slug: slug("img") }, actor);
    assert.equal(await deleteImage(draft.id, "配图.png", actor), true);
    assert.equal(await deleteImage(draft.id, "宽图.png", actor), true);
    assert.equal(await deleteImage(draft.id, "照片.jpg", actor), true);
    assert.equal(await deleteImage(draft.id, "动图.webp", actor), true);

    for (let i = 1; i <= 30; i++) {
      await addImage(draft.id, `n${String(i).padStart(2, "0")}.png`, picture, actor);
    }
    await rejects(() => addImage(draft.id, "n31.png", picture, actor), /30 张/);
    assert.ok(await addImage(draft.id, "n01.png", picture, actor));
    assert.equal((await adminDetail(draft.id))?.images.length, 30);

    const dir = libraryArticleDir(draft.id);
    assert.equal(existsSync(dir), true);
    assert.equal(await deleteDraft(draft.id, actor), true);
    assert.equal(await adminDetail(draft.id), null);
    assert.equal(existsSync(dir), false);

    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
    await rejects(() => savePdf({ filename: "说明.pdf", bytes: Buffer.from("hello"), title: "坏文件", slug: slug("badpdf") }, actor), /不是 PDF/);
    await rejects(() => savePdf({ filename: "说明.pdf", bytes: Buffer.alloc(PDF_MAX_BYTES + 1, 0x25), title: "太大", slug: slug("bigpdf") }, actor), /30MB/);
    const pdf = await savePdf({ filename: "说明.pdf", bytes: pdfBytes, title: "一份 PDF", summary: "摘要", slug: slug("pdf"), author: "作者" }, actor);
    assert.equal(pdf.kind, "pdf");
    assert.equal(pdf.pdfOriginalName, "说明.pdf");
    assert.equal(await readPublished(slug("pdf")), null);
    const file404 = await app.inject({ method: "GET", url: `/library/${slug("pdf")}/file` });
    assert.equal(file404.statusCode, 404);

    const md = await saveMarkdown({ markdown: "# 种类\n\n正文。\n", slug: slug("kind") }, actor);
    await rejects(
      () => savePdf({ filename: "说明.pdf", bytes: pdfBytes, title: "冲突", slug: slug("kind") }, actor),
      /不能改成 PDF/,
    );
    await rejects(
      () => saveMarkdown({ markdown: "# 一份 PDF\n\n正文。\n", slug: slug("pdf") }, actor),
      /不能改成 Markdown/,
    );

    const live = await publishArticle(pdf.id, actor);
    assert.equal(live?.status, "published");
    const inline = await app.inject({ method: "GET", url: `/library/${slug("pdf")}/file` });
    assert.equal(inline.statusCode, 200);
    assert.equal(inline.headers["content-type"], "application/pdf");
    assert.match(String(inline.headers["content-disposition"]), /inline/);
    assert.match(String(inline.headers["content-disposition"]), /filename\*=UTF-8''/);
    assert.equal(inline.headers["cache-control"], "public, max-age=3600");
    assert.equal(inline.headers["x-content-type-options"], "nosniff");
    assert.equal(String(inline.body).startsWith("%PDF-"), true);
    const cached = await app.inject({ method: "GET", url: `/library/${slug("pdf")}/file`, headers: { "if-none-match": String(inline.headers.etag) } });
    assert.equal(cached.statusCode, 304);
    const download = await app.inject({ method: "GET", url: `/library/${slug("pdf")}/file?download=1` });
    assert.match(String(download.headers["content-disposition"]), /attachment/);

    const shown = await saveMarkdown({ markdown: "# 配图页\n\n先保存。\n", slug: slug("shown") }, actor);
    await addImage(shown.id, "配图.png", picture, actor);
    await updateMarkdown(shown.id, { markdown: "# 配图页\n\n![说明](配图.png)\n", slug: slug("shown") }, actor);
    await publishArticle(shown.id, actor);
    const listedCover = (await listPublished(1)).items.find((item) => item.slug === slug("shown"));
    assert.equal(listedCover?.cover, "配图.png");
    const media = await app.inject({ method: "GET", url: `/library/${slug("shown")}/media/${encodeURIComponent("配图.png")}` });
    assert.equal(media.statusCode, 200);
    assert.equal(media.headers["content-type"], "image/png");
    assert.equal(media.headers["cache-control"], "public, max-age=3600");
    const hidden = await withdrawArticle(shown.id, actor);
    assert.equal(hidden?.status, "withdrawn");
    const gone = await app.inject({ method: "GET", url: `/library/${slug("shown")}/media/${encodeURIComponent("配图.png")}` });
    assert.equal(gone.statusCode, 404);

    const list = await app.inject({ method: "GET", url: "/api/site/library?page=1" });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().items.some((item: { slug: string }) => item.slug === slug("pdf")), true);
    assert.equal(list.json().items.some((item: { slug: string }) => item.slug === slug("shown")), false);
    const detail = await app.inject({ method: "GET", url: `/api/site/library/${slug("pdf")}` });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().kind, "pdf");
    assert.equal(detail.json().html, null);

    assert.equal(await deleteDraft(md.id, actor), true);
    await rejects(() => deleteDraft(pdf.id, actor), /只有草稿可以删除/);
  });
});
