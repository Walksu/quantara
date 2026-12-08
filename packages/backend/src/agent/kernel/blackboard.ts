/**
 * 强类型认知状态黑板 (Cognitive Blackboard)
 * 
 * 摒弃无边界的扁平字符串上下文追加，
 * 以结构化拓扑图存储当前研报的“事实主张、冲突网络、知识盲区、量化寄存器”。
 * 具备不可变状态演进与增量打补丁 (applyBlackboardPatch) 能力。
 */

export interface TechnicalClaim {
  id: string;
  claim: string;
  confidence: number; // 0.0 - 1.0
  evidenceSources: string[];
  status: "verified" | "disputed" | "hypothetical";
  lastUpdated: string;
}

export interface ActiveContradiction {
  id: string;
  claimAId: string;
  claimBId: string;
  description: string;
  severity: "critical" | "moderate" | "minor";
  resolutionPrompt?: string;
}

export interface EpistemicGap {
  id: string;
  question: string;
  priority: "high" | "medium" | "low";
  relatedTopic: string;
}

export interface CognitiveBlackboard {
  dossierId: string;
  topic: string;
  claims: Record<string, TechnicalClaim>;
  contradictions: ActiveContradiction[];
  epistemicGaps: EpistemicGap[];
  quantifiedRegisters: Record<string, number | string>;
  version: number;
  updatedAt: string;
}

export interface BlackboardPatch {
  upsertClaims?: TechnicalClaim[];
  removeClaimIds?: string[];
  addContradictions?: ActiveContradiction[];
  resolveContradictionIds?: string[];
  addEpistemicGaps?: EpistemicGap[];
  resolveEpistemicGapIds?: string[];
  setRegisters?: Record<string, number | string>;
}

/**
 * 初始化空白认知状态黑板
 */
export function createCognitiveBlackboard(topic: string, dossierId?: string): CognitiveBlackboard {
  return {
    dossierId: dossierId || `bb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    topic,
    claims: {},
    contradictions: [],
    epistemicGaps: [],
    quantifiedRegisters: {},
    version: 1,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 应用增量补丁，返回全新的不可变黑板对象并自增版本号
 */
export function applyBlackboardPatch(
  current: CognitiveBlackboard,
  patch: BlackboardPatch
): CognitiveBlackboard {
  const nextClaims = { ...current.claims };

  // 1. 增量更新或插入主张
  if (patch.upsertClaims && patch.upsertClaims.length > 0) {
    for (const claim of patch.upsertClaims) {
      nextClaims[claim.id] = {
        ...claim,
        lastUpdated: new Date().toISOString(),
      };
    }
  }

  // 移除作废主张
  if (patch.removeClaimIds && patch.removeClaimIds.length > 0) {
    for (const removeId of patch.removeClaimIds) {
      delete nextClaims[removeId];
    }
  }

  // 2. 更新矛盾冲突网络
  let nextContradictions = [...current.contradictions];
  if (patch.resolveContradictionIds && patch.resolveContradictionIds.length > 0) {
    const resolveSet = new Set(patch.resolveContradictionIds);
    nextContradictions = nextContradictions.filter((c) => !resolveSet.has(c.id));
  }
  if (patch.addContradictions && patch.addContradictions.length > 0) {
    // 避免重复追加
    const existingIds = new Set(nextContradictions.map((c) => c.id));
    for (const c of patch.addContradictions) {
      if (!existingIds.has(c.id)) {
        nextContradictions.push(c);
      }
    }
  }

  // 3. 更新知识盲区 (Epistemic Gaps)
  let nextGaps = [...current.epistemicGaps];
  if (patch.resolveEpistemicGapIds && patch.resolveEpistemicGapIds.length > 0) {
    const resolveSet = new Set(patch.resolveEpistemicGapIds);
    nextGaps = nextGaps.filter((g) => !resolveSet.has(g.id));
  }
  if (patch.addEpistemicGaps && patch.addEpistemicGaps.length > 0) {
    const existingIds = new Set(nextGaps.map((g) => g.id));
    for (const g of patch.addEpistemicGaps) {
      if (!existingIds.has(g.id)) {
        nextGaps.push(g);
      }
    }
  }

  // 4. 更新量化寄存器
  const nextRegisters = {
    ...current.quantifiedRegisters,
    ...(patch.setRegisters || {}),
  };

  return {
    dossierId: current.dossierId,
    topic: current.topic,
    claims: nextClaims,
    contradictions: nextContradictions,
    epistemicGaps: nextGaps,
    quantifiedRegisters: nextRegisters,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 格式化渲染认知黑板为清晰紧凑的 Prompt 视图，供 LLM 智能体理解上下文
 */
export function renderBlackboardPrompt(bb: CognitiveBlackboard): string {
  const lines: string[] = [];
  lines.push(`### 认知黑板状态 (v${bb.version} · ${bb.topic})`);
  lines.push(`**更新时间**: ${bb.updatedAt}`);

  // 1. 量化寄存器
  const regKeys = Object.keys(bb.quantifiedRegisters);
  if (regKeys.length > 0) {
    lines.push(`\n**[量化寄存器]**:`);
    for (const k of regKeys) {
      lines.push(`- \`${k}\`: ${bb.quantifiedRegisters[k]}`);
    }
  }

  // 2. 核心主张
  const claimsList = Object.values(bb.claims);
  if (claimsList.length > 0) {
    lines.push(`\n**[核心技术主张 (${claimsList.length})]**:`);
    for (const c of claimsList) {
      const srcStr = c.evidenceSources.length > 0 ? ` (来源: ${c.evidenceSources.slice(0, 2).join(", ")})` : "";
      lines.push(`- [${c.status.toUpperCase()}|置信度${Math.round(c.confidence * 100)}%] (${c.id}) ${c.claim}${srcStr}`);
    }
  } else {
    lines.push(`\n**[核心技术主张]**: 暂无，亟待事实检索`);
  }

  // 3. 待消解冲突网络
  if (bb.contradictions.length > 0) {
    lines.push(`\n**[待消解冲突 (${bb.contradictions.length})]**:`);
    for (const c of bb.contradictions) {
      lines.push(`- [${c.severity.toUpperCase()}] ${c.description} (主张: ${c.claimAId} vs ${c.claimBId})`);
    }
  }

  // 4. 知识盲区
  if (bb.epistemicGaps.length > 0) {
    lines.push(`\n**[知识盲区 (${bb.epistemicGaps.length})]**:`);
    for (const g of bb.epistemicGaps) {
      lines.push(`- [${g.priority.toUpperCase()}] ${g.question} (${g.relatedTopic})`);
    }
  }

  return lines.join("\n");
}
