import { randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import { config } from "../config.ts";
import { postWebhook } from "../notify/feishu.ts";
import { beijingTime } from "@aihot/contracts/time";
import { CATEGORY_LABELS, type CategoryKey } from "@aihot/contracts/taxonomy";
import { getSiteBaseUrl } from "./feishu-card.ts";
import type {
  TeamFeishuSubscription,
  SaveTeamFeishuInput,
} from "@aihot/contracts/team-feishu";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CATEGORY_ICONS: Record<string, string> = {
  "ai-models": "🧠",
  infra: "⚡",
  agent: "🤖",
  "ai-products": "💻",
  paper: "📄",
  embodied: "🦾",
  industry: "🏢",
  finance: "📈",
  opinion: "🎙️",
  security: "🛡️",
  default: "🚀",
};

/**
 * 确保 team_feishu_subscriptions 表已初始化
 */
export async function ensureTeamFeishuTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS team_feishu_subscriptions (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      webhook_url TEXT NOT NULL,
      enabled BOOLEAN NOT NULL DEFAULT true,
      last_pushed_at TIMESTAMPTZ,
      fail_count INT NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT uk_team_feishu_member UNIQUE (member_id)
    );
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_team_feishu_enabled ON team_feishu_subscriptions (enabled);
  `;
}

interface TeamFeishuRow {
  id: string;
  member_id: string;
  name: string;
  webhook_url: string;
  enabled: boolean;
  last_pushed_at: Date | null;
  fail_count: number;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
}

function toSubscription(row: TeamFeishuRow): TeamFeishuSubscription {
  return {
    id: row.id,
    memberId: row.member_id,
    name: row.name,
    webhookUrl: row.webhook_url,
    enabled: row.enabled,
    lastPushedAt: row.last_pushed_at ? row.last_pushed_at.toISOString() : null,
    failCount: row.fail_count,
    lastError: row.last_error,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function getTeamFeishuSubscription(memberId: string): Promise<TeamFeishuSubscription | null> {
  await ensureTeamFeishuTable();
  const [row] = await sql<TeamFeishuRow[]>`
    SELECT * FROM team_feishu_subscriptions WHERE member_id = ${memberId} LIMIT 1
  `;
  return row ? toSubscription(row) : null;
}

export async function saveTeamFeishuSubscription(
  memberId: string,
  input: SaveTeamFeishuInput
): Promise<TeamFeishuSubscription> {
  await ensureTeamFeishuTable();
  const trimmedUrl = input.webhookUrl.trim();
  const trimmedName = input.name.trim() || "团队飞书群";
  const enabled = input.enabled !== false;
  const id = `tfs_${randomBytes(8).toString("hex")}`;

  const [row] = await sql<TeamFeishuRow[]>`
    INSERT INTO team_feishu_subscriptions (
      id, member_id, name, webhook_url, enabled, fail_count, last_error, updated_at
    ) VALUES (
      ${id}, ${memberId}, ${trimmedName}, ${trimmedUrl}, ${enabled}, 0, NULL, now()
    )
    ON CONFLICT (member_id) DO UPDATE SET
      name = EXCLUDED.name,
      webhook_url = EXCLUDED.webhook_url,
      enabled = EXCLUDED.enabled,
      fail_count = 0,
      last_error = NULL,
      updated_at = now()
    RETURNING *
  `;
  return toSubscription(row!);
}

export interface ArticleDigestItem {
  articleId: string;
  title: string;
  originalTitle: string | null;
  summary: string | null;
  category: CategoryKey | null;
  url: string;
  sourceName: string;
  timelineAt: Date;
  discoveredAt: Date;
}

function formatRelativeTime(date: Date, now: Date): string {
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return `${days}天前`;
}

/**
 * 组装分卷飞书交互文本卡片 (按每 5 条拆分一张卡片)
 */
export function buildTeam4HourCards(
  articles: ArticleDigestItem[],
  windowLabel: string,
  options: { isTest?: boolean } = {}
): Record<string, unknown>[] {
  const baseUrl = getSiteBaseUrl();
  const CHUNK_SIZE = 5;
  const chunks: ArticleDigestItem[][] = [];

  for (let i = 0; i < articles.length; i += CHUNK_SIZE) {
    chunks.push(articles.slice(i, i + CHUNK_SIZE));
  }

  if (chunks.length === 0) return [];

  const totalChunks = chunks.length;
  const totalArticles = articles.length;
  const now = new Date();

  return chunks.map((chunk, chunkIdx) => {
    const isFirstChunk = chunkIdx === 0;
    const isLastChunk = chunkIdx === totalChunks - 1;
    const startIdx = chunkIdx * CHUNK_SIZE;
    const endIdx = startIdx + chunk.length;

    const elements: unknown[] = [];

    // 顶部引导提示
    if (options.isTest) {
      elements.push({
        tag: "div",
        text: {
          tag: "lark_md",
          content: `🧪 **【连通性握手测试成功】** 这是为您发送的模拟速报示例，真实抓取资讯排版如下：`,
        },
      });
      elements.push({ tag: "hr" });
    } else if (isFirstChunk) {
      const splitNote =
        totalChunks > 1
          ? `（全量资讯共 ${totalArticles} 条，已拆分为 ${totalChunks} 篇顺序播报，正在发送第 1~${endIdx} 条）`
          : `（全量资讯共 ${totalArticles} 条）`;
      elements.push({
        tag: "div",
        text: {
          tag: "lark_md",
          content: `💡 **本周期 (过去4小时) 全网巡检完成，共捕获入库 ${totalArticles} 条新动态**${splitNote}：`,
        },
      });
      elements.push({ tag: "hr" });
    } else {
      const endNote = isLastChunk ? `（本期已全部播报完毕）` : ``;
      elements.push({
        tag: "div",
        text: {
          tag: "lark_md",
          content: `💡 **正在播报第 ${startIdx + 1}~${endIdx} 条新动态**${endNote}：`,
        },
      });
      elements.push({ tag: "hr" });
    }

    // 逐项渲染当前 chunk 内的 5 条动态
    chunk.forEach((item, itemIdx) => {
      const globalIdx = startIdx + itemIdx + 1;
      const catKey = item.category || "default";
      const catLabel = (item.category && CATEGORY_LABELS[item.category]) || "前沿动态";
      const catIcon = CATEGORY_ICONS[catKey] || CATEGORY_ICONS.default;
      const relTime = formatRelativeTime(item.discoveredAt || item.timelineAt, now);
      const summaryText = (item.summary || "入库审核已完成").trim().slice(0, 240);

      const inDepthUrl = `${baseUrl}/items/${item.articleId}`;
      const originalUrl = item.url;

      const lines = [
        `${globalIdx}. ${catIcon} **【${catLabel}】${item.title}**`,
        `   📌 信源：${item.sourceName} · ${relTime}发布`,
        `   > 📝 **核心要点**：${summaryText}`,
        `   🔗 传送门：[📖 站内精读](${inDepthUrl})  ·  [🌐 查看一手原文](${originalUrl})`,
      ];

      elements.push({
        tag: "div",
        text: {
          tag: "lark_md",
          content: lines.join("\n"),
        },
      });

      if (itemIdx < chunk.length - 1) {
        elements.push({ tag: "hr" });
      }
    });

    // 仅在最后一张尾卡添加全局操作按钮
    if (isLastChunk) {
      elements.push({ tag: "hr" });
      elements.push({
        tag: "action",
        actions: [
          {
            tag: "button",
            text: {
              tag: "plain_text",
              content: "🌐 打开团队看板浏览全部历史动态",
            },
            type: "primary",
            url: `${baseUrl}/all`,
          },
          {
            tag: "button",
            text: {
              tag: "plain_text",
              content: "⚙️ 飞书订阅管理",
            },
            type: "default",
            url: `${baseUrl}/pro?tab=teamFeishu`,
          },
        ],
      });
    }

    const titleSuffix = totalChunks > 1 ? ` [${chunkIdx + 1}/${totalChunks}]` : "";
    const cardTitle = options.isTest
      ? `【量子基态 · 团队专线】连通性握手测试 (Sample)`
      : `【量子基态 · 团队专线】全部动态 4小时速报 (${windowLabel})${titleSuffix}`;

    return {
      config: { wide_screen_mode: true },
      header: {
        title: {
          tag: "plain_text",
          content: cardTitle,
        },
        template: "indigo",
      },
      elements,
    };
  });
}

/**
 * 测试发送单张握手样本卡片
 */
export async function testTeamFeishuWebhook(webhookUrl: string): Promise<{ ok: boolean; status: number; body: string }> {
  const rows = await sql<ArticleDigestItem[]>`
    SELECT 
      p.article_id, p.title, p.original_title, p.summary, p.category, p.url, p.timeline_at, p.discovered_at,
      s.name as source_name
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    WHERE p.visibility = 'public'
    ORDER BY p.discovered_at DESC
    LIMIT 2
  `;

  const fallbackArticles: ArticleDigestItem[] = [
    {
      articleId: "sample_demo_1",
      title: "deepseek-ai/DeepSeek-V3 架构全面解析与权重开源",
      originalTitle: "DeepSeek-V3 Technical Report",
      summary: "全面引入 Multi-head Latent Attention (MLA) 与 DualPipe 重叠通信架构，大幅降低 KV Cache 显存占用并提升训练效率。",
      category: "ai-models",
      url: "https://github.com/deepseek-ai/DeepSeek-V3",
      sourceName: "GitHub Trending",
      timelineAt: new Date(),
      discoveredAt: new Date(),
    },
    {
      articleId: "sample_demo_2",
      title: "Scaling Laws for Test-Time Compute in Reasoning Models",
      originalTitle: "Scaling Laws for Test-Time Compute",
      summary: "定量分析了强化学习探索与推理深度的换算曲线，证实测试时计算量提升可显著突破原有预训练瓶颈。",
      category: "infra",
      url: "https://arxiv.org/abs/2408.03314",
      sourceName: "arXiv:cs.AI",
      timelineAt: new Date(),
      discoveredAt: new Date(),
    },
  ];

  const articlesToUse = rows.length > 0 ? rows : fallbackArticles;
  const cards = buildTeam4HourCards(articlesToUse, "测试批次", { isTest: true });
  const result = await postWebhook(webhookUrl, cards[0]);
  if (!result.ok) {
    throw new Error(`飞书 Webhook 拒绝投递 (HTTP ${result.status}): ${result.body}`);
  }
  return result;
}

/**
 * 4小时周期定时全网动态结算与分发作业
 */
export async function runTeamFeishu4HourDigest(): Promise<{
  activeSubscriptions: number;
  articlesFound: number;
  totalCardsSent: number;
  failures: number;
}> {
  await ensureTeamFeishuTable();

  // 1. 查询所有有效团队的活跃订阅
  const subs = await sql<TeamFeishuRow[]>`
    SELECT s.*
    FROM team_feishu_subscriptions s
    JOIN members m ON m.id = s.member_id
    WHERE s.enabled = true
      AND m.tier = 'pro_team'
      AND (m.valid_until IS NULL OR m.valid_until > now())
  `;

  if (subs.length === 0) {
    return { activeSubscriptions: 0, articlesFound: 0, totalCardsSent: 0, failures: 0 };
  }

  // 2. 检索过去 4 小时内入库公开的全部动态
  const cutoff = new Date(Date.now() - 4 * 3600_000);
  const articles = await sql<ArticleDigestItem[]>`
    SELECT 
      p.article_id, p.title, p.original_title, p.summary, p.category, p.url, p.timeline_at, p.discovered_at,
      s.name as source_name
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    WHERE p.visibility = 'public'
      AND p.discovered_at >= ${cutoff}
    ORDER BY p.discovered_at DESC
    LIMIT 40
  `;

  if (articles.length === 0) {
    return { activeSubscriptions: subs.length, articlesFound: 0, totalCardsSent: 0, failures: 0 };
  }

  // 3. 格式化时段标签 (如 08:00 - 12:00)
  const endLabel = beijingTime(Date.now()).slice(0, 5);
  const startLabel = beijingTime(cutoff).slice(0, 5);
  const windowLabel = `${startLabel} - ${endLabel}`;

  // 4. 组装切片卡片
  const cards = buildTeam4HourCards(articles, windowLabel);

  let totalCardsSent = 0;
  let failures = 0;

  // 5. 并发/按序派发到各个团队飞书群
  for (const sub of subs) {
    try {
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const res = await postWebhook(sub.webhook_url, card);
        if (res.ok) {
          totalCardsSent++;
        } else {
          failures++;
          await sql`
            UPDATE team_feishu_subscriptions
            SET fail_count = fail_count + 1, last_error = ${`HTTP ${res.status}: ${res.body.slice(0, 300)}`}, updated_at = now()
            WHERE id = ${sub.id}
          `;
        }
        // 切片卡片之间等待 750ms，避免乱序和触发流控
        if (i < cards.length - 1) {
          await sleep(750);
        }
      }

      await sql`
        UPDATE team_feishu_subscriptions
        SET last_pushed_at = now(), fail_count = 0, last_error = NULL, updated_at = now()
        WHERE id = ${sub.id}
      `;
    } catch (err: any) {
      failures++;
      await sql`
        UPDATE team_feishu_subscriptions
        SET fail_count = fail_count + 1, last_error = ${String(err?.message || err).slice(0, 300)}, updated_at = now()
        WHERE id = ${sub.id}
      `;
    }
  }

  return {
    activeSubscriptions: subs.length,
    articlesFound: articles.length,
    totalCardsSent,
    failures,
  };
}
