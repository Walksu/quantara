import { credential } from "../../config.ts";
import { guardedFetch } from "../../lib/http-fetch.ts";
import type { AgentTool } from "../kernel/types.ts";

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

/**
 * 执行全网检索函数，统一走代理并返回结构化搜索结果
 */
export async function executeWebSearch(query: string, count = 5): Promise<SearchResultItem[]> {
  const q = String(query || "").trim();
  if (!q) return [];
  const limit = Math.min(10, Math.max(1, count));
  const tavilyKey = credential("integrations", "TAVILY_API_KEY") || process.env.TAVILY_API_KEY;

  // 1. 若配置 Tavily，优先走专业搜索
  if (tavilyKey) {
    try {
      const res = await guardedFetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: tavilyKey,
          query: q,
          max_results: limit,
          search_depth: "basic",
        }),
        timeoutMs: 12000,
      });

      if (res.status === 200) {
        const data = JSON.parse(res.text()) as any;
        const results: SearchResultItem[] = (data.results || []).map((r: any) => ({
          title: String(r.title || "").trim(),
          url: String(r.url || "").trim(),
          snippet: String(r.content || "").slice(0, 400).trim(),
        }));
        if (results.length > 0) return results.slice(0, limit);
      }
    } catch {
      // Fallback to DuckDuckGo
    }
  }

  // 2. DuckDuckGo HTML 搜索保底 (零配置)
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
    const res = await guardedFetch(ddgUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      timeoutMs: 10000,
    });

    if (res.status === 200) {
      const html = res.text();
      const results: SearchResultItem[] = [];
      const resultBlocks = html.split(/<div class="result__body/g).slice(1);
      for (const block of resultBlocks) {
        if (results.length >= limit) break;

        const titleMatch = block.match(/<a class="result__snippet[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ||
                           block.match(/<a class="result__url"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
        const snippetMatch = block.match(/<a class="result__snippet[^>]*>([\s\S]*?)<\/a>/i);

        let url = "";
        let title = "";
        let snippet = "";

        if (titleMatch) {
          const rawHref = titleMatch[1]!;
          const uddgMatch = rawHref.match(/uddg=([^&]+)/);
          url = uddgMatch ? decodeURIComponent(uddgMatch[1]!) : rawHref;
        }

        if (snippetMatch) {
          snippet = snippetMatch[1]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        }

        const rawTitleMatch = block.match(/<a[^>]*class="result__title"[^>]*>([\s\S]*?)<\/a>/i);
        if (rawTitleMatch) {
          title = rawTitleMatch[1]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        } else {
          title = url;
        }

        if (url && (title || snippet)) {
          results.push({
            title: title || "Web Article",
            url,
            snippet: snippet.slice(0, 350),
          });
        }
      }

      if (results.length > 0) return results;
    }
  } catch {
    // Return empty on failure
  }

  return [];
}

/**
 * 全网搜索工具 (移植自 nanobot WebSearchTool 实战逻辑)
 */
export const webSearchTool: AgentTool = {
  name: "web_search",
  description: "在全网搜索最新行业资讯、声明、外媒报道、融资或技术突破。返回最相关的网页标题、链接和正文摘要。",
  definition: {
    type: "function",
    function: {
      name: "web_search",
      description: "在全网检索公开信息与事实证据",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "搜索关键词，推荐使用精准实体名、人名或英文专有名词",
          },
          count: {
            type: "number",
            description: "返回的最大结果数，建议 3~5 条",
          },
        },
        required: ["query"],
      },
    },
  },
  execute: async (args, context) => {
    const query = String(args.query || "").trim();
    const count = typeof args.count === "number" ? Math.min(10, Math.max(1, args.count)) : 5;

    if (!query) {
      return { error: "Search query cannot be empty." };
    }

    const results = await executeWebSearch(query, count);
    if (results.length > 0) {
      return { query, count: results.length, results };
    }

    return {
      query,
      results: [],
      message: "未在公开互联网检索到与该关键词明确吻合的近期结果，建议精简或换用核心英文实体名重新检索。",
    };
  },
};

