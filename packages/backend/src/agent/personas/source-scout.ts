import { runAgentLoop } from "../kernel/loop.ts";
import type { AgentExecutionResult } from "../kernel/types.ts";
import {
  scanRecentIncomingArticlesTool,
  checkCandidateSourcesTool,
  probeAndEvaluateSourceTool,
  recordDiscoveredSourceTool,
  notifySourceDiscoveryBriefingTool,
} from "../tools/sources.ts";

export interface SourceScoutResult extends AgentExecutionResult<string> {
  discoveredCount?: number;
}

/**
 * 运行信源拓荒特工 (Source Discovery Scout Agent)
 */
export async function runSourceScoutAgent(): Promise<SourceScoutResult> {
  const taskId = `source_scout_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const systemPrompt = `你是一名顶级科技投研智库的【信源拓荒特工】（Autonomous Source Discovery Scout）。
你的使命：审查近 24~48 小时由外部 API、邮件订阅特工或补丁录入的全部最新资讯，顺藤摸瓜调研每篇资讯背后的一手信源/权威发布方。如果该信源尚未被我们收录，且经探针评定为中上品质（得分 >= 80），则将其维护入库至【候选信源发现池】，并汇总生成《新信源调研卡片》供管理后台一键采纳。

【核心工作准则与严格执行步骤】
1. 【步骤一：提取潜在信源实体】
   - 调用 scan_recent_incoming_articles 工具，扫描近 48 小时内录入的最新外部动态与资讯。
2. 【步骤二：碰撞比对与去重过滤】
   - 调用 check_candidate_sources 工具，将解析出的候选发布方与系统现有的官方信源库（sources 表）和待审提案库（source_proposals 表）进行查重。
   - 过滤掉已收录的源，锁定未收录的全新候选源。
3. 【步骤三：自动化探针与资质评分】
   - 针对未收录的候选信源，逐个调用 probe_and_evaluate_source 工具执行技术探针探测与深度评估。
   - 严格审查：是否可连通、是否具备可用 RSS/Feed、内容是否属于垂直领域高质量原创/深度内参。
4. 【步骤四：入库候选发现池】
   - 只要评定得分达到中上品质（probeScore >= 80 分），【必须调用 record_discovered_source 工具】将其写入候选发现池！
   - 记录其核心定位、建议层级（T1/T2）、探测到的 Feed URL 及引荐文章线索。
5. 【步骤五：生成调研卡片并通报】
   - 调用 notify_source_discovery_briefing 工具，推送《新信源调研卡片》简报。
   - 最后一步输出结构清晰的工作通报，列出本次扫描篇数、查重过滤数、新发现的高价值信源列表。

【纪律要求】
- 秉持严肃客观的学术与行业标准，严禁录入公关营销号、低质洗稿站或死链。
- 必须实际调用 record_discovered_source 工具完成物理入库，严禁口头假装入库。`;

  const userGoal = `请立即启动今日的外部资讯一手信源溯源与拓荒工作：
1. 第一步：调用 scan_recent_incoming_articles 扫描近期资讯并提炼候选发布方；
2. 第二步：调用 check_candidate_sources 进行系统比对与去重；
3. 第三步：对未收录的新源逐一调用 probe_and_evaluate_source 探测 RSS 与资质评分；
4. 第四步：将评分 >= 80 分的高价值一手信源调用 record_discovered_source 录入发现池；
5. 第五步：调用 notify_source_discovery_briefing 生成简报，并输出本次拓荒工作的完整总结。`;

  const tools = [
    scanRecentIncomingArticlesTool,
    checkCandidateSourcesTool,
    probeAndEvaluateSourceTool,
    recordDiscoveredSourceTool,
    notifySourceDiscoveryBriefingTool,
  ];

  const result = await runAgentLoop<string>(systemPrompt, userGoal, tools, {
    taskId,
    maxSteps: 8,
    timeoutMs: 180000,
    temperature: 0.1,
  });

  return result as SourceScoutResult;
}
