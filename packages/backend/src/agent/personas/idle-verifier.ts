/**
 * 闲时存疑复核特工 (Idle Epistemic Re-verification Agent)
 * 
 * 核心职能与安全契约：
 * 1. 【目标场景】：针对此前因信息孤证、官方尚未表态或缺乏第二方佐证而在初审时被判定为 "UNVERIFIED"（存疑待定）的短讯或断言；
 * 2. 【执行时机】：在系统业务低峰与闲时阶段运行（通过 Worker 定时调度，避开早间/晚间流量峰值）；
 * 3. 【工具授权】：允许该 Agent 调用站内爬虫与提取工具 (webFetchTool, webSearchTool, dbLookupTool) 
 *    深入追踪首发媒体、官方博客、GitHub PR、当事人社交账号等，对存疑事项进行二次/多轮主动求证；
 * 4. 【绝对安全红线 (Zero-Mutation Guardrail)】：
 *    - 严禁该 Agent 具备任何修改源代码、文件系统或基础设施配置的能力；
 *    - 工具箱采用纯只读 (Read-Only) 白名单，绝不注入任何写文件、执行 Shell 脚本或变更数据库结构的工具；
 *    - Agent 的输出仅被受控地回写为业务状态数据与审计痕迹 (UPDATE articles.fact_check_status / INSERT agent_traces)。
 */

import { sql } from "../../db.ts";
import { runFactCheckAgent, type FactCheckVerdict } from "./fact-checker.ts";
import type { AgentTool } from "../kernel/types.ts";

/**
 * 允许 Agent 调用的只读工具白名单
 */
export const READ_ONLY_AGENT_TOOL_WHITELIST = new Set([
  "web_search",
  "web_fetch",
  "db_lookup",
  "ast_inspector",
  "arxiv_formula",
]);

/**
 * 刚性安全守卫：断言特工工具箱 100% 只读，严禁任何代码修改、文件写入与 Shell 注入工具
 */
export function assertAgentReadOnlySafety(tools: AgentTool[]): void {
  for (const t of tools) {
    if (!READ_ONLY_AGENT_TOOL_WHITELIST.has(t.name)) {
      throw new Error(
        `[SECURITY_VIOLATION] 禁止 Agent 挂载非只读或危险工具: "${t.name}"。该特工被严令禁止修改任何代码与核心资产。`
      );
    }
  }
}

export interface IdleReverifyResult {
  articleId: string;
  title: string;
  previousStatus: string;
  newStatus: FactCheckVerdict["status"];
  summary: string;
  evidenceCount: number;
  changed: boolean;
}

export interface IdleSweepReport {
  examined: number;
  updated: number;
  stillUnverified: number;
  results: IdleReverifyResult[];
}

/**
 * 对单篇此前处于 "UNVERIFIED" 存疑待定状态的文章执行闲时联网二次求证
 */
export async function reverifyUnverifiedArticle(articleId: string): Promise<IdleReverifyResult | null> {
  const [article] = await sql<{
    id: string;
    title: string;
    body_text: string | null;
    source_id: string;
    fact_check_status: string | null;
  }[]>`
    SELECT id, title, body_text, source_id, fact_check_status
    FROM articles
    WHERE id = ${articleId}
  `;

  if (!article) return null;

  const previousStatus = article.fact_check_status || "UNVERIFIED";

  // 运行事实核查特工（内置 web_search, web_fetch, db_lookup 只读爬虫工具）
  const result = await runFactCheckAgent({
    articleId: article.id,
    title: article.title,
    bodySnippet: article.body_text?.slice(0, 400) || undefined,
    sourceName: article.source_id,
  });

  const { verdict } = result;
  const changed = verdict.status !== previousStatus;

  // 仅更新状态字段与证据链，绝不修改核心代码
  await sql`
    UPDATE articles
    SET fact_check_status = ${verdict.status},
        fact_check_summary = ${verdict.summary},
        evidence_sources = ${sql.json(verdict.evidenceSources as never)}
    WHERE id = ${articleId}
  `;

  return {
    articleId: article.id,
    title: article.title,
    previousStatus,
    newStatus: verdict.status,
    summary: verdict.summary,
    evidenceCount: verdict.evidenceSources.length,
    changed,
  };
}

/**
 * 闲时定时巡检：扫描近期存疑待定的文章，调用爬虫进行深度二次确认
 */
export async function sweepIdleUnverifiedArticles(opts?: {
  limit?: number;
  maxAgeDays?: number;
}): Promise<IdleSweepReport> {
  const limit = Math.min(opts?.limit ?? 5, 20); // 闲时单批次最多核查 20 篇，防 Token 滥用
  const maxAgeDays = opts?.maxAgeDays ?? 3;

  // 检索过去 N 天内处于存疑状态、且近 4 小时内未被复核的文章
  const unverifiedRows = await sql<{
    id: string;
    title: string;
  }[]>`
    SELECT a.id, a.title
    FROM articles a
    WHERE a.fact_check_status = 'UNVERIFIED'
      AND a.discovered_at > now() - (${maxAgeDays} || ' days')::interval
      AND NOT EXISTS (
        SELECT 1 FROM agent_tasks t
        WHERE t.article_id = a.id
          AND t.created_at > now() - interval '4 hours'
      )
    ORDER BY a.discovered_at DESC
    LIMIT ${limit}
  `;

  const results: IdleReverifyResult[] = [];
  let updatedCount = 0;
  let stillUnverifiedCount = 0;

  for (const row of unverifiedRows) {
    try {
      console.log(`[idle-verifier] 闲时特工正在通过爬虫对存疑文章展开二次调查: "${row.title}" (${row.id})`);
      const res = await reverifyUnverifiedArticle(row.id);
      if (res) {
        results.push(res);
        if (res.changed && res.newStatus !== "UNVERIFIED") {
          updatedCount++;
          console.log(`[idle-verifier] 存疑消除! 状态更新: ${res.previousStatus} ➔ ${res.newStatus}`);
        } else {
          stillUnverifiedCount++;
        }
      }
    } catch (err: any) {
      console.error(`[idle-verifier] 复核文章 ${row.id} 失败:`, err?.message || err);
    }
  }

  return {
    examined: unverifiedRows.length,
    updated: updatedCount,
    stillUnverified: stillUnverifiedCount,
    results,
  };
}
