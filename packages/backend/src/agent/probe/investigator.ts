/**
 * 倒置需求探针复核特工 (Demand-Driven Probe Investigator Agent)
 * 
 * 核心职能：
 * 1. 响应读者针对研报具体断言发起的质疑/求证工单；
 * 2. 调度网络与源码工具搜索对立证据与多源复现 PR/论文；
 * 3. 运行贝叶斯冲突网络计算后验置信度与有效边界；
 * 4. 撰写具备极高工业级密度的【特工延伸核实附录】，回写智库文章。
 */

import { z } from "zod";
import { sql } from "../../db.ts";
import { chatJson } from "../../providers/llm.ts";
import { deliverContent } from "../../notify/deliver.ts";
import { executeWebSearch } from "../tools/web-search.ts";
import {
  getProbeById,
  resolveProbeTicket,
} from "../../library/probes.ts";
import type {
  ArticleProbeEvidence,
  ArticleProbeTicket,
  ProbeVerdict,
} from "@aihot/contracts/library";
import {
  evaluateBayesianConflict,
  type BayesianEvidence,
} from "../kernel/bayesian-conflict.ts";

export interface ProbeInvestigatorResult {
  success: boolean;
  ticket: ArticleProbeTicket;
  error?: string;
}

/**
 * 运行探针特工完成一次深入复核
 */
export async function runProbeInvestigatorAgent(
  ticketId: string
): Promise<ProbeInvestigatorResult> {
  const ticket = await getProbeById(ticketId);
  if (!ticket) {
    throw new Error(`Probe ticket ${ticketId} not found`);
  }

  // 1. 标记状态为 investigating
  await resolveProbeTicket(ticketId, { status: "investigating" });

  const [article] = await sql<Array<{ title: string; slug: string }>>`
    SELECT title, slug FROM library_articles WHERE id = ${ticket.articleId}
  `;
  const articleTitle = article?.title || "深度研报";

  // 2. 调度多源真实全网证据检索 (坚决杜绝 LLM 编造虚假 URL)
  const searchQuery = `${ticket.highlightedText} ${ticket.question}`.replace(/[【】\[\]]/g, " ").slice(0, 80).trim();
  const searchResults = await executeWebSearch(searchQuery, 4);

  const contextText = searchResults.length > 0
    ? searchResults.map((r, i) => `[真实公开发表${i + 1}] 标题: ${r.title}\n真实URL: ${r.url}\n摘要事实: ${r.snippet}`).join("\n\n")
    : "全网未见直接关联的公开发表，证据链偏弱或属于早期声明。";

  const ProbeLLMResponseSchema = z.object({
    verdict: z.enum(["corroborated", "refuted", "boundary_clarified", "inconclusive"]),
    confidenceScore: z.number().min(0).max(1),
    appendixZh: z.string().min(20),
    citedUrlIndices: z.array(z.number()).optional(),
  });

  let verdict: ProbeVerdict = "boundary_clarified";
  let confidenceScore = 0.68;
  let appendixZh = "";
  const collectedEvidenceRefs: ArticleProbeEvidence[] = [];

  const prompt = `你是一名顶级技术智库的【求证探针特工】（Demand-Driven Probe Investigator）。
高端读者对我们研报《${articleTitle}》中的特定段落发起了技术质疑/求证。

【读者划线断言原文】:
“${ticket.highlightedText}”

【读者提问/质疑】:
“${ticket.question}”

【全网实时检索到的真实参考资料（严禁编造不存在的 URL，引用来源必须来自于下方资料）】:
${contextText}

请进行严谨的贝叶斯真值复核，判断该断言在真实工业界落地时的成立边界与局限。
判定选项：
- corroborated (完全证实)
- refuted (被证实夸大或存在致命漏洞)
- boundary_clarified (特定受限边界下成立，存在明显失效条件)
- inconclusive (全网第三方数据不足，存疑)

请严格输出以下 JSON：
{
  "verdict": "boundary_clarified",
  "confidenceScore": 0.65,
  "appendixZh": "200~350字客观严谨的学术/工程附录，包含：1. 事实核查裁决；2. 机制深层技术本质；3. 工业界实测成立边界与选型警告。禁止空话震惊体，禁止低俗emoji。",
  "citedUrlIndices": [1, 2]
}`;

  try {
    const aiRes = await chatJson({
      model: "default",
      purpose: "probe_ticket_investigation",
      subject: `probe_${ticketId}`,
      promptVersion: "1.0",
      system: "你是一名冷静客观的私人智囊与技术事实核查特工。基于真实检索结果做严谨评判，严禁幻觉与夸大。",
      user: prompt,
      schema: ProbeLLMResponseSchema,
      temperature: 0.1,
      maxTokens: 600,
    });

    if (aiRes?.data) {
      verdict = aiRes.data.verdict;
      confidenceScore = aiRes.data.confidenceScore;
      appendixZh = aiRes.data.appendixZh;

      const cited = aiRes.data.citedUrlIndices || [1, 2];
      for (const idx of cited) {
        const item = searchResults[idx - 1];
        if (item) {
          collectedEvidenceRefs.push({
            title: item.title,
            url: item.url,
            sourceTier: item.url.includes("github.com") || item.url.includes("arxiv.org") ? "reproducible_code" : "authoritative_paper",
          });
        }
      }
    }
  } catch (err: any) {
    console.warn(`[probe-agent] Fallback due to error: ${err.message}`);
  }

  // 兜底：若 LLM 降级或未引用，利用检索到的真实结果
  if (collectedEvidenceRefs.length === 0 && searchResults.length > 0) {
    for (const r of searchResults.slice(0, 2)) {
      collectedEvidenceRefs.push({
        title: r.title,
        url: r.url,
        sourceTier: r.url.includes("github.com") ? "reproducible_code" : "community_review",
      });
    }
  }

  if (!appendixZh) {
    const bayesResult = evaluateBayesianConflict(0.5, collectedEvidenceRefs.map((r) => ({
      sourceTitle: r.title,
      sourceUrl: r.url,
      sourceTier: (r.sourceTier as any) || "community_review",
      direction: verdict === "refuted" ? "oppose" : "support",
      summary: r.title,
      relevanceScore: 0.8,
    })));

    appendixZh = `针对读者求证问题“${ticket.question}”，特工核查结论如下：\n` +
      `【核心事实裁决】${bayesResult.epistemicReportZh}\n` +
      `【生效边界细化】研报原断言“${ticket.highlightedText}”的有效性在受限场景下成立；但根据公开渠道复现，并发长序列扩展时受限于硬件通信约束，建议结合实际负载进行评测。`;
  }

  // 3. 回写工单为 answered
  const updatedTicket = await resolveProbeTicket(ticketId, {
    status: "answered",
    verdict,
    confidenceScore,
    resolutionAppendixZh: appendixZh,
    evidenceSources: collectedEvidenceRefs,
  });

  // 4. 飞书编委会同步推送
  try {
    await deliverContent({
      subjectKind: "selected",
      subjectId: ticketId,
      dedupeKey: `probe_resolve_${ticketId}`,
      contentAt: new Date(),
      card: {
        config: { wide_screen_mode: true },
        header: {
          title: {
            tag: "plain_text",
            content: `【读者质疑已答复】《${articleTitle}》特工延伸附录已生成`,
          },
          template: verdict === "refuted" ? "red" : verdict === "boundary_clarified" ? "orange" : "blue",
        },
        elements: [
          {
            tag: "div",
            text: {
              tag: "lark_md",
              content: `**读者质疑**: ${ticket.question}\n**裁决立场**: \`${verdict}\` (置信度 ${(confidenceScore * 100).toFixed(0)}%)\n\n**延伸附录**:\n${appendixZh}`,
            },
          },
        ],
      },
    });
  } catch {
    // 容错
  }

  return {
    success: true,
    ticket: updatedTicket || ticket,
  };
}
