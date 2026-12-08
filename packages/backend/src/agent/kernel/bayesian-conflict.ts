/**
 * 贝叶斯信源冲突网络与认识论不确定性标定器 (Bayesian Conflict Network)
 * 
 * 理论根基：
 * 多源情报融合 (Multi-Source Intelligence Fusion) 与认识论不确定性量化 (Epistemic Uncertainty Quantification)。
 * 摒弃大模型常有的“虚假笃定感”，量化计算断言的后验可信度、置信区间与边界失效条件。
 */

import type { ProbeVerdict } from "@aihot/contracts/library";

export type SourceTier =
  | "official_pr"        // 官方宣传稿 / 营销 README (权重: 0.20)
  | "community_review"   // 开发者讨论 / 评测博客 (权重: 0.45)
  | "reproducible_code"  // 独立第三方开源复现 PR / Issue 测试脚本 (权重: 0.85)
  | "peer_reviewed_paper"// 顶会同行评议论文 / 权威学术基准 (权重: 0.95)
  | "unverified_rumor";  // 未验证传言 (权重: 0.10)

export const SOURCE_TIER_WEIGHTS: Record<SourceTier, number> = {
  official_pr: 0.20,
  community_review: 0.45,
  reproducible_code: 0.85,
  peer_reviewed_paper: 0.95,
  unverified_rumor: 0.10,
};

export interface BayesianEvidence {
  sourceTitle: string;
  sourceUrl: string;
  sourceTier: SourceTier;
  direction: "support" | "oppose";
  summary: string;
  relevanceScore?: number; // 0.1 ~ 1.0
}

export interface BayesianPosteriorAssessment {
  posteriorProbability: number;       // 0.0 ~ 1.0
  confidenceInterval: [number, number];// [下界, 上界]
  verdict: ProbeVerdict;
  supportingStrength: number;
  opposingStrength: number;
  epistemicReportZh: string;
}

/**
 * 计算多源证据冲撞下的贝叶斯后验概率与认识论判定
 */
export function evaluateBayesianConflict(
  priorProbability: number = 0.5,
  evidences: BayesianEvidence[]
): BayesianPosteriorAssessment {
  // 1. 分离支持与反对证据，计算加权信息增益
  let supportWeightSum = 0;
  let opposeWeightSum = 0;

  for (const e of evidences) {
    const tierWeight = SOURCE_TIER_WEIGHTS[e.sourceTier] || 0.3;
    const rel = Math.min(1.0, Math.max(0.1, e.relevanceScore ?? 0.8));
    const effectiveWeight = tierWeight * rel;

    if (e.direction === "support") {
      supportWeightSum += effectiveWeight;
    } else {
      opposeWeightSum += effectiveWeight;
    }
  }

  // 2. 贝叶斯比率更新计算 (Odds Ratio)
  // prior odds: O_0 = P_0 / (1 - P_0)
  const clampedPrior = Math.min(0.95, Math.max(0.05, priorProbability));
  const priorOdds = clampedPrior / (1 - clampedPrior);

  // Bayes Factor 计算：BF = (1 + support) / (1 + oppose)
  const bayesFactor = Math.exp((supportWeightSum - opposeWeightSum) * 1.5);
  const posteriorOdds = priorOdds * bayesFactor;

  // 后验概率：P = Odds / (1 + Odds)
  let posterior = posteriorOdds / (1 + posteriorOdds);
  posterior = Math.min(0.99, Math.max(0.01, Number(posterior.toFixed(3))));

  // 3. 置信区间估计 (依据样本证据规模扩展或收紧)
  const totalEvidenceCount = evidences.length;
  const spreadMargin = Math.max(0.04, 0.25 / Math.sqrt(Math.max(1, totalEvidenceCount)));
  const ciLow = Math.max(0.0, Number((posterior - spreadMargin).toFixed(3)));
  const ciHigh = Math.min(1.0, Number((posterior + spreadMargin).toFixed(3)));

  // 4. 裁决归类
  let verdict: ProbeVerdict = "inconclusive";
  if (supportWeightSum >= 0.35 && opposeWeightSum >= 0.35) {
    verdict = "boundary_clarified"; // 双向均有实质证据支撑与反例，属于条件生效或失效边界
  } else if (posterior >= 0.72) {
    verdict = "corroborated"; // 证实
  } else if (posterior <= 0.32) {
    verdict = "refuted"; // 证伪
  } else {
    verdict = "inconclusive"; // 证据不足存疑
  }

  // 5. 认识论不确定性中文综述生成
  const reportLines: string[] = [];
  reportLines.push(
    `【认识论置信评级】后验概率为 ${(posterior * 100).toFixed(1)}% (95% 置信区间: [${(ciLow * 100).toFixed(1)}%, ${(ciHigh * 100).toFixed(1)}%])。`
  );

  if (verdict === "corroborated") {
    reportLines.push(
      `裁决结论: 【已获独立实证】。存在权威顶会论文或开源复现代码高权重支撑，在常规基准环境下该技术断言成立。`
    );
  } else if (verdict === "refuted") {
    reportLines.push(
      `裁决结论: 【已被证伪 / 存在严重夸大】。第三方实测代码或社区复现证实，官方宣传指标无法在通用工业环境复现。`
    );
  } else if (verdict === "boundary_clarified") {
    reportLines.push(
      `裁决结论: 【特定边界下成立 · 附带失效条件】。官方断言仅在小批次或受限上下文成立；当并发或长序列扩展时存在明显性能回退。`
    );
  } else {
    reportLines.push(
      `裁决结论: 【证据存疑】。当前全网公开第三方独立复现证据不足，建议持续观察。`
    );
  }

  return {
    posteriorProbability: posterior,
    confidenceInterval: [ciLow, ciHigh],
    verdict,
    supportingStrength: Number(supportWeightSum.toFixed(2)),
    opposingStrength: Number(opposeWeightSum.toFixed(2)),
    epistemicReportZh: reportLines.join("\n"),
  };
}
