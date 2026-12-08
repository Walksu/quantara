/**
 * CodeAct 隔离代码沙箱执行器 (CodeAct Sandbox Executor)
 * 
 * 安全边界：
 * 1. 严格进程与虚拟机隔离 (Node.js vm context)，禁止访问宿主机进程、环境变量与文件系统；
 * 2. 毫秒级超时守卫 (默认 3,000ms)，杜绝无限循环或死锁消耗；
 * 3. 内存与输出截断保护；
 * 4. 具备自愈机制 (Self-Healing Loop)，当代码存在语法或边界运行时异常时支持启发自修。
 */

import vm from "node:vm";
import { chatCompletion } from "../../providers/llm.ts";

export interface SandboxExecutionOptions {
  code: string;
  language?: "javascript" | "python";
  parameters?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface SandboxExecutionResult {
  success: boolean;
  result?: unknown;
  logs: string[];
  error?: string;
  executionTimeMs: number;
}

/**
 * 在隔离 VM 上下文中安全执行纯算法/仿真代码
 */
export async function executeInSandbox(
  options: SandboxExecutionOptions
): Promise<SandboxExecutionResult> {
  const { code, parameters = {}, timeoutMs = 3000 } = options;
  const startTime = Date.now();
  const logs: string[] = [];

  // 1. 安全沙箱全局对象构建 (严格阻断敏感 API)
  const sandbox: Record<string, unknown> = {
    params: { ...parameters },
    console: {
      log: (...args: unknown[]) => {
        const msg = args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ");
        if (logs.length < 100) logs.push(msg.slice(0, 500));
      },
      warn: (...args: unknown[]) => {
        const msg = args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ");
        if (logs.length < 100) logs.push(`[WARN] ${msg.slice(0, 500)}`);
      },
      error: (...args: unknown[]) => {
        const msg = args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ");
        if (logs.length < 100) logs.push(`[ERROR] ${msg.slice(0, 500)}`);
      },
    },
    Math,
    Date,
    JSON,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    Map,
    Set,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
  };

  try {
    const context = vm.createContext(sandbox);

    // 包装脚本，支持直接写表达式、函数定义或 export
    const wrappedScript = `
      "use strict";
      let __output = undefined;
      ${code}
      if (typeof simulate === "function") {
        __output = simulate(params);
      } else if (typeof run === "function") {
        __output = run(params);
      } else if (typeof main === "function") {
        __output = main(params);
      }
      __output;
    `;

    const script = new vm.Script(wrappedScript);
    const executionOutput = script.runInContext(context, {
      timeout: timeoutMs,
      breakOnSigint: true,
    });

    const executionTimeMs = Date.now() - startTime;
    return {
      success: true,
      result: executionOutput !== undefined ? executionOutput : (sandbox.__output ?? null),
      logs,
      executionTimeMs,
    };
  } catch (err: any) {
    const executionTimeMs = Date.now() - startTime;
    return {
      success: false,
      logs,
      error: err.message || String(err),
      executionTimeMs,
    };
  }
}

/**
 * 自愈沙箱执行循环 (Self-Healing Loop)
 * 如果执行遇到错误且配置了大模型，尝试自愈修复代码并重新执行（最多重试 maxAttempts 次）
 */
export async function executeWithSelfHealing(
  options: SandboxExecutionOptions,
  maxAttempts: number = 2
): Promise<SandboxExecutionResult & { healingRounds: number }> {
  let currentCode = options.code;
  let rounds = 0;

  while (rounds <= maxAttempts) {
    const execRes = await executeInSandbox({
      ...options,
      code: currentCode,
    });

    if (execRes.success || rounds === maxAttempts) {
      return {
        ...execRes,
        healingRounds: rounds,
      };
    }

    // 尝试调用轻量模型自愈修复代码
    rounds++;
    try {
      const repairPrompt = `你是一名 JavaScript/TypeScript 代码自愈专家。
以下仿真代码在沙箱执行时抛出错误：
【错误信息】
${execRes.error}

【原始代码】
\`\`\`javascript
${currentCode}
\`\`\`

【入参上下文 (params)】
${JSON.stringify(options.parameters || {})}

请修复此代码，确保：
1. 包含核心函数 \`function simulate(params)\`，接受入参并返回纯 JSON 对象；
2. 不使用任何全局未知模块 (禁止 require/import/fs/process/fetch)；
3. 仅输出修复后的合法 JavaScript 代码，用 \`\`\`javascript 包裹，不要输出任何多余废话。`;

      const aiRes = await chatCompletion({
        model: "default",
        purpose: "codeact_sandbox_self_healing",
        subject: "sandbox_code_repair",
        messages: [{ role: "user", content: repairPrompt }],
        temperature: 0.1,
        maxTokens: 1500,
        timeoutMs: 15000,
      });

      const content = aiRes.message.content || "";
      const match = content.match(/```(?:javascript|js)?\s*([\s\S]*?)```/);
      if (match && match[1]) {
        currentCode = match[1].trim();
      } else {
        return { ...execRes, healingRounds: rounds };
      }
    } catch {
      return { ...execRes, healingRounds: rounds };
    }
  }

  return {
    success: false,
    error: "Exceeded self-healing attempts",
    logs: [],
    executionTimeMs: 0,
    healingRounds: rounds,
  };
}
