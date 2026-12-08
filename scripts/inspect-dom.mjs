import { ProxyAgent, fetch as undiciFetch } from "undici";
import * as cheerio from "cheerio";

const dispatcher = new ProxyAgent("http://proxy:7890");

async function inspectHtml(url, name) {
  const res = await undiciFetch(url, { dispatcher, headers: { "User-Agent": "Mozilla/5.0" } });
  const html = await res.text();
  const $ = cheerio.load(html);
  console.log(`=== ${name} (${url}) ===`);
  console.log("Total links:", $("a").length);
  const matched = [];
  $("a").each((_, el) => {
    const href = $(el).attr("href") || "";
    const text = $(el).text().trim().replace(/\s+/g, " ");
    if (href.includes("/news/") || href.includes("/blog/") || href.startsWith("/news") || href.startsWith("/blog")) {
      matched.push({ href, text: text.slice(0, 60) });
    }
  });
  console.log("Matched news/blog links:", matched.slice(0, 10));
}

await inspectHtml("https://www.anthropic.com/news", "Anthropic News");
await inspectHtml("https://qwen.ai/blog", "Qwen Blog");
