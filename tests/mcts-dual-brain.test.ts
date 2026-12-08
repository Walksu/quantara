import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MCTSHypothesisEngine,
  HypothesisTreeNode,
  evaluatePrmScore,
  generateInitialHypotheses,
  sanitizeHtmlToFacts,
  fastScanCodeSignatures,
  fastRepairJson,
  DualBrainOrchestrator,
  extractLatexAssumptions,
  extractAsymptoticComplexities,
  extractRestrictedConditions,
  auditArxivPaper,
} from "@aihot/backend/agent/index";

test("MCTS Hypothesis Search, Dual-Brain Architecture & ArXiv Formula Auditor (智能体树搜索、双脑协同与学术审计)", async (t) => {
  await t.test("MCTS Engine correctly builds tree, evaluates PRM, prunes unviable branches, and synthesizes report", async () => {
    const claim = "某团队宣称开源全新 FP4 零损耗微内核，推理吞吐达到 vLLM 5.2x";
    const engine = new MCTSHypothesisEngine(claim, {
      maxDepth: 3,
      stepBudget: 8,
      pruneThreshold: 0.35,
    });

    assert.equal(engine.root.id, "node_root");
    assert.equal(engine.root.statementZh, claim);
    assert.equal(engine.root.visits, 0);

    // 1. 验证三权分立先验假设生成
    const initialHypotheses = generateInitialHypotheses(claim);
    assert.equal(initialHypotheses.length, 3);
    assert.ok(initialHypotheses.some((h) => h.type === "breakthrough"));
    assert.ok(initialHypotheses.some((h) => h.type === "engineering_compromise"));
    assert.ok(initialHypotheses.some((h) => h.type === "benchmark_overfit"));

    // 2. 展开根节点
    const children = engine.expand(engine.root, initialHypotheses);
    assert.equal(children.length, 3);
    assert.equal(engine.root.status, "expanded");

    // 3. 验证 UCT 选择机制
    const selected = engine.select(engine.root);
    assert.ok(selected);
    assert.equal(selected.parentId, "node_root");

    // 4. 验证 PRM 过程奖励模型与剪枝机制
    const breakthroughNode = children.find((c) => c.hypothesisType === "breakthrough")!;
    // 突破论在弱证据下评分受挫
    const prmResultLow = engine.evaluateAndPrune(
      breakthroughNode,
      0.25, // 弱证据
      "官方代码中并未开放核心 Triton 汇编，外部无法复现 5.2x 标称加速"
    );
    assert.ok(prmResultLow.pruned);
    assert.equal(breakthroughNode.status, "pruned");
    assert.ok(breakthroughNode.pruneReason?.includes("停止算力浪费"));

    // 工程妥协论在高证据下确立
    const compromiseNode = children.find((c) => c.hypothesisType === "engineering_compromise")!;
    const prmResultHigh = engine.evaluateAndPrune(
      compromiseNode,
      0.85, // 强证据
      "社区独立复现证实，仅在 Batch Size <= 2 时加速显著，并发上升后锁竞争严重"
    );
    assert.ok(!prmResultHigh.pruned);
    assert.equal(compromiseNode.status, "confirmed");

    // 5. 反向传播回溯更新
    engine.backpropagate(compromiseNode, compromiseNode.prmScore);
    assert.equal(compromiseNode.visits, 1);
    assert.equal(engine.root.visits, 1);
    assert.ok(engine.root.totalValue > 0);

    // 6. 运行全流程搜索并生成学术终审通报
    const searchResult = await engine.runFullSearch((n) => ({
      strength: n.hypothesisType === "engineering_compromise" ? 0.82 : n.hypothesisType === "breakthrough" ? 0.28 : 0.65,
      evidence: "社区基准评测事实数据",
    }));
    assert.ok(searchResult.totalNodesExplored >= 3);
    assert.ok(searchResult.prunedNodesCount >= 1);
    assert.ok(searchResult.bestHypothesis);
    assert.ok(searchResult.bestHypothesis.prmScore >= 0.5);
    assert.ok(searchResult.synthesisReportZh.includes("MCTS 树状多假设探索通报"));
    assert.ok(searchResult.synthesisReportZh.includes("终审裁决"));
  });

  await t.test("System 1 Fast Reactors: HTML text purification, AST signatures & JSON self-repair", () => {
    // 1. 测试 HTML 降噪提纯
    const rawHtml = `
      <nav><a href="/home">Home</a><a href="/login">Login</a></nav>
      <div class="ad-banner">Click here for free GPU credits!</div>
      <article>
        <h1>Flash-Kernel 3.0 Release</h1>
        <p>We achieved 3.8x speedup on H100 with latency 14.2ms. The memory consumption is 4.5GB.</p>
        <p>This is a major breakthrough that outperforms existing baseline by solving memory wall bottlenecks.</p>
        <p>Supports FP8 and FP4 execution in PagedAttention kernels with CUDA 12.4.</p>
      </article>
      <footer>Copyright 2026</footer>
    `;

    const facts = sanitizeHtmlToFacts(rawHtml, "HuggingFace_News");
    assert.ok(facts.length >= 2);
    // 验证导航与页脚被剔除
    assert.ok(!facts.some((f) => f.content.includes("Click here for free GPU")));
    // 验证量化指标被提取
    const metricFact = facts.find((f) => f.category === "metric_data");
    assert.ok(metricFact);
    assert.ok(metricFact.content.includes("3.8x") || metricFact.content.includes("14.2ms") || metricFact.content.includes("4.5GB"));
    // 验证硬件架构特征被提取
    const hwFact = facts.find((f) => f.category === "hardware_constraint");
    assert.ok(hwFact);
    assert.ok(hwFact.content.includes("H100") || hwFact.content.includes("FP8") || hwFact.content.includes("PagedAttention"));

    // 2. 测试快速代码 AST 签名扫描
    const mockPythonCode = `
      import torch
      import triton
      import triton.language as tl
      from vllm.attention import PagedAttention

      @triton.jit
      def _fused_gemm_kernel(a_ptr, b_ptr, c_ptr, M, N, K, stride_am, stride_ak):
          pass
    `;
    const codeFacts = fastScanCodeSignatures(mockPythonCode);
    assert.ok(codeFacts.length >= 2);
    const importFact = codeFacts.find((f) => f.sourceName === "AST_Imports");
    assert.ok(importFact && importFact.content.includes("triton"));
    const kernelFact = codeFacts.find((f) => f.sourceName === "AST_Kernels");
    assert.ok(kernelFact && kernelFact.content.includes("_fused_gemm_kernel"));

    // 3. 测试毫秒级 JSON 格式自修复 (免重调大模型)
    const malformedJson = `
      Here is the agent output:
      {
        'verdict': "corroborated",
        confidence: 0.88,
        features: ["fast", "scalable",],
      }
      End of JSON.
    `;
    const repaired = fastRepairJson<{ verdict: string; confidence: number; features: string[] }>(
      malformedJson,
      { verdict: "fallback", confidence: 0, features: [] }
    );
    assert.equal(repaired.verdict, "corroborated");
    assert.equal(repaired.confidence, 0.88);
    assert.equal(repaired.features.length, 2);
  });

  await t.test("Dual-Brain Orchestrator: System 1 + System 2 end-to-end token and latency savings", async () => {
    const orchestrator = new DualBrainOrchestrator();

    const sampleLongText = "A".repeat(6000) + " FlashAttention-3 achieves 2.4x speedup on H100 with 18ms latency. Breakthrough in FP8 tensor cores. " + "B".repeat(6000);

    const result = await orchestrator.runDualBrainPipeline({
      topic: "FlashAttention-3 工业级落地实测",
      rawTexts: [
        { text: sampleLongText, source: "Research_Blog" },
      ],
      codeSnippets: [
        "import triton\ndef paged_kernel(): pass",
      ],
    });

    assert.ok(result.purifiedFacts.length >= 2);
    assert.ok(result.metrics.rawTokensReceived > 3000);
    assert.ok(result.metrics.purifiedTokensForSystem2 < 300);
    // 验证高比例 Token 成本节省
    assert.ok(result.metrics.tokenSavingsPercent > 80);
    assert.ok(result.metrics.system1LatencyMs >= 0);
    assert.ok(result.system2VerdictZh.includes("系统 2 审慎认知裁决"));
  });

  await t.test("ArXiv Formula and Hidden Assumption Extractor audits LaTeX paper", () => {
    const mockLatexPaper = `
      \\documentclass{article}
      \\begin{document}
      \\title{Zero-Latency Speculative Decoding via Asynchronous Verification}
      
      We propose an asynchronous speculation framework with \\mathcal{O}(N) time complexity.
      
      \\begin{assumption}[Network Idealization]
      We assume that inter-node communication latency is zero and bandwidth is infinite.
      \\end{assumption}

      Under the assumption that batch size is bounded by 4, the queue never overflows.
      
      The empirical evaluation was conducted on a single GPU without flash attention baselines.
      \\end{document}
    `;

    const report = auditArxivPaper({
      latexContent: mockLatexPaper,
      paperTitle: "Zero-Latency Speculative Decoding via Asynchronous Verification",
      arxivId: "2402.99999",
    });

    assert.equal(report.paperTitle, "Zero-Latency Speculative Decoding via Asynchronous Verification");
    assert.equal(report.arxivId, "2402.99999");
    assert.ok(report.hiddenAssumptions.length >= 2);

    // 验证关键假设严重度评级
    const criticalAssumption = report.hiddenAssumptions.find((a) => a.severity === "critical");
    assert.ok(criticalAssumption);
    assert.ok(criticalAssumption.assumption.includes("zero") || criticalAssumption.assumption.includes("infinite"));

    // 验证大 O 隐藏项检测
    assert.ok(report.asymptoticFormulas.length >= 1);
    assert.ok(report.asymptoticFormulas[0].hiddenOverhead.includes("分布式多机"));

    // 验证限制条件提取
    assert.ok(report.restrictedConditions.some((c) => c.includes("单卡") || c.includes("Batch Size")));

    // 验证风险评分
    assert.ok(report.epistemicRiskScore >= 50);
    assert.ok(report.auditSummaryZh.includes("认识论隐性风险指数"));
  });
});
