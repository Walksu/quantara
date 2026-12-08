import { sql } from "../../db.ts";
import type { AgentTool } from "../kernel/types.ts";

/**
 * 库内历史报道比对工具 (量子基态原生护城河能力)
 * 查询过去 90 天本站数据库已收录的相关报道，防止将旧闻、重复传言误判为突发首发。
 */
export const dbLookupTool: AgentTool = {
  name: "db_lookup",
  description: "检索量子基态本地数据库过去收录的历史动态与报道。用于查重、交叉核验历史时间线或了解前情提要。",
  definition: {
    type: "function",
    function: {
      name: "db_lookup",
      description: "在量子基态本地库中检索历史报道与已知动态",
      parameters: {
        type: "object",
        properties: {
          keyword: {
            type: "string",
            description: "需要比对的公司名、项目名或核心关键词",
          },
          days: {
            type: "number",
            description: "回溯查询的天数，默认 90 天",
          },
        },
        required: ["keyword"],
      },
    },
  },
  execute: async (args, context) => {
    const keyword = String(args.keyword || "").trim();
    const days = typeof args.days === "number" ? Math.min(365, Math.max(7, args.days)) : 90;

    if (!keyword) {
      return { error: "Keyword cannot be empty" };
    }

    try {
      const rows = await sql<{
        id: string;
        title: string;
        source_id: string;
        published_at: Date | null;
        url: string | null;
      }[]>`
        SELECT id, title, source_id, published_at, url
        FROM articles
        WHERE (title ILIKE ${'%' + keyword + '%'} OR body_text ILIKE ${'%' + keyword + '%'})
          AND published_at >= now() - (${days} || ' days')::interval
        ORDER BY published_at DESC NULLS LAST
        LIMIT 6
      `;

      return {
        matchedCount: rows.length,
        timeframeDays: days,
        historicalArticles: rows.map((r) => ({
          title: r.title,
          source: r.source_id,
          date: r.published_at?.toISOString()?.slice(0, 10),
          url: r.url,
        })),
        analysisNote:
          rows.length > 0
            ? `本站在过去 ${days} 天内已收录过 ${rows.length} 篇相关报道，请注意甄别是否为既有事实的反复炒作。`
            : `本站过去 ${days} 天未收录过该主题的直接报道，可能属于新兴突发事件。`,
      };
    } catch (err: any) {
      return { error: `Database lookup failed: ${err.message}` };
    }
  },
};
