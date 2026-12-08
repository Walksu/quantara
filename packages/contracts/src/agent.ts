/**
 * 认知智能体架构契约定义 (MCTS 树搜索、双脑异构协同与学术硬核工具)
 */

export type MCTSHypothesisType =
  | "breakthrough"             // 突破论：算子创新/时序重叠/新范式
  | "engineering_compromise"   // 工程妥协论：小批次/短上下文/牺牲泛化换取特定提升
  | "benchmark_overfit"        // 基准过拟合/作弊论：测试集泄漏/未优化Baseline/后处理Trick
  | "theoretical_limit";       // 理论极限论：受限于通信墙/显存带宽/Amdahl定律

export type MCTSNodeStatus = "active" | "expanded" | "pruned" | "confirmed";

export interface MCTSNodeState {
  id: string;
  parentId: string | null;
  hypothesisType: MCTSHypothesisType | "root";
  statementZh: string;
  actionPlan?: string;
  evidenceCollected: string[];
  prmScore: number;           // 过程奖励评分 (0.0 ~ 1.0)
  visits: number;             // UCT 访问计数
  totalValue: number;         // 累积奖励值
  status: MCTSNodeStatus;
  pruneReason?: string;
  depth: number;
}

export interface MCTSSearchResult {
  rootTopic: string;
  totalNodesExplored: number;
  prunedNodesCount: number;
  bestHypothesis: MCTSNodeState;
  allHypotheses: MCTSNodeState[];
  synthesisReportZh: string;
}

export interface ArxivAuditReport {
  arxivId?: string;
  paperTitle?: string;
  hiddenAssumptions: Array<{
    assumption: string;
    severity: "critical" | "moderate" | "minor";
    locationHint?: string;
  }>;
  asymptoticFormulas: Array<{
    rawLatex: string;
    bigONotation: string;
    hiddenOverhead: string;
  }>;
  restrictedConditions: string[];
  epistemicRiskScore: number; // 0 ~ 100
  auditSummaryZh: string;
}

export interface DualBrainMetrics {
  rawTokensReceived: number;
  purifiedTokensForSystem2: number;
  tokenSavingsPercent: number;
  system1LatencyMs: number;
  system2LatencyMs: number;
  totalLatencyMs: number;
}

export interface DualBrainPurifiedFact {
  category: "code_snippet" | "metric_data" | "hardware_constraint" | "controversial_claim";
  sourceName: string;
  content: string;
  confidence: number;
}
