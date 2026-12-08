/**
 * 硬核底层工具：ast_inspector (源码 AST 与核心算子特征审计器)
 * 
 * 核心职能：
 * 1. 静态拆解代码架构拓扑：类、函数/方法签名、分支圈复杂度；
 * 2. 深度安全模式扫描：拦截 eval/child_process/进程退出等恶意危险指令；
 * 3. 核心大模型与分布式算子签名探测 (CUDA / Attention / Paged KV / Pipeline / Scheduler)。
 */

import type { AgentTool } from "../kernel/types.ts";

export interface AstInspectionReport {
  language: string;
  linesOfCode: {
    total: number;
    code: number;
    comments: number;
  };
  functions: string[];
  classes: string[];
  approximateComplexity: number; // 圈复杂度近似值
  detectedPatterns: {
    hasAsync: boolean;
    hasRecursion: boolean;
    hasLoops: boolean;
    hasConcurrency: boolean;
  };
  mlOperatorSignatures: string[];
  safetyWarnings: string[];
}

/**
 * 静态解析审计代码
 */
export function inspectAstCode(
  code: string,
  language: string = "javascript"
): AstInspectionReport {
  const lines = code.split("\n");
  const total = lines.length;
  let comments = 0;
  let codeLines = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith("//") ||
      trimmed.startsWith("/*") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("#")
    ) {
      comments++;
    } else {
      codeLines++;
    }
  }

  // 1. 函数与类提取
  const functions: string[] = [];
  const classes: string[] = [];

  // JS/TS function / class match
  const fnMatches = code.matchAll(/(?:function\s+([a-zA-Z0-9_$]+)|(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|def\s+([a-zA-Z0-9_]+)\s*\()/g);
  for (const m of fnMatches) {
    const fnName = m[1] || m[2] || m[3];
    if (fnName && !functions.includes(fnName)) {
      functions.push(fnName);
    }
  }

  const classMatches = code.matchAll(/class\s+([a-zA-Z0-9_$]+)/g);
  for (const m of classMatches) {
    if (m[1] && !classes.includes(m[1])) {
      classes.push(m[1]);
    }
  }

  // 2. 圈复杂度估计 (分支语句计数 + 1)
  const branchMatches = code.match(
    /\b(if|else if|for|while|case|catch|\?\s*[^:]+:|&&|\|\||elif)\b/g
  );
  const approximateComplexity = (branchMatches ? branchMatches.length : 0) + 1;

  // 3. 行为模式分析
  const hasAsync = /\b(async|await|Promise)\b/.test(code);
  const hasLoops = /\b(for|while|do)\b/.test(code);
  const hasConcurrency = /\b(Promise\.all|worker_threads|multiprocessing|threading|concurrent)\b/.test(code);
  let hasRecursion = false;
  for (const fn of functions) {
    const regex = new RegExp(`\\b${fn}\\s*\\(`, "g");
    const count = (code.match(regex) || []).length;
    if (count > 1) {
      hasRecursion = true;
      break;
    }
  }

  // 4. ML / 系统算子签名探测
  const mlOperatorSignatures: string[] = [];
  const ML_KEYWORDS = [
    { key: "attention", label: "Attention Mechanism (注意力计算)" },
    { key: "paged", label: "Paged Memory / KV Cache (分页显存管理)" },
    { key: "speculative", label: "Speculative Decoding (推测解码)" },
    { key: "matmul", label: "Matrix Multiplication (矩阵乘)" },
    { key: "softmax", label: "Softmax Normalization (归一化)" },
    { key: "quantize", label: "Quantization / FP4 / INT8 (模型量化)" },
    { key: "cuda", label: "CUDA Acceleration (显卡加速)" },
    { key: "triton", label: "Triton Compiler (Triton 算子)" },
    { key: "scheduler", label: "Continuous Batching Scheduler (连续批调度)" },
  ];

  const codeLower = code.toLowerCase();
  for (const kw of ML_KEYWORDS) {
    if (codeLower.includes(kw.key)) {
      mlOperatorSignatures.push(kw.label);
    }
  }

  // 5. 危险安全模式探测
  const safetyWarnings: string[] = [];
  const UNSAFE_PATTERNS = [
    { pattern: /\beval\s*\(/, warn: "使用了 eval 动态执行代码" },
    { pattern: /\bFunction\s*\(/, warn: "使用了 Function 构造器动态编译" },
    { pattern: /\bchild_process\b/, warn: "尝试引用外部子进程模块" },
    { pattern: /\b(process\.exit|process\.kill)\b/, warn: "尝试主动终止宿主进程" },
    { pattern: /\b(__proto__|prototype\.constructor)\b/, warn: "存在潜在的原型污染风险" },
    { pattern: /\b(fs\.rm|fs\.unlink|shutil\.rmtree)\b/, warn: "存在文件系统删除风险" },
  ];

  for (const p of UNSAFE_PATTERNS) {
    if (p.pattern.test(code)) {
      safetyWarnings.push(p.warn);
    }
  }

  return {
    language,
    linesOfCode: { total, code: codeLines, comments },
    functions,
    classes,
    approximateComplexity,
    detectedPatterns: {
      hasAsync,
      hasRecursion,
      hasLoops,
      hasConcurrency,
    },
    mlOperatorSignatures,
    safetyWarnings,
  };
}

/**
 * 注册为标准 ReAct Agent 工具
 */
export const astInspectorTool: AgentTool = {
  name: "ast_inspector",
  description:
    "静态分析代码 AST 语法结构与算子特征。提取函数与类定义、圈复杂度、架构并发模式、ML 核心算子签名及安全性排查。",
  definition: {
    type: "function",
    function: {
      name: "ast_inspector",
      description: "静态代码 AST 语法分析与算子审计工具",
      parameters: {
        type: "object",
        properties: {
          code: {
            type: "string",
            description: "需要审计的源码或伪代码文本",
          },
          language: {
            type: "string",
            enum: ["javascript", "typescript", "python"],
            description: "编程语言类型，默认 javascript",
          },
        },
        required: ["code"],
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const code = String(args.code ?? "");
    const language = String(args.language ?? "javascript");
    if (!code.trim()) {
      return { error: "Code content cannot be empty" };
    }
    return inspectAstCode(code, language);
  },
};
