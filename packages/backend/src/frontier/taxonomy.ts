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
];

export const FRONTIER_TOPIC_MAP = new Map<string, FrontierTopicMeta>(
  FRONTIER_TOPICS.map((t) => [t.id, t]),
);

export const FRONTIER_READING_LISTS: FrontierReadingListMeta[] = [
  { id: "harness-engineering", labelEn: "Harness Engineering Paper Collection", labelZh: "Harness 工程与智能体架构合集" },
  { id: "self-improving-agents", labelEn: "Self-Improving Agents", labelZh: "自我进化智能体" },
  { id: "hacker-papers", labelEn: "Hacker Papers", labelZh: "极客硬核论文" },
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
export function detectTopLabs(affiliationText: string): { isTopLab: boolean; matchedLabs: string[] } {
  if (!affiliationText) return { isTopLab: false, matchedLabs: [] };
  const matched: string[] = [];
  for (const m of TOP_LAB_MATCHERS) {
    if (m.pattern.test(affiliationText)) matched.push(m.label);
  }
  return { isTopLab: matched.length > 0, matchedLabs: matched };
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

  // [10] Multimodal (13)
  s("sainingxie", "谢赛宁 (Saining Xie)", "NYU", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("drfeifei", "Fei-Fei Li (李飞飞)", "Stanford / World Labs", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("theworldlabs", "World Labs", "World Labs", "lab", "A", "multimodal", "x-frontier-10-multimodal"),
  s("ylecun", "Yann LeCun", "NYU / AMI Labs", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
  s("DrJimFan", "Jim Fan", "NVIDIA GEAR", "researcher", "S", "multimodal", "x-frontier-10-multimodal"),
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
