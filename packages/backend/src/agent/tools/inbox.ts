import { sql } from "../../db.ts";
import { sha256 } from "../../lib/ids.ts";
import { fetchRecentGmailEmails, type EmailMessage } from "../../sources/gmail-imap.ts";
import { upsertMaterial } from "../../content/materials.ts";
import { publishArticle } from "../../publication/publish.ts";
import type { AgentTool } from "../kernel/types.ts";

const INBOX_SOURCE_ID = "inbox-intelligence-scout";

/**
 * 确保 inbox-intelligence-scout 信源已在 sources 表中注册
 */
async function ensureInboxSourceExists(): Promise<void> {
  await sql`
    INSERT INTO sources (id, name, kind, tier, participation_mode, enabled, config)
    VALUES (
      ${INBOX_SOURCE_ID},
      'Gmail 独家内参通讯',
      'external',
      'T1',
      'editorial',
      true,
      ${sql.json({ description: "由原生收件箱情报特工自动分析并入库的高价值专栏通讯" })}
    )
    ON CONFLICT (id) DO NOTHING
  `;
}

/**
 * 工具 1：读取收件箱邮件 (只读安全操作)
 */
export const fetchInboxEmailsTool: AgentTool = {
  name: "fetch_inbox_emails",
  description: "从已连接的 Gmail 收件箱中提取最近收到的订阅邮件与 Newsletter（纯只读扫描，不修改邮件已读状态与内容）",
  definition: {
    type: "function",
    function: {
      name: "fetch_inbox_emails",
      description: "读取 Gmail 收件箱中最新的邮件列表，返回发件人、标题、日期、正文片段与外部超链接",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "读取邮件的最大数量，默认 10 封，最多 20 封",
          },
        },
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const limit = typeof args.limit === "number" ? Math.min(args.limit, 20) : 10;
    try {
      const emails: EmailMessage[] = await fetchRecentGmailEmails({ limit });
      return emails.map((e) => ({
        seq: e.seq,
        from: e.from,
        subject: e.subject,
        date: e.date,
        bodySnippet: e.bodySnippet,
        bodyTextPreview: e.bodyText.slice(0, 1500),
        extractedLinks: e.links,
      }));
    } catch (err: any) {
      return {
        error: `连接或读取 Gmail 收件箱失败: ${err.message}`,
      };
    }
  },
};

export interface IntelligenceItemInput {
  title: string;
  sourceName: string;
  url?: string;
  category: "ai-models" | "ai-products" | "embodied" | "industry" | "paper" | "tip" | "opinion" | "finance";
  tags?: string[];
  summaryZh: string;
  bodyText: string;
  publishedAt?: string;
}

/**
 * 工具 2：高价值情报批量自主归档入库 (Single Batch Tool)
 */
export const ingestIntelligenceBatchTool: AgentTool = {
  name: "ingest_intelligence_batch",
  description: "将 Agent 经过语义过滤、分析和结构化提取出的一批高价值科技/AI 情报批量归档入库到 QUANTARA 知识库中",
  definition: {
    type: "function",
    function: {
      name: "ingest_intelligence_batch",
      description: "批量录入一组清洗提炼后的独家前沿情报，自动打上分类和标签，并发布到动态流",
      parameters: {
        type: "object",
        required: ["items"],
        properties: {
          items: {
            type: "array",
            description: "待归档入库的情报条目列表",
            items: {
              type: "object",
              required: ["title", "sourceName", "category", "summaryZh", "bodyText"],
              properties: {
                title: {
                  type: "string",
                  description: "严肃专业的中文标题，突出核心事实（禁止浮夸震惊体）",
                },
                sourceName: {
                  type: "string",
                  description: "专栏或通讯名称，例如 'The Information', 'Towards AI', 'Substack'",
                },
                url: {
                  type: "string",
                  description: "原文链接或引用的外部第一手链接。若无则填专栏主页或特定标识",
                },
                category: {
                  type: "string",
                  enum: ["ai-models", "ai-products", "embodied", "industry", "paper", "tip", "opinion", "finance"],
                  description: "情报的一级分类",
                },
                tags: {
                  type: "array",
                  items: { type: "string" },
                  description: "2~5 个关键实体或技术标签",
                },
                summaryZh: {
                  type: "string",
                  description: "150~300 字的高浓度中文研报摘要，包含核心事实与增量数据",
                },
                bodyText: {
                  type: "string",
                  description: "结构化中文正文，条理清晰地阐述事件全貌、背景与深层行业影响",
                },
                publishedAt: {
                  type: "string",
                  description: "邮件发送或事件发生时间的 ISO 日期字符串",
                },
              },
            },
          },
        },
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const rawItems = Array.isArray(args.items) ? (args.items as IntelligenceItemInput[]) : [];
    if (rawItems.length === 0) {
      return { success: false, message: "没有提供任何待入库条目" };
    }

    try {
      await ensureInboxSourceExists();
      const ingestedTitles: string[] = [];

      for (const item of rawItems) {
        const title = String(item.title || "").trim();
        if (!title) continue;

        const sourceName = String(item.sourceName || "Gmail Newsletter").trim();
        const category = String(item.category || "industry");
        const summaryZh = String(item.summaryZh || "").trim();
        const bodyText = String(item.bodyText || summaryZh).trim();
        const tags = Array.isArray(item.tags) ? (item.tags as string[]) : [];
        const itemUrl = String(item.url || `https://newsletter.quantara.ai/item/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);

        let pubDate: Date | null = null;
        if (item.publishedAt && typeof item.publishedAt === "string") {
          const parsed = new Date(item.publishedAt);
          if (!Number.isNaN(parsed.getTime())) pubDate = parsed;
        }
        if (!pubDate) pubDate = new Date();

        // 1. 录入 articles 表 (使用 title sha256 作为 identityKey，防止同一邮件多条资讯 URL 冲突)
        const res = await upsertMaterial({
          sourceId: INBOX_SOURCE_ID,
          url: itemUrl,
          identityKey: `inbox:${sha256(title)}`,
          title,
          author: sourceName,
          language: "zh",
          publishedAt: pubDate,
          excerpt: summaryZh,
          bodyText,
          bodyStatus: "ok",
          via: "ingest",
        });

        const articleId = res.articleId;

        // 2. 写入深度分析与判定 (评分预设 92 优质情报，确保直接入选)
        await sql`
          INSERT INTO analyses (
            article_id, input_revision, origin, model, prompt_version,
            relevance, category, tags, subjects, title_zh, summary_zh, reason_zh, score, selected, output
          ) VALUES (
            ${articleId}, 1, 'model', 'inbox-intelligence-scout', 'inbox-scout-v1',
            'pass', ${category}, ${tags}, ${[]}, ${title}, ${summaryZh},
            ${`由收件箱情报特工自 ${sourceName} 专属通讯中提炼入库`}, 92, true,
            ${sql.json({ title, sourceName, category, tags, summaryZh })}
          )
          ON CONFLICT DO NOTHING
        `;

        // 3. 发布到动态流
        try {
          await publishArticle(articleId);
        } catch (err: any) {
          console.warn(`[inbox-scout] publishArticle failed for ${articleId}:`, err.message);
        }

        ingestedTitles.push(title);
      }

      console.log(`[inbox-scout] 批量入库成功 ${ingestedTitles.length} 篇`);
      return {
        success: true,
        ingestedCount: ingestedTitles.length,
        titles: ingestedTitles,
      };
    } catch (err: any) {
      console.error("[inbox-scout] 批量入库异常:", err);
      return {
        success: false,
        error: `批量入库失败: ${err.message}`,
      };
    }
  },
};
