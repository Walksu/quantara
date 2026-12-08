// PRO Personal Sandbox (Private Intelligence Radar) Store & Pipeline
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { newShortId } from "../lib/ids.ts";
import { collapseWhitespace, stripTags } from "../lib/text.ts";
import { chatJson, MODELS } from "../providers/llm.ts";
import { postWebhook } from "../notify/feishu.ts";
import type { MemberProfile } from "@aihot/contracts/pro";
import type {
  AddSandboxSourceRequest,
  AddSandboxSourceResponse,
  SandboxArticleItem,
  SandboxDigestItem,
  SandboxOverviewResponse,
  SandboxQuotaInfo,
  SandboxSourceItem,
  SandboxSourceStatus,
} from "@aihot/contracts/sandbox";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  cdataPropName: "#cdata",
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
});

function textVal(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return textVal(v[0]);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("#cdata" in o) return textVal(o["#cdata"]);
    if ("#text" in o) return textVal(o["#text"]);
  }
  return "";
}

function arrVal<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function parseDate(v: string): Date | null {
  if (!v) return null;
  const t = Date.parse(v);
  if (Number.isFinite(t)) return new Date(t);
  const cleaned = v.replace(/星期[一二三四五六日天]/, "").replace(/\s+/g, " ").trim();
  const t2 = Date.parse(cleaned);
  return Number.isFinite(t2) ? new Date(t2) : null;
}

export async function getMemberSandboxQuota(member: MemberProfile | null): Promise<SandboxQuotaInfo> {
  if (!member) {
    return {
      tier: "guest",
      isPro: false,
      maxSources: 0,
      usedSources: 0,
      remainingSources: 0,
      canAdd: false,
    };
  }

  const isPro = Boolean(member.isPro);
  const maxSources = !isPro ? 1 : member.tier === "pro_team" ? 20 : 5;

  const [row] = await sql<Array<{ cnt: string | number }>>`
    SELECT count(*)::int as cnt FROM member_sandbox_sources WHERE member_id = ${member.id}
  `;
  const usedSources = Number(row?.cnt) || 0;
  const remainingSources = Math.max(0, maxSources - usedSources);

  return {
    tier: member.tier,
    isPro,
    maxSources,
    usedSources,
    remainingSources,
    canAdd: usedSources < maxSources,
  };
}

function mapSourceRow(row: any): SandboxSourceItem {
  return {
    id: row.id,
    memberId: row.member_id,
    name: row.name,
    url: row.url,
    feedUrl: row.feed_url,
    kind: row.kind,
    status: row.status as SandboxSourceStatus,
    intervalMinutes: Number(row.interval_minutes) || 120,
    feishuWebhook: row.feishu_webhook,
    lastFetchAt: row.last_fetch_at instanceof Date ? row.last_fetch_at.toISOString() : null,
    lastError: row.last_error,
    fetchCount: Number(row.fetch_count) || 0,
    itemCount: Number(row.item_count) || 0,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function mapArticleRow(row: any): SandboxArticleItem {
  return {
    id: row.id,
    sandboxSourceId: row.sandbox_source_id,
    sourceName: row.source_name || undefined,
    title: row.title,
    url: row.url,
    summaryZh: row.summary_zh,
    keyTakeaways: Array.isArray(row.key_takeaways) ? row.key_takeaways : [],
    publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : null,
    discoveredAt: row.discovered_at instanceof Date ? row.discovered_at.toISOString() : String(row.discovered_at),
  };
}

function mapDigestRow(row: any): SandboxDigestItem {
  return {
    id: row.id,
    title: row.title,
    dateStr: row.date_str,
    contentZh: row.content_zh,
    articleIds: Array.isArray(row.article_ids) ? row.article_ids : [],
    sentToFeishu: Boolean(row.sent_to_feishu),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export async function getMemberSandboxOverview(member: MemberProfile): Promise<SandboxOverviewResponse> {
  const quota = await getMemberSandboxQuota(member);

  const sourcesRows = await sql`
    SELECT * FROM member_sandbox_sources
    WHERE member_id = ${member.id}
    ORDER BY created_at DESC
  `;

  const articlesRows = await sql`
    SELECT a.*, s.name as source_name
    FROM member_sandbox_articles a
    LEFT JOIN member_sandbox_sources s ON s.id = a.sandbox_source_id
    WHERE a.member_id = ${member.id}
    ORDER BY a.discovered_at DESC
    LIMIT 30
  `;

  const [digestRow] = await sql`
    SELECT * FROM member_sandbox_digests
    WHERE member_id = ${member.id}
    ORDER BY created_at DESC
    LIMIT 1
  `;

  return {
    sources: sourcesRows.map(mapSourceRow),
    articles: articlesRows.map(mapArticleRow),
    latestDigest: digestRow ? mapDigestRow(digestRow) : null,
    quota,
  };
}

export async function addMemberSandboxSource(
  member: MemberProfile,
  req: AddSandboxSourceRequest
): Promise<AddSandboxSourceResponse> {
  const quota = await getMemberSandboxQuota(member);
  if (!quota.canAdd) {
    throw new Error(
      `您的专属私有信源配额已达上限（${quota.maxSources}个）。如需扩充配额，请升级至 PRO 企业团队版。`
    );
  }

  const url = req.url.trim();
  let name = (req.name || "").trim();
  let feedUrl: string | null = null;
  let kind = "rss";

  // Quick inspection of the target URL to extract feed / title
  try {
    const isYouTube = /(?:youtube\.com\/(?:@|channel\/|c\/|watch\?)|youtu\.be\/)/i.test(url);
    if (isYouTube) {
      kind = "youtube";
      const channelMatch = /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,24})/i.exec(url);
      let channelId = channelMatch ? channelMatch[1] : null;

      const res = await guardedFetch(url, { timeoutMs: 12000 });
      if (res.status === 200) {
        const html = res.text();
        if (!channelId) {
          const matchMeta = /itemprop="channelId"\s+content="(UC[a-zA-Z0-9_-]{20,24})"/i.exec(html) ||
            /"channelId":"(UC[a-zA-Z0-9_-]{20,24})"/i.exec(html);
          if (matchMeta) channelId = matchMeta[1]!;
        }
        if (!name) {
          const titleMatch = /<meta\s+property="og:title"\s+content="([^"]+)"/i.exec(html) ||
            /<title>(.*?)<\/title>/i.exec(html);
          if (titleMatch) name = collapseWhitespace(stripTags(titleMatch[1]!)).replace(/ - YouTube$/, "");
        }
      }
      if (channelId) {
        feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
      }
    } else {
      const res = await guardedFetch(url, { timeoutMs: 12000 });
      if (res.status === 200) {
        const textContent = res.text();
        const isDirectXml = /^\s*<\?xml/i.test(textContent) || /^\s*<(?:rss|feed)/i.test(textContent);
        if (isDirectXml) {
          feedUrl = url;
          try {
            const parsed = xmlParser.parse(textContent) as any;
            name = name || textVal(parsed?.rss?.channel?.title || parsed?.feed?.title);
          } catch {}
        } else {
          const rssMatch = /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i.exec(textContent) ||
            /<link[^>]+href=["']([^"']+)["'][^>]+type=["']application\/(?:rss|atom)\+xml["']/i.exec(textContent);
          if (rssMatch) {
            feedUrl = new URL(rssMatch[1]!, url).toString();
          }
          if (!name) {
            const titleMatch = /<meta\s+property="og:title"\s+content="([^"]+)"/i.exec(textContent) ||
              /<title>(.*?)<\/title>/i.exec(textContent);
            if (titleMatch) name = collapseWhitespace(stripTags(titleMatch[1]!));
          }
        }
      }
    }
  } catch (err) {
    // If fetch failed, proceed with given values
  }

  name = name || url.replace(/^https?:\/\//i, "").split("/")[0] || "私有信源";
  const sourceId = `sb_src_${newShortId(8).toLowerCase()}`;

  const [row] = await sql`
    INSERT INTO member_sandbox_sources (
      id, member_id, name, url, feed_url, kind, status, interval_minutes,
      feishu_webhook, last_fetch_at, created_at, updated_at
    ) VALUES (
      ${sourceId},
      ${member.id},
      ${name},
      ${url},
      ${feedUrl ?? null},
      ${kind === "youtube" ? "rss" : kind},
      'active',
      ${req.intervalMinutes || 120},
      ${req.feishuWebhook?.trim() || null},
      now(),
      now(),
      now()
    ) RETURNING *
  `;

  // Immediately trigger initial ingestion
  let newArticlesFound = 0;
  try {
    newArticlesFound = await fetchSandboxSourceNow(sourceId, member.id);
  } catch (err) {
    console.warn(`[sandbox] initial fetch error for ${sourceId}:`, err);
  }

  return {
    success: true,
    source: mapSourceRow(row),
    newArticlesFound,
    message: `专属信源已成功创建！已完成首轮雷达扫描，抓取到 ${newArticlesFound} 条最新动态。`,
  };
}

const ArticleSummarySchema = z.object({
  summaryZh: z.string().min(10),
  keyTakeaways: z.array(z.string()).min(1).max(5),
});

export async function fetchSandboxSourceNow(sourceId: string, memberId?: string): Promise<number> {
  const [source] = await sql`
    SELECT * FROM member_sandbox_sources WHERE id = ${sourceId}
  `;
  if (!source) throw new Error("专属信源不存在");
  if (memberId && source.member_id !== memberId) {
    throw new Error("无权访问该私有信源");
  }

  const targetUrl = source.feed_url || source.url;
  let newCount = 0;

  try {
    const res = await guardedFetch(targetUrl, { timeoutMs: 15000 });
    if (res.status >= 400) {
      await sql`
        UPDATE member_sandbox_sources
        SET status = 'error', last_error = ${`HTTP ${res.status}`}, updated_at = now()
        WHERE id = ${sourceId}
      `;
      return 0;
    }

    const xml = res.text();
    const parsed = xmlParser.parse(xml) as any;
    let items: Array<{ title: string; url: string; date?: string; snippet?: string }> = [];

    if (parsed.rss?.channel) {
      const ch = parsed.rss.channel;
      const rawItems = arrVal(ch.item);
      for (const it of rawItems.slice(0, 8)) {
        const title = textVal(it.title);
        const link = textVal(it.link);
        if (title && link) {
          items.push({
            title,
            url: link,
            date: textVal(it.pubDate),
            snippet: textVal(it.description || it["content:encoded"]),
          });
        }
      }
    } else if (parsed.feed) {
      const f = parsed.feed;
      const rawEntries = arrVal(f.entry);
      for (const en of rawEntries.slice(0, 8)) {
        const title = textVal(en.title);
        let link = "";
        const links = arrVal(en.link);
        if (links.length > 0) {
          const alt = links.find((l: any) => l["@rel"] === "alternate") || links[0];
          link = typeof alt === "string" ? alt : alt?.["@href"] || "";
        }
        if (title && link) {
          items.push({
            title,
            url: link,
            date: textVal(en.published || en.updated),
            snippet: textVal(en.summary || en.content),
          });
        }
      }
    }

    for (const item of items) {
      // Check duplicate
      const [existing] = await sql`
        SELECT id FROM member_sandbox_articles
        WHERE member_id = ${source.member_id} AND url = ${item.url}
      `;
      if (existing) continue;

      // Extract AI Summary & Key Takeaways
      let summaryZh = item.snippet ? collapseWhitespace(stripTags(item.snippet)).slice(0, 180) : "已抓取并完成专属结构化清洗。";
      let keyTakeaways: string[] = ["高价值技术动态跟踪", "纳入个人情报雷达"];

      const prompt = `你是一名顶级对冲基金与大厂高管的【私人情报分析师】。
高端会员的私有信源《${source.name}》捕获了一条最新技术研判/访谈/文章。请提炼其核心硬核事实与对产研/投资决策的实质启示。

【标题】: ${item.title}
【内容片段】: ${item.snippet ? collapseWhitespace(stripTags(item.snippet)).slice(0, 600) : "暂无完整正文"}

请输出 JSON:
{
  "summaryZh": "100~200字客观严谨中文情报概要，直击技术内核与商业变量，禁止空话。",
  "keyTakeaways": [
    "要点1（必须包含实质数据、架构命名或核心论断）",
    "要点2",
    "要点3"
  ]
}`;

      try {
        const aiRes = await chatJson({
          model: MODELS["default"]?.model ? "default" : "glm-5.3-flash",
          purpose: "sandbox_article_digest",
          subject: "member_radar",
          promptVersion: "1.0",
          system: "你是一名冷静客观的私人智囊情报分析师。",
          user: prompt,
          schema: ArticleSummarySchema,
          temperature: 0.1,
          maxTokens: 500,
        });
        if (aiRes?.data) {
          summaryZh = aiRes.data.summaryZh;
          keyTakeaways = aiRes.data.keyTakeaways;
        }
      } catch {
        // Fallback
      }

      const articleId = `sb_art_${newShortId(8).toLowerCase()}`;
      const pubDate = parseDate(item.date || "");

      await sql`
        INSERT INTO member_sandbox_articles (
          id, sandbox_source_id, member_id, title, url, summary_zh, key_takeaways,
          published_at, discovered_at
        ) VALUES (
          ${articleId},
          ${source.id},
          ${source.member_id},
          ${item.title},
          ${item.url},
          ${summaryZh},
          ${sql.json(keyTakeaways as never)},
          ${pubDate ? pubDate.toISOString() : null},
          now()
        ) ON CONFLICT (member_id, url) DO NOTHING
      `;
      newCount += 1;
    }

    await sql`
      UPDATE member_sandbox_sources
      SET fetch_count = fetch_count + 1,
          item_count = (SELECT count(*) FROM member_sandbox_articles WHERE sandbox_source_id = ${sourceId}),
          last_fetch_at = now(),
          last_error = null,
          status = 'active',
          updated_at = now()
      WHERE id = ${sourceId}
    `;

    return newCount;
  } catch (err: any) {
    await sql`
      UPDATE member_sandbox_sources
      SET last_error = ${String(err.message).slice(0, 300)},
          status = 'error',
          updated_at = now()
      WHERE id = ${sourceId}
    `;
    throw err;
  }
}

export async function deleteMemberSandboxSource(memberId: string, sourceId: string): Promise<boolean> {
  const result = await sql`
    DELETE FROM member_sandbox_sources
    WHERE id = ${sourceId} AND member_id = ${memberId}
    RETURNING id
  `;
  return result.length > 0;
}

const ExecutiveDigestSchema = z.object({
  title: z.string().min(5),
  contentZh: z.string().min(50),
});

export async function generateMemberSandboxDigest(member: MemberProfile): Promise<SandboxDigestItem> {
  const articles = await sql`
    SELECT a.*, s.name as source_name
    FROM member_sandbox_articles a
    LEFT JOIN member_sandbox_sources s ON s.id = a.sandbox_source_id
    WHERE a.member_id = ${member.id}
    ORDER BY a.discovered_at DESC
    LIMIT 10
  `;

  if (articles.length === 0) {
    throw new Error("您的私有情报雷达目前暂无捕获的文章动态，请先添加私有信源或点击立即巡检。");
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const articlesBrief = articles
    .map(
      (a, idx) =>
        `[${idx + 1}] 《${a.title}》（来自私有信源: ${a.source_name || "专属通道"}）\n概要: ${a.summary_zh}\n要点: ${(a.key_takeaways || []).join("；")}`
    )
    .join("\n\n");

  const prompt = `你是一名顶级产研智库为 PRO 会员服务的【私人专属情报参谋】。
以下是会员个人私有雷达（Personal Sandbox）近期抓取并清洗出的专属情报列表：

${articlesBrief}

请为该会员生成一份今日《私人专属情报内参简报》（Markdown 格式）：
规范要求：
1. title: 包含今日日期与最有价值的战略研判主题（如“2026-10-15 私人情报内参：...”）
2. contentZh: 格式优雅、层次分明的 Markdown 简报，包含：
   - 🎯 **【核心态势速览】**（200字提炼全局信号与重大异动）
   - 🔬 **【硬核突破与架构洞察】**（分项归纳各私有信源披露的底层机理、代码或评测）
   - 💡 **【产研与投资决策启示】**（为该会员量身定制的落地选型避坑与行动建议）
禁止空话套话，禁止营销噱头。`;

  let digestTitle = `${dateStr} 私人专属情报晨报`;
  let digestContent = "今日私有雷达动态已完成汇总分析。";

  try {
    const aiRes = await chatJson({
      model: MODELS["default"]?.model ? "default" : "glm-5.3-flash",
      purpose: "sandbox_executive_digest",
      subject: "member_sandbox",
      promptVersion: "1.0",
      system: "你是一名冷静、严谨、深谙 AI 底层架构的私人情报参谋。",
      user: prompt,
      schema: ExecutiveDigestSchema,
      temperature: 0.2,
      maxTokens: 1200,
    });
    if (aiRes?.data) {
      digestTitle = aiRes.data.title;
      digestContent = aiRes.data.contentZh;
    }
  } catch (err: any) {
    digestContent = `### ${dateStr} 私人情报汇编\n\n已成功从您的 ${articles.length} 个私有信源捕获最新动态，系统已将其归档至时间轴下方。`;
  }

  const digestId = `sb_dig_${newShortId(8).toLowerCase()}`;
  const articleIds = articles.map((a) => a.id);

  // Check if member configured Feishu Webhook
  const [sourceWithWebhook] = await sql`
    SELECT feishu_webhook FROM member_sandbox_sources
    WHERE member_id = ${member.id} AND feishu_webhook IS NOT NULL AND feishu_webhook != ''
    LIMIT 1
  `;

  let sentToFeishu = false;
  if (sourceWithWebhook?.feishu_webhook) {
    try {
      const webhookUrl = sourceWithWebhook.feishu_webhook;
      await postWebhook(webhookUrl, {
        msg_type: "interactive",
        card: {
          config: { wide_screen_mode: true },
          header: {
            title: { tag: "plain_text", content: `📡 ${digestTitle}` },
            template: "carmine",
          },
          elements: [
            {
              tag: "div",
              text: {
                tag: "lark_md",
                content: `${digestContent.slice(0, 1500)}\n\n*(已推送到您的专属私有飞书群)*`,
              },
            },
            {
              tag: "action",
              actions: [
                {
                  tag: "button",
                  text: { tag: "plain_text", content: "打开控制台查看完整雷达" },
                  type: "primary",
                  url: `${process.env.SITE_URL || "http://localhost:3000"}/pro?tab=sandbox`,
                },
              ],
            },
          ],
        },
      });
      sentToFeishu = true;
    } catch (pushErr) {
      console.warn("[sandbox] Feishu webhook push failed:", pushErr);
    }
  }

  const [row] = await sql`
    INSERT INTO member_sandbox_digests (
      id, member_id, title, date_str, content_zh, article_ids, sent_to_feishu, created_at
    ) VALUES (
      ${digestId},
      ${member.id},
      ${digestTitle},
      ${dateStr},
      ${digestContent},
      ${articleIds},
      ${sentToFeishu},
      now()
    ) RETURNING *
  `;

  return mapDigestRow(row);
}

export async function updateMemberSandboxWebhook(memberId: string, webhookUrl: string): Promise<boolean> {
  await sql`
    UPDATE member_sandbox_sources
    SET feishu_webhook = ${webhookUrl.trim() || null}, updated_at = now()
    WHERE member_id = ${memberId}
  `;
  return true;
}

/**
 * 后台周期性自动调度巡检并抓取所有已到期的会员专属私有信源
 */
export async function sweepDueMemberSandboxSources(): Promise<{ checked: number; fetched: number; errors: number }> {
  const dueSources = await sql<Array<{ id: string; member_id: string; name: string }>>`
    SELECT id, member_id, name FROM member_sandbox_sources
    WHERE status = 'active'
      AND (
        last_fetch_at IS NULL
        OR last_fetch_at + (interval_minutes * interval '1 minute') <= now()
      )
    ORDER BY last_fetch_at ASC NULLS FIRST
    LIMIT 20
  `;

  let fetched = 0;
  let errors = 0;

  for (const s of dueSources) {
    try {
      const count = await fetchSandboxSourceNow(s.id, s.member_id);
      if (count > 0) fetched += count;
    } catch (err) {
      errors += 1;
      console.warn(`[sandbox-sweep] Error fetching source ${s.id} (${s.name}):`, err);
    }
  }

  return { checked: dueSources.length, fetched, errors };
}

