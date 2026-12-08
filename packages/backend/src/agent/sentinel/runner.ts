/**
 * 活体研报守护者 (Living Dossier Sentinel)
 * 
 * 核心职能：
 * 1. 定期巡检绑定了开源项目 (sentinelRepoUrl) 的核心研报；
 * 2. 探针捕获重大 Release、Benchmark 断代、Breaking Changes、弃用宣告；
 * 3. 驱动认知状态黑板演进，自动生成活体时间轴事件 (dossier_timeline_events)；
 * 4. 动态调整研报健康状态 ('active' | 'caveat' | 'deprecated') 并同步通知智库编委会。
 */

import { z } from "zod";
import { sql } from "../../db.ts";
import { config, credential } from "../../config.ts";
import { chatJson } from "../../providers/llm.ts";
import { guardedFetch } from "../../lib/http-fetch.ts";
import { deliverContent } from "../../notify/deliver.ts";
import {
  listSentinelMonitoredArticles,
  listTimelineEvents,
  recordTimelineEvent,
  updateArticleHealth,
} from "../../library/store.ts";
import type {
  DossierEventType,
  DossierHealthStatus,
  DossierTimelineEvent,
} from "@aihot/contracts/library";
import {
  createCognitiveBlackboard,
  applyBlackboardPatch,
  renderBlackboardPrompt,
} from "../kernel/blackboard.ts";

export interface GitHubReleaseInfo {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string;
  isPrerelease: boolean;
}

/**
 * 解析 GitHub 仓库 Owner 与 Repo 名
 */
export function parseGitHubRepo(repoUrl: string): { owner: string; repo: string } | null {
  if (!repoUrl) return null;
  const cleaned = repoUrl.trim().replace(/\.git$/, "");
  const match =
    cleaned.match(/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/) ||
    cleaned.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (!match) return null;
  return { owner: match[1]!, repo: match[2]! };
}

/**
 * 获取 GitHub 仓库最新 Releases
 */
export async function fetchLatestGitHubReleases(
  owner: string,
  repo: string
): Promise<GitHubReleaseInfo[]> {
  const url = `https://api.github.com/repos/${owner}/${repo}/releases?per_page=5`;
  const token = credential("integrations", "GITHUB_TOKEN") || process.env.GITHUB_TOKEN;

  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "Quantara-Living-Dossier-Sentinel/1.0",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await guardedFetch(url, { headers, timeoutMs: 10000 });
    if (res.status !== 200) {
      // 若无 release 或受限，尝试 tags
      return [];
    }
    const data = JSON.parse(res.text()) as any[];
    if (!Array.isArray(data)) return [];

    return data.map((item) => ({
      tagName: item.tag_name || item.name || "",
      name: item.name || item.tag_name || "",
      body: (item.body || "").slice(0, 4000), // 截取前 4k 字符
      htmlUrl: item.html_url || `https://github.com/${owner}/${repo}/releases/tag/${item.tag_name}`,
      publishedAt: item.published_at || new Date().toISOString(),
      isPrerelease: Boolean(item.prerelease),
    }));
  } catch (err: any) {
    console.warn(`[sentinel] Failed to fetch releases for ${owner}/${repo}: ${err.message}`);
    return [];
  }
}

const ReleaseImpactSchema = z.object({
  hasMilestone: z.boolean(),
  eventType: z.enum(["milestone", "caveat", "release", "benchmark_shift", "deprecation"]),
  title: z.string(),
  summaryZh: z.string(),
  suggestedHealth: z.enum(["active", "caveat", "deprecated"]),
});

/**
 * 调用 LLM 进行活体研报变更研判
 */
async function evaluateReleaseImpact(
  articleTitle: string,
  release: GitHubReleaseInfo,
  currentHealth: DossierHealthStatus
): Promise<{
  hasMilestone: boolean;
  eventType: DossierEventType;
  title: string;
  summaryZh: string;
  suggestedHealth: DossierHealthStatus;
}> {
  const prompt = `你是一名顶级技术智库的“活体研报守护者 (Living Dossier Sentinel)”。
我们有一篇关于该技术的深度研报《${articleTitle}》，当前状态为: ${currentHealth}。
该开源项目刚刚发布了最新版本:
- 标签: ${release.tagName}
- 标题: ${release.name}
- 说明简报:
${release.body.slice(0, 1500)}

请研判此次更新对研报的真实影响。判断标准：
1. eventType 只能是: 'milestone' | 'caveat' | 'release' | 'benchmark_shift' | 'deprecation'
2. 如果包含破坏性变更、已知架构缺陷被广泛指出，应标记为 'caveat'；
3. 如果项目宣布废弃或被新框架取代，标记为 'deprecation' 且 suggestedHealth 为 'deprecated'；
4. 否则一般为 'release' 或 'milestone'，suggestedHealth 维持 'active'。
5. summaryZh: 80~150 字精炼专业的中文学术/工程评述，禁止营销夸张口吻与震惊体，禁止使用低俗 emoji。

请严格仅输出以下 JSON 格式：
{
  "hasMilestone": true,
  "eventType": "release",
  "title": "简明标题（40字内）",
  "summaryZh": "客观深度的工程评述总结",
  "suggestedHealth": "active"
}`;

  try {
    const aiRes = await chatJson({
      model: "default",
      purpose: "sentinel_release_impact",
      subject: `release_${release.tagName}`,
      promptVersion: "1.0",
      system: "你是一名冷静严谨的开源技术生态哨兵与研报守护者。请客观研判新版本对技术研报的真实影响。",
      user: prompt,
      schema: ReleaseImpactSchema,
      temperature: 0.1,
      maxTokens: 400,
    });

    if (aiRes?.data) {
      return {
        hasMilestone: aiRes.data.hasMilestone,
        eventType: aiRes.data.eventType,
        title: aiRes.data.title,
        summaryZh: aiRes.data.summaryZh,
        suggestedHealth: aiRes.data.suggestedHealth,
      };
    }
  } catch (err: any) {
    console.warn(`[sentinel] LLM evaluation fallback: ${err.message}`);
  }

  // 启发式确定性规则保底
  const bodyLower = release.body.toLowerCase();
  const isDeprecated = bodyLower.includes("deprecated") || bodyLower.includes("deprecation");
  const isBreaking = bodyLower.includes("breaking change") || bodyLower.includes("breaking changes");

  let eventType: DossierEventType = "release";
  let suggestedHealth: DossierHealthStatus = currentHealth;

  if (isDeprecated) {
    eventType = "deprecation";
    suggestedHealth = "caveat";
  } else if (isBreaking) {
    eventType = "caveat";
    suggestedHealth = "caveat";
  }

  return {
    hasMilestone: true,
    eventType,
    title: `${release.tagName} 发布：${release.name || "版本演进"}`,
    summaryZh: release.body.slice(0, 180).trim() || `开源仓库发布新版本 ${release.tagName}，守护者已自动录入演进里程碑。`,
    suggestedHealth,
  };
}

/**
 * 针对单篇研报执行一次活体巡检
 */
export async function inspectLivingDossier(articleId: string): Promise<{
  articleId: string;
  changed: boolean;
  newEvent?: DossierTimelineEvent;
  healthStatus: DossierHealthStatus;
  error?: string;
}> {
  const [article] = await sql<Array<{
    id: string;
    slug: string;
    title: string;
    health_status: DossierHealthStatus;
    sentinel_repo_url: string | null;
  }>>`
    SELECT id, slug, title, health_status, sentinel_repo_url
    FROM library_articles
    WHERE id = ${articleId}
  `;

  if (!article) {
    return { articleId, changed: false, healthStatus: "active", error: "Article not found" };
  }

  if (!article.sentinel_repo_url) {
    return {
      articleId,
      changed: false,
      healthStatus: article.health_status,
      error: "No sentinel repository bound",
    };
  }

  const parsedRepo = parseGitHubRepo(article.sentinel_repo_url);
  if (!parsedRepo) {
    return {
      articleId,
      changed: false,
      healthStatus: article.health_status,
      error: `Invalid GitHub URL: ${article.sentinel_repo_url}`,
    };
  }

  // 1. 获取现有时间轴事件以去重
  const existingEvents = await listTimelineEvents(articleId);
  const knownTags = new Set(
    existingEvents.map((e) => (e.metadata?.tagName as string) || e.title)
  );

  // 2. 探针抓取远程 Release 信息
  const releases = await fetchLatestGitHubReleases(parsedRepo.owner, parsedRepo.repo);
  if (releases.length === 0) {
    // 标记巡检时间
    await updateArticleHealth(articleId, article.health_status);
    return { articleId, changed: false, healthStatus: article.health_status };
  }

  // 选取尚未收录的最新 release
  const freshRelease = releases.find((r) => !knownTags.has(r.tagName));
  if (!freshRelease) {
    await updateArticleHealth(articleId, article.health_status);
    return { articleId, changed: false, healthStatus: article.health_status };
  }

  // 3. 构建认知黑板局部拓扑，记录当前主张与演进
  const bb = createCognitiveBlackboard(article.title, articleId);
  const bbWithClaim = applyBlackboardPatch(bb, {
    upsertClaims: [
      {
        id: `claim_${freshRelease.tagName}`,
        claim: `项目已发布 ${freshRelease.tagName}，附带更新说明。`,
        confidence: 0.95,
        evidenceSources: [freshRelease.htmlUrl],
        status: "verified",
        lastUpdated: new Date().toISOString(),
      },
    ],
    setRegisters: {
      latestTag: freshRelease.tagName,
    },
  });

  // 4. 评估影响并生成时间轴事件
  const evalResult = await evaluateReleaseImpact(article.title, freshRelease, article.health_status);

  let newEvent: DossierTimelineEvent | undefined;
  if (evalResult.hasMilestone) {
    newEvent = await recordTimelineEvent({
      articleId,
      eventType: evalResult.eventType,
      title: evalResult.title,
      summaryZh: evalResult.summaryZh,
      sourceUrl: freshRelease.htmlUrl,
      metadata: {
        tagName: freshRelease.tagName,
        releaseName: freshRelease.name,
        blackboardVersion: bbWithClaim.version,
      },
    });

    // 5. 更新研报健康度
    await updateArticleHealth(articleId, evalResult.suggestedHealth);

    // 6. 飞书编委会通知推送 (若配置)
    try {
      await deliverContent({
        subjectKind: "selected",
        subjectId: articleId,
        dedupeKey: `sentinel_${articleId}_${freshRelease.tagName}`,
        contentAt: new Date(),
        card: {
          config: { wide_screen_mode: true },
          header: {
            title: {
              tag: "plain_text",
              content: `【活体研报异动】《${article.title}》捕获新里程碑`,
            },
            template: evalResult.suggestedHealth === "deprecated" ? "red" : evalResult.suggestedHealth === "caveat" ? "orange" : "blue",
          },
          elements: [
            {
              tag: "div",
              text: {
                tag: "lark_md",
                content: `**关联仓库**: [${parsedRepo.owner}/${parsedRepo.repo}](${freshRelease.htmlUrl})\n**事件类型**: \`${evalResult.eventType}\`\n**健康状态**: \`${evalResult.suggestedHealth}\`\n\n**异动摘要**:\n${evalResult.summaryZh}`,
              },
            },
          ],
        },
      });
    } catch {
      // 容错不中断
    }

    return {
      articleId,
      changed: true,
      newEvent,
      healthStatus: evalResult.suggestedHealth,
    };
  }

  await updateArticleHealth(articleId, article.health_status);
  return { articleId, changed: false, healthStatus: article.health_status };
}

/**
 * 批量巡检所有配置了守护仓库的研报
 */
export async function runSentinelBatchSweep(): Promise<
  Array<{ articleId: string; changed: boolean; error?: string }>
> {
  const articles = await listSentinelMonitoredArticles();
  const results: Array<{ articleId: string; changed: boolean; error?: string }> = [];

  for (const art of articles) {
    try {
      const res = await inspectLivingDossier(art.id);
      results.push({
        articleId: art.id,
        changed: res.changed,
        error: res.error,
      });
    } catch (err: any) {
      results.push({
        articleId: art.id,
        changed: false,
        error: err.message,
      });
    }
  }

  return results;
}
