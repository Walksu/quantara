import { sql } from "../db.ts";
import { runFactCheckAgent } from "./personas/fact-checker.ts";

/**
 * 判断是否应将一篇文章升级交付给 Native Agent 进行深度事实核查
 * 规则：
 * 1. 明确被预筛阻断的内容不升级 (绝不浪费 Agent 资源)
 * 2. 初始评分处于门槛边缘 (60~75 分) 且正文篇幅较短 (< 500 字)，说明材料单薄但有潜力，最需要 Agent 联网求证
 */
export function shouldEscalateToAgent(
  input: { bodyText?: string | null; tier?: string | null },
  output: { score: number | null; relevance: string; selected: boolean }
): boolean {
  if (output.relevance === "block") return false;
  const score = output.score ?? 0;
  const isBorderline = score >= 60 && score <= 75;
  const isShort = (input.bodyText?.length ?? 0) < 500;

  return isBorderline && isShort;
}

/**
 * 执行单篇文章的 Agent 事实核查并将证据链回写至数据库
 */
export async function executeArticleFactCheck(articleId: string): Promise<boolean> {
  const [article] = await sql<{
    id: string;
    title: string;
    body_text: string | null;
    source_id: string;
  }[]>`
    SELECT id, title, body_text, source_id
    FROM articles
    WHERE id = ${articleId}
  `;

  if (!article) return false;

  const result = await runFactCheckAgent({
    articleId: article.id,
    title: article.title,
    bodySnippet: article.body_text?.slice(0, 300) || undefined,
    sourceName: article.source_id,
  });

  const { verdict } = result;

  await sql`
    UPDATE articles
    SET fact_check_status = ${verdict.status},
        fact_check_summary = ${verdict.summary},
        evidence_sources = ${sql.json(verdict.evidenceSources as never)}
    WHERE id = ${articleId}
  `;

  return true;
}
