import { chatCompletion } from "../../providers/llm.ts";
import type {
  AgentContext,
  AgentExecutionResult,
  AgentLoopOptions,
  AgentTool,
  LlmToolCallMessage,
  StepTrace,
  ToolCallTrace,
} from "./types.ts";

/**
 * 原生 ReAct 智能体循环状态机 (移植自 dsh 核心驱动架构)
 * 循环迭代: Thought -> Tool Call -> Tool Result (Observation) -> Reflection -> Final Answer
 */
export async function runAgentLoop<T = string>(
  systemPrompt: string,
  userGoal: string,
  tools: AgentTool[],
  opts: AgentLoopOptions
): Promise<AgentExecutionResult<T>> {
  const startTime = Date.now();
  const modelKey = opts.model || "default";
  const maxSteps = opts.maxSteps ?? 4;
  const timeoutMs = opts.timeoutMs ?? 60000;
  const temperature = opts.temperature ?? 0.2;

  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const toolSchemas = tools.map((t) => t.definition);

  const messages: LlmToolCallMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userGoal },
  ];

  const traces: StepTrace[] = [];
  let currentStep = 0;

  while (currentStep < maxSteps) {
    currentStep++;
    const stepContext: AgentContext = {
      taskId: opts.taskId,
      step: currentStep,
    };

    const remainingTimeout = Math.max(5000, timeoutMs - (Date.now() - startTime));

    // 1. 发起 LLM 推理请求 (统一经由 paidRequest 预算追踪与模型分流)
    let message: { role: string; content?: string; tool_calls?: any[] };
    try {
      const completionResult = await chatCompletion({
        model: modelKey,
        purpose: "agent_react_loop_step",
        subject: opts.taskId || "agent_task",
        messages,
        tools: toolSchemas.length > 0 ? toolSchemas : undefined,
        toolChoice: toolSchemas.length > 0 ? "auto" : undefined,
        temperature,
        timeoutMs: remainingTimeout,
      });
      message = completionResult.message;
    } catch (err: any) {
      throw new Error(`Agent loop step ${currentStep} LLM call failed: ${err.message}`);
    }

    let toolCalls = message.tool_calls;

    // 智能容错：部分国内大模型 (如 GLM-4, DeepSeek) 在复杂指令下会将工具调用输出为纯文本 (如 "tool_name\n{...}")
    if ((!toolCalls || toolCalls.length === 0) && message.content) {
      const text = message.content.trim();
      for (const [toolName] of toolMap.entries()) {
        if (text.startsWith(toolName) || text.includes(`"${toolName}"`) || text.includes(`'${toolName}'`)) {
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsedArgs = JSON.parse(jsonMatch[0]);
              toolCalls = [{
                id: `call_parsed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                type: "function",
                function: {
                  name: toolName,
                  arguments: JSON.stringify(parsedArgs.items ? parsedArgs : (parsedArgs.arguments || parsedArgs)),
                },
              }];
              break;
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    }

    // 2. 如果模型未发起工具调用，说明已形成最终研判结论，结束循环
    if (!toolCalls || toolCalls.length === 0) {
      const finalContent = message.content || "";
      traces.push({
        step: currentStep,
        thought: finalContent,
        toolCalls: [],
      });

      let structuredOutput: T | undefined;
      try {
        const jsonMatch = finalContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          structuredOutput = JSON.parse(jsonMatch[0]) as T;
        }
      } catch {
        // Not structured JSON, leave as undefined
      }

      return {
        finalContent,
        structuredOutput,
        traces,
        iterations: currentStep,
        success: true,
        totalLatencyMs: Date.now() - startTime,
      };
    }

    // 3. 记录模型发起的工具调用响应到对话上下文
    messages.push({
      role: "assistant",
      content: message.content,
      tool_calls: toolCalls,
    });

    const stepTraces: ToolCallTrace[] = [];

    // 4. 并行执行工具调用 (移植自 dsh 的并发调度流水线与容错机制)
    const toolExecutions = toolCalls.map(async (tc: any) => {
      const toolName = tc.function?.name;
      const rawArgs = tc.function?.arguments;
      let parsedArgs: Record<string, unknown> = {};

      try {
        parsedArgs = typeof rawArgs === "string" ? JSON.parse(rawArgs) : (rawArgs || {});
      } catch {
        parsedArgs = { raw: rawArgs };
      }

      const tool = toolMap.get(toolName);
      const toolStart = Date.now();
      let output: unknown;

      if (!tool) {
        output = { error: `Tool '${toolName}' is not available.` };
      } else {
        try {
          output = await Promise.race([
            tool.execute(parsedArgs, stepContext),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error(`Tool '${toolName}' execution timeout (15s)`)), 15000)
            ),
          ]);
        } catch (err: any) {
          output = { error: `Tool execution failed: ${err.message}` };
        }
      }

      const latencyMs = Date.now() - toolStart;
      stepTraces.push({
        id: tc.id,
        name: toolName,
        arguments: parsedArgs,
        output,
        latencyMs,
      });

      return {
        role: "tool" as const,
        tool_call_id: tc.id,
        content: typeof output === "string" ? output : JSON.stringify(output),
      };
    });

    const toolResults = await Promise.all(toolExecutions);
    messages.push(...toolResults);

    traces.push({
      step: currentStep,
      thought: message.content || undefined,
      toolCalls: stepTraces,
    });
  }

  // 5. 循环轮数达到上限，强制要求模型汇总已收集的所有证据给出结论
  messages.push({
    role: "user",
    content: "已达到调查步数上限。请立即基于目前所有检索到的证据和信息，给出最终的核查研判结论。注意：必须严格按照初始约定的 JSON 结构输出，不要输出任何非 JSON 的附加解释或道歉文字。",
  });

  let finalContent = "调查步数达到上限，基于现有证据暂无法完全核实。";
  try {
    const finalResult = await chatCompletion({
      model: modelKey,
      purpose: "agent_react_loop_synthesis",
      subject: opts.taskId || "agent_task",
      messages,
      temperature: 0.1,
      timeoutMs: Math.max(5000, timeoutMs - (Date.now() - startTime)),
    });
    if (finalResult.message.content) {
      finalContent = finalResult.message.content;
    }
  } catch (err: any) {
    finalContent = `调查步数达到上限，总结生成失败: ${err.message}`;
  }

  let structuredOutput: T | undefined;
  try {
    const jsonMatch = finalContent.match(/\{[\s\S]*\}/);
    if (jsonMatch) structuredOutput = JSON.parse(jsonMatch[0]) as T;
  } catch {}

  return {
    finalContent,
    structuredOutput,
    traces,
    iterations: currentStep,
    success: true,
    totalLatencyMs: Date.now() - startTime,
  };
}
