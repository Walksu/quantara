// quantara/scripts/crawl-aihot-sources.mjs
// Deep crawl of aihot.news to extract all active information sources and compare with Quantara
import fs from "node:fs";

const BASE_URL = "https://aihot.news";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*",
};

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (res.ok) return await res.json();
      if (res.status === 429) {
        console.warn(`[429] Rate limited on ${url}, waiting 2s...`);
        await sleep(2000);
        continue;
      }
    } catch (e) {
      await sleep(1000);
    }
  }
  return null;
}

async function crawlPool(totalPages = 50) {
  console.log(`>>> 开始抓取 aihot.news 全站 Pool 数据 (共 ${totalPages} 页)...`);
  const sourcesMap = new Map();
  const xHandlesMap = new Map();
  let totalArticles = 0;

  for (let page = 1; page <= totalPages; page++) {
    process.stdout.write(`\r正在抓取第 ${page}/${totalPages} 页...`);
    const data = await fetchJson(`${BASE_URL}/api/site/pool?page=${page}`);
    if (!data || !data.items || data.items.length === 0) break;

    totalArticles += data.items.length;
    for (const item of data.items) {
      const srcName = item.source?.name?.trim();
      if (srcName) {
        if (!sourcesMap.has(srcName)) {
          sourcesMap.set(srcName, {
            name: srcName,
            count: 0,
            categories: new Set(),
            channels: new Set(),
            highestScore: 0,
            sampleTitles: [],
          });
        }
        const s = sourcesMap.get(srcName);
        s.count++;
        if (item.category) s.categories.add(item.category);
        if (item.channel) s.channels.add(item.channel);
        if (item.score > s.highestScore) s.highestScore = item.score;
        if (s.sampleTitles.length < 3) s.sampleTitles.push(item.title);
      }

      // Track X/Twitter handles
      if (item.x) {
        const handle = item.x.handle?.toLowerCase();
        if (handle) {
          if (!xHandlesMap.has(handle)) {
            xHandlesMap.set(handle, {
              handle,
              authorName: item.x.authorName,
              count: 0,
              sampleTitles: [],
            });
          }
          const xh = xHandlesMap.get(handle);
          xh.count++;
          if (xh.sampleTitles.length < 3) xh.sampleTitles.push(item.title);
        }
        if (item.x.quoted?.handle) {
          const qh = item.x.quoted.handle.toLowerCase();
          if (!xHandlesMap.has(qh)) {
            xHandlesMap.set(qh, {
              handle: qh,
              authorName: item.x.quoted.authorName,
              count: 0,
              sampleTitles: [],
            });
          }
          xHandlesMap.get(qh).count++;
        }
      }
    }
    await sleep(80); // Polite interval
  }

  console.log(`\n✔ 抓取完成！分析了 ${totalArticles} 篇资讯，发现 ${sourcesMap.size} 个独立信源，${xHandlesMap.size} 个独立 X/Twitter 博主。`);
  return { sourcesMap, xHandlesMap, totalArticles };
}

function normalizeName(str) {
  return str
    .toLowerCase()
    .replace(/^公众号[：:]\s*/, "")
    .replace(/[：:]官网动态$/, "")
    .replace(/[：:]blog$/, "")
    .replace(/[：:]news$/, "")
    .replace(/[：:]research$/, "")
    .replace(/[（(].*?[)）]/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fa5]/gi, "")
    .trim();
}

async function main() {
  const { sourcesMap, xHandlesMap, totalArticles } = await crawlPool(50);

  // Load Quantara sources
  const quantaraSources = JSON.parse(fs.readFileSync("quantara/scratch-quantara-sources.json", "utf8"));
  console.log(`\n加载当前 Quantara 数据库信源: ${quantaraSources.length} 个`);

  // Build Quantara index
  const quantaraNormalized = new Map();
  for (const s of quantaraSources) {
    const norm = normalizeName(s.name);
    if (norm) quantaraNormalized.set(norm, s);
    // Also index id
    quantaraNormalized.set(s.id.toLowerCase().replace(/[^a-z0-9]/g, ""), s);
  }

  // Cross comparison
  const matchedSources = [];
  const missingInQuantara = [];

  for (const [name, meta] of sourcesMap.entries()) {
    const norm = normalizeName(name);
    let matched = null;

    if (quantaraNormalized.has(norm)) {
      matched = quantaraNormalized.get(norm);
    } else {
      // Substring check
      for (const [qNorm, qSource] of quantaraNormalized.entries()) {
        if (norm.length >= 3 && (qNorm.includes(norm) || norm.includes(qNorm))) {
          matched = qSource;
          break;
        }
      }
    }

    const sourceObj = {
      name,
      count: meta.count,
      categories: Array.from(meta.categories),
      channels: Array.from(meta.channels),
      highestScore: meta.highestScore,
      sampleTitles: meta.sampleTitles,
    };

    if (matched) {
      matchedSources.push({ ...sourceObj, quantaraMatch: matched.name, quantaraId: matched.id });
    } else {
      missingInQuantara.push(sourceObj);
    }
  }

  // Sort missing by importance (count * highestScore)
  missingInQuantara.sort((a, b) => (b.count * 10 + b.highestScore) - (a.count * 10 + a.highestScore));

  console.log(`\n============================================================`);
  console.log(`                      比对分析总览`);
  console.log(`============================================================`);
  console.log(`aihot.news 活跃信源总数: ${sourcesMap.size} 个`);
  console.log(`与 Quantara 重合/已有信源: ${matchedSources.length} 个 (匹配率: ${(matchedSources.length / sourcesMap.size * 100).toFixed(1)}%)`);
  console.log(`Quantara 当前暂未收录的信源: ${missingInQuantara.length} 个`);

  // Categorize missing sources
  const wechatSources = missingInQuantara.filter(s => s.name.startsWith("公众号："));
  const officialLabSources = missingInQuantara.filter(s => !s.name.startsWith("公众号：") && (s.name.includes("：") || s.name.includes("官方") || s.name.includes("Blog") || s.name.includes("Research")));
  const techMediaSources = missingInQuantara.filter(s => !s.name.startsWith("公众号：") && !officialLabSources.includes(s));

  console.log(`\n【未收录信源分类拆解】:`);
  console.log(`- 微信优质公众号信源: ${wechatSources.length} 个`);
  console.log(`- 官方实验室 / 企业团队博客: ${officialLabSources.length} 个`);
  console.log(`- 海外独立博主与科技新媒体: ${techMediaSources.length} 个`);

  const outputReport = {
    summary: {
      aihotActiveSources: sourcesMap.size,
      quantaraTotalSources: quantaraSources.length,
      matchedCount: matchedSources.length,
      missingCount: missingInQuantara.length,
      crawledArticles: totalArticles,
      analyzedAt: new Date().toISOString(),
    },
    topMissingWechat: wechatSources.slice(0, 25),
    topMissingOfficialLabs: officialLabSources.slice(0, 25),
    topMissingMediaAndBlogs: techMediaSources.slice(0, 25),
    topXHandles: Array.from(xHandlesMap.values()).sort((a, b) => b.count - a.count).slice(0, 30),
    allMissing: missingInQuantara,
  };

  fs.writeFileSync("quantara/scratch-aihot-comparison.json", JSON.stringify(outputReport, null, 2), "utf8");
  console.log(`\n✔ 详细比对数据已导出至 quantara/scratch-aihot-comparison.json！`);
}

main().catch(console.error);
