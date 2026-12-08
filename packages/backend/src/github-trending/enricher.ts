import { z } from "zod";
import { guardedFetch } from "../lib/http-fetch.ts";
import { chatJson } from "../providers/llm.ts";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import type { GithubTrendingRepo } from "@aihot/contracts/github-trending";

const EnrichSchema = z.object({
  summaryZh: z.string().describe("中文架构导读与技术特性亮点，20-45字，专业极客水墨风，说明其技术定位与架构特点"),
  painPoint: z.string().describe("解决的核心痛点或对比突破，15-30字，指出它解决了什么关键难题或相比竞品的优势"),
});

/**
 * 计算微型 Sparkline 走势采样点（7个相对增长动能点，0~100）
 * 借鉴 Star History，结合爆发量与总 Stars 计算动能斜率
 */
export function generateSparklinePoints(currentPeriodStars: number, stars: number): number[] {
  const ratio = Math.min(1, Math.max(0.05, currentPeriodStars / Math.max(stars, 1)));
  // 基础斜率：如果是爆发性项目，后半段斜率极其陡峭
  const p0 = Math.max(10, Math.round(20 * (1 - ratio)));
  const p1 = Math.round(p0 + (30 - p0) * 0.4);
  const p2 = Math.round(p1 + 5 + Math.random() * 5);
  const p3 = Math.round(p2 + 10 * ratio + 5);
  const p4 = Math.round(p3 + 20 * ratio + 5);
  const p5 = Math.round(p4 + 25 * ratio + 8);
  const p6 = 100;
  return [p0, p1, p2, p3, p4, p5, p6];
}

/**
 * 判定是否属于 Trendshift Early Wave 新星黑马
 */
export function determineEarlyStar(repo: {
  stars: number;
  currentPeriodStars: number;
  repoCreatedAt?: string | null;
}): boolean {
  const { stars, currentPeriodStars, repoCreatedAt } = repo;

  // 1. 若有明确建立时间，半年（180天）内新建项目且今日/周榜冲榜 > 120 stars
  if (repoCreatedAt) {
    const createdDate = new Date(repoCreatedAt);
    const ageDays = (Date.now() - createdDate.getTime()) / (1000 * 3600 * 24);
    if (ageDays <= 180 && stars < 12000 && currentPeriodStars >= 100) {
      return true;
    }
  }

  // 2. 经典黑马区间：总星数在 300 ~ 4500 之间，且周期爆发占比较高
  if (stars >= 200 && stars <= 4500 && currentPeriodStars >= 150) {
    return true;
  }

  return false;
}

/**
 * 抓取仓库 README 概要文本（使用系统自带的 guardedFetch，安全、支持代理、防风控）
 */
async function fetchRepoReadme(owner: string, repo: string): Promise<string> {
  const urls = [
    `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`,
    `https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`,
    `https://raw.githubusercontent.com/${owner}/${repo}/master/README.md`,
  ];

  for (const url of urls) {
    try {
      const res = await guardedFetch(url, {
        timeoutMs: 6000,
        maxBytes: 80 * 1024, // 最多读取 80KB，保护内存
        route: "egress",
      });
      if (res.status === 200) {
        const text = res.text();
        if (text && text.length > 50) {
          // 截取前 2500 字符用于架构分析
          return text.slice(0, 2500);
        }
      }
    } catch {
      // 容错降级
    }
  }

  return "";
}

/**
 * 获取 GitHub 仓库 API 元数据（创建时间、官方 Topics 等）
 */
async function fetchRepoMetadata(owner: string, repo: string): Promise<{
  createdAt: string | null;
  topics: string[];
}> {
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;
  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; QuantaraBot/1.0; +https://quantara.internal)",
    Accept: "application/vnd.github.v3+json",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await guardedFetch(apiUrl, {
      headers,
      timeoutMs: 5000,
      route: "egress",
    });
    if (res.status === 200) {
      const data = JSON.parse(res.text());
      return {
        createdAt: data.created_at || null,
        topics: Array.isArray(data.topics) ? data.topics : [],
      };
    }
  } catch {
    // 降级返回
  }

  return { createdAt: null, topics: [] };
}

/**
 * 使用站内大模型进行中文极客架构导读与核心痛点提取 (借鉴 HelloGitHub)
 */
async function generateGeekSummary(
  repoName: string,
  description: string | null,
  readmeSnippet: string,
  language: string | null
): Promise<{ summaryZh: string; painPoint: string } | null> {
  if (!config.modelCallsEnabled) return null;

  const system = "你是一名资深开源架构师与极客评测专家。精通全栈技术栈，善于用极其简练精准的水墨中文点透技术架构本质。";
  const user = `请根据以下 GitHub 项目的信息和 README 摘要，提取出高质量的中文架构导读：
项目名称：${repoName}
主要语言：${language || "未知"}
项目描述：${description || "无"}
README 节选：
${readmeSnippet.slice(0, 1500)}

要求：
1. summaryZh：中文架构导读，20~45字以内，直击底层架构、技术选型或核心设计，拒绝大话空话。
2. painPoint：核心解决痛点或突破，15~30字以内，点明它击中了开发者的什么难题、相较传统工具好在哪里。
输出纯 JSON 格式。`;

  try {
    const res = await chatJson({
      model: "default",
      system,
      user,
      promptVersion: "github-trending-v1",
      schema: EnrichSchema,
      temperature: 0.2,
      maxTokens: 500,
      purpose: "github_trending_enrich",
      subject: `github:${repoName}`,
    });
    return res.data;
  } catch (err) {
    console.warn(`[github-trending] LLM enrich failed for ${repoName}:`, err);
    return null;
  }
}

/**
 * 对单个 GitHub 项目进行全维度深度富化（爬虫 + LLM + 动能指标）
 */
export async function enrichSingleRepo(repo: GithubTrendingRepo): Promise<GithubTrendingRepo> {
  // 1. 如果数据库里已经有了中文导读与 sparkline，跳过网络富化
  if (repo.summaryZh && repo.sparkline && repo.sparkline.length > 0) {
    return repo;
  }

  const [meta, readme] = await Promise.all([
    fetchRepoMetadata(repo.owner, repo.repo),
    fetchRepoReadme(repo.owner, repo.repo),
  ]);

  const repoCreatedAt = meta.createdAt || repo.repoCreatedAt || null;
  const isEarlyStar = determineEarlyStar({
    stars: repo.stars,
    currentPeriodStars: repo.currentPeriodStars,
    repoCreatedAt,
  });
  const sparkline = repo.sparkline?.length ? repo.sparkline : generateSparklinePoints(repo.currentPeriodStars, repo.stars);
  const topics = meta.topics.length > 0 ? meta.topics : repo.topics;

  let summaryZh = repo.summaryZh || null;
  let painPoint = repo.painPoint || null;

  // 2. 如果缺少中文导读，调用 LLM 进行提炼
  if (!summaryZh) {
    const geekData = await generateGeekSummary(
      repo.name,
      repo.description,
      readme,
      repo.language
    );
    if (geekData) {
      summaryZh = geekData.summaryZh;
      painPoint = geekData.painPoint;
    } else if (repo.description) {
      // 优雅降级：用现有描述作为中文导读的占位
      summaryZh = repo.description;
      painPoint = "解决该技术领域典型工程痛点与开发效率瓶颈";
    }
  }

  // 3. 更新内存对象
  repo.summaryZh = summaryZh;
  repo.painPoint = painPoint;
  repo.isEarlyStar = isEarlyStar;
  repo.sparkline = sparkline;
  repo.repoCreatedAt = repoCreatedAt;
  if (topics.length > 0) repo.topics = topics;

  // 4. 持久化落库
  try {
    await sql`
      UPDATE github_trending_repos SET
        summary_zh = ${summaryZh},
        pain_point = ${painPoint},
        is_early_star = ${isEarlyStar},
        sparkline = ${sql.json(sparkline as never)},
        repo_created_at = ${repoCreatedAt ? new Date(repoCreatedAt) : null},
        topics = ${sql.json(topics as never)},
        updated_at = now()
      WHERE id = ${repo.id}
    `;
  } catch (err) {
    console.warn(`[github-trending] failed to persist enriched repo ${repo.id}:`, err);
  }

  return repo;
}

/**
 * 批量异步后台富化池（限制并发，不阻塞前台响应）
 */
let isEnriching = false;
export async function enrichReposBackground(repos: GithubTrendingRepo[], maxBatch = 10): Promise<void> {
  if (isEnriching) return;
  const pending = repos.filter((r) => !r.summaryZh || !r.sparkline || r.sparkline.length === 0).slice(0, maxBatch);
  if (pending.length === 0) return;

  isEnriching = true;
  try {
    for (const r of pending) {
      await enrichSingleRepo(r);
      // 间隔 200ms，礼貌抓取
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  } catch (err) {
    console.warn("[github-trending] background enrichment encountered error:", err);
  } finally {
    isEnriching = false;
  }
}
