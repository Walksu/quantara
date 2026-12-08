import { SITE } from "@aihot/industry/site";
import { credential } from "../config.ts";
import { postWebhook } from "../notify/feishu.ts";
import {
  getAdminIssueById,
  listSubscriptions,
  recordDelivery,
  updateSubscriptionStatus,
} from "./store.ts";
import type { ProPushResult } from "@aihot/contracts/pro";

export function getSiteBaseUrl(): string {
  const url = process.env.SITE_URL || SITE.defaultUrl || "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

export interface FeaturedProductSlot {
  id: string;
  slug?: string;
  title: string;
  author: string;
  mediaType: string;
  readingMinutes?: number;
  curatorComment?: string | null;
  summary?: string;
}

export interface BuildCardOptions {
  issueNo: number;
  title: string;
  summary: string;
  bullets?: string[];
  issueId: string;
  featuredProduct?: FeaturedProductSlot | null;
  headlineSponsor?: {
    sponsorId?: string;
    name: string;
    tagline: string;
    ctaText: string;
    ctaUrl: string;
    larkCardTheme?: string;
  } | null;
}

export function buildFeishuCard(opts: BuildCardOptions): Record<string, unknown> {
  const baseUrl = getSiteBaseUrl();
  const issueUrl = `${baseUrl}/pro/${opts.issueId}`;
  const siteUrl = baseUrl;
  const headlineClickUrl = `${baseUrl}/api/site/pro/headline-click/${opts.issueId}`;

  const elements: unknown[] = [];

  if (opts.headlineSponsor) {
    elements.push(
      {
        tag: "div",
        text: {
          tag: "lark_md",
          content: `🌟 **【本期内参独家冠名 · ${opts.headlineSponsor.name}】**\n> 💡 *${opts.headlineSponsor.tagline}*\n*感谢 ${opts.headlineSponsor.name} 独家支持。本周报直推 3,500+ 企业决策群。*`,
        },
      },
      {
        tag: "action",
        actions: [
          {
            tag: "button",
            text: {
              tag: "plain_text",
              content: `🛠️ ${opts.headlineSponsor.ctaText} ↗`,
            },
            type: "primary",
            url: headlineClickUrl,
          },
        ],
      },
      { tag: "hr" }
    );
  }

  elements.push(
    {
      tag: "div",
      text: {
        tag: "lark_md",
        content: `**本期导读**：${opts.summary}`,
      },
    },
    { tag: "hr" }
  );

  if (opts.featuredProduct) {
    const prodUrl = `${baseUrl}/products/${opts.featuredProduct.slug || opts.featuredProduct.id}`;
    const commentOrSummary = opts.featuredProduct.curatorComment || opts.featuredProduct.summary || "";
    elements.push({
      tag: "div",
      text: {
        tag: "lark_md",
        content: `### ⭐️ 【量子基态主理人专栏 · 本期精选】\n**[${opts.featuredProduct.title}](${prodUrl})**\n*✍️ ${opts.featuredProduct.author} · ${opts.featuredProduct.mediaType === "video" ? "🎬 精选视频" : `📖 ${opts.featuredProduct.readingMinutes || 10} 分钟深度拆解`}*\n\n> 💡 **主理人导读**：${commentOrSummary}`,
      },
    });
    elements.push({ tag: "hr" });
  }

  if (opts.bullets && opts.bullets.length > 0) {
    const bulletMarkdown = opts.bullets.map((b) => `• ${b}`).join("\n");
    elements.push({
      tag: "div",
      text: {
        tag: "lark_md",
        content: `### 📌 本周核心看点\n${bulletMarkdown}`,
      },
    });
    elements.push({ tag: "hr" });
  }

  elements.push({
    tag: "action",
    actions: [
      {
        tag: "button",
        text: {
          tag: "plain_text",
          content: "📖 打开网页阅读完整版",
        },
        type: "primary",
        url: issueUrl,
      },
      ...(opts.featuredProduct
        ? [
            {
              tag: "button",
              text: {
                tag: "plain_text",
                content: "⭐️ 专栏拆解直达",
              },
              type: "default",
              url: `${baseUrl}/products/${opts.featuredProduct.slug || opts.featuredProduct.id}`,
            },
          ]
        : []),
      {
        tag: "button",
        text: {
          tag: "plain_text",
          content: `🌐 ${SITE.nameZh}官网`,
        },
        type: "default",
        url: siteUrl,
      },
    ],
  });

  const headerTitle = opts.headlineSponsor
    ? `【${SITE.nameZh} PRO 内参】第 ${opts.issueNo} 期 · 独家呈现 · ${opts.headlineSponsor.name}`
    : `【${SITE.nameZh} PRO 内参】第 ${opts.issueNo} 期 · ${opts.title}`;

  const headerTemplate = opts.headlineSponsor?.larkCardTheme || "blue";

  return {
    header: {
      title: {
        tag: "plain_text",
        content: headerTitle,
      },
      template: headerTemplate,
    },
    elements,
  };
}

export async function pushIssueToFeishu(
  issueId: string,
  options: { testOnly?: boolean; targetUrl?: string } = {}
): Promise<ProPushResult> {
  const issue = await getAdminIssueById(issueId);
  if (!issue) {
    throw new Error(`Issue not found: ${issueId}`);
  }

  // Determine card payload
  const cardPayload =
    issue.feishuCard && typeof issue.feishuCard === "object"
      ? issue.feishuCard
      : buildFeishuCard({
          issueId: issue.id,
          issueNo: issue.issueNo,
          title: issue.title,
          summary: issue.summary,
          bullets: (issue.metadata?.bullets as string[]) || [],
          headlineSponsor: issue.headlineSponsor
            ? {
                sponsorId: issue.headlineSponsor.sponsorId,
                name: issue.headlineSponsor.sponsorName,
                tagline: issue.headlineSponsor.tagline,
                ctaText: issue.headlineSponsor.ctaText,
                ctaUrl: issue.headlineSponsor.ctaUrl,
                larkCardTheme: issue.headlineSponsor.larkCardTheme,
              }
            : null,
        });

  interface TargetItem {
    name: string;
    url: string;
    subId?: string;
  }

  const targets: TargetItem[] = [];

  if (options.testOnly) {
    const testUrl =
      options.targetUrl ||
      process.env.FEISHU_PRO_TEST_WEBHOOK_URL ||
      process.env.FEISHU_PRO_MAIN_WEBHOOK_URL ||
      credential("integrations", "FEISHU_PUSH_WEBHOOK_URL");

    if (!testUrl) {
      throw new Error("No test Feishu webhook configured (FEISHU_PRO_TEST_WEBHOOK_URL)");
    }
    targets.push({ name: "管理员测试群", url: testUrl });
  } else {
    // 1. Official main group webhook
    const mainUrl =
      process.env.FEISHU_PRO_MAIN_WEBHOOK_URL ||
      credential("integrations", "FEISHU_PUSH_WEBHOOK_URL");
    if (mainUrl) {
      targets.push({ name: "官方订阅主群", url: mainUrl });
    }

    // 2. Active external team subscriptions
    const subs = await listSubscriptions();
    for (const s of subs) {
      if (s.status === "active") {
        targets.push({ name: s.name, url: s.webhookUrl, subId: s.id });
      }
    }
  }

  if (targets.length === 0) {
    return {
      success: false,
      totalTargets: 0,
      sentCount: 0,
      failedCount: 0,
      details: [{ target: "none", status: "failed", error: "未配置任何飞书 Webhook 接收目标" }],
    };
  }

  let sentCount = 0;
  let failedCount = 0;
  const details: Array<{ target: string; status: string; error?: string }> = [];

  for (const t of targets) {
    try {
      const res = await postWebhook(t.url, cardPayload);
      if (res.ok) {
        sentCount++;
        details.push({ target: t.name, status: "sent" });
        await recordDelivery(issue.id, t.url, t.name, "sent", res.body);
        if (t.subId) {
          await updateSubscriptionStatus(t.subId, "active");
        }
      } else {
        failedCount++;
        const errorMsg = `HTTP ${res.status}: ${res.body}`;
        details.push({ target: t.name, status: "failed", error: errorMsg });
        await recordDelivery(issue.id, t.url, t.name, "failed", errorMsg);
        if (t.subId) {
          await updateSubscriptionStatus(t.subId, "failed", errorMsg);
        }
      }
    } catch (err: any) {
      failedCount++;
      const errorMsg = err.message || String(err);
      details.push({ target: t.name, status: "failed", error: errorMsg });
      await recordDelivery(issue.id, t.url, t.name, "failed", errorMsg);
      if (t.subId) {
        await updateSubscriptionStatus(t.subId, "failed", errorMsg);
      }
    }
  }

  return {
    success: sentCount > 0,
    totalTargets: targets.length,
    sentCount,
    failedCount,
    details,
  };
}
