import { sql } from "../../../db.ts";
import { scoutGitHubTrending } from "./github.ts";
import { scoutHackerNewsHot } from "./hackernews.ts";
import { scoutHuggingFacePapers } from "./huggingface.ts";
import type { CandidateSignal } from "./types.ts";

export * from "./types.ts";
export * from "./github.ts";
export * from "./hackernews.ts";
export * from "./huggingface.ts";

/**
 * 汇总各天线信号并执行本地数据库排重
 */
export async function collectFreshCandidateSignals(): Promise<CandidateSignal[]> {
  const [gh, hn, hf] = await Promise.all([
    scoutGitHubTrending(),
    scoutHackerNewsHot(),
    scoutHuggingFacePapers(),
  ]);

  const allSignals = [...gh, ...hn, ...hf];
  if (allSignals.length === 0) return [];

  // 1. 本地内存根据 URL 去重
  const seenUrls = new Set<string>();
  const uniqueSignals: CandidateSignal[] = [];

  for (const sig of allSignals) {
    if (!sig.url || seenUrls.has(sig.url)) continue;
    seenUrls.add(sig.url);
    uniqueSignals.push(sig);
  }

  // 2. 数据库排重：排除已经立项调查过或已入库的文章
  const urlsToCheck = uniqueSignals.map((s) => s.url);
  const existingRows = await sql<{ url: string }[]>`
    SELECT url FROM articles WHERE url = ANY(${urlsToCheck})
    UNION
    SELECT signal_source_url AS url FROM radar_investigations WHERE signal_source_url = ANY(${urlsToCheck})
  `;

  const existingSet = new Set(existingRows.map((r) => r.url));
  return uniqueSignals.filter((s) => !existingSet.has(s.url));
}
