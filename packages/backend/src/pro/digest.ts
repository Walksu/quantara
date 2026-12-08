import { z } from "zod";
import { sql } from "../db.ts";
import { chatJson } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import { promptText, promptVersion } from "../editorial/prompts.ts";
import { getNextIssueNo } from "./store.ts";
import { buildFeishuCard } from "./feishu-card.ts";
import type { ProIssueCreateInput } from "@aihot/contracts/pro";

const DigestSchema = z.object({
  title: z.string().catch("本周技术演进与深度对话精选"),
  summary: z.string().catch("本期内参为您提炼过去一周最关键的模型突破、前沿访谈与深度研报。"),
  content_markdown: z.string().catch(""),
  feishu_summary: z.string().optional(),
  bullet_points: z.array(z.string()).catch([]),
});

export const PRO_DIGEST_PROMPT_VERSION = promptVersion("pro-digest");

export async function generateProNewsletterDraft(issueNo?: number): Promise<ProIssueCreateInput> {
  const targetIssueNo = issueNo ?? (await getNextIssueNo());

  // 1. Gather recent publications (past 7-14 days)
  const recentNewsRows = await sql<
    Array<{
      title: string;
      summary: string | null;
      reason: string | null;
      source_name: string;
    }>
  >`
    SELECT p.title, p.summary, p.reason, s.name as source_name
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    WHERE p.selected AND p.visibility = 'public'
    ORDER BY p.timeline_at DESC
    LIMIT 8
  `;

  // 2. Gather recent interviews
  const recentInterviewRows = await sql<
    Array<{
      title: string;
      interviewee: string | null;
      interviewee_title: string | null;
      topic: string | null;
      channel_name: string;
    }>
  >`
    SELECT title, interviewee, interviewee_title, topic, channel_name
    FROM interviews
    WHERE status = 'approved'
    ORDER BY published_at DESC
    LIMIT 5
  `;

  // 3. Gather recent library articles
  const recentLibraryRows = await sql<
    Array<{
      title: string;
      summary: string;
      author: string | null;
    }>
  >`
    SELECT title, summary, author
    FROM library_articles
    WHERE status = 'published'
    ORDER BY published_at DESC
    LIMIT 3
  `;

  // 4. Gather recent featured products (curator deep dives or video insights)
  const recentProductRows = await sql<
    Array<{
      id: string;
      slug: string;
      title: string;
      summary: string;
      curator_comment: string | null;
      author: string;
      media_type: string;
      reading_minutes: number;
    }>
  >`
    SELECT id, slug, title, summary, curator_comment, author, media_type, reading_minutes
    FROM product_insights
    WHERE status = 'published'
    ORDER BY is_featured DESC, featured_order DESC, published_at DESC NULLS LAST
    LIMIT 2
  `;

  const featuredProduct = recentProductRows[0]
    ? {
        id: recentProductRows[0].id,
        slug: recentProductRows[0].slug,
        title: recentProductRows[0].title,
        author: recentProductRows[0].author,
        mediaType: recentProductRows[0].media_type,
        readingMinutes: recentProductRows[0].reading_minutes,
        curatorComment: recentProductRows[0].curator_comment,
        summary: recentProductRows[0].summary,
      }
    : null;

  // Format strings for prompt
  const newsText =
    recentNewsRows.length > 0
      ? recentNewsRows
          .map(
            (r, i) =>
              `${i + 1}. [${r.source_name}] ${r.title}\n   摘要：${r.summary || "无"}\n   理由：${r.reason || "无"}`
          )
          .join("\n")
      : "本周暂无高分动态";

  const interviewText =
    recentInterviewRows.length > 0
      ? recentInterviewRows
          .map(
            (r, i) =>
              `${i + 1}. [${r.channel_name}] ${r.title}\n   嘉宾：${r.interviewee || "未知"} (${r.interviewee_title || "专家"})\n   话题：${r.topic || "前沿对话"}`
          )
          .join("\n")
      : "本周暂无收录访谈";

  const libraryText =
    recentLibraryRows.length > 0
      ? recentLibraryRows
          .map(
            (r, i) =>
              `${i + 1}. ${r.title} (${r.author || "编辑部"})\n   核心：${r.summary}`
          )
          .join("\n")
      : "本周暂无精选长文";

  let title = `第 ${targetIssueNo} 期 · 本周技术演进与深度对话精选`;
  let summary = "本期内参为您提炼过去一周最关键的模型突破、前沿访谈与深度研报。";
  let contentMarkdown = "";
  let bullets: string[] = [];

  try {
    const model = await modelFor("proNewsletter");
    const user = promptText("pro-digest", {
      issueNo: String(targetIssueNo),
      recentNews: newsText,
      recentInterviews: interviewText,
      recentArticles: libraryText,
    });

    const res = await chatJson({
      model,
      purpose: "pro_newsletter_digest",
      subject: `pro:issue-${targetIssueNo}`,
      promptVersion: PRO_DIGEST_PROMPT_VERSION,
      system:
        "You are an expert AI industry executive newsletter editor. Output strictly formatted JSON.",
      user,
      schema: DigestSchema,
      temperature: 0.3,
      maxTokens: 2048,
      attemptTag: `pro-${Date.now()}`,
    });

    if (res.data.title) title = res.data.title.trim();
    if (res.data.summary) summary = res.data.summary.trim();
    if (res.data.content_markdown) contentMarkdown = res.data.content_markdown.trim();
    if (res.data.bullet_points && res.data.bullet_points.length > 0) {
      bullets = res.data.bullet_points.map((b) => b.trim());
    }
  } catch (err: any) {
    console.warn(`[pro-digest] AI compilation fallback triggered: ${err.message}`);
    // Graceful template fallback when LLM is unavailable or times out
    title = `第 ${targetIssueNo} 期 · 本周技术变量与深度对话周报`;
    summary = `本期内参汇总了过去一周 ${recentNewsRows.length} 条高分精选动态、${recentInterviewRows.length} 篇专家访谈及深度研报精粹。`;

    const productSection = featuredProduct
      ? `\n\n---\n\n### ⭐️ 量子基态主理人专栏 · 本期精选\n* **${featuredProduct.title}**（${featuredProduct.author} · ${featuredProduct.mediaType === "video" ? "精选视频" : `${featuredProduct.readingMinutes || 10} 分钟深度阅读`}）\n  ${featuredProduct.curatorComment ? `> 💡 **主理人导读**：${featuredProduct.curatorComment}\n` : ""}${featuredProduct.summary}`
      : "";

    contentMarkdown = `## 本期导读\n\n${summary}\n\n---\n\n### 📌 关键动态与模型演进\n\n${
      recentNewsRows.map((r) => `* **${r.title}**（来源：${r.source_name}）\n  ${r.summary || ""}`).join("\n\n") || "暂无"
    }\n\n---\n\n### 🎙️ 深度访谈与高光观点\n\n${
      recentInterviewRows.map((r) => `* **${r.title}**\n  嘉宾：**${r.interviewee || "行业专家"}**（${r.interviewee_title || "嘉宾"}）\n  话题：${r.topic || "深度探讨"}`).join("\n\n") || "暂无"
    }\n\n---\n\n### 📖 深度长文研读\n\n${
      recentLibraryRows.map((r) => `* **${r.title}**\n  ${r.summary}`).join("\n\n") || "暂无"
    }${productSection}\n\n---\n\n*量子基态编辑部 · 保持敏锐，过滤噪音*`;

    bullets = [
      ...recentNewsRows.slice(0, 2).map((r) => r.title),
      ...recentInterviewRows.slice(0, 1).map((r) => `专访 ${r.interviewee || "专家"}：${r.title}`),
      ...(featuredProduct ? [`专栏精选：${featuredProduct.title}`] : []),
    ];
  }

  const issueId = `issue-${targetIssueNo}`;
  const feishuCard = buildFeishuCard({
    issueNo: targetIssueNo,
    title,
    summary,
    bullets,
    issueId,
    featuredProduct,
  });

  return {
    id: issueId,
    issueNo: targetIssueNo,
    title,
    summary,
    contentMarkdown,
    feishuCard,
    status: "draft",
    metadata: {
      bullets,
      generatedAt: new Date().toISOString(),
    },
  };
}
