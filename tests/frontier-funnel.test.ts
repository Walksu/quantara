import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSignalScore,
  DEFAULT_STAGE2_TOP_LIMIT,
  evaluateDeterministicRule,
  isPureVisionDemoCandidate,
  selectStage2TopCut,
} from "../packages/backend/src/frontier/layer2-filter.ts";
import {
  assignFinalTiers,
  computeRubricScore,
  computeTrackBonus,
  detectFastTrack,
  normalizeReadingListIds,
  normalizeTopicId,
} from "../packages/backend/src/frontier/judge.ts";
import { validatePaperSummary } from "../packages/backend/src/frontier/write-guard.ts";
import { isEligibleL1Candidate } from "../packages/backend/src/frontier/layer1-recall.ts";
import { sanitizeFactCheckResult } from "../packages/backend/src/frontier/verify.ts";
import {
  buildPaperSlug,
  detectFlagshipModelLab,
  detectLabTier,
  detectTopLabs,
  extractArxivIdsFromText,
  FRONTIER_TOPICS,
  inferPreliminaryTopic,
  isAffiliationAuthorDuplicate,
  TOPIC_QUOTAS,
} from "../packages/backend/src/frontier/taxonomy.ts";
import { isUsefulAffiliation } from "../packages/backend/src/frontier/arxiv-text.ts";
import { escapeInvalidBackslashesInStrings } from "../packages/backend/src/providers/llm.ts";
import { QUEUE_OPTIONS, QUEUES } from "../packages/backend/src/jobs/queue.ts";

test("extractArxivIdsFromText extracts canonical YYMM.NNNNN across arxiv, hf, alphaxiv", () => {
  const hay = `
    Check out https://arxiv.org/abs/2611.33468v2 and https://huggingface.co/papers/2612.01234
    plus https://www.alphaxiv.org/abs/2503.09999 and arXiv:2410.12345.
  `;
  assert.deepEqual(
    extractArxivIdsFromText(hay).sort(),
    ["2410.12345", "2503.09999", "2611.33468", "2612.01234"],
  );
});

test("detectTopLabs strictly matches real affiliations and avoids model name false positives", () => {
  const real = detectTopLabs("Google DeepMind; Stanford University; Alibaba DAMO Academy");
  assert.equal(real.isTopLab, true);
  assert.ok(real.matchedLabs.includes("Google DeepMind"));
  assert.ok(real.matchedLabs.includes("Stanford"));
  assert.ok(real.matchedLabs.includes("Alibaba Tongyi"));

  // Model names mentioned inside prose or informal tags must NOT match labs
  const falsePositive = detectTopLabs("We evaluate Qwen3-8B and DeepSeek-R1 against GPT-4o baselines");
  assert.equal(falsePositive.isTopLab, false);

  const realDeepSeek = detectTopLabs("Hangzhou DeepSeek-AI Research (@deepseek.com)");
  assert.equal(realDeepSeek.isTopLab, true);
  assert.ok(realDeepSeek.matchedLabs.includes("DeepSeek"));
});

test("isAffiliationAuthorDuplicate catches author names leaked into affiliation field", () => {
  assert.equal(
    isAffiliationAuthorDuplicate("Alice Zhang, Bob Li, Carol Wang", "Alice Zhang, Bob Li, Carol Wang, Dave Chen"),
    true,
  );
  assert.equal(
    isAffiliationAuthorDuplicate("Carnegie Mellon University, Microsoft Research", "Alice Zhang, Bob Li"),
    false,
  );
});

test("isPureVisionDemoCandidate separates pure CV demos from core LLM/World-Model works", () => {
  assert.equal(isPureVisionDemoCandidate("4D Gaussian Splatting for Dynamic Video", "cs.CV"), true);
  assert.equal(isPureVisionDemoCandidate("VideoPkg: Agentic Video Analysis Pipeline", "cs.CV"), true);
  assert.equal(isPureVisionDemoCandidate("Browser Agent with World Model Control", "cs.CV"), false);
  assert.equal(isPureVisionDemoCandidate("TMin: Post-Training Terminal Agents", "cs.AI"), false);
});

test("evaluateDeterministicRule enforces AI categories, narrow noise rules, 14-day freshness, and survey guard", () => {
  assert.equal(
    evaluateDeterministicRule({
      title: "Option Pricing via Stochastic Calculus",
      abstract: "Quantitative finance pricing.",
      primaryCategory: "q-fin.PR",
      sourceTags: ["quantara_sources"],
    }).reason,
    "off_topic_category:q-fin.PR",
  );

  assert.equal(
    evaluateDeterministicRule({
      title: "Invisible Watermarking for Generated Video",
      abstract: "Multi-bit watermark embedding.",
      primaryCategory: "cs.CV",
      sourceTags: ["hf_daily"],
    }).reason,
    "off_topic_watermark",
  );

  assert.equal(
    evaluateDeterministicRule({
      title: "Older Paper Without Date",
      abstract: "Details.",
      primaryCategory: "cs.CL",
      arxivId: "2505.01234",
      sourceTags: ["pwc"],
    }).reason,
    "stale_arxiv_id",
  );

  const twentyDaysAgo = new Date(Date.now() - 20 * 86_400_000);
  assert.equal(
    evaluateDeterministicRule({
      title: "Older Paper",
      abstract: "Details.",
      primaryCategory: "cs.AI",
      sourceTags: ["pwc"],
      publishedAt: twentyDaysAgo,
      hfUpvotes: 40,
    }).reason,
    "stale_over_14d",
  );

  assert.equal(
    evaluateDeterministicRule({
      title: "Viral Delayed Hit",
      abstract: "Details.",
      primaryCategory: "cs.AI",
      sourceTags: ["hf_daily"],
      publishedAt: twentyDaysAgo,
      hfUpvotes: 65,
    }).drop,
    false,
  );

  assert.equal(
    evaluateDeterministicRule({
      title: "A Comprehensive Survey on Reasoning Agents",
      abstract: "Across agents and RL.",
      primaryCategory: "cs.AI",
      sourceTags: ["hf_daily", "x_scholar", "alphaxiv"],
    }).drop,
    false,
  );
});

test("computeSignalScore rewards orthogonal co-occurrence and S-tier X scholar resonance", () => {
  const sTierTwo = computeSignalScore({
    sourceTags: ["x_scholar", "hf_daily"],
    hfUpvotes: 20,
    alphaxivScore: 5,
    xMentions: 2,
    xWeightedScore: 6.0,
    xSTierHits: 2,
    hasCode: true,
    isTopLab: true,
    githubStars: 100,
  });
  const lowSignal = computeSignalScore({
    sourceTags: ["hf_daily"],
    hfUpvotes: 8,
    alphaxivScore: 0,
    xMentions: 0,
    hasCode: false,
    isTopLab: false,
    githubStars: 0,
  });
  assert.ok(sTierTwo > lowSignal + 100);
});

test("computeRubricScore and detectFastTrack behave deterministically", () => {
  const highRubric = computeRubricScore({
    has_strong_baseline: { value: true, evidence: "Table 1" },
    has_ablation: { value: true, evidence: "Section 5" },
    has_quantitative_gain: { value: true, evidence: "+14.2%" },
    has_reproducible_artifact: { value: true, evidence: "github" },
    is_pure_survey_or_opinion: { value: false, evidence: "" },
    is_narrow_vertical_cv_or_domain: { value: false, evidence: "" },
  });
  assert.equal(highRubric, 100);

  const surveyRubric = computeRubricScore({
    has_strong_baseline: { value: false, evidence: "" },
    has_ablation: { value: false, evidence: "" },
    has_quantitative_gain: { value: false, evidence: "" },
    has_reproducible_artifact: { value: false, evidence: "" },
    is_pure_survey_or_opinion: { value: true, evidence: "survey" },
    is_narrow_vertical_cv_or_domain: { value: false, evidence: "" },
  });
  assert.equal(surveyRubric, 0);

  assert.equal(
    detectFastTrack({
      x_s_tier_hits: 3,
      hf_rank: 12,
      alphaxiv_score: 0,
      x_mentions: 3,
      x_handles: [],
      is_top_lab: false,
      source_tags: ["x_scholar"],
    }).isFastTrack,
    true,
  );

  assert.equal(
    detectFastTrack({
      x_s_tier_hits: 1,
      hf_rank: 4,
      alphaxiv_score: 12,
      x_mentions: 1,
      x_handles: [],
      is_top_lab: false,
      source_tags: ["hf_daily", "alphaxiv"],
    }).isFastTrack,
    true,
  );

  assert.equal(
    detectFastTrack({
      x_s_tier_hits: 0,
      hf_rank: 2,
      hf_upvotes: 46,
      alphaxiv_score: 0,
      x_mentions: 0,
      x_handles: [],
      is_top_lab: false,
      source_tags: ["hf_daily"],
    }).isFastTrack,
    true,
  );

  assert.equal(computeTrackBonus("efficiency", []), 10);
  assert.equal(computeTrackBonus("training", []), 10);
});

test("validatePaperSummary blocks fluff/machine translation and enforces 2+ quantitative points", () => {
  const bad = validatePaperSummary({
    titleZh: "代理强化学习无需样本突破",
    summaryZh: "本文具有重要意义。",
    curatorTakeZh: "研究团队开辟了新的途径。",
    keyPoints: [
      { leadZh: "方法：", bodyZh: "表现出色。" },
      { leadZh: "结果：", bodyZh: "提升了效果。" },
    ],
  });
  assert.ok(bad.length >= 4);

  const good = validatePaperSummary({
    titleZh: "TMin：低算力终端智能体强化学习与奖励作弊研究",
    summaryZh: "4 张 H100 训练 72 小时复现终端智能体后训练，TerminalBench 通过率提升 11.4%。",
    curatorTakeZh: "研究团队开源了一套仅需 4 卡 H100 的终端智能体 RL 配方，首次定位了长程命令执行中的奖励作弊模式。",
    keyPoints: [
      { leadZh: "核心机制：", bodyZh: "采用轨迹截断与过程验证器替代二值终局奖励。" },
      { leadZh: "实验规模：", bodyZh: "基于 Qwen3-8B 在 4 卡 H100 训练 72 小时，对比 GRPO 基线。" },
      { leadZh: "定量结果：", bodyZh: "TerminalBench 通过率从 24.1% 提升至 35.5%（+11.4%）。" },
      { leadZh: "局限与边界：", bodyZh: "仅在 Linux 容器沙箱验证，长上下文超过 32K 时推理延迟增长 1.8x。" },
    ],
  });
  assert.deepEqual(good, []);
});

test("buildPaperSlug generates clean URL-safe slug", () => {
  assert.equal(
    buildPaperSlug("Learning from Recurrence: Depth-Induced Preferences", "2611.33468"),
    "learning-from-recurrence-depth-induced-preferences-2611-33468",
  );
});

test("isEligibleL1Candidate blocks non-AI disciplines, stub titles, and >45d stale papers", () => {
  const now = Date.now();
  assert.equal(isEligibleL1Candidate({ title: "arXiv:2612.00001", primaryCategory: "cs.AI" }, now), false);
  assert.equal(isEligibleL1Candidate({ title: "Quantum Spin Liquids", primaryCategory: "quant-ph" }, now), false);
  assert.equal(
    isEligibleL1Candidate({ title: "Old 2018 Paper", primaryCategory: "cs.CL", publishedAt: new Date("2018-07-10") }, now),
    false,
  );
  assert.equal(
    isEligibleL1Candidate({ title: "Fresh Agent Paper", primaryCategory: "cs.AI", publishedAt: new Date(now - 5 * 86_400_000) }, now),
    true,
  );
});

test("sanitizeFactCheckResult drops leaked template placeholders and resets to passed", () => {
  const leaked = sanitizeFactCheckResult({
    status: "flagged",
    issues: [{ claim: "something", problem: "用简洁中文说明具体错误", quote_from_paper: "..." }],
  });
  assert.equal(leaked.status, "passed");
  assert.equal(leaked.issues.length, 0);

  const realError = sanitizeFactCheckResult({
    status: "flagged",
    issues: [{ claim: "提升40%", problem: "原文实验表显示仅提升 14.2%，并非 40%", quote_from_paper: "+14.2%" }],
  });
  assert.equal(realError.status, "flagged");
  assert.equal(realError.issues.length, 1);
});

test("TOPIC_QUOTAS enforces >= 5 shortlist papers and buffer >= shortlist across all 11 tracks", () => {
  assert.equal(FRONTIER_TOPICS.length, 11);
  for (const topic of FRONTIER_TOPICS) {
    const quota = TOPIC_QUOTAS[topic.id];
    assert.ok(quota, `missing quota for ${topic.id}`);
    assert.ok(quota.shortlistMax >= 5, `${topic.id} shortlistMax should be >= 5`);
    assert.ok(quota.stage2Max >= quota.shortlistMax, `${topic.id} stage2Max must cover shortlistMax`);
  }
});

test("detectLabTier distinguishes Tier 1 frontier labs vs Tier 2 universities and weights computeSignalScore", () => {
  const t1 = detectLabTier("OpenAI, Google DeepMind");
  assert.equal(t1.labTier, 1);
  assert.equal(t1.isTopLab, true);

  const t2 = detectLabTier("Stanford University, MIT CSAIL");
  assert.equal(t2.labTier, 2);
  assert.equal(t2.isTopLab, true);

  const t0 = detectLabTier("Unknown Regional College");
  assert.equal(t0.labTier, 0);
  assert.equal(t0.isTopLab, false);

  const scoreT1 = computeSignalScore({
    sourceTags: ["hf"],
    hfUpvotes: 10,
    alphaxivScore: 0,
    xMentions: 0,
    xWeightedScore: 0,
    xSTierHits: 0,
    hasCode: false,
    isTopLab: true,
    labTier: 1,
    githubStars: 0,
  });
  const scoreT2 = computeSignalScore({
    sourceTags: ["hf"],
    hfUpvotes: 10,
    alphaxivScore: 0,
    xMentions: 0,
    xWeightedScore: 0,
    xSTierHits: 0,
    hasCode: false,
    isTopLab: true,
    labTier: 2,
    githubStars: 0,
  });
  assert.equal(scoreT1 - scoreT2, 16);
});

test("inferPreliminaryTopic routes niche tracks cleanly ahead of broad agent/training terms", () => {
  assert.equal(
    inferPreliminaryTopic({ title: "KV-Cache Compression for Long-Horizon Agent Memory", primaryCategory: "cs.CL" }),
    "memory",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Mechanistic Interpretability of Jailbreak Refusals", primaryCategory: "cs.AI" }),
    "safety",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Speculative Decoding with FP4 Quantization and FlashAttention", primaryCategory: "cs.LG" }),
    "efficiency",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "SWE-Agent: Autonomous Bug Fixing at Repository Level", primaryCategory: "cs.SE" }),
    "code",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Arena Contamination Benchmark for LLM-as-a-Judge", primaryCategory: "cs.CL" }),
    "evaluation",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "GRPO with Verifiable Rewards for Policy Optimization", primaryCategory: "cs.LG" }),
    "reinforcement-learning",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Test-Time Scaling via MCTS Chain-of-Thought Search", primaryCategory: "cs.AI" }),
    "reasoning",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "OpenVLA: Vision-Language-Action World Model", primaryCategory: "cs.RO" }),
    "multimodal",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Scaling Laws for Muon Optimizer in Pretraining", primaryCategory: "cs.LG" }),
    "training",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "Computer-Use Multi-Agent Orchestration Harness", primaryCategory: "cs.AI" }),
    "agents",
  );
});

test("escapeInvalidBackslashesInStrings rescues stray LaTeX escapes in JSON strings", () => {
  const raw = String.raw`{"summary": "Gain of 12\% with $\alpha$ step and line1\nline2 \u0041"}`;
  const repaired = escapeInvalidBackslashesInStrings(raw);
  const parsed = JSON.parse(repaired) as { summary: string };
  assert.ok(parsed.summary.includes("12\\%"));
  assert.ok(parsed.summary.includes("\\alpha"));
  assert.ok(parsed.summary.includes("line1\nline2 A"));
});

test("expanded medical blacklist, dair_ai weighting, channel normalization, old-id guard, and verify filters work cleanly", () => {
  for (const title of [
    "ADAPT: Low-Dose CT Denoising via Diffusion",
    "PGR-CEUS: Contrast-Enhanced Ultrasound Video Segmentation",
    "SurgReasoner: Surgical Workflow Planning",
    "LiveCPR: Real-Time Cardiopulmonary Resuscitation Guidance",
    "FinAl: Medical Vision-Language Pretraining for EHR",
  ]) {
    assert.equal(
      evaluateDeterministicRule({ title, abstract: null, primaryCategory: "cs.CV", sourceTags: ["hf_daily"] }).reason,
      "off_topic_medical",
    );
  }

  // dair_ai gets +25; dual arxiv-track:* tags count as 1 channel (no bogus +30 co-occurrence)
  const dairScore = computeSignalScore({
    sourceTags: ["dair_ai"],
    hfUpvotes: 0,
    alphaxivScore: 0,
    xMentions: 0,
    xHandles: ["dair_ai"],
    hasCode: false,
    isTopLab: false,
    githubStars: 0,
  });
  assert.equal(dairScore, 25);

  const dupArxivTrack = computeSignalScore({
    sourceTags: ["arxiv-track:code", "arxiv-track:safety"],
    hfUpvotes: 0,
    alphaxivScore: 0,
    xMentions: 0,
    hasCode: false,
    isTopLab: false,
    githubStars: 0,
  });
  assert.equal(dupArxivTrack, 0);

  // Equal track_bonus for safety & multimodal
  assert.equal(computeTrackBonus("safety", []), 10);
  assert.equal(computeTrackBonus("multimodal", []), 10);

  // Pre-2610 old arXiv IDs are blocked at L1 even if article discoveredAt is fresh
  assert.equal(
    isEligibleL1Candidate({
      arxivId: "1807.03748",
      title: "Implicit Semantic Recovery and Matching",
      primaryCategory: "cs.CL",
      publishedAt: new Date(),
    }),
    false,
  );

  // verify.ts post-filter removes self-contradictory numbers and missing-detail nitpicks
  const noisyVerify = sanitizeFactCheckResult({
    status: "flagged",
    issues: [
      {
        claim: "在14个仓库中平均减少代码大小 58.8%",
        problem: "在14个额外的仓库中，平均减少的代码大小是58.8%，而不是58.8%。",
        quote_from_paper: "58.8%",
      },
      {
        claim: "KACoBench 得分范围为 2.42 到 5.43",
        problem: "得分范围与论文中提到的2.42到5.43不符。",
        quote_from_paper: "2.42 to 5.43",
      },
      {
        claim: "本文提出一种记忆检索架构并优于强基线。",
        problem: "未明确指出哪些具体基线模型的名称。",
        quote_from_paper: "...",
      },
    ],
  });
  assert.equal(noisyVerify.status, "passed");
  assert.equal(noisyVerify.issues.length, 0);
});

test("lab matchers, flagship model title fallback, and XML/URL/footnote affiliation cleaning work cleanly", () => {
  const mm = detectLabTier("MiniMax; Tsinghua University; Zhejiang University");
  assert.equal(mm.labTier, 1);
  assert.ok(mm.matchedLabs.includes("MiniMax"));

  const gg = detectLabTier("Google (United States), San Jose, CA");
  assert.equal(gg.labTier, 1);
  assert.ok(gg.matchedLabs.includes("Google Research"));

  const sh = detectLabTier("Shanghai Artificial Intelligence Laboratory");
  assert.equal(sh.labTier, 2);
  assert.ok(sh.matchedLabs.includes("Shanghai AI Lab"));

  assert.equal(detectFlagshipModelLab("MiniMax-M4: Efficient 2.74T MoE"), "MiniMax");
  assert.equal(detectFlagshipModelLab("Nemotron 3.5 Embed and Rerank"), "NVIDIA");
  assert.equal(detectFlagshipModelLab("Evaluating Qwen3-8B and DeepSeek-R1"), null);

  assert.equal(
    isUsefulAffiliation("organization=Beijing Institute of Technology, addressline=Zhongguancun, postcode=100081", "Alice"),
    "Beijing Institute of Technology",
  );
  assert.equal(
    isUsefulAffiliation("Stanford University vgi.stanford.edu *Part of work done when visiting Google", "Alice"),
    "Stanford University",
  );
  assert.equal(
    isUsefulAffiliation("Website Dataset Code", "Alice"),
    null,
  );
  assert.equal(
    isUsefulAffiliation(
      "Salesforce AI ResearchCode: github.com/Salesforce/BLIP3D Models & data: huggingface.co/Salesforce/BLIP3D",
      "Alice",
    ),
    "Salesforce AI Research",
  );
  assert.equal(
    evaluateDeterministicRule({
      title: "Structured Pruning of BiLSTM Sentiment Classifiers",
      abstract: null,
      primaryCategory: "cs.CL",
      sourceTags: ["hf_daily"],
    }).reason,
    "off_topic_narrow_speech",
  );
});

test("normalizeReadingListIds resolves LLM labels, slug IDs, and harness/self-improving keyword fallbacks", () => {
  assert.deepEqual(
    normalizeReadingListIds(["Harness Engineering", "Self-Improving Agents"]),
    ["harness-engineering", "self-improving-agents"],
  );
  assert.deepEqual(
    normalizeReadingListIds(["harness-engineering", "Hacker Papers"]),
    ["harness-engineering", "hacker-papers"],
  );
  assert.deepEqual(
    normalizeReadingListIds([], {
      title: "Freehand: The Bitter Lesson Comes to Agent Harnesses",
      abstract: "A runtime scaffolding for long-horizon tasks.",
    }),
    ["harness-engineering"],
  );
  assert.deepEqual(
    normalizeReadingListIds([], {
      title: "Simplicity is Enough: Self-Improving Agents via Trajectory Reflection",
      abstract: "Online self-evolving policy synthesis.",
    }),
    ["self-improving-agents"],
  );
});

test("assignFinalTiers blocks narrow vertical papers (<75), protects high-signal hits, and backfills high-score overflow", () => {
  const mkChecks = (opts?: { survey?: boolean; narrow?: boolean }) => ({
    has_strong_baseline: { value: true, evidence: "ok" },
    has_ablation: { value: true, evidence: "ok" },
    has_quantitative_gain: { value: true, evidence: "ok" },
    has_reproducible_artifact: { value: true, evidence: "ok" },
    is_pure_survey_or_opinion: { value: Boolean(opts?.survey), evidence: "ok" },
    is_narrow_vertical_cv_or_domain: { value: Boolean(opts?.narrow), evidence: "ok" },
  });

  const items = [
    // 5 normal efficiency papers filling Pass 1 quota (ranks 1..5)
    ...[82, 79, 76, 73, 70].map((s, i) => ({
      id: 100 + i,
      topicId: "efficiency",
      finalScore: s,
      signalScore: 55,
      hfUpvotes: 4,
      fastTrack: false,
      checks: mkChecks(),
    })),
    // Ranks 6 & 7 in efficiency with >= 58 should promote via overflow pool
    { id: 106, topicId: "efficiency", finalScore: 65.5, signalScore: 48, hfUpvotes: 2, fastTrack: false, checks: mkChecks() },
    { id: 107, topicId: "efficiency", finalScore: 60.2, signalScore: 45, hfUpvotes: 1, fastTrack: false, checks: mkChecks() },
    // Rank 8 below 58 stays in reserve
    { id: 108, topicId: "efficiency", finalScore: 54.0, signalScore: 40, hfUpvotes: 1, fastTrack: false, checks: mkChecks() },
    // Narrow vertical CV at 64.0 should be blocked from A-tier
    { id: 201, topicId: "multimodal", finalScore: 64.0, signalScore: 50, hfUpvotes: 3, fastTrack: false, checks: mkChecks({ narrow: true }) },
    // Narrow vertical CV at >= 75 allowed
    { id: 202, topicId: "multimodal", finalScore: 76.0, signalScore: 60, hfUpvotes: 5, fastTrack: false, checks: mkChecks({ narrow: true }) },
    // Pure survey always blocked from A-tier even at 78
    { id: 203, topicId: "agents", finalScore: 78.0, signalScore: 60, hfUpvotes: 10, fastTrack: false, checks: mkChecks({ survey: true }) },
    // High-signal protection (DejaVuBench pattern: hfUpvotes >= 15, missing experiments => finalScore 52) bypasses quota cap
    ...[71, 69, 68, 67, 66].map((s, i) => ({
      id: 300 + i,
      topicId: "evaluation",
      finalScore: s,
      signalScore: 50,
      hfUpvotes: 3,
      fastTrack: false,
      checks: mkChecks(),
    })),
    { id: 309, topicId: "evaluation", finalScore: 52.0, signalScore: 68, hfUpvotes: 21, fastTrack: false, checks: mkChecks() },
  ];

  const out = assignFinalTiers(items);
  assert.equal(out.get(106)?.tierBucket, "shortlist");
  assert.equal(out.get(106)?.promotedVia, "overflow_pool");
  assert.equal(out.get(107)?.tierBucket, "shortlist");
  assert.equal(out.get(108)?.tierBucket, "reserve");
  assert.equal(out.get(201)?.tierBucket, "reserve");
  assert.equal(out.get(202)?.tierBucket, "shortlist");
  assert.equal(out.get(203)?.tierBucket, "reserve");
  assert.equal(out.get(309)?.tierBucket, "shortlist");
  assert.equal(out.get(309)?.promotedVia, "high_signal_protection");
});

test("selectStage2TopCut backfills empty slots up to overflow cap while preserving pureCv limit", () => {
  const mk = (id: number, prelimTopic: string, signalScore: number, pureCv = false) => ({
    id,
    prelimTopic,
    signalScore,
    pureCv,
    isRo: false,
  });
  const eligible = [
    // 10 high-signal efficiency items (8 in Pass 1 + 2 overflow in Pass 2)
    ...Array.from({ length: 10 }, (_, i) => mk(i + 1, "efficiency", 70 - i)),
    // 1 low-signal item below 25 threshold should NOT enter Pass 2 backfill
    mk(99, "efficiency", 20),
    // 6 pureCv multimodal items (only 4 should pass total across Pass 1 + Pass 2)
    ...Array.from({ length: 6 }, (_, i) => mk(200 + i, "multimodal", 65 - i, true)),
  ];

  const { topSelected, cvCappedCount } = selectStage2TopCut(eligible, 20);
  const selectedIds = new Set(topSelected.map((x) => x.id));
  for (let id = 1; id <= 10; id++) {
    assert.ok(selectedIds.has(id), `efficiency overflow candidate #${id} should enter Stage 2`);
  }
  assert.equal(selectedIds.has(99), false);
  const mmPureCvSelected = topSelected.filter((x) => x.prelimTopic === "multimodal" && x.pureCv);
  assert.equal(mmPureCvSelected.length, 4);
  assert.ok(cvCappedCount >= 2);
});

test("preliminary routing redirects distillation/LoRA to training and memory benchmarks to memory", () => {
  assert.equal(
    inferPreliminaryTopic({ title: "Efficient Knowledge Distillation and LoRA Upcycling for Post-Training", primaryCategory: "cs.LG" }),
    "training",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "DejaVuBench: Evaluating Long-Horizon Experience Memory in Agents", primaryCategory: "cs.CL" }),
    "memory",
  );
  assert.equal(
    inferPreliminaryTopic({ title: "V-JEPA 2: Joint-Embedding Predictive Architectures for World Modeling", primaryCategory: "cs.CV" }),
    "world-models",
  );
  assert.equal(
    isPureVisionDemoCandidate("I-JEPA: Learning Visual Representations with Joint-Embedding Predictive Architecture", "cs.CV"),
    false,
  );
  assert.equal(normalizeTopicId("world models"), "world-models");
  assert.equal(normalizeTopicId("World Model"), "world-models");
  assert.equal(normalizeTopicId("JEPA"), "world-models");
  assert.equal(normalizeTopicId("world modeling"), "world-models");
  assert.equal(normalizeTopicId("Reinforcement Learning"), "reinforcement-learning");
  assert.equal(DEFAULT_STAGE2_TOP_LIMIT, FRONTIER_TOPICS.length * 8);
});

test("frontier review and rescue queues enforce fail-fast retryLimit=0 options", () => {
  assert.equal(QUEUES.frontierReview, "frontier.review");
  assert.equal(QUEUES.frontierRescue, "frontier.rescue");
  assert.equal(QUEUE_OPTIONS[QUEUES.frontierReview]?.retryLimit, 0);
  assert.equal(QUEUE_OPTIONS[QUEUES.frontierRescue]?.retryLimit, 0);
});
