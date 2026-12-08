export interface AgentToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>; // JSON Schema
  };
}

export interface AgentContext {
  taskId: string;
  step: number;
  abortSignal?: AbortSignal;
}

export interface AgentTool {
  name: string;
  description: string;
  definition: AgentToolDefinition;
  execute: (args: Record<string, unknown>, context: AgentContext) => Promise<unknown>;
}

export interface ToolCallTrace {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  output: unknown;
  latencyMs: number;
}

export interface StepTrace {
  step: number;
  thought?: string;
  toolCalls: ToolCallTrace[];
}

export interface AgentLoopOptions {
  taskId: string;
  model?: string;              // Specific model key, or defaults to active Quantara model
  maxSteps?: number;           // Hard limit for iterations (default: 4)
  timeoutMs?: number;          // Total timeout for loop (default: 60,000ms)
  temperature?: number;        // Sampling temperature (default: 0.2)
}

export interface AgentExecutionResult<T = string> {
  finalContent: string;
  structuredOutput?: T;
  traces: StepTrace[];
  iterations: number;
  success: boolean;
  totalLatencyMs: number;
}

export interface LlmToolCallMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}
