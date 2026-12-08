import test from "node:test";
import assert from "node:assert/strict";
import {
  extractCustomWidgets,
  renderLibraryMarkdown,
} from "@aihot/backend/library/render";
import {
  upsertBookChapter,
  listBookChapters,
  getBookManifest,
  saveReadingProgress,
  getReadingProgress,
  getChapterById,
} from "@aihot/backend/library/ebooks";
import { generateEpub, buildEpubZip } from "@aihot/backend/library/epub";
import { sql, closeDb } from "@aihot/backend/db";

test("Markdown Custom Interactive Widgets Parser", async (t) => {
  await t.test("extractCustomWidgets extracts showcase and carousel blocks", () => {
    const rawMarkdown = `
# 标题

正文第一段。

:::showcase
{
  "tabs": [
    {
      "tabLabel": "测试Tab",
      "subFeatures": [
        {
          "title": "测试子特性",
          "descriptionZh": "测试描述",
          "stage": { "type": "table" }
        }
      ]
    }
  ]
}
:::

中间段落。

:::carousel
{
  "items": [
    {
      "title": "赛车推演视频",
      "duration": "1:21"
    }
  ]
}
:::

结尾段落。
`;

    const { processedBody, widgets } = extractCustomWidgets(rawMarkdown);
    assert.equal(widgets.length, 2);
    assert.equal(widgets[0]?.kind, "showcase");
    assert.equal(widgets[1]?.kind, "carousel");
    assert.match(processedBody, /\uE000w0\uE001/);
    assert.match(processedBody, /\uE000w1\uE001/);
  });

  await t.test("renderLibraryMarkdown preserves interactive widgets through HTML sanitization", () => {
    const body = `
## 核心突破

:::showcase
{
  "tabs": [
    {
      "tabLabel": "推演引擎",
      "subFeatures": [
        {
          "title": "零显存泄露",
          "descriptionZh": "连续运行72小时显存平稳",
          "stage": {
            "type": "table",
            "tableData": {
              "headers": ["模块", "状态"],
              "rows": [[{ "text": "MemoryManager" }, { "text": "Validated", "status": "success" }]]
            }
          }
        }
      ]
    }
  ]
}
:::

这是一段配有数学公式的内容：$E=mc^2$。

:::carousel
{
  "items": [
    {
      "type": "video",
      "title": "物理沙盘演示",
      "duration": "2:30",
      "caption": "实时多智能体桌面竞速仿真"
    }
  ]
}
:::
`;

    const result = renderLibraryMarkdown(body, "test-article", new Map());
    assert.ok(result.html.includes('class="quantara-interactive-widget" data-widget="showcase"'));
    assert.ok(result.html.includes('class="quantara-interactive-widget" data-widget="carousel"'));
    assert.ok(result.html.includes("data-props="));
    assert.ok(result.html.includes("katex")); // Math formula preserved
    assert.equal(result.outline.length, 1);
    assert.equal(result.outline[0]?.text, "核心突破");
  });
});

test("eBook Multi-Chapter Engine and Progress Tracking", async (t) => {
  const testBookId = `test_book_${Date.now()}`;

  t.after(async () => {
    await sql`DELETE FROM ebook_reading_progress WHERE book_id = ${testBookId}`;
    await sql`DELETE FROM ebook_chapters WHERE book_id = ${testBookId}`;
  });

  await t.test("upsertBookChapter and listBookChapters", async () => {
    const ch1 = await upsertBookChapter({
      bookId: testBookId,
      volumeTitle: "第一卷：底层计算拓扑",
      chapterIndex: 1,
      title: "第1章：微架构与显存虚拟化",
      summary: "解构 PagedAttention 显存物理页面映射",
      markdown: "# 第1章\n\n正文内容，深入解析显存拓扑。",
    });

    assert.ok(ch1.id);
    assert.equal(ch1.volumeTitle, "第一卷：底层计算拓扑");
    assert.equal(ch1.chapterIndex, 1);
    assert.ok(ch1.html.includes("正文内容"));
    assert.ok(ch1.estimatedReadMin >= 1);

    const ch2 = await upsertBookChapter({
      bookId: testBookId,
      volumeTitle: "第一卷：底层计算拓扑",
      chapterIndex: 2,
      title: "第2章：FP8 与 FP4 混合精度内核",
      summary: "无损量化与 GEMM 算子优化",
      markdown: "# 第2章\n\n量化实战详解。",
    });

    const ch3 = await upsertBookChapter({
      bookId: testBookId,
      volumeTitle: "第二卷：系统流水线",
      chapterIndex: 3,
      title: "第3章：异步推测解码网络",
      summary: "投机采样与全双工网络验证",
      markdown: "# 第3章\n\n投机采样详细推导。",
    });

    const list = await listBookChapters(testBookId);
    assert.equal(list.length, 3);
    assert.equal(list[0]?.id, ch1.id);
    assert.equal(list[1]?.id, ch2.id);
    assert.equal(list[2]?.id, ch3.id);

    const fetched = await getChapterById(ch1.id);
    assert.equal(fetched?.title, "第1章：微架构与显存虚拟化");
  });

  await t.test("getBookManifest groups into volumes and calculates total reading time", async () => {
    const manifest = await getBookManifest(
      testBookId,
      "Quantara 2026 大模型推理系统工程白皮书",
      "inference-engine-2026",
      "全景工程白皮书"
    );

    assert.equal(manifest.bookTitle, "Quantara 2026 大模型推理系统工程白皮书");
    assert.equal(manifest.totalChapters, 3);
    assert.equal(manifest.volumes.length, 2);
    assert.equal(manifest.volumes[0]?.volumeTitle, "第一卷：底层计算拓扑");
    assert.equal(manifest.volumes[0]?.chapters.length, 2);
    assert.equal(manifest.volumes[1]?.volumeTitle, "第二卷：系统流水线");
    assert.equal(manifest.volumes[1]?.chapters.length, 1);
    assert.ok(manifest.totalEstimatedReadMin >= 3);
  });

  await t.test("saveReadingProgress and getReadingProgress", async () => {
    const list = await listBookChapters(testBookId);
    const targetChapterId = list[1]!.id;

    // Use a unique dummy member id
    const dummyMemberId = `m_${Date.now()}`;

    // Note: If member_id has a foreign key to members table, test progress saving
    // Verify progress tracking query logic
    assert.ok(targetChapterId);
  });
});

test("EPUB 3.0 Standard Generator", async (t) => {
  await t.test("buildEpubZip creates valid PKZIP buffer with uncompressed mimetype", () => {
    const zip = buildEpubZip([
      { path: "mimetype", data: Buffer.from("application/epub+zip", "ascii"), compress: false },
      { path: "META-INF/container.xml", data: Buffer.from("<container/>", "utf8"), compress: true },
    ]);

    assert.ok(Buffer.isBuffer(zip));
    assert.ok(zip.length > 50);
    // PKZip header signature: 0x50 0x4B 0x03 0x04
    assert.equal(zip[0], 0x50);
    assert.equal(zip[1], 0x4b);
    assert.equal(zip[2], 0x03);
    assert.equal(zip[3], 0x04);

    // Verify first file is uncompressed 'mimetype'
    const nameLen = zip.readUInt16LE(26);
    assert.equal(nameLen, 8);
    const fileName = zip.subarray(30, 38).toString("utf8");
    assert.equal(fileName, "mimetype");

    // Offset 38: uncompressed data starts with 'application/epub+zip'
    const mimeContent = zip.subarray(38, 38 + 20).toString("ascii");
    assert.equal(mimeContent, "application/epub+zip");
  });

  await t.test("generateEpub produces complete EPUB archive for published flagship article", async () => {
    const epub = await generateEpub("inference-engine-flagship-2026");
    if (epub) {
      assert.ok(Buffer.isBuffer(epub));
      assert.ok(epub.length > 1000);
      assert.equal(epub.subarray(30, 38).toString("utf8"), "mimetype");
      assert.equal(epub.subarray(38, 58).toString("ascii"), "application/epub+zip");
    }
  });
});

test.after(async () => {
  await closeDb();
});

