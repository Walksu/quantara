import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import {
  executeInSandbox,
  inspectAstCode,
} from "@aihot/backend/agent/index";
import {
  recordInterviewSimulation,
  getSimulationById,
  listSimulationsByInterview,
  getApprovedById,
  updateSimulationOutput,
} from "@aihot/backend/interviews/store";

test("CodeAct Sandbox, AST Inspector & Algorithm Simulations (代码沙箱、AST审计与访谈推演)", async (t) => {
  const createdInterviewIds: string[] = [];

  t.after(async () => {
    for (const id of createdInterviewIds) {
      await sql`DELETE FROM interviews WHERE id = ${id}`.catch(() => {});
    }
    await closeDb();
  });

  await t.test("CodeAct Sandbox executes isolated simulation and produces structured results", async () => {
    const simulationCode = `
      function simulate(params) {
        const batchSize = params.batchSize || 1;
        const seqLen = params.seqLen || 128;
        const speculativeSteps = params.speculativeSteps || 3;
        
        // 推测解码命中率随步长指数衰减模拟
        const acceptRate = Math.max(0.2, 0.95 - speculativeSteps * 0.12);
        const baselineLatency = seqLen * 0.15;
        const speculativeLatency = (seqLen / (1 + speculativeSteps * acceptRate)) * 0.15 + (speculativeSteps * 1.5);
        const speedup = Number((baselineLatency / speculativeLatency).toFixed(2));
        
        console.log("Simulating with batchSize:", batchSize, "acceptRate:", acceptRate);

        return {
          batchSize,
          speculativeSteps,
          acceptRate: Number(acceptRate.toFixed(3)),
          speedup,
          effectiveTokensPerSec: Math.round(batchSize * (1000 / (speculativeLatency / seqLen))),
        };
      }
    `;

    const res = await executeInSandbox({
      code: simulationCode,
      parameters: { batchSize: 8, seqLen: 512, speculativeSteps: 4 },
      timeoutMs: 2000,
    });

    assert.equal(res.success, true);
    assert.ok(res.result);
    const output = res.result as any;
    assert.equal(output.batchSize, 8);
    assert.equal(output.speculativeSteps, 4);
    assert.ok(typeof output.speedup === "number");
    assert.ok(res.logs.length > 0);
    assert.ok(res.logs[0].includes("Simulating with batchSize: 8"));
  });

  await t.test("CodeAct Sandbox enforces security boundaries and timeout limits", async () => {
    // 1. 尝试访问敏感全局变量或执行恶意模块
    const maliciousCode = `
      function simulate() {
        return {
          hasProcess: typeof process !== "undefined",
          hasRequire: typeof require !== "undefined",
          hasFs: typeof fs !== "undefined",
        };
      }
    `;
    const resSec = await executeInSandbox({ code: maliciousCode });
    assert.equal(resSec.success, true);
    const secResult = resSec.result as any;
    assert.equal(secResult.hasProcess, false);
    assert.equal(secResult.hasRequire, false);
    assert.equal(secResult.hasFs, false);

    // 2. 无限死循环超时拦截保护
    const infiniteLoopCode = `
      function simulate() {
        while (true) {}
      }
    `;
    const resTimeout = await executeInSandbox({
      code: infiniteLoopCode,
      timeoutMs: 300,
    });
    assert.equal(resTimeout.success, false);
    assert.ok(resTimeout.error);
    assert.ok(resTimeout.error.includes("timed out") || resTimeout.error.includes("Script execution timed out"));
  });

  await t.test("ast_inspector analyzes syntax tree, complexity and operator signatures", () => {
    const code = `
      // Paged Attention simulation kernel
      function pagedAttentionScheduler(kvBlocks, batchSize) {
        let allocated = 0;
        if (batchSize > 32) {
          allocated = kvBlocks * 16;
        } else if (batchSize > 8) {
          allocated = kvBlocks * 8;
        } else {
          allocated = kvBlocks * 4;
        }
        for (let i = 0; i < batchSize; i++) {
          console.log(i);
        }
        return allocated;
      }
    `;

    const report = inspectAstCode(code, "javascript");
    assert.equal(report.language, "javascript");
    assert.ok(report.functions.includes("pagedAttentionScheduler"));
    assert.ok(report.approximateComplexity >= 4); // if, else if, else, for
    assert.equal(report.detectedPatterns.hasLoops, true);
    assert.ok(
      report.mlOperatorSignatures.some((sig) => sig.includes("Paged Memory") || sig.includes("Attention"))
    );
    assert.equal(report.safetyWarnings.length, 0);

    // 测试危险模式预警
    const unsafeCode = `eval("console.log(1)"); process.exit(0);`;
    const unsafeReport = inspectAstCode(unsafeCode, "javascript");
    assert.ok(unsafeReport.safetyWarnings.length >= 2);
  });

  await t.test("Database stores and retrieves algorithm simulations for interviews", async () => {
    const testInterviewId = `test_inv_${Date.now()}`;
    createdInterviewIds.push(testInterviewId);

    // 插入测试访谈
    await sql`
      INSERT INTO interviews (
        id, source_id, video_id, title, channel_name, interviewee,
        published_at, status, description, thumbnail_url
      ) VALUES (
        ${testInterviewId}, 'src_radar', ${`vid_${Date.now()}`},
        '解密深度推理架构与推测解码优化', 'Quantara 顶级访谈', '特邀科学家',
        now(), 'approved', '本期专访围绕推测解码的实际显存与吞吐展开深度讨论。',
        'https://example.com/thumb.jpg'
      )
    `;

    // 录入仿真模型
    const simulation = await recordInterviewSimulation({
      interviewId: testInterviewId,
      title: "两阶段推测解码批处理加速仿真",
      intuitionZh: "小模型验证通过率在序列超过 2k 时开始断崖式下跌，必须引入动态窗口。",
      theoryBreakdownZh: "基于拒绝采样的推测解码在多步投机下，期望接收长度随步数并非线性提升。",
      language: "javascript",
      codeSnippet: `function simulate(p) { return { acceptedTokens: p.steps * 0.7 }; }`,
      defaultParameters: { steps: 4 },
      parameterSchema: [
        { name: "steps", label: "推测步长", type: "number", default: 4, min: 1, max: 10 },
      ],
      benchmarkConclusion: "在长上下文下建议锁定 steps = 2~3，避免验证开销反噬吞吐。",
      executedOutput: { acceptedTokens: 2.8 },
    });

    assert.ok(simulation.id.startsWith("sim_"));
    assert.equal(simulation.interviewId, testInterviewId);
    assert.equal(simulation.title, "两阶段推测解码批处理加速仿真");

    // 检索与聚合验证
    const approved = await getApprovedById(testInterviewId);
    assert.ok(approved);
    assert.equal(approved.simulations?.length, 1);
    assert.equal(approved.simulations?.[0].id, simulation.id);
    assert.deepEqual(approved.simulations?.[0].executedOutput, { acceptedTokens: 2.8 });

    // 更新输出
    await updateSimulationOutput(simulation.id, { acceptedTokens: 3.5, tuned: true });
    const fetched = await getSimulationById(simulation.id);
    assert.ok(fetched);
    assert.deepEqual(fetched.executedOutput, { acceptedTokens: 3.5, tuned: true });
  });
});
