import type { AgentTool } from "../kernel/types.ts";
import { sql } from "../../db.ts";
import { runProbeScout } from "../../proposals/probe.ts";
import { recordAgentDiscoveredProposal } from "../../proposals/store.ts";
import { postWebhook } from "../../notify/feishu.ts";
import { credential } from "../../config.ts";

const EXCLUDED_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "mail.google.com",
  "gmail.com",
  "accounts.google.com",
  "youtube.com",
  "www.youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "t.co",
  "bit.ly",
  "tinyurl.com",
  "github.com",
  "weixin.qq.com",
  "mp.weixin.qq.com",
  "weibo.com",
  "zhihu.com",
  "baidu.com",
  "newsletter.quantara.ai",
]);

export interface CandidateSource {
  candidateName: string;
  candidateUrl: string;
  domain: string;
  sampleArticleTitle: string;
  articleId: string;
}

/**
 * 工具 1: 扫描近 24~48 小时外部传入或补充的资讯，提取潜在的一手信源实体
 */
export const scanRecentIncomingArticlesTool: AgentTool = {
  name: "scan_recent_incoming_articles",
  description: "扫描近 24~48 小时由外部 API、邮件订阅特工或补丁录入的最新资讯，解析出其背后的一手信源/发布方候选名单",
  definition: {
    type: "function",
    function: {
      name: "scan_recent_incoming_articles",
      description: "扫描近 24~48 小时由外部 API、邮件订阅特工或补丁录入的最新资讯，解析出其背后的一手信源/发布方候选名单",
      parameters: {
        type: "object",
        properties: {
          hoursAgo: {
            type: "number",
            description: "向前回溯的小时数，默认为 48 小时",
          },
          limit: {
            type: "number",
            description: "最大扫描文章篇数，默认为 50",
          },
        },
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const hours = typeof args.hoursAgo === "number" ? Math.max(1, Math.min(168, args.hoursAgo)) : 48;
    const limit = typeof args.limit === "number" ? Math.max(1, Math.min(100, args.limit)) : 50;

    const rows = await sql<Array<{
      id: string;
      title: string;
      url: string;
      author: string | null;
      source_id: string;
      discovered_at: Date;
    }>>`
      SELECT id, title, url, author, source_id, discovered_at
      FROM articles
      WHERE discovered_at > now() - (${hours} || ' hours')::interval
      ORDER BY discovered_at DESC
      LIMIT ${limit}
    `;

    const candidatesMap = new Map<string, CandidateSource>();

    for (const r of rows) {
      let host = "";
      let originUrl = "";
      try {
        if (r.url && r.url.startsWith("http")) {
          const parsed = new URL(r.url);
          host = parsed.hostname.toLowerCase().replace(/^www\./, "");
          originUrl = parsed.origin;
        }
      } catch {}

      const author = (r.author || "").trim();
      const candidateName = author || (host ? host.split(".")[0]?.toUpperCase() : "") || "未知信源";

      if (host && !EXCLUDED_HOSTS.has(host) && !candidatesMap.has(host)) {
        candidatesMap.set(host, {
          candidateName,
          candidateUrl: originUrl || `https://${host}`,
          domain: host,
          sampleArticleTitle: r.title,
          articleId: r.id,
        });
      }
    }

    const candidates = Array.from(candidatesMap.values());
    return {
      success: true,
      scannedArticlesCount: rows.length,
      candidatesCount: candidates.length,
      candidates,
    };
  },
};

/**
 * 工具 2: 碰撞比对现有信源库与已存提案池（查重）
 */
export const checkCandidateSourcesTool: AgentTool = {
  name: "check_candidate_sources",
  description: "将提取出的候选信源与 Quantara 现有的官方信源库（sources 表）和已存待审提案库（source_proposals 表）进行碰撞比对去重",
  definition: {
    type: "function",
    function: {
      name: "check_candidate_sources",
      description: "将提取出的候选信源与 Quantara 现有的官方信源库（sources 表）和已存待审提案库（source_proposals 表）进行碰撞比对去重",
      parameters: {
        type: "object",
        properties: {
          candidates: {
            type: "array",
            items: {
              type: "object",
              properties: {
                domain: { type: "string" },
                candidateUrl: { type: "string" },
                candidateName: { type: "string" },
                sampleArticleTitle: { type: "string" },
                articleId: { type: "string" },
              },
              required: ["domain", "candidateUrl", "candidateName", "articleId"],
            },
            description: "待查重的信源候选列表",
          },
        },
        required: ["candidates"],
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const rawCandidates = Array.isArray(args.candidates) ? (args.candidates as CandidateSource[]) : [];
    if (rawCandidates.length === 0) {
      return { success: true, novelCandidates: [], alreadyInSources: [], alreadyInProposals: [] };
    }

    const novelCandidates: CandidateSource[] = [];
    const alreadyInSources: Array<{ name: string; domain: string; sourceId: string }> = [];
    const alreadyInProposals: Array<{ name: string; domain: string; proposalId: string }> = [];

    for (const c of rawCandidates) {
      const domain = c.domain.toLowerCase().trim();
      if (!domain) continue;

      const [inSources] = await sql<Array<{ id: string; name: string }>>`
        SELECT id, name FROM sources
        WHERE id ILIKE ${`%${domain}%`}
           OR config::text ILIKE ${`%${domain}%`}
           OR name ILIKE ${`%${c.candidateName}%`}
        LIMIT 1
      `;
      if (inSources) {
        alreadyInSources.push({ name: c.candidateName, domain, sourceId: inSources.id });
        continue;
      }

      const [inProposals] = await sql<Array<{ id: string; name: string }>>`
        SELECT id, name FROM source_proposals
        WHERE url ILIKE ${`%${domain}%`}
           OR (feed_url IS NOT NULL AND feed_url ILIKE ${`%${domain}%`})
           OR name ILIKE ${`%${c.candidateName}%`}
        LIMIT 1
      `;
      if (inProposals) {
        alreadyInProposals.push({ name: c.candidateName, domain, proposalId: inProposals.id });
        continue;
      }

      novelCandidates.push(c);
    }

    return {
      success: true,
      totalChecked: rawCandidates.length,
      novelCount: novelCandidates.length,
      novelCandidates,
      alreadyInSourcesCount: alreadyInSources.length,
      alreadyInSources,
      alreadyInProposalsCount: alreadyInProposals.length,
      alreadyInProposals,
    };
  },
};

/**
 * 工具 3: 自动化探针调研与 LLM 综合评审打分
 */
export const probeAndEvaluateSourceTool: AgentTool = {
  name: "probe_and_evaluate_source",
  description: "对未收录的新信源进行自动化技术探针与资质综合评审（探测 RSS/Feed、采样最新标题、多维度量化评分 0~100）",
  definition: {
    type: "function",
    function: {
      name: "probe_and_evaluate_source",
      description: "对未收录的新信源进行自动化技术探针与资质综合评审（探测 RSS/Feed、采样最新标题、多维度量化评分 0~100）",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "信源官网或博客主页 URL",
          },
          candidateName: {
            type: "string",
            description: "信源候选名称",
          },
          referringArticleTitle: {
            type: "string",
            description: "引荐此信源的站内文章标题",
          },
        },
        required: ["url"],
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const url = String(args.url || "").trim();
    const candidateName = String(args.candidateName || "").trim();
    const refTitle = String(args.referringArticleTitle || "").trim();

    try {
      const probeResult = await runProbeScout(
        url,
        `由情报拓荒特工自文章《${refTitle || "近期外部资讯"}》中溯源发现`,
        candidateName
      );

      return {
        success: true,
        url,
        probeResult,
      };
    } catch (err: any) {
      return {
        success: false,
        url,
        error: `探针探测异常: ${err.message}`,
      };
    }
  },
};

/**
 * 工具 4: 录入候选信源发现池（待审共建广场）
 */
export const recordDiscoveredSourceTool: AgentTool = {
  name: "record_discovered_source",
  description: "将评估得分达到中上品质（>= 80 分）的优质信源，录入候选信源发现池（source_proposals 表），供管理后台一键审核采纳",
  definition: {
    type: "function",
    function: {
      name: "record_discovered_source",
      description: "将评估得分达到中上品质（>= 80 分）的优质信源，录入候选信源发现池（source_proposals 表），供管理后台一键审核采纳",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "信源官网 URL" },
          name: { type: "string", description: "信源规范名称" },
          feedUrl: { type: "string", description: "探测到的 RSS/Atom Feed 端点" },
          category: { type: "string", description: "所属专业分类" },
          reason: { type: "string", description: "特工推荐研判理由与一手来源说明" },
          probeScore: { type: "number", description: "探针评分 (0~100)" },
          probeSummary: { type: "string", description: "AI 综合综述" },
          referringArticleIds: {
            type: "array",
            items: { type: "string" },
            description: "引荐此信源的文章 ID 列表",
          },
          probeDetails: {
            type: "object",
            description: "完整探针结果对象",
          },
        },
        required: ["url", "name", "reason", "probeScore", "probeSummary"],
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const url = String(args.url || "").trim();
    const name = String(args.name || "").trim();
    const feedUrl = args.feedUrl ? String(args.feedUrl).trim() : null;
    const category = String(args.category || "industry");
    const reason = String(args.reason || "由情报拓荒特工自外部资讯溯源发现");
    const probeScore = typeof args.probeScore === "number" ? args.probeScore : 80;
    const probeSummary = String(args.probeSummary || "");
    const referringArticleIds = Array.isArray(args.referringArticleIds)
      ? (args.referringArticleIds as string[])
      : [];
    const probeDetails = (args.probeDetails as any) || {
      isAccessible: true,
      probeScore,
      probeSummary,
      feedUrl,
    };

    const res = await recordAgentDiscoveredProposal({
      url,
      name,
      feedUrl,
      category,
      reason,
      probeResult: {
        isAccessible: true,
        detectedKind: "rss",
        canonicalName: name,
        feedUrl,
        sampleTitles: probeDetails.sampleTitles || [],
        probeScore,
        probeSummary,
        suggestedTier: probeDetails.suggestedTier || "T2",
        suggestedCategory: category,
      },
      referringArticleIds,
    });

    return res;
  },
};

/**
 * 工具 5: 生成今日信源拓荒简报并同步飞书（若配置）
 */
export const notifySourceDiscoveryBriefingTool: AgentTool = {
  name: "notify_source_discovery_briefing",
  description: "汇总本日拓荒特工发现的高品质新信源清单，生成《新信源调研卡片》简报，并同步推送到飞书管理通道（若配置）",
  definition: {
    type: "function",
    function: {
      name: "notify_source_discovery_briefing",
      description: "汇总本日拓荒特工发现的高品质新信源清单，生成《新信源调研卡片》简报，并同步推送到飞书管理通道（若配置）",
      parameters: {
        type: "object",
        properties: {
          discoveredCount: { type: "number", description: "本次发现的高质量新信源数量" },
          sources: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                url: { type: "string" },
                feedUrl: { type: "string" },
                score: { type: "number" },
                summary: { type: "string" },
                referringArticleTitle: { type: "string" },
              },
              required: ["name", "url", "score", "summary"],
            },
            description: "入选的高质量信源清单",
          },
        },
        required: ["discoveredCount", "sources"],
      },
    },
  },
  execute: async (args: Record<string, unknown>) => {
    const count = typeof args.discoveredCount === "number" ? args.discoveredCount : 0;
    const sources = Array.isArray(args.sources) ? args.sources : [];

    if (count === 0 || sources.length === 0) {
      return { success: true, delivered: false, message: "本日未发现达到中上门槛的新信源" };
    }

    const webhookUrl = credential("integrations", "FEISHU_PUSH_WEBHOOK_URL") ||
      process.env.FEISHU_PUSH_WEBHOOK_URL ||
      process.env.FEISHU_ALERT_WEBHOOK_URL;

    const elements: any[] = [
      {
        tag: "markdown",
        content: `**🧭 Quantara 情报拓荒特工 · 每日新信源发现简报**\n特工自近 24 小时外部流入的动态资讯中深度溯源，新发现并探测评定 **${count}** 个中上品质一手源头，已归入待审发现池：`,
      },
      { tag: "hr" },
    ];

    for (const s of sources) {
      elements.push({
        tag: "markdown",
        content: `**【${s.name}】** 🌟 评分: **${s.score}分**\n- 🌐 官网主页: [${s.url}](${s.url})\n- 📡 探测 Feed: ${s.feedUrl ? `\`${s.feedUrl}\`` : "网页列表模式"}\n- 💡 核心定位: ${s.summary}\n- 📌 引荐线索: 《${s.referringArticleTitle || "外部导入动态"}》`,
      });
    }

    elements.push(
      { tag: "hr" },
      {
        tag: "markdown",
        content: `👉 请前往管理后台 [信源管理 · 待审核池](https://quantara.ai/admin/sources) 查阅并【一键采纳入库】。`,
      }
    );

    const card = {
      header: {
        template: "turquoise",
        title: {
          tag: "plain_text",
          content: `🧭 信源拓荒简报 (${count} 个高价值一手源发现)`,
        },
      },
      elements,
    };

    let delivered = false;
    if (webhookUrl) {
      try {
        const res = await postWebhook(webhookUrl, card);
        delivered = res.ok;
      } catch (err: any) {
        console.warn("[source-scout] 飞书推送异常:", err.message);
      }
    }

    return {
      success: true,
      delivered,
      itemsCount: count,
    };
  },
};
