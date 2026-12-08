import { guardedFetch } from "../../../lib/http-fetch.ts";
import type { CandidateSignal } from "./types.ts";

interface HfPaperItem {
  id?: string;
  title?: string;
  summary?: string;
  upvotes?: number;
  authors?: Array<{ name: string }>;
  paper?: {
    id: string;
    title: string;
    summary?: string;
    upvotes?: number;
    authors?: Array<{ name: string }>;
  };
}

/**
 * 抓取 Hugging Face Daily Papers 热门论文
 */
export async function scoutHuggingFacePapers(): Promise<CandidateSignal[]> {
  const results: CandidateSignal[] = [];

  try {
    const res = await guardedFetch("https://huggingface.co/api/daily_papers", {
      timeoutMs: 8000,
    });
    if (res.status < 200 || res.status >= 300) return results;

    const items = JSON.parse(res.text()) as HfPaperItem[];
    if (!Array.isArray(items)) return results;

    for (const item of items.slice(0, 8)) {
      const p = item.paper || item;
      const paperId = p.id;
      const title = p.title;
      if (!paperId || !title) continue;

      const upvotes = p.upvotes ?? 0;
      const summary = (p.summary || "热门前沿 AI 论文").slice(0, 300);

      results.push({
        type: "hf_papers",
        title: title.trim(),
        url: `https://huggingface.co/papers/${paperId}`,
        metrics: `🔥 ${upvotes} upvotes on HuggingFace`,
        description: summary,
        authorOrOrg: p.authors?.[0]?.name,
      });
    }
  } catch (err) {
    console.warn("[radar-sensor] Hugging Face papers fetch failed gracefully:", err);
  }

  return results.slice(0, 6);
}
