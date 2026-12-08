import { runSourceScoutAgent, type SourceScoutResult } from "../personas/source-scout.ts";

export interface SourceScoutExecutionSummary {
  success: boolean;
  durationMs: number;
  reportText?: string;
  error?: string;
}

/**
 * 执行信源拓荒特工巡检任务
 */
export async function executeSourceScoutRun(): Promise<SourceScoutExecutionSummary> {
  const startTime = Date.now();
  console.log("==================================================");
  console.log("🧭 Starting Source Discovery Scout Agent Run");
  console.log("==================================================");

  try {
    const result: SourceScoutResult = await runSourceScoutAgent();
    const durationMs = Date.now() - startTime;

    if (!result.success) {
      console.error(`[source-scout] 特工执行未达成目标: ${result.finalContent || "未知异常"}`);
      return {
        success: false,
        durationMs,
        error: result.finalContent,
      };
    }

    console.log(`[source-scout] 拓荒巡检完成，耗时: ${(durationMs / 1000).toFixed(1)}s，迭代步数: ${result.iterations}`);
    console.log(`[source-scout] 特工报告: ${result.finalContent}`);

    return {
      success: true,
      durationMs,
      reportText: result.finalContent,
    };
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    console.error("[source-scout] 拓荒特工运行发生致命异常:", err);
    return {
      success: false,
      durationMs,
      error: err.message,
    };
  }
}
