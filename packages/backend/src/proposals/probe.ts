// AI Probe Scout Agent for Community Source Proposals
import { XMLParser } from "fast-xml-parser";
import { guardedFetch } from "../lib/http-fetch.ts";
import { MODELS, chatJson } from "../providers/llm.ts";
import { collapseWhitespace, stripTags } from "../lib/text.ts";
import { z } from "zod";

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

export interface ProbeScoutResult {
  isAccessible: boolean;
  httpStatus?: number;
  detectedKind: "rss" | "youtube" | "web_list" | "external";
  canonicalName: string;
  feedUrl?: string | null;
  latestPostAt?: string | null;
  sampleTitles: string[];
  probeScore: number;
  probeSummary: string;
  suggestedTier: "T1" | "T1_5" | "T2";
  suggestedCategory: string;
}

const ProbeAiVerdictSchema = z.object({
  probeScore: z.number().min(0).max(100),
  probeSummary: z.string().min(5),
  canonicalName: z.string().min(1),
  suggestedTier: z.enum(["T1", "T1_5", "T2"]).default("T2"),
  suggestedCategory: z.string().default("research"),
});

export async function runProbeScout(
  rawUrl: string,
  userReason: string,
  suggestedName?: string
): Promise<ProbeScoutResult> {
  const url = rawUrl.trim();
  let isAccessible = false;
  let httpStatus = 0;
  let detectedKind: "rss" | "youtube" | "web_list" | "external" = "rss";
  let canonicalName = (suggestedName || "").trim();
  let feedUrl: string | null = null;
  let latestPostAt: string | null = null;
  const sampleTitles: string[] = [];

  try {
    // 1. YouTube detection
    const isYouTube = /(?:youtube\.com\/(?:@|channel\/|c\/|watch\?)|youtu\.be\/)/i.test(url);
    if (isYouTube) {
      detectedKind = "youtube";
      let channelId: string | null = null;
      const channelMatch = /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,24})/i.exec(url);
      if (channelMatch) {
        channelId = channelMatch[1]!;
      }

      const res = await guardedFetch(url, { timeoutMs: 15000 });
      httpStatus = res.status;
      if (res.status === 200) {
        isAccessible = true;
        const html = res.text();
        if (!channelId) {
          const matchMeta = /itemprop="channelId"\s+content="(UC[a-zA-Z0-9_-]{20,24})"/i.exec(html) ||
            /"channelId":"(UC[a-zA-Z0-9_-]{20,24})"/i.exec(html) ||
            /href="https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,24})"/i.exec(html);
          if (matchMeta) {
            channelId = matchMeta[1]!;
          }
        }

        if (!canonicalName) {
          const titleMatch = /<meta\s+property="og:title"\s+content="([^"]+)"/i.exec(html) ||
            /<title>(.*?)<\/title>/i.exec(html);
          if (titleMatch) {
            canonicalName = collapseWhitespace(stripTags(titleMatch[1]!)).replace(/ - YouTube$/, "");
          }
        }
      }

      if (channelId) {
        feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
        // Fetch YouTube feed
        try {
          const feedRes = await guardedFetch(feedUrl, { timeoutMs: 12000 });
          if (feedRes.status === 200) {
            const feedXml = feedRes.text();
            const parsed = xmlParser.parse(feedXml) as any;
            const feed = parsed?.feed;
            if (feed) {
              if (!canonicalName) {
                canonicalName = textVal(feed.title) || canonicalName;
              }
              const entries = arrVal(feed.entry);
              for (const entry of entries.slice(0, 5)) {
                const title = textVal(entry.title);
                if (title) sampleTitles.push(title);
                if (!latestPostAt && entry.published) {
                  const d = parseDate(textVal(entry.published));
                  if (d) latestPostAt = d.toISOString();
                }
              }
            }
          }
        } catch {
          // Feed fetch error fallback
        }
      }
    } else {
      // 2. RSS / Atom / Web page detection
      const res = await guardedFetch(url, { timeoutMs: 15000 });
      httpStatus = res.status;
      if (res.status >= 200 && res.status < 400) {
        isAccessible = true;
        const textContent = res.text();
        const isDirectXml = /^\s*<\?xml/i.test(textContent) || /^\s*<(?:rss|feed)/i.test(textContent);

        let xmlContentToParse: string | null = null;
        if (isDirectXml) {
          detectedKind = "rss";
          feedUrl = url;
          xmlContentToParse = textContent;
        } else {
          // It is an HTML page; look for RSS/Atom autodiscovery link
          const rssMatch = /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i.exec(textContent) ||
            /<link[^>]+href=["']([^"']+)["'][^>]+type=["']application\/(?:rss|atom)\+xml["']/i.exec(textContent);
          
          if (!canonicalName) {
            const titleMatch = /<meta\s+property="og:title"\s+content="([^"]+)"/i.exec(textContent) ||
              /<title>(.*?)<\/title>/i.exec(textContent);
            if (titleMatch) {
              canonicalName = collapseWhitespace(stripTags(titleMatch[1]!));
            }
          }

          if (rssMatch) {
            detectedKind = "rss";
            const relHref = rssMatch[1]!;
            try {
              feedUrl = new URL(relHref, url).toString();
              const feedRes = await guardedFetch(feedUrl, { timeoutMs: 12000 });
              if (feedRes.status === 200) {
                xmlContentToParse = feedRes.text();
              }
            } catch {
              // Could not fetch linked RSS, fallback to probe
            }
          }

          if (!xmlContentToParse) {
            // Probe common RSS/Atom paths (Substack, Ghost, WordPress, Medium, etc.)
            try {
              const parsedOrigin = new URL(url).origin;
              const probePaths = ["/feed", "/rss.xml", "/feed.xml", "/atom.xml", "/rss"];
              for (const path of probePaths) {
                try {
                  const candidateFeedUrl = `${parsedOrigin}${path}`;
                  const probeRes = await guardedFetch(candidateFeedUrl, { timeoutMs: 8000 });
                  if (probeRes.status === 200) {
                    const probeText = probeRes.text();
                    if (/^\s*<\?xml/i.test(probeText) || /<(?:rss|feed)/i.test(probeText)) {
                      detectedKind = "rss";
                      feedUrl = candidateFeedUrl;
                      xmlContentToParse = probeText;
                      break;
                    }
                  }
                } catch {}
              }
            } catch {}
          }

          if (!xmlContentToParse && !rssMatch) {
            detectedKind = "web_list";
          }
        }

        if (xmlContentToParse) {
          try {
            const parsed = xmlParser.parse(xmlContentToParse) as any;
            if (parsed.rss?.channel) {
              const ch = parsed.rss.channel;
              if (!canonicalName) canonicalName = textVal(ch.title);
              const items = arrVal(ch.item);
              for (const it of items.slice(0, 5)) {
                const title = textVal(it.title);
                if (title) sampleTitles.push(title);
                if (!latestPostAt && it.pubDate) {
                  const d = parseDate(textVal(it.pubDate));
                  if (d) latestPostAt = d.toISOString();
                }
              }
            } else if (parsed.feed) {
              const f = parsed.feed;
              if (!canonicalName) canonicalName = textVal(f.title);
              const entries = arrVal(f.entry);
              for (const entry of entries.slice(0, 5)) {
                const title = textVal(entry.title);
                if (title) sampleTitles.push(title);
                if (!latestPostAt && (entry.published || entry.updated)) {
                  const d = parseDate(textVal(entry.published || entry.updated));
                  if (d) latestPostAt = d.toISOString();
                }
              }
            }
          } catch {
            // XML parsing failure
          }
        }
      }
    }
  } catch (err: any) {
    httpStatus = 0;
    isAccessible = false;
  }

  canonicalName = canonicalName || (url.replace(/^https?:\/\//i, "").split("/")[0] || "未知信源");

  // 3. AI / LLM Content & Relevance Appraisal
  let probeScore = 75;
  let probeSummary = "该信源经探针检测可连通，推荐理由中肯，已列入社区共建投票池。";
  let suggestedTier: "T1" | "T1_5" | "T2" = "T2";
  let suggestedCategory = "research";

  const aiPrompt = `你是一名顶级技术智库的【信源探针特工】（Source Probe Scout Agent）。
社区读者为智库推荐了一个新信源提案，请根据以下技术探针抓取信息进行客观严谨的评估：

【信源名称】: ${canonicalName}
【信源链接】: ${url}
【检测类型】: ${detectedKind} (是否可连通: ${isAccessible ? "是" : "否"}, HTTP状态: ${httpStatus})
【检测到最新发布时间】: ${latestPostAt || "未获取到最新日期"}
【近期内容样本】:
${sampleTitles.length > 0 ? sampleTitles.map((t, idx) => `${idx + 1}. ${t}`).join("\n") : "（未直接获取到文章标题）"}

【读者推荐理由】:
“${userReason}”

【评估规则】:
1. probeScore (0~100):
   - 85~100: 极其契合（AI架构、底层大模型、前沿科研实验室、顶尖学者、硬核工程实践）
   - 70~84: 良好契合（前沿科技、开源开发、算力基础设施、高质量技术博客）
   - 45~69: 泛科技或一般讨论，技术密度适中
   - 0~44: 完全无关、营销广告、低俗垃圾或死链
2. probeSummary: 1~2 句专业中肯的中文裁决，指出该信源主理人/机构背景、核心内容价值及对读者的帮助。禁止空话震惊体。
3. suggestedTier: "T1" (顶尖大厂/国际顶刊实验室), "T1_5" (知名学术团队/顶级硬核专家), "T2" (优质独立专栏/技术自媒体)。
4. suggestedCategory: "research" | "infra" | "models" | "engineering" | "industry"
5. canonicalName: 整理出最规范清爽的信源中文或英文名。

请输出 JSON 格式。`;

  try {
    const aiRes = await chatJson({
      model: MODELS["default"]?.model ? "default" : "glm-5.3-flash",
      purpose: "probe_scout",
      subject: "source_proposal",
      promptVersion: "1.0",
      system: "你是一名顶级技术智库的信源探针特工，擅长评估信源的技术垂直度与学术/工程价值。",
      user: aiPrompt,
      schema: ProbeAiVerdictSchema,
      temperature: 0.2,
      maxTokens: 500,
    });

    if (aiRes?.data) {
      probeScore = Math.round(aiRes.data.probeScore);
      probeSummary = aiRes.data.probeSummary.trim();
      canonicalName = aiRes.data.canonicalName.trim() || canonicalName;
      suggestedTier = aiRes.data.suggestedTier;
      suggestedCategory = aiRes.data.suggestedCategory;
    }
  } catch {
    // Heuristic fallback if LLM is unavailable or offline
    let score = isAccessible ? 65 : 30;
    const allText = `${canonicalName} ${userReason} ${sampleTitles.join(" ")}`.toLowerCase();
    const highKeywords = ["ai", "llm", "transformer", "deep learning", "agent", "gpu", "neural", "compiler", "paper", "arxiv", "machine learning", "大模型", "算法", "智算", "神经网络"];
    let matchCount = 0;
    for (const kw of highKeywords) {
      if (allText.includes(kw)) matchCount += 1;
    }
    score += Math.min(25, matchCount * 5);
    if (latestPostAt) {
      const daysAgo = (Date.now() - new Date(latestPostAt).getTime()) / (1000 * 3600 * 24);
      if (daysAgo <= 30) score += 10;
      else if (daysAgo > 180) score -= 15;
    }
    probeScore = Math.max(10, Math.min(98, score));
    probeSummary = isAccessible
      ? `探针自动检测连通性正常（HTTP ${httpStatus}），主题聚焦前沿技术，活跃度良好，适合纳入共建观察池。`
      : `探针未能直接连通该地址（HTTP ${httpStatus}），请复核 URL 是否有效或需代理访问。`;
  }

  return {
    isAccessible,
    httpStatus,
    detectedKind,
    canonicalName,
    feedUrl,
    latestPostAt,
    sampleTitles,
    probeScore,
    probeSummary,
    suggestedTier,
    suggestedCategory,
  };
}
