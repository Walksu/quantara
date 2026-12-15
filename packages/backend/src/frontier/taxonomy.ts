import { sql } from "../db.ts";

export interface FrontierTopicMeta {
  index: string;
  id: string;
  labelEn: string;
  labelZh: string;
  description: string;
}

export interface FrontierReadingListMeta {
  id: string;
  labelEn: string;
  labelZh: string;
  shortLabelEn: string;
  shortLabelZh: string;
  eyebrowEn: string;
  eyebrowZh: string;
  descriptionEn: string;
  descriptionZh: string;
}

export const FRONTIER_TOPICS: FrontierTopicMeta[] = [
  { index: "01", id: "agents", labelEn: "Agents", labelZh: "智能体", description: "Autonomous agents, tool use, computer use, multi-agent systems, planning, harness engineering." },
  { index: "02", id: "evaluation", labelEn: "Evaluation", labelZh: "评测与基准", description: "Benchmarks, evaluation frameworks, capability probing, contamination audits, synthetic evals." },
  { index: "03", id: "training", labelEn: "Training", labelZh: "模型训练", description: "Pretraining, post-training, data curation, scaling laws, SFT, DPO, architecture & optimizers." },
  { index: "04", id: "reasoning", labelEn: "Reasoning", labelZh: "推理与思考", description: "Test-time compute, chain-of-thought, tree search, formal math, verification, latent reasoning." },
  { index: "05", id: "memory", labelEn: "Memory", labelZh: "记忆机制", description: "Long-context memory, episodic/semantic agent memory, KV-cache compression, RAG statefulness." },
  { index: "06", id: "safety", labelEn: "Safety", labelZh: "安全与对齐", description: "Alignment, mechanistic interpretability, red-teaming, jailbreaks, deceptive behavior, guardrails." },
  { index: "07", id: "reinforcement-learning", labelEn: "Reinforcement Learning", labelZh: "强化学习", description: "RLVR, GRPO, PPO, verifiable rewards, policy optimization, embodied/control RL." },
  { index: "08", id: "code", labelEn: "Code", labelZh: "代码智能", description: "SWE agents, repository-level code generation, program synthesis, formal verification, debugging." },
  { index: "09", id: "efficiency", labelEn: "Efficiency", labelZh: "高效推理", description: "Speculative decoding, quantization, sparse attention, MoE routing, kernel/systems optimization." },
  { index: "10", id: "multimodal", labelEn: "Multimodal", labelZh: "多模态", description: "Vision-language-action (VLA), video/audio generation & understanding, native multimodal models." },
  { index: "11", id: "world-models", labelEn: "World Models & JEPA", labelZh: "世界模型与 JEPA", description: "JEPA (Joint-Embedding Predictive Architecture: I-JEPA, V-JEPA, VL-JEPA), latent world models, predictive state representations, physics simulation." },
];

export const FRONTIER_TOPIC_MAP = new Map<string, FrontierTopicMeta>(
  FRONTIER_TOPICS.map((t) => [t.id, t]),
);

export const FRONTIER_READING_LISTS: FrontierReadingListMeta[] = [
  {
    id: "harness-engineering",
    labelEn: "Harness Engineering Paper Collection",
    labelZh: "Harness 工程与智能体架构合集",
    shortLabelEn: "Harness Engineering",
    shortLabelZh: "Harness 工程与智能体架构合集",
    eyebrowEn: "AGENT ARCHITECTURE & SYSTEMS",
    eyebrowZh: "智能体系统与执行脚手架",
    descriptionEn:
      "Research on the systems around model weights: agent loops, context engineering, tool use, memory, orchestration, verification, sandboxes, and harness optimization.",
    descriptionZh:
      "聚焦模型权重之外的工程系统：Agent 执行闭环、上下文编排、工具调用协议、持久化记忆、执行验证沙盒与智能体架构演化。",
  },
  {
    id: "self-improving-agents",
    labelEn: "Self-Improving Agents",
    labelZh: "自我进化智能体",
    shortLabelEn: "Self-Improving Agents",
    shortLabelZh: "自我进化智能体",
    eyebrowEn: "CLOSED-LOOP ADAPTATION",
    eyebrowZh: "经验沉淀与自主演化",
    descriptionEn:
      "Research on autonomous agents that learn and adapt from execution feedback: self-evolving workflows, skill synthesis, test-time adaptation, and automated verification.",
    descriptionZh:
      "探索能够从执行经验中持续进化的智能体：自我修正工作流、技能与工具自主沉淀、测试时自适应与闭环反馈优化。",
  },
  {
    id: "hacker-papers",
    labelEn: "Hacker Papers",
    labelZh: "极客硬核论文",
    shortLabelEn: "Hacker Papers",
    shortLabelZh: "极客硬核论文",
    eyebrowEn: "SYSTEMS & KERNEL BREAKTHROUGHS",
    eyebrowZh: "底层系统与开源工程硬核突破",
    descriptionEn:
      "High-signal technical papers with sharp engineering depth: attention mechanics, kernels, runtime systems, novel architectures, and reproducible open artifacts.",
    descriptionZh:
      "兼具工程硬核度与底层突破的精选论文：算子与内核优化、新型注意力与 MoE 架构、推理编译系统以及高复现开源实践。",
  },
];

export function getTopicMeta(topicId: string | null | undefined): FrontierTopicMeta {
  return FRONTIER_TOPIC_MAP.get(topicId ?? "") ?? FRONTIER_TOPICS[0]!;
}

export function extractArxivIdsFromText(text: string): string[] {
  const ids = new Set<string>();
  if (!text) return [];
  const patterns = [
    /arxiv\.org\/(?:abs|pdf|html|e-print)\/(\d{4}\.\d{4,5})(?:v\d+)?/gi,
    /ar5iv(?:\.labs\.arxiv\.org)?\/(?:html|abs)\/(\d{4}\.\d{4,5})(?:v\d+)?/gi,
    /huggingface\.co\/papers\/(\d{4}\.\d{4,5})/gi,
    /alphaxiv\.org\/abs\/(\d{4}\.\d{4,5})/gi,
    /papers\.cool\/arxiv\/(\d{4}\.\d{4,5})/gi,
    /\barXiv:(\d{4}\.\d{4,5})(?:v\d+)?\b/gi,
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      if (m[1]) ids.add(m[1]);
    }
  }
  return [...ids];
}

export function buildPaperSlug(title: string, arxivId: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !["a", "an", "the", "of", "for", "in", "on", "with", "to", "and"].includes(w))
    .slice(0, 6);
  const base = words.join("-") || "paper";
  const idSlug = arxivId.replace(/[^a-z0-9]/gi, "-");
  return `${base}-${idSlug}`.slice(0, 96);
}

export interface TopicQuotaConfig {
  stage2Max: number;
  shortlistMax: number;
}

export const TOPIC_QUOTAS: Record<string, TopicQuotaConfig> = {
  "agents":                 { stage2Max: 8, shortlistMax: 5 },
  "evaluation":             { stage2Max: 8, shortlistMax: 5 },
  "training":               { stage2Max: 8, shortlistMax: 5 },
  "reasoning":              { stage2Max: 8, shortlistMax: 5 },
  "memory":                 { stage2Max: 8, shortlistMax: 5 },
  "safety":                 { stage2Max: 8, shortlistMax: 5 },
  "reinforcement-learning": { stage2Max: 8, shortlistMax: 5 },
  "code":                   { stage2Max: 8, shortlistMax: 5 },
  "efficiency":             { stage2Max: 8, shortlistMax: 5 },
  "multimodal":             { stage2Max: 8, shortlistMax: 5 },
  "world-models":           { stage2Max: 8, shortlistMax: 5 },
};

const TIER1_LAB_MATCHERS: Array<{ label: string; pattern: RegExp }> = [
  { label: "OpenAI", pattern: /\bopenai\b/i },
  { label: "Anthropic", pattern: /\banthropic\b/i },
  { label: "Google DeepMind", pattern: /\b(google\s+deepmind|deepmind)\b/i },
  { label: "Google Research", pattern: /\bgoogle(?:\s+(?:research|ai|brain|llc|cloud))?\b/i },
  { label: "Meta FAIR", pattern: /\b(meta\s+ai|meta\s+fair|fair\s+at\s+meta|facebook\s+ai\s+research)\b/i },
  { label: "Microsoft Research", pattern: /\bmicrosoft(?:\s+research|\s+ai)?\b/i },
  { label: "NVIDIA", pattern: /\bnvidia\b/i },
  { label: "DeepSeek", pattern: /\b(deepseek-ai|deepseek\s+ai|deepseek\s+research|hangzhou\s+deepseek|@deepseek\.com)\b/i },
  { label: "Alibaba Tongyi", pattern: /\b(alibaba(?:\s+group|\s+cloud|\s+damo)?|damo\s+academy|tongyi\s+lab|qwen\s+team|@alibaba-inc\.com)\b/i },
  { label: "ByteDance Seed", pattern: /\b(bytedance(?:\s+seed)?|@bytedance\.com)\b/i },
  { label: "Mistral AI", pattern: /\b(mistral\s+ai|@mistral\.ai)\b/i },
  { label: "xAI", pattern: /\b(x\.ai|xai\s+(?:research|corp|team))\b/i },
  { label: "Cohere", pattern: /\bcohere(?:\s+for\s+ai|\s+labs)?\b/i },
  { label: "Moonshot AI", pattern: /\b(moonshot\s+ai|kimi\s+team|@moonshot\.cn)\b/i },
  { label: "Zhipu AI", pattern: /\b(zhipu\s+ai|z\.ai|glm\s+team|@zhipuai\.cn)\b/i },
  { label: "MiniMax", pattern: /\b(minimax(?:\s+(?:ai|research))?|minimaxi|@minimax\.(?:io|chat))\b/i },
  { label: "AI2", pattern: /\b(allen\s+institute(?:\s+for\s+ai)?|\bai2\b)\b/i },
  { label: "StepFun", pattern: /\bstepfun\b/i },
  { label: "Sakana AI", pattern: /\bsakana\s+ai\b/i },
  { label: "Physical Intelligence", pattern: /\bphysical\s+intelligence\b/i },
  { label: "Tencent AI", pattern: /\b(tencent(?:\s+ai\s+lab|\s+hunyuan)?|hunyuan)\b/i },
  { label: "Hugging Face", pattern: /\bhugging\s*face\b/i },
  { label: "World Labs", pattern: /\bworld\s+labs\b/i },
  { label: "Apple ML", pattern: /\bapple(?:\s+inc\.?|\s+ml|\s+machine\s+learning)\b/i },
  { label: "AWS AI", pattern: /\b(amazon\s+web\s+services|aws\s+ai|amazon\s+science)\b/i },
];

const TIER2_UNI_MATCHERS: Array<{ label: string; pattern: RegExp }> = [
  { label: "Stanford", pattern: /\bstanford(?:\s+university|\s+hai|\s+nlp)?\b/i },
  { label: "MIT", pattern: /\b(mit\s+csail|massachusetts\s+institute\s+of\s+technology|\bmit\b)\b/i },
  { label: "UC Berkeley", pattern: /\b(uc\s+berkeley|university\s+of\s+california,?\s*berkeley|bair|lmsys)\b/i },
  { label: "CMU", pattern: /\b(carnegie\s+mellon|\bcmu\b)\b/i },
  { label: "Tsinghua", pattern: /\btsinghua(?:\s+university)?\b/i },
  { label: "Peking University", pattern: /\bpeking\s+university\b/i },
  { label: "Cornell", pattern: /\bcornell(?:\s+university|\s+tech)?\b/i },
  { label: "Princeton", pattern: /\bprinceton(?:\s+university)?\b/i },
  { label: "UW", pattern: /\buniversity\s+of\s+washington\b/i },
  { label: "NYU", pattern: /\b(new\s+york\s+university|\bnyu\b)\b/i },
  { label: "UCLA", pattern: /\b(ucla|university\s+of\s+california,?\s*los\s+angeles)\b/i },
  { label: "ETH Zurich", pattern: /\beth\s+z[uü]rich\b/i },
  { label: "Oxford", pattern: /\buniversity\s+of\s+oxford\b/i },
  { label: "Cambridge", pattern: /\buniversity\s+of\s+cambridge\b/i },
  { label: "Shanghai AI Lab", pattern: /\bshanghai\s+(?:ai|artificial\s+intelligence)\s+lab(?:oratory)?\b/i },
  { label: "NUS / NTU", pattern: /\b(national\s+university\s+of\s+singapore|nanyang\s+technological\s+university)\b/i },
  { label: "Georgia Tech", pattern: /\bgeorgia\s+(?:institute\s+of\s+technology|tech)\b/i },
  { label: "KAIST", pattern: /\bkaist\b/i },
];

const PRELIM_TOPIC_RULES: Array<{ topicId: string; patterns: RegExp[]; priority: number }> = [
  {
    topicId: "memory",
    priority: 10,
    patterns: [
      /\b(kv[\s-]?cache|key[\s-]?value\s+cache|episodic\s+memory|working\s+memory|long[\s-]?term\s+memory|agent(?:ic)?\s+memory)\b/i,
      /\b(memory[\s-]?(?:bank|augmented|compression|consolidation|retrieval|retention|management|hierarchy|bench)|long[\s-]?horizon\s+experience|stateful\s+rag|memgpt|context\s+compression|long[\s-]?context\s+memory|dejavubench|lifetrail)\b/i,
    ],
  },
  {
    topicId: "safety",
    priority: 9,
    patterns: [
      /\b(ai\s+safety|alignment|mechanistic\s+interpretability|sparse\s+autoencoder|red[\s-]?team(?:ing)?|jailbreak(?:ing|s)?)\b/i,
      /\b(guardrail|deceptive\s+alignment|reward\s+hacking|backdoor|data\s+poisoning|machine\s+unlearning|sycophancy|constitutional\s+ai|refusal\s+direction)\b/i,
    ],
  },
  {
    topicId: "efficiency",
    priority: 8,
    patterns: [
      /\b(speculative\s+decod(?:ing|er)|quantiz(?:ation|ed|ing)|fp4|fp8|int4|sparse\s+attention|flashattention|linear\s+attention|pagedattention)\b/i,
      /\b(token\s+prun(?:ing|e)|mixture[\s-]of[\s-]experts|moe\s+rout(?:ing|er)|cuda\s+kernel|triton\s+kernel|vllm|inference\s+(?:accelerat|throughput|latency)|sub[\s-]?quadratic)\b/i,
    ],
  },
  {
    topicId: "code",
    priority: 7,
    patterns: [
      /\b(swe[\s-]?bench|swe[\s-]?agent|coding\s+agent|code\s+(?:generat|review|repair|completion)|program\s+synthesis|repository[\s-]?level)\b/i,
      /\b(automated\s+program\s+repair|unit\s+test\s+generat|compiler\s+optim|pull\s+request|software\s+engineering|static\s+analysis|lean\s*4|formal\s+verif(?:ication|ying))\b/i,
    ],
  },
  {
    topicId: "evaluation",
    priority: 6,
    patterns: [
      /\b(benchmark(?:ing|s)?|eval(?:uation)?\s+(?:suite|framework|protocol|harness)|leaderboard|data\s+contamination|elo\s+rating)\b/i,
      /\b(capability\s+prob(?:ing|e)|llm[\s-]?as[\s-]?a[\s-]?judge|synthetic\s+eval|rubric[\s-]?based\s+eval|human\s+preference\s+benchmark)\b/i,
    ],
  },
  {
    topicId: "reinforcement-learning",
    priority: 5,
    patterns: [
      /\b(grpo|ppo|rlvr|dpo|reinforce\+\+|reinforcement\s+learning|policy\s+optimization|verifiable\s+reward)\b/i,
      /\b(process\s+reward\s+model|offline\s+rl|multi[\s-]?agent\s+rl|actor[\s-]critic|q[\s-]learning|reward\s+shaping)\b/i,
    ],
  },
  {
    topicId: "reasoning",
    priority: 4,
    patterns: [
      /\b(test[\s-]?time\s+(?:compute|scaling)|chain[\s-]?of[\s-]?thought|tree\s+of\s+thoughts|monte\s+carlo\s+tree\s+search|mcts)\b/i,
      /\b(mathematical\s+reasoning|math\s+olympiad|formal\s+math|theorem\s+prov(?:ing|er)|latent\s+reasoning|self[\s-]?consistency|arc[\s-]?agi)\b/i,
    ],
  },
  {
    topicId: "world-models",
    priority: 7,
    patterns: [
      /\b(jepa|i[\s-]?jepa|v[\s-]?jepa|mc[\s-]?jepa|vl[\s-]?jepa|lejepa|joint[\s-]?embedding\s+predictive)\b/i,
      /\b(world[\s-]?model(?:s|ing)?|predictive\s+world|latent\s+dynamics\s+model|interactive\s+world\s+generation)\b/i,
    ],
  },
  {
    topicId: "multimodal",
    priority: 3,
    patterns: [
      /\b(vision[\s-]?language[\s-]?action|\bvla\b|multimodal|vision[\s-]?language|\bvlm\b|omni[\s-]?modal|audio[\s-]?visual)\b/i,
      /\b(video\s+(?:generat|understand)|text[\s-]?to[\s-]?(?:image|video)|diffusion\s+transformer|embodied\s+vision)\b/i,
    ],
  },
  {
    topicId: "training",
    priority: 2,
    patterns: [
      /\b(pretrain(?:ing|ed)|post[\s-]?training|scaling\s+law|supervised\s+fine[\s-]?tuning|\bsft\b|continual\s+pretraining)\b/i,
      /\b(synthetic\s+(?:data|corpus)|data\s+curat|muon\s+optimizer|adamw|foundation\s+model\s+architecture|curriculum\s+learning|(?:knowledge|model)\s+distillation|\blora\b|upcycling|meta[\s-]?learning|post[\s-]?training\s+error)\b/i,
    ],
  },
  {
    topicId: "agents",
    priority: 1,
    patterns: [
      /\b(autonomous\s+agent|tool[\s-]?use|function\s+calling|computer[\s-]?use|browser\s+agent|gui\s+agent|web\s+agent)\b/i,
      /\b(multi[\s-]?agent|agentic\s+workflow|harness\s+engineering|orchestrat(?:ion|or)|planning\s+agent|deep\s+research)\b/i,
    ],
  },
];

/**
 * Deterministic 0-LLM pre-classifier for Stage 2 per-topic bucket protection.
 */
export function inferPreliminaryTopic(input: {
  title: string;
  abstract?: string | null;
  primaryCategory?: string | null;
  topicHints?: string[] | null;
}): string {
  const title = input.title || "";
  const abstract = input.abstract || "";
  const hints = (input.topicHints ?? []).filter((h) => FRONTIER_TOPIC_MAP.has(h));
  const hintSet = new Set(hints);

  let bestTopic = "";
  let bestScore = -1;
  let bestPriority = -1;

  for (const rule of PRELIM_TOPIC_RULES) {
    let score = 0;
    for (const re of rule.patterns) {
      if (re.test(title)) score += 3;
      if (re.test(abstract)) score += 1;
    }
    if (hintSet.has(rule.topicId)) score += 2.5;
    if (rule.topicId === "code" && input.primaryCategory === "cs.SE") score += 2.5;
    if (rule.topicId === "multimodal" && (input.primaryCategory === "cs.CV" || input.primaryCategory === "cs.GR" || input.primaryCategory === "cs.RO")) {
      score += 1.5;
    }

    if (score > 0 && (score > bestScore || (score === bestScore && rule.priority > bestPriority))) {
      bestScore = score;
      bestPriority = rule.priority;
      bestTopic = rule.topicId;
    }
  }

  if (bestTopic) return bestTopic;
  if (hints.length > 0) return hints[0]!;
  if (input.primaryCategory === "cs.SE") return "code";
  if (input.primaryCategory === "cs.CV" || input.primaryCategory === "cs.GR" || input.primaryCategory === "cs.RO") {
    return "multimodal";
  }
  if (input.primaryCategory === "cs.CL") return "reasoning";
  return "agents";
}

const TOP_LAB_MATCHERS: Array<{ label: string; pattern: RegExp }> = [
  { label: "Google DeepMind", pattern: /\b(google\s+deepmind|deepmind|google\s+research|google\s+brain)\b/i },
  { label: "OpenAI", pattern: /\b(openai|@openai\.com)\b/i },
  { label: "Anthropic", pattern: /\b(anthropic|@anthropic\.com)\b/i },
  { label: "Meta FAIR", pattern: /\b(meta\s+ai|meta\s+fair|fundamental\s+ai\s+research|fair\s+at\s+meta|meta\s+superintelligence)\b/i },
  { label: "Microsoft Research", pattern: /\b(microsoft\s+research|microsoft\s+corporation|@microsoft\.com)\b/i },
  { label: "Alibaba Tongyi", pattern: /\b(alibaba(?:\s+group|\s+cloud|\s+damo)?|damo\s+academy|tongyi\s+lab|@alibaba-inc\.com)\b/i },
  { label: "DeepSeek", pattern: /\b(deepseek-ai|deepseek\s+ai|deepseek\s+research|hangzhou\s+deepseek|@deepseek\.com)\b/i },
  { label: "NVIDIA Research", pattern: /\b(nvidia(?:\s+research|\s+corporation)?|@nvidia\.com)\b/i },
  { label: "Stanford", pattern: /\bstanford(?:\s+university)?\b/i },
  { label: "UC Berkeley / BAIR", pattern: /\b(uc\s+berkeley|university\s+of\s+california,?\s*berkeley|bair\s+lab)\b/i },
  { label: "CMU", pattern: /\b(carnegie\s+mellon(?:\s+university)?|\bcmu\b)\b/i },
  { label: "MIT", pattern: /\b(massachusetts\s+institute\s+of\s+technology|mit\s+csail)\b/i },
  { label: "Tsinghua", pattern: /\btsinghua(?:\s+university)?\b/i },
  { label: "Peking University", pattern: /\bpeking\s+university\b/i },
  { label: "AI2", pattern: /\b(allen\s+institute(?:\s+for\s+ai)?|\bai2\b)\b/i },
  { label: "Mistral AI", pattern: /\b(mistral\s+ai|@mistral\.ai)\b/i },
  { label: "ByteDance Seed", pattern: /\b(bytedance(?:\s+seed)?|@bytedance\.com)\b/i },
  { label: "ETH Zurich", pattern: /\beth\s+z[uü]rich\b/i },
  { label: "Moonshot AI", pattern: /\b(moonshot\s+ai|@moonshot\.cn)\b/i },
  { label: "Zhipu AI", pattern: /\b(zhipu\s+ai|@zhipuai\.cn)\b/i },
  { label: "Prime Intellect", pattern: /\bprime\s+intellect\b/i },
  { label: "Sakana AI", pattern: /\bsakana\s+ai\b/i },
  { label: "Physical Intelligence", pattern: /\bphysical\s+intelligence\b/i },
];

export const OFFICIAL_LAB_X_HANDLES = new Set([
  "openai",
  "anthropicai",
  "googledeepmind",
  "googleai",
  "aiatmeta",
  "deepseek_ai",
  "alibaba_qwen",
  "allen_ai",
  "nvidiaai",
  "msftresearch",
  "sakanaailabs",
  "physical_int",
  "kimi_moonshot",
]);

/**
 * Checks whether an extracted affiliation string is accidentally a copy of author names (>50% overlap).
 */
export function isAffiliationAuthorDuplicate(affiliationText: string | null | undefined, authorsText: string | null | undefined): boolean {
  if (!affiliationText || !authorsText) return false;
  const affTokens = affiliationText
    .toLowerCase()
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  const authLower = authorsText.toLowerCase();
  if (affTokens.length === 0) return false;
  const overlap = affTokens.filter((t) => authLower.includes(t)).length;
  return overlap / affTokens.length > 0.5;
}

/** Strict institutional affiliation matcher. Never pass raw paper abstract/body here. */
export function detectLabTier(affiliationText: string): {
  isTopLab: boolean;
  labTier: 0 | 1 | 2;
  matchedLabs: string[];
} {
  if (!affiliationText) return { isTopLab: false, labTier: 0, matchedLabs: [] };
  const matchedSet = new Set<string>();
  let tier1Hit = false;
  let tier2Hit = false;

  for (const m of TIER1_LAB_MATCHERS) {
    if (m.pattern.test(affiliationText)) {
      matchedSet.add(m.label);
      tier1Hit = true;
    }
  }
  for (const m of TIER2_UNI_MATCHERS) {
    if (m.pattern.test(affiliationText)) {
      matchedSet.add(m.label);
      tier2Hit = true;
    }
  }
  for (const m of TOP_LAB_MATCHERS) {
    if (m.pattern.test(affiliationText)) {
      matchedSet.add(m.label);
      if (!tier1Hit && !tier2Hit) tier2Hit = true;
    }
  }

  const matchedLabs = [...matchedSet];
  const labTier: 0 | 1 | 2 = tier1Hit ? 1 : tier2Hit ? 2 : 0;
  return { isTopLab: matchedLabs.length > 0, labTier, matchedLabs };
}

export function detectTopLabs(affiliationText: string): { isTopLab: boolean; matchedLabs: string[] } {
  const { isTopLab, matchedLabs } = detectLabTier(affiliationText);
  return { isTopLab, matchedLabs };
}

const FLAGSHIP_MODEL_TITLE_LABS: Array<{ label: string; pattern: RegExp }> = [
  { label: "MiniMax", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?MiniMax(?:-M\d|\s+Sparse)\b/i },
  { label: "DeepSeek", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?DeepSeek-(?:R\d|V\d)\b/i },
  { label: "Alibaba Tongyi", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?Qwen\d(?:\.\d)?\b/i },
  { label: "NVIDIA", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?Nemotron(?:\s+\d|\b)/i },
  { label: "Moonshot AI", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?Kimi-K\d\b/i },
  { label: "Zhipu AI", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?GLM-\d\b/i },
  { label: "Meta FAIR", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?Llama-\d\b/i },
  { label: "Google DeepMind", pattern: /^(?:[A-Za-z0-9._-]+:\s*)?Gemma-\d\b/i },
];

/**
 * Fallback Tier-1 lab detection from flagship model paper titles when author affiliations are missing.
 */
export function detectFlagshipModelLab(title: string | null | undefined): string | null {
  if (!title) return null;
  const clean = title.trim();
  for (const m of FLAGSHIP_MODEL_TITLE_LABS) {
    if (m.pattern.test(clean)) return m.label;
  }
  return null;
}

export type ScholarTier = "S" | "A" | "B";
export type ScholarCategory = "curator" | "lab" | "researcher";

export interface ScholarSeed {
  handle: string;
  displayName: string;
  affiliation: string;
  category: ScholarCategory;
  tier: ScholarTier;
  weight: number;
  topicHint: string;
  readingListHint: string | null;
  sourceGroupId: string;
}

const TIER_WEIGHT: Record<ScholarTier, number> = { S: 3.0, A: 1.8, B: 1.0 };

function s(
  handle: string,
  displayName: string,
  affiliation: string,
  category: ScholarCategory,
  tier: ScholarTier,
  topicHint: string,
  sourceGroupId: string,
  readingListHint: string | null = null,
): ScholarSeed {
  return {
    handle: handle.replace(/^@/, ""),
    displayName,
    affiliation,
    category,
    tier,
    weight: TIER_WEIGHT[tier],
    topicHint,
    readingListHint,
    sourceGroupId,
  };
}

// All 155 curated X (Twitter) accounts aligned strictly with DAIR.AI 00 + 01-10 Topics
export const CURATED_SCHOLAR_SEED: ScholarSeed[] = [
  // [00a] Cross-Topic Curators & Frontier Labs (13)
  s("_akhaliq", "AK (Ahsen Khaliq)", "Hugging Face / Gradio", "curator", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("omarsar0", "Elvis Saravia", "DAIR.AI", "curator", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs", "harness-engineering"),
  s("dair_ai", "DAIR.AI", "DAIR.AI Official", "curator", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs", "harness-engineering"),
  s("alphaxiv", "alphaXiv", "alphaXiv", "curator", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("paperswithcode", "Papers with Code", "Meta / PWC", "curator", "A", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("emergentmind", "Emergent Mind", "Emergent Mind", "curator", "A", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("huggingface", "Hugging Face", "Hugging Face Official", "lab", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("rasbt", "Sebastian Raschka", "Lightning AI", "researcher", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("cwolferesearch", "Cameron R. Wolfe", "Netflix / Deep (Learning) Focus", "researcher", "A", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("rohanpaul_ai", "Rohan Paul", "AI Paper Curator", "curator", "A", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("OpenAI", "OpenAI", "OpenAI", "lab", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),
  s("AnthropicAI", "Anthropic", "Anthropic", "lab", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs", "harness-engineering"),
  s("GoogleDeepMind", "Google DeepMind", "Google DeepMind", "lab", "S", "cross-topic", "x-frontier-00a-cross-topic-curators-frontier-labs"),

  // [00b] Cross-Topic Curators & Frontier Labs (13)
  s("GoogleAI", "Google Research / AI", "Google", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("AIatMeta", "AI at Meta (FAIR)", "Meta FAIR", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("MSFTResearch", "Microsoft Research", "Microsoft", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("NVIDIAAI", "NVIDIA AI Research", "NVIDIA", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("allen_ai", "Allen Institute for AI (Ai2)", "Ai2", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("deepseek_ai", "DeepSeek", "DeepSeek", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("Alibaba_Qwen", "通义千问 Qwen", "Alibaba", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("MistralAI", "Mistral AI", "Mistral", "lab", "A", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("xai", "xAI", "xAI", "lab", "A", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("cohere", "Cohere", "Cohere", "lab", "A", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("CohereForAI", "Cohere Labs (For AI)", "Cohere Labs", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("Kimi_Moonshot", "Moonshot AI (Kimi)", "月之暗面", "lab", "S", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),
  s("Zai_org", "智谱 Z.ai (GLM)", "智谱 AI", "lab", "A", "cross-topic", "x-frontier-00b-cross-topic-curators-frontier-labs"),

  // [01] Agents (20)
  s("ShunyuYao12", "Shunyu Yao (姚顺雨)", "OpenAI / ex-Princeton", "researcher", "S", "agents", "x-frontier-01-agents", "self-improving-agents"),
  s("lilianweng", "Lilian Weng", "ex-OpenAI", "researcher", "S", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("SakanaAILabs", "Sakana AI", "Sakana AI", "lab", "S", "agents", "x-frontier-01-agents", "self-improving-agents"),
  s("hardmaru", "David Ha", "Sakana AI", "researcher", "S", "agents", "x-frontier-01-agents", "self-improving-agents"),
  s("karpathy", "Andrej Karpathy", "Eureka Labs / ex-OpenAI", "researcher", "S", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("OpenBMB", "面壁智能 OpenBMB", "OpenBMB / 清华 NLP", "lab", "A", "agents", "x-frontier-01-agents"),
  s("swyx", "Shawn Wang (swyx)", "Latent Space", "curator", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("latentspacepod", "Latent Space", "Latent Space", "curator", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("hwchase17", "Harrison Chase", "LangChain", "researcher", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("ManusAI", "Manus", "Manus AI", "lab", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("yoavartzi", "Yoav Artzi", "Cornell Tech", "researcher", "A", "agents", "x-frontier-01-agents"),
  s("jietang", "唐杰 (Jie Tang)", "清华大学 / Zhipu", "researcher", "A", "agents", "x-frontier-01-agents"),
  s("stanfordnlp", "Stanford NLP Group", "Stanford", "lab", "S", "agents", "x-frontier-01-agents"),
  s("LTIatCMU", "CMU LTI", "Carnegie Mellon", "lab", "S", "agents", "x-frontier-01-agents"),
  s("AndrewYNg", "Andrew Ng", "DeepLearning.AI", "researcher", "A", "agents", "x-frontier-01-agents"),
  s("StepFun_ai", "阶跃星辰 StepFun", "StepFun", "lab", "A", "agents", "x-frontier-01-agents"),
  s("OpenAIDevs", "OpenAI Developers", "OpenAI", "lab", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("ClaudeDevs", "Claude Developers", "Anthropic", "lab", "A", "agents", "x-frontier-01-agents", "harness-engineering"),
  s("simonw", "Simon Willison", "Datasette", "curator", "A", "agents", "x-frontier-01-agents", "hacker-papers"),
  s("jxnlco", "Jason Liu", "Instructor / 567 Labs", "researcher", "A", "agents", "x-frontier-01-agents", "harness-engineering"),

  // [02] Evaluation (12)
  s("fchollet", "François Chollet", "Ndea / ARC Prize", "researcher", "S", "evaluation", "x-frontier-02-evaluation"),
  s("arcprize", "ARC Prize", "ARC Prize Foundation", "lab", "S", "evaluation", "x-frontier-02-evaluation"),
  s("percyliang", "Percy Liang", "Stanford CRFM", "researcher", "S", "evaluation", "x-frontier-02-evaluation"),
  s("StanfordHAI", "Stanford HAI", "Stanford", "lab", "A", "evaluation", "x-frontier-02-evaluation"),
  s("lmsysorg", "LMSYS Org", "UC Berkeley", "lab", "S", "evaluation", "x-frontier-02-evaluation"),
  s("arena", "LMArena", "LMSYS", "lab", "A", "evaluation", "x-frontier-02-evaluation"),
  s("ArtificialAnlys", "Artificial Analysis", "Artificial Analysis", "curator", "A", "evaluation", "x-frontier-02-evaluation"),
  s("hendrycks", "Dan Hendrycks", "Center for AI Safety", "researcher", "S", "evaluation", "x-frontier-02-evaluation"),
  s("EpochAIResearch", "Epoch AI", "Epoch AI", "lab", "S", "evaluation", "x-frontier-02-evaluation"),
  s("METR_Evals", "METR", "METR", "lab", "S", "evaluation", "x-frontier-02-evaluation", "harness-engineering"),
  s("HannaHajishirzi", "Hannaneh Hajishirzi", "UW / Ai2", "researcher", "S", "evaluation", "x-frontier-02-evaluation"),
  s("random_walker", "Arvind Narayanan", "Princeton", "researcher", "A", "evaluation", "x-frontier-02-evaluation"),

  // [03] Training (16)
  s("JeffDean", "Jeff Dean", "Google / Discovery Loop", "researcher", "S", "training", "x-frontier-03-training"),
  s("ilyasut", "Ilya Sutskever", "SSI", "researcher", "S", "training", "x-frontier-03-training"),
  s("NoamShazeer", "Noam Shazeer", "Google DeepMind", "researcher", "S", "training", "x-frontier-03-training"),
  s("markchen90", "Mark Chen", "OpenAI CRO", "researcher", "S", "training", "x-frontier-03-training"),
  s("merettm", "Jakub Pachocki", "OpenAI Chief Scientist", "researcher", "S", "training", "x-frontier-03-training"),
  s("YiTayML", "Yi Tay", "Reka / ex-Google", "researcher", "S", "training", "x-frontier-03-training"),
  s("EleutherAI", "EleutherAI", "EleutherAI", "lab", "S", "training", "x-frontier-03-training"),
  s("thinkymachines", "Thinking Machines Lab", "Thinking Machines", "lab", "S", "training", "x-frontier-03-training"),
  s("hyhieu226", "Hieu Pham", "ex-OpenAI / xAI / Google Brain", "researcher", "A", "training", "x-frontier-03-training"),
  s("StrongDuality", "Nitish Shirish Keskar", "OpenAI", "researcher", "A", "training", "x-frontier-03-training"),
  s("Thom_Wolf", "Thomas Wolf", "Hugging Face CSO", "researcher", "A", "training", "x-frontier-03-training"),
  s("LukeZettlemoyer", "Luke Zettlemoyer", "UW / Meta", "researcher", "S", "training", "x-frontier-03-training"),
  s("kchonyc", "Kyunghyun Cho", "NYU / Genentech", "researcher", "A", "training", "x-frontier-03-training"),
  s("AntLingAGI", "蚂蚁百灵", "Ant Group", "lab", "A", "training", "x-frontier-03-training"),
  s("_LuoFuli", "罗福莉", "前沿模型研究", "researcher", "A", "training", "x-frontier-03-training"),
  s("dongxi_nlp", "马东锡 NLP", "NLP / LLM Researcher", "curator", "A", "training", "x-frontier-03-training"),

  // [04] Reasoning (12)
  s("polynoamial", "Noam Brown", "OpenAI", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("denny_zhou", "Denny Zhou", "Meta / ex-Google Brain", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("_jasonwei", "Jason Wei", "OpenAI", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("hwchung27", "Hyung Won Chung", "OpenAI", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("quocleix", "Quoc V. Le", "Google DeepMind", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("OriolVinyalsML", "Oriol Vinyals", "Google DeepMind", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("YejinChoinka", "Yejin Choi", "UW / NVIDIA", "researcher", "S", "reasoning", "x-frontier-04-reasoning"),
  s("demishassabis", "Demis Hassabis", "Google DeepMind", "researcher", "A", "reasoning", "x-frontier-04-reasoning"),
  s("dipanjand", "Dipanjan Das", "Google DeepMind", "researcher", "A", "reasoning", "x-frontier-04-reasoning"),
  s("XiaomiMiMo", "小米 MiMo", "Xiaomi", "lab", "A", "reasoning", "x-frontier-04-reasoning"),
  s("Yoshua_Bengio", "Yoshua Bengio", "Mila", "researcher", "B", "reasoning", "x-frontier-04-reasoning"),
  s("NeurIPSConf", "NeurIPS", "Top Venue", "curator", "A", "reasoning", "x-frontier-04-reasoning"),

  // [05] Memory (10)
  s("danqi_chen", "Danqi Chen", "Princeton", "researcher", "S", "memory", "x-frontier-05-memory"),
  s("WeijiaShi2", "Weijia Shi", "UW / Stanford", "researcher", "S", "memory", "x-frontier-05-memory"),
  s("chrmanning", "Christopher Manning", "Stanford NLP", "researcher", "S", "memory", "x-frontier-05-memory"),
  s("MiniMax_AI", "MiniMax", "MiniMax", "lab", "A", "memory", "x-frontier-05-memory"),
  s("sebruder", "Sebastian Ruder", "Meta / ex-Cohere", "researcher", "A", "memory", "x-frontier-05-memory"),
  s("yoavgo", "Yoav Goldberg", "Bar-Ilan / Ai2", "researcher", "A", "memory", "x-frontier-05-memory"),
  s("matei_zaharia", "Matei Zaharia", "UC Berkeley / Databricks", "researcher", "A", "memory", "x-frontier-05-memory"),
  s("srush_nlp", "Sasha Rush", "Cornell Tech / Hugging Face", "researcher", "S", "memory", "x-frontier-05-memory"),
  s("iclr_conf", "ICLR", "Top Venue", "curator", "A", "memory", "x-frontier-05-memory"),
  s("goodside", "Riley Goodside", "ex-Scale / DeepMind", "researcher", "A", "memory", "x-frontier-05-memory", "hacker-papers"),

  // [06] Safety (10)
  s("janleike", "Jan Leike", "Anthropic / ex-OpenAI", "researcher", "S", "safety", "x-frontier-06-safety"),
  s("AmandaAskell", "Amanda Askell", "Anthropic", "researcher", "A", "safety", "x-frontier-06-safety"),
  s("ChrisOlah", "Chris Olah", "Anthropic", "researcher", "S", "safety", "x-frontier-06-safety"),
  s("NeelNanda5", "Neel Nanda", "Google DeepMind", "researcher", "S", "safety", "x-frontier-06-safety"),
  s("dawnsongtweets", "Dawn Song", "UC Berkeley", "researcher", "S", "safety", "x-frontier-06-safety", "hacker-papers"),
  s("jackclarkSF", "Jack Clark", "Anthropic / Import AI", "curator", "A", "safety", "x-frontier-06-safety"),
  s("DarioAmodei", "Dario Amodei", "Anthropic CEO", "researcher", "A", "safety", "x-frontier-06-safety"),
  s("geoffreyhinton", "Geoffrey Hinton", "U Toronto", "researcher", "B", "safety", "x-frontier-06-safety"),
  s("zacharylipton", "Zachary Lipton", "CMU / Abridge", "researcher", "A", "safety", "x-frontier-06-safety"),
  s("ETH_AI_Center", "ETH AI Center", "ETH Zurich", "lab", "B", "safety", "x-frontier-06-safety", "hacker-papers"),

  // [07] Reinforcement Learning (12)
  s("johnschulman2", "John Schulman", "Thinking Machines / ex-OpenAI", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning", "self-improving-agents"),
  s("natolambert", "Nathan Lambert", "AllenAI / Interconnects", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning", "self-improving-agents"),
  s("ankesh_anand", "Ankesh Anand", "Google DeepMind", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning", "self-improving-agents"),
  s("danijar", "Danijar Hafner", "EmboAI / ex-DeepMind", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("berkeley_ai", "BAIR (Berkeley AI Research)", "UC Berkeley", "lab", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("svlevine", "Sergey Levine", "UC Berkeley / Physical Intelligence", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("pabbeel", "Pieter Abbeel", "UC Berkeley / Covariant", "researcher", "S", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("jsuarez5341", "Joseph Suarez", "PufferAI / MIT", "researcher", "A", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("NandoDF", "Nando de Freitas", "Microsoft AI / ex-DeepMind", "researcher", "A", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("Mila_Quebec", "Mila Quebec AI Institute", "Mila", "lab", "A", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("DavidDuvenaud", "David Duvenaud", "U Toronto", "researcher", "A", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),
  s("VectorInst", "Vector Institute", "Toronto", "lab", "B", "reinforcement-learning", "x-frontier-07-reinforcement-learning"),

  // [08] Code (10)
  s("g_neubig", "Graham Neubig", "CMU / All Hands AI", "researcher", "S", "code", "x-frontier-08-code", "harness-engineering"),
  s("jacobaustin132", "Jacob Austin", "ex-Google DeepMind", "researcher", "A", "code", "x-frontier-08-code"),
  s("cognition", "Cognition (Devin)", "Cognition Labs", "lab", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("cursor_ai", "Cursor", "Anysphere", "lab", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("bcherny", "Boris Cherny", "Anthropic (Claude Code)", "researcher", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("steipete", "Peter Steinberger", "Agentic Coding Builder", "curator", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("thorstenball", "Thorsten Ball", "Sourcegraph / Amp", "curator", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("mattpocockuk", "Matt Pocock", "AI Hero / TypeScript", "curator", "A", "code", "x-frontier-08-code", "harness-engineering"),
  s("Replit", "Replit", "Replit", "lab", "B", "code", "x-frontier-08-code"),
  s("opencode", "OpenCode", "OpenCode", "lab", "B", "code", "x-frontier-08-code", "harness-engineering"),

  // [09] Efficiency (14)
  s("tri_dao", "Tri Dao", "Princeton / Together AI", "researcher", "S", "efficiency", "x-frontier-09-efficiency", "hacker-papers"),
  s("_albertgu", "Albert Gu", "CMU / Cartesia", "researcher", "S", "efficiency", "x-frontier-09-efficiency"),
  s("cHHillee", "Horace He", "Thinking Machines / ex-PyTorch", "researcher", "S", "efficiency", "x-frontier-09-efficiency", "hacker-papers"),
  s("tim_dettmers", "Tim Dettmers", "CMU / Ai2", "researcher", "S", "efficiency", "x-frontier-09-efficiency", "hacker-papers"),
  s("woosuk_k", "Woosuk Kwon", "Inferact / vLLM", "researcher", "S", "efficiency", "x-frontier-09-efficiency"),
  s("simon_mo_", "Simon Mo", "Inferact / vLLM", "researcher", "A", "efficiency", "x-frontier-09-efficiency"),
  s("vllm_project", "vLLM", "vLLM Project", "lab", "S", "efficiency", "x-frontier-09-efficiency"),
  s("lianminzheng", "Lianmin Zheng (郑连民)", "SGLang / UC Berkeley", "researcher", "S", "efficiency", "x-frontier-09-efficiency"),
  s("sgl_project", "SGLang", "SGLang Project", "lab", "S", "efficiency", "x-frontier-09-efficiency"),
  s("haoailab", "Sky Computing / Hao AI Lab", "UCSD / UC Berkeley", "lab", "S", "efficiency", "x-frontier-09-efficiency"),
  s("soumithchintala", "Soumith Chintala", "PyTorch Co-creator", "researcher", "A", "efficiency", "x-frontier-09-efficiency"),
  s("istoica05", "Ion Stoica", "UC Berkeley / Sky Computing", "researcher", "A", "efficiency", "x-frontier-09-efficiency"),
  s("UnslothAI", "Unsloth", "Unsloth AI", "lab", "A", "efficiency", "x-frontier-09-efficiency", "hacker-papers"),
  s("bojie_li", "Bojie Li (李博杰)", "AI Systems Researcher", "researcher", "A", "efficiency", "x-frontier-09-efficiency", "hacker-papers"),

  // [10-11] Multimodal & World Models / JEPA (13)
  s("sainingxie", "谢赛宁 (Saining Xie)", "NYU", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("drfeifei", "Fei-Fei Li (李飞飞)", "Stanford / World Labs", "researcher", "S", "world-models", "x-frontier-10-multimodal"),
  s("theworldlabs", "World Labs", "World Labs", "lab", "A", "world-models", "x-frontier-10-multimodal"),
  s("ylecun", "Yann LeCun", "NYU / AMI Labs", "researcher", "S", "world-models", "x-frontier-10-multimodal"),
  s("DrJimFan", "Jim Fan", "NVIDIA GEAR", "researcher", "S", "world-models", "x-frontier-10-multimodal"),
  s("chelseabfinn", "Chelsea Finn", "Stanford / Physical Intelligence", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("physical_int", "Physical Intelligence (π)", "Physical Intelligence", "lab", "S", "multimodal", "x-frontier-10-multimodal"),
  s("giffmana", "Lucas Beyer", "OpenAI / ex-Google DeepMind", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("TencentHunyuan", "腾讯混元", "Tencent", "lab", "A", "multimodal", "x-frontier-10-multimodal"),
  s("MIT_CSAIL", "MIT CSAIL", "MIT", "lab", "A", "multimodal", "x-frontier-10-multimodal"),
  s("UnitreeRobotics", "宇树科技 Unitree", "Unitree", "lab", "B", "multimodal", "x-frontier-10-multimodal"),
  s("Figure_robot", "Figure", "Figure AI", "lab", "B", "multimodal", "x-frontier-10-multimodal"),
  s("1x_tech", "1X Technologies", "1X", "lab", "B", "multimodal", "x-frontier-10-multimodal"),
];

export interface FrontierXSourceGroup {
  id: string;
  name: string;
  topicId: string | null;
  tags: string[];
  query: string;
  intervalMinutes: number;
}

const X_FILTER_SUFFIX = "(arxiv.org OR huggingface.co/papers OR github.com) -filter:replies";

const GROUP_DEFS: Array<{ id: string; name: string; topicId: string | null; label: string }> = [
  { id: "x-frontier-00a-cross-topic-curators-frontier-labs", name: "Frontier X Radar [00a] Cross-Topic Curators & Frontier Labs", topicId: null, label: "Cross-Topic Curators & Frontier Labs" },
  { id: "x-frontier-00b-cross-topic-curators-frontier-labs", name: "Frontier X Radar [00b] Cross-Topic Curators & Frontier Labs", topicId: null, label: "Cross-Topic Curators & Frontier Labs" },
  { id: "x-frontier-01-agents", name: "Frontier X Radar [01] Agents", topicId: "agents", label: "Agents" },
  { id: "x-frontier-02-evaluation", name: "Frontier X Radar [02] Evaluation", topicId: "evaluation", label: "Evaluation" },
  { id: "x-frontier-03-training", name: "Frontier X Radar [03] Training", topicId: "training", label: "Training" },
  { id: "x-frontier-04-reasoning", name: "Frontier X Radar [04] Reasoning", topicId: "reasoning", label: "Reasoning" },
  { id: "x-frontier-05-memory", name: "Frontier X Radar [05] Memory", topicId: "memory", label: "Memory" },
  { id: "x-frontier-06-safety", name: "Frontier X Radar [06] Safety", topicId: "safety", label: "Safety" },
  { id: "x-frontier-07-reinforcement-learning", name: "Frontier X Radar [07] Reinforcement Learning", topicId: "reinforcement-learning", label: "Reinforcement Learning" },
  { id: "x-frontier-08-code", name: "Frontier X Radar [08] Code", topicId: "code", label: "Code" },
  { id: "x-frontier-09-efficiency", name: "Frontier X Radar [09] Efficiency", topicId: "efficiency", label: "Efficiency" },
  { id: "x-frontier-10-multimodal", name: "Frontier X Radar [10] Multimodal", topicId: "multimodal", label: "Multimodal" },
];

export const FRONTIER_X_SOURCE_GROUPS: FrontierXSourceGroup[] = GROUP_DEFS.map((g) => {
  const handles = CURATED_SCHOLAR_SEED.filter((m) => m.sourceGroupId === g.id).map((m) => m.handle);
  const fromClause = `(${handles.map((h) => `from:${h}`).join(" OR ")})`;
  return {
    id: g.id,
    name: g.name,
    topicId: g.topicId,
    tags: ["学术", "Frontier", g.label],
    query: `${fromClause} ${X_FILTER_SUFFIX}`,
    intervalMinutes: 180,
  };
});

export async function ensureScholarWatchlist(): Promise<void> {
  // Always ensure all 155 curated accounts stay synced with their exact S/A/B tier, weights, and topic hints.
  for (const m of CURATED_SCHOLAR_SEED) {
    const handle = m.handle.toLowerCase();
    await sql`
      INSERT INTO frontier_scholar_watchlist (
        handle, display_name, affiliation, category, tier, weight, topic_hint, reading_list_hint, source_group_id, enabled
      )
      VALUES (
        ${handle}, ${m.displayName}, ${m.affiliation}, ${m.category}, ${m.tier}, ${m.weight},
        ${m.topicHint}, ${m.readingListHint}, ${m.sourceGroupId}, true
      )
      ON CONFLICT (handle) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        affiliation = EXCLUDED.affiliation,
        category = EXCLUDED.category,
        tier = EXCLUDED.tier,
        weight = EXCLUDED.weight,
        topic_hint = EXCLUDED.topic_hint,
        reading_list_hint = EXCLUDED.reading_list_hint,
        source_group_id = EXCLUDED.source_group_id
    `;
  }
}
