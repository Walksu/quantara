import { runInboxScoutAgent, type InboxScoutResult } from "../personas/inbox-scout.ts";

/**
 * 执行一次专属收件箱特工侦察巡检任务：
 * 扫描邮箱 ➔ Agent 语义过滤与深度拆解 ➔ 高价值独家情报入库
 */
export async function executeInboxScoutRun(): Promise<{
  success: boolean;
  skipped?: boolean;
  reason?: string;
  result?: InboxScoutResult;
}> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    console.log("[inbox-scout] GMAIL_USER 或 GMAIL_APP_PASSWORD 未配置，跳过收件箱巡检。");
    return {
      success: false,
      skipped: true,
      reason: "Missing GMAIL_USER or GMAIL_APP_PASSWORD",
    };
  }

  console.log(`[inbox-scout] 启动收件箱情报侦察特工，目标邮箱: ${user}`);
  const startTime = Date.now();

  try {
    const result = await runInboxScoutAgent();
    const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

    console.log(`[inbox-scout] 巡检完成，耗时: ${durationSec}s，迭代步数: ${result.iterations}`);
    console.log(`[inbox-scout] 特工报告:`, result.finalContent);

    return {
      success: result.success,
      result,
    };
  } catch (err: any) {
    console.error("[inbox-scout] 巡检异常:", err);
    return {
      success: false,
      reason: err.message,
    };
  }
}
