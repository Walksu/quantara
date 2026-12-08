import { ProxyAgent, fetch as undiciFetch } from "undici";
import * as cheerio from "cheerio";

const dispatcher = new ProxyAgent("http://proxy:7890");
const res = await undiciFetch("https://www.anthropic.com/news", { dispatcher, headers: { "User-Agent": "Mozilla/5.0" } });
const html = await res.text();
const $ = cheerio.load(html);

console.log("=== Checking Anthropic Article card links ===");
$("article").slice(1, 6).each((i, el) => {
  // Look for links inside article
  const titleEl = $(el).find("h2, h3, h4").first();
  const heading = titleEl.text().trim();
  // Find link wrapping heading, or heading wrapping link, or any link not category
  let link = titleEl.find("a").attr("href") || titleEl.closest("a").attr("href");
  if (!link) {
    link = $(el).find("a[href^=\"/news/\"]").filter((_, a) => {
      const h = $(a).attr("href");
      return !["/news", "/news/announcements", "/news/research", "/news/features", "/news/product"].includes(h);
    }).first().attr("href");
  }
  const time = $(el).find("time").first().text().trim();
  console.log(`[#${i}] Title: "${heading}", Link: "${link}", Time: "${time}"`);
});
