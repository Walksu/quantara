import { libraryDataDir } from "./library-env.ts";
import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import {
  adminDetail,
  createPeerTranslation,
  linkTranslations,
  listAdmin,
  listPublished,
  publishArticle,
  readPublished,
  saveMarkdown,
  savePdf,
  updateMarkdown,
} from "@aihot/backend/library/store";
import { buildApp } from "../apps/api/src/app.ts";

const prefix = `libbi${tag()}`;
const actor = `test:${prefix}`;

function slug(name: string): string {
  return `${prefix}-${name}`;
}

test("library bilingual independent publishing and peer linking", async (t) => {
  const app = await buildApp();
  t.after(async () => {
    await app.close();
    await sql`DELETE FROM audit_log WHERE actor = ${actor}`;
    await sql`DELETE FROM library_articles WHERE created_by = ${actor} OR slug LIKE ${`${prefix}-%`}`;
    await rm(libraryDataDir, { recursive: true, force: true });
    await closeDb();
  });

  let zhArticleId: string;
  let enArticleId: string;

  await t.test("create independent Chinese article", async () => {
    const zhArticle = await saveMarkdown(
      {
        title: "中文技术白皮书",
        summary: "这是中文版本的技术架构白皮书",
        slug: slug("paper-zh"),
        markdown: `# 中文技术白皮书\n\n正文介绍技术原理。`,
        locale: "zh",
      },
      actor,
    );
    assert.ok(zhArticle.id);
    assert.equal(zhArticle.locale, "zh");
    assert.equal(zhArticle.translationId, null);
    zhArticleId = zhArticle.id;
  });

  await t.test("create independent English article", async () => {
    const enArticle = await saveMarkdown(
      {
        title: "Technical Whitepaper in English",
        summary: "This is the English version of the architecture whitepaper",
        slug: slug("paper-en"),
        markdown: `# Technical Whitepaper in English\n\nMain content introducing architecture principles.`,
        locale: "en",
      },
      actor,
    );
    assert.ok(enArticle.id);
    assert.equal(enArticle.locale, "en");
    assert.equal(enArticle.translationId, null);
    enArticleId = enArticle.id;
  });

  await t.test("link translations bidirectionally", async () => {
    const updatedZh = await linkTranslations(zhArticleId, enArticleId, actor);
    assert.equal(updatedZh.translationId, enArticleId);
    assert.equal(updatedZh.translationTitle, "Technical Whitepaper in English");
    assert.equal(updatedZh.translationLocale, "en");

    // Peer English article should be reciprocally updated
    const updatedEn = await adminDetail(enArticleId);
    assert.ok(updatedEn);
    assert.equal(updatedEn.translationId, zhArticleId);
    assert.equal(updatedEn.translationTitle, "中文技术白皮书");
    assert.equal(updatedEn.translationLocale, "zh");
  });

  await t.test("listAdmin filters by locale", async () => {
    const all = await listAdmin(null, null);
    assert.ok(all.some((r) => r.id === zhArticleId));
    assert.ok(all.some((r) => r.id === enArticleId));

    const zhOnly = await listAdmin(null, "zh");
    assert.ok(zhOnly.some((r) => r.id === zhArticleId));
    assert.ok(!zhOnly.some((r) => r.id === enArticleId));

    const enOnly = await listAdmin(null, "en");
    assert.ok(!enOnly.some((r) => r.id === zhArticleId));
    assert.ok(enOnly.some((r) => r.id === enArticleId));
  });

  await t.test("publish independent pieces and check listPublished", async () => {
    await publishArticle(zhArticleId, actor);
    await publishArticle(enArticleId, actor);

    const zhFeed = await listPublished(1, "zh");
    const foundZh = zhFeed.items.find((item) => item.slug === slug("paper-zh"));
    assert.ok(foundZh);
    assert.equal(foundZh.locale, "zh");
    assert.equal(foundZh.translationSlug, slug("paper-en"));

    const enFeed = await listPublished(1, "en");
    const foundEn = enFeed.items.find((item) => item.slug === slug("paper-en"));
    assert.ok(foundEn);
    assert.equal(foundEn.locale, "en");
    assert.equal(foundEn.translationSlug, slug("paper-zh"));
  });

  await t.test("readPublished returns translation details", async () => {
    const zhPublic = await readPublished(slug("paper-zh"));
    assert.ok(zhPublic);
    assert.equal(zhPublic.locale, "zh");
    assert.ok(zhPublic.translation);
    assert.equal(zhPublic.translation.slug, slug("paper-en"));
    assert.equal(zhPublic.translation.locale, "en");

    const enPublic = await readPublished(slug("paper-en"));
    assert.ok(enPublic);
    assert.equal(enPublic.locale, "en");
    assert.ok(enPublic.translation);
    assert.equal(enPublic.translation.slug, slug("paper-zh"));
    assert.equal(enPublic.translation.locale, "zh");
  });

  await t.test("one-click create peer translation draft", async () => {
    const standaloneSlug = slug("standalone-zh");
    const standalone = await saveMarkdown(
      {
        title: "独立中文专栏",
        summary: "未关联翻译的原生中文文章",
        slug: standaloneSlug,
        markdown: `# 独立中文专栏\n\n测试一键生成英文对应版本。`,
        locale: "zh",
      },
      actor,
    );

    const peerDraft = await createPeerTranslation(standalone.id, actor);
    assert.ok(peerDraft.id);
    assert.equal(peerDraft.locale, "en");
    assert.equal(peerDraft.translationId, standalone.id);
    assert.equal(peerDraft.slug, `${standaloneSlug}-en`);

    // Source article should now link to the new peer draft
    const updatedSource = await adminDetail(standalone.id);
    assert.ok(updatedSource);
    assert.equal(updatedSource.translationId, peerDraft.id);
  });

  await t.test("unlink translations bidirectionally", async () => {
    await linkTranslations(zhArticleId, null, actor);
    const unlinkedZh = await adminDetail(zhArticleId);
    assert.equal(unlinkedZh?.translationId, null);

    const unlinkedEn = await adminDetail(enArticleId);
    assert.equal(unlinkedEn?.translationId, null);
  });
});
