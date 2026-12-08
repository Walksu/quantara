export const BANNED_FLUFF_PATTERNS: RegExp[] = [
  /具有重要意义/,
  /标志着.*重要飞跃/,
  /开辟了新的途径/,
  /开辟了新途径/,
  /宝贵的工具/,
  /带来广泛的影响/,
  /提供了新的可能性/,
  /开启了新篇章/,
  /代理强化学习/,
  /无需样本/,
];

export const QUANT_PATTERN =
  /(\d+(?:\.\d+)?\s*(?:%|x|倍|B|M|K|小时|GPU|张卡|卡|分|个基准|项基准|->|→))/i;

export function validatePaperSummary(draft: {
  titleZh: string;
  summaryZh: string;
  curatorTakeZh: string;
  keyPoints: Array<{ leadZh: string; bodyZh: string }>;
}): string[] {
  const errors: string[] = [];
  const fullText = [
    draft.titleZh,
    draft.summaryZh,
    draft.curatorTakeZh,
    ...draft.keyPoints.map((k) => `${k.leadZh} ${k.bodyZh}`),
  ].join("\n");

  for (const re of BANNED_FLUFF_PATTERNS) {
    if (re.test(fullText)) {
      errors.push(`命中禁用套话或机翻词: ${re.source}`);
    }
  }
  if (draft.keyPoints.length !== 4) {
    errors.push(`keyPoints 必须严格为 4 条，当前为 ${draft.keyPoints.length} 条`);
  }
  const quantCount = draft.keyPoints.filter((k) => QUANT_PATTERN.test(k.bodyZh)).length;
  if (quantCount < 2) {
    errors.push(`量化证据不足：至少 2 条 keyPoints 需包含具体实验数字（%/x/倍/B/M/K/小时/GPU/基准分），当前仅 ${quantCount} 条`);
  }
  return errors;
}
