import { ProxyAgent, fetch as undiciFetch } from "undici";
import * as cheerio from "cheerio";

const dispatcher = new ProxyAgent("http://proxy:7890");
const res = await undiciFetch("https://www.anthropic.com/news", { dispatcher, headers: { "User-Agent": "Mozilla/5.0" } });
const html = await res.text();
const $ = cheerio.load(html);

// Find first link pointing to an article
const link = $("a[href^=\"/news/\"]").filter((_, el) => {
  const h = $(el).attr("href");
  return h === "/news/cyber-verification-program";
}).first();

console.log("Parent HTML structure:");
console.log(link.parent().parent().html()?.slice(0, 500));
