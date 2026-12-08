// scripts/test_ai_engineer_weblist.mjs
import { guardedFetch } from "../packages/backend/src/lib/http-fetch.ts";
import { fromHtml } from "../packages/backend/src/sources/web-list.ts";
import * as cheerio from "cheerio";

async function testPage(url, itemSel, titleSel) {
  console.log(`\n=== Testing ${url} with itemSelector='${itemSel}', titleSelector='${titleSel}' ===`);
  const resp = await guardedFetch(url, {
    timeoutMs: 15000,
    headers: { "User-Agent": "Mozilla/5.0" }
  });

  const source = {
    id: "web-ai-engineer-talks",
    name: "AI Engineer: Top Talks & Transcripts",
    kind: "web_list",
    tier: "T1",
    config: {
      url,
      itemSelector: itemSel,
      titleSelector: titleSel,
      allowUrlPrefixes: ["https://ai.engineer/talks/"]
    }
  };

  const candidates = fromHtml(resp.text(), url, source);
  console.log(`Extracted ${candidates.length} candidates. First 10:`);
  for (const c of candidates.slice(0, 10)) {
    console.log(`  - "${c.title}" -> ${c.url}`);
  }
}

async function main() {
  // Test 1: From https://ai.engineer/ using #top-talks
  await testPage(
    "https://ai.engineer/",
    "#top-talks a[href*='/talks/']",
    "h3, h2, span, a"
  );

  // Test 2: From https://ai.engineer/talks
  await testPage(
    "https://ai.engineer/talks",
    "a[href*='/talks/']",
    "h3, h2, a"
  );
}

main().catch(console.error);
