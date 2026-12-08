import { runAgentLoop } from "../kernel/loop.ts";
import type { AgentExecutionResult } from "../kernel/types.ts";
import { fetchInboxEmailsTool, ingestIntelligenceBatchTool } from "../tools/inbox.ts";

export interface InboxScoutRunReport {
  scannedCount: number;
  filteredCount: number;
  ingestedCount: number;
  items: Array<{ title: string; category: string; source: string }>;
  summary: string;
}

export interface InboxScoutResult extends AgentExecutionResult<string> {
  report?: InboxScoutRunReport;
}

/**
 * 运行原生收件箱情报特工 (Inbox Intelligence Scout Agent)
 */
export async function runInboxScoutAgent(): Promise<InboxScoutResult> {
  const taskId = `inbox_scout_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const systemPrompt = `你是一名顶级科技情报与投研智库的【专属收件箱情报侦察特工】（Inbox Intelligence Scout）。
你的使命：定期巡检用户的专属订阅邮箱，从海量邮件中辨识出真正的全球一手科技/AI 动态、硅谷独家内幕与权威研报，完成结构化萃取与去重入库，为全网动态流提供独家一手内参补丁。

【工作准则与执行顺序】
1. 【步骤一：拉取邮件】：首先调用 fetch_inbox_emails 工具获取最近到达的订阅邮件列表。
2. 【步骤二：语义降噪与提炼】：
   - 过滤噪音：Instagram 好友推荐、社交媒体提醒、Google 账号安全通知、账单收据、两步验证码等，直接判定为无价值并跳过。
   - 锁定高价值信源：The Information、Medium Towards AI、Substack 顶级分析师、TLDR、AI 创业团队内测更新等。
   - 深度拆解：如果是综合类简报（如 The Information Briefing），拆解出各自独立的新闻事件；如果是独家重磅深度（如 The Information 投资内幕），提炼核心观点与数字。
3. 【步骤三：必须调用工具批量入库】：
   - 你必须发起一次 ingest_intelligence_batch 工具调用，将你筛选提炼出来的全部高价值条目作为一个数组一次性提交入库！
   - 严禁在没有调用 ingest_intelligence_batch 的情况下在文本里假装已经入库！
4. 【步骤四：输出总结通报】：
   - 收到 ingest_intelligence_batch 的成功返回结果后，在最后一步生成最终工作报告，列出扫描数、过滤数、入库清单与核心事实摘要。

【纪律要求】
- 必须实际调用 ingest_intelligence_batch 工具完成数据库物理归档！
- 标题专业克制，无夸张震惊体。严格遵守所分配的工具链。`;

  const userGoal = `请立即启动早间收件箱情报巡检工作：
1. 第一步：调用 fetch_inbox_emails 扫描最新的订阅邮件；
2. 第二步：分析邮件内容，过滤掉所有个人生活与系统平台噪音；
3. 第三步：将所有筛选出的独家科技/AI/融资情报，【必须调用一次 ingest_intelligence_batch 工具批量录入知识库】；
4. 第四步：在收到入库成功的工具反馈后，输出本次收件箱情报巡检的完整简报。`;

  const tools = [fetchInboxEmailsTool, ingestIntelligenceBatchTool];

  const result = await runAgentLoop<string>(systemPrompt, userGoal, tools, {
    taskId,
    maxSteps: 6,
    timeoutMs: 120000,
    temperature: 0.1,
  });

  return result as InboxScoutResult;
}
