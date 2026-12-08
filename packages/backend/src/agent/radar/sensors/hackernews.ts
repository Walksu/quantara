import { guardedFetch } from "../../../lib/http-fetch.ts";
import type { CandidateSignal } from "./types.ts";

const TECH_KEYWORD_REGEX = /\b(ai|llm|agent|model|gpt|claude|deepseek|cuda|gpu|vllm|inference|transformer|benchmark|arxiv|open.?source|quantiz|diffusion|kernel|show hn)\b/i;

interface HnItem {
  id: number;
  title: string;
  url?: string;
  score?: number;
  descendants?: number; // comments count
  by?: string;
  time?: number;
}

/**
 * 抓取 Hacker News 热门讨论帖子
 */
export async function scoutHackerNewsHot(): Promise<CandidateSignal[]> {
  const results: CandidateSignal[] = [];

  try {
    const res = await guardedFetch("https://hacker-news.firebaseio.com/v0/topstories.json", {
      timeoutMs: 8000,
    });
    if (res.status < 200 || res.status >= 300) return results;

    const ids = JSON.parse(res.text()) as number[];
    if (!Array.isArray(ids)) return results;

    const candidateIds = ids.slice(0, 20);

    const items = await Promise.all(
      candidateIds.map(async (id) => {
        try {
          const itemRes = await guardedFetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
            timeoutMs: 5000,
          });
          if (itemRes.status < 200 || itemRes.status >= 300) return null;
          return JSON.parse(itemRes.text()) as HnItem;
        } catch {
          return null;
        }
      })
    );

    for (const item of items) {
      if (!item || !item.title) continue;
      const comments = item.descendants ?? 0;
      const points = item.score ?? 0;

      // Filter: must be tech/AI related or Show HN, with reasonable interest
      const isTech = TECH_KEYWORD_REGEX.test(item.title);
      const isShowHn = item.title.toLowerCase().startsWith("show hn");

      if ((isTech || isShowHn) && (points >= 30 || comments >= 15)) {
        const targetUrl = item.url || `https://news.ycombinator.com/item?id=${item.id}`;
        results.push({
          type: "hn_hot",
          title: item.title,
          url: targetUrl,
          metrics: `▲ ${points} pts · 💬 ${comments} comments`,
          description: `Hacker News 热议话题，由 @${item.by || "anonymous"} 发起讨论。`,
          authorOrOrg: item.by,
        });
      }
    }
  } catch (err) {
    console.warn("[radar-sensor] Hacker News fetch failed gracefully:", err);
  }

  return results.slice(0, 8);
}
