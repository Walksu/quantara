import * as cheerio from "cheerio";
import { guardedFetch } from "../../../lib/http-fetch.ts";
import type { CandidateSignal } from "./types.ts";

/**
 * 抓取 GitHub Trending 热门仓库
 */
export async function scoutGitHubTrending(): Promise<CandidateSignal[]> {
  const results: CandidateSignal[] = [];

  try {
    const res = await guardedFetch("https://github.com/trending?since=daily", {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      timeoutMs: 10000,
    });

    if (res.status < 200 || res.status >= 300) return results;

    const html = res.text();
    const $ = cheerio.load(html);

    $("article.Box-row").each((_, el) => {
      const $el = $(el);
      const titleLink = $el.find("h2 a").first();
      const relativeHref = titleLink.attr("href")?.trim();
      if (!relativeHref) return;

      const rawTitle = titleLink.text().replace(/\s+/g, "").replace("/", " / ");
      const url = `https://github.com${relativeHref}`;
      const description = $el.find("p").text().trim() || "暂无描述";
      const starsTodayText = $el.find("span:contains('stars today')").text().trim();
      const totalStars = $el.find("a[href$='/stargazers']").first().text().trim();

      const metrics = starsTodayText || (totalStars ? `Total ⭐ ${totalStars}` : "Trending");

      results.push({
        type: "github_trending",
        title: rawTitle,
        url,
        metrics,
        description,
        authorOrOrg: relativeHref.split("/")[1] || undefined,
      });
    });
  } catch (err) {
    console.warn("[radar-sensor] GitHub trending fetch failed gracefully:", err);
  }

  return results.slice(0, 10);
}
