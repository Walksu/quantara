import * as cheerio from "cheerio";
import { z } from "zod";
import type {
  ProductClipResult,
  ProductMediaType,
  ProductSourceType,
  VideoPlatform,
} from "@aihot/contracts/products";
import { config, credential } from "../config.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { readable } from "../content/extract.ts";
import { parseVideoUrl } from "./embed.ts";
import { chatJson } from "../providers/llm.ts";

const KNOWN_TAGS = [
  "Cursor", "Claude", "OpenAI", "ChatGPT", "DeepSeek", "Anthropic",
  "v0", "Vercel", "Gemini", "Copilot", "Devin", "Kimi", "Midjourney",
  "Sora", "Llama", "Qwen", "Mistral", "Agent", "MCP", "LLM", "AI IDE"
];

function extractTagsFromText(text: string): string[] {
  const found = new Set<string>();
  const lower = text.toLowerCase();
  for (const tag of KNOWN_TAGS) {
    if (lower.includes(tag.toLowerCase())) {
      found.add(tag);
    }
  }
  return Array.from(found).slice(0, 5);
}

function resolveUrl(relativeOrAbsolute: string | undefined, baseUrl: string): string | null {
  if (!relativeOrAbsolute) return null;
  try {
    return new URL(relativeOrAbsolute, baseUrl).toString();
  } catch {
    return relativeOrAbsolute;
  }
}

/**
 * Smart Clip Extractor:
 * Parses YouTube, Bilibili or any web article URL, extracts rich metadata,
 * and optionally refines via LLM.
 */
export async function clipProductUrl(inputUrl: string): Promise<ProductClipResult> {
  const url = inputUrl.trim();
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    throw new Error("Invalid URL: must start with http:// or https://");
  }

  // 1. YouTube Check
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  if (ytMatch) {
    const videoId = ytMatch[1];
    let title = "YouTube Video";
    let author = "YouTube Creator";
    let coverUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    try {
      const oembedRes = await guardedFetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`, {
        timeoutMs: 8000,
      });
      if (oembedRes.status === 200) {
        const json = JSON.parse(oembedRes.text());
        title = json.title || title;
        author = json.author_name || author;
        coverUrl = json.thumbnail_url || coverUrl;
      }
    } catch {
      // Fallback to defaults
    }

    const tags = extractTagsFromText(`${title} ${author}`);
    return {
      url,
      title,
      author,
      authorTitle: "视频作者",
      sourceName: "YouTube",
      sourceType: "curated",
      mediaType: "video",
      videoPlatform: "youtube",
      videoId,
      videoEmbedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0`,
      videoDuration: "15:00",
      coverUrl,
      summary: `精选 YouTube 优质视频分享：${title}，探讨 AI 产品前沿与工程实践。`,
      productTags: tags.length ? tags : ["AI视频", "产品精选"],
      category: "前沿演讲",
      keyTakeaways: [],
    };
  }

  // 2. Bilibili Check
  const biliMatch = url.match(/(BV[a-zA-Z0-9]{10})/i);
  if (biliMatch) {
    const bvid = biliMatch[1];
    let title = "Bilibili Video";
    let author = "UP主";
    let coverUrl: string | null = null;
    let summary = "";
    let duration = "10:00";

    try {
      const apiRes = await guardedFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
        headers: {
          Referer: "https://www.bilibili.com/",
        },
        timeoutMs: 8000,
      });
      if (apiRes.status === 200) {
        const json = JSON.parse(apiRes.text());
        if (json.code === 0 && json.data) {
          title = json.data.title || title;
          author = json.data.owner?.name || author;
          coverUrl = json.data.pic ? json.data.pic.replace(/^http:/, "https:") : null;
          summary = (json.data.desc || "").slice(0, 300);
          if (json.data.duration) {
            const m = Math.floor(json.data.duration / 60);
            const s = json.data.duration % 60;
            duration = `${m}:${s.toString().padStart(2, "0")}`;
          }
        }
      }
    } catch {
      // Fallback
    }

    const tags = extractTagsFromText(`${title} ${summary}`);
    return {
      url,
      title,
      author,
      authorTitle: "UP主",
      sourceName: "Bilibili",
      sourceType: "curated",
      mediaType: "video",
      videoPlatform: "bilibili",
      videoId: bvid,
      videoEmbedUrl: `//player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=1&high_quality=1&danmaku=0`,
      videoDuration: duration,
      coverUrl,
      summary: summary || `精选 Bilibili 优质视频评测：${title}。`,
      productTags: tags.length ? tags : ["B站精选", "实操评测"],
      category: "实操体验",
      keyTakeaways: [],
    };
  }

  // 3. General Web Article / Blog / Changelog
  const res = await guardedFetch(url, { timeoutMs: 12000 });
  if (res.status !== 200) {
    throw new Error(`Failed to fetch page: HTTP status ${res.status}`);
  }

  const html = res.text();
  const $ = cheerio.load(html);

  // Extract OpenGraph / Meta attributes
  const ogTitle = $('meta[property="og:title"]').attr("content") || $('meta[name="twitter:title"]').attr("content") || $("title").text().trim();
  const ogDesc = $('meta[property="og:description"]').attr("content") || $('meta[name="description"]').attr("content") || $('meta[name="twitter:description"]').attr("content") || "";
  const ogImage = $('meta[property="og:image"]').attr("content") || $('meta[name="twitter:image"]').attr("content");
  const ogSite = $('meta[property="og:site_name"]').attr("content") || new URL(url).hostname.replace(/^www\./, "");
  const author = $('meta[name="author"]').attr("content") || $('meta[property="article:author"]').attr("content") || $('meta[name="twitter:creator"]').attr("content") || ogSite;

  const parsed = readable(html, url);
  const cleanText = parsed?.text || ogDesc || "";
  const coverUrl = resolveUrl(ogImage, url);

  const isChangelog = /changelog|release|updates|announcement/i.test(url) || /更新|发布|Changelog|Release/i.test(ogTitle);
  const sourceType: ProductSourceType = isChangelog ? "dynamic" : "curated";
  const mediaType: ProductMediaType = isChangelog ? "brief" : "article";
  const category = isChangelog ? "行业雷达" : "AI应用";

  let summary = ogDesc.slice(0, 300) || cleanText.slice(0, 200) || ogTitle;
  let tags = extractTagsFromText(`${ogTitle} ${cleanText}`);
  let keyTakeaways: string[] = [];

  // 4. Try LLM Refinement if enabled and configured
  const hasLlm = config.modelCallsEnabled && (credential("models", "LLM_API_KEY") || process.env.LLM_API_KEY);
  if (hasLlm && cleanText.length > 80) {
    try {
      const llmResult = await chatJson({
        model: "default",
        purpose: "product_clip_summary",
        subject: ogTitle,
        promptVersion: "clip-2026-10-05",
        system: "你是量子基态 AI 行业智库的内容分析师。根据给定的文章标题和正文提取核心中文信息，输出严格 JSON。",
        user: `文章标题: ${ogTitle}\n来源: ${ogSite}\n正文摘录:\n${cleanText.slice(0, 2500)}`,
        schema: z.object({
          summary: z.string().describe("100-150字凝练中文摘要"),
          productTags: z.array(z.string()).describe("关联的具体产品或技术标签，如 Cursor, Claude, OpenAI"),
          keyTakeaways: z.array(z.string()).describe("2-3个核心亮点或要点"),
          category: z.string().describe("建议分类，如 编程助手 / Agent生态 / 多模态 / 基础设施 / 行业雷达"),
        }),
        timeoutMs: 15000,
      });

      if (llmResult.data) {
        summary = llmResult.data.summary || summary;
        if (Array.isArray(llmResult.data.productTags) && llmResult.data.productTags.length > 0) {
          tags = llmResult.data.productTags;
        }
        if (Array.isArray(llmResult.data.keyTakeaways)) {
          keyTakeaways = llmResult.data.keyTakeaways;
        }
      }
    } catch {
      // LLM call failed or timed out: fall back gracefully to raw extracted fields
    }
  }

  return {
    url,
    title: ogTitle || "无标题文章",
    author: author || ogSite,
    authorTitle: null,
    sourceName: ogSite,
    sourceType,
    mediaType,
    videoPlatform: null,
    videoId: null,
    videoEmbedUrl: null,
    videoDuration: null,
    coverUrl,
    summary,
    productTags: tags.length ? tags : ["行业动态"],
    category,
    keyTakeaways,
    contentMarkdown: parsed?.text ? `> 摘录自原文：[${ogTitle}](${url})\n\n${cleanText.slice(0, 2000)}` : undefined,
  };
}
