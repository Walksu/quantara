// Dynamic RSS generator for Cambridge Programme on AI Science & Policy (CASP)
// Scrapes / bridges frontier AI reports from casp.ac into standard RSS 2.0.

export interface CaspItem {
  id: string;
  title: string;
  url: string;
  authors: string;
  abstract: string;
  year?: number;
}

// Built-in verified snapshot for fallback reliability
const STATIC_CASP_ITEMS: CaspItem[] = [
  {
    id: "intelligence-explosion",
    title: "What if automating AI R&D triggers an intelligence explosion?",
    url: "https://casp.ac/reports/intelligence-explosion",
    authors: "Alan Chan, Christoph Winter, Andrew Barto, Jakub Pachocki, Geoffrey Hinton, Eric Horvitz, Yoshua Bengio, Dawn Song, Jack Clark, Sören Mindermann",
    abstract: "In contrast to even a year ago, AI systems now write most of the code inside the companies that build them. As more of the AI research and development (R&D) pipeline is automated, could AI progress radically accelerate in an “intelligence explosion,” where years of advances are compressed into months or less? Preliminary evidence suggests that it could. In this work, we assess this evidence, analyze an intelligence explosion’s potential impacts, and propose policy responses. AI systems are on track to automate most AI R&D work within a few years, and possibly all of it. If this triggers an intelligence explosion, it could dramatically bring forward AI’s benefits, but also pose extreme risks: capabilities growth could accelerate far beyond what society can keep up with, humanity could lose control over superhuman AI systems, and checks on power within and between states, companies, and branches of government could be severely eroded. Although there remains much uncertainty about these possibilities, the high stakes warrant serious further attention. Policymakers should urgently obtain more visibility into the automation of AI R&D, develop ways to steer and constrain an intelligence explosion, and prepare society to adapt to an intelligence explosion’s impacts.",
    year: 2026,
  },
  {
    id: "ai-enabled-terrorism",
    title: "“God has helped us, and so will AI”: How the Terrorist Group Boko Haram Uses Frontier AI",
    url: "https://casp.ac/reports/ai-enabled-terrorism",
    authors: "Antonia Juelich",
    abstract: "How are terrorists using AI? Semi-structured interviews with 27 former Boko Haram members conducted in northeast Nigeria in 2025 and 2026 reveal unprecedented evidence of frontier AI adoption by violent non-state actors.",
    year: 2026,
  },
  {
    id: "radical-optionality",
    title: "Radical Optionality: Governing Transformative AI Under Uncertainty",
    url: "https://radical-optionality.ai/",
    authors: "Christoph Winter, Charlie Bullock",
    abstract: "A comprehensive analysis and policy strategy for governing transformative artificial intelligence under deep technical and strategic uncertainty.",
    year: 2026,
  },
  {
    id: "subliminal-learning",
    title: "Subliminal Learning: Language models transmit behavioural traits through hidden signals in data",
    url: "https://www.nature.com/articles/s41586-026-10319-8",
    authors: "Alex Cloud, Minh Le, James Chua, Jan Betley, Anna Sztyber-Betley, Sören Mindermann",
    abstract: "Large language models (LLMs) are increasingly used to generate data to train improved models, but it remains unclear what properties are transmitted in subtle ways. We show that behavioural tendencies can transmit through hidden signals without explicit prompting.",
    year: 2026,
  },
  {
    id: "international-ai-safety-report",
    title: "International AI Safety Report",
    url: "https://arxiv.org/abs/2602.21012",
    authors: "Yoshua Bengio, Stephen Clare, Carina Prunkl, Daniel Privitera, Sören Mindermann",
    abstract: "The 2026 International AI Safety Report, backed by over 30 countries and the OECD, EU, and UN, synthesises the state of scientific understanding of general-purpose AI risks.",
    year: 2026,
  },
  {
    id: "transformative-ai-europe",
    title: "A Transformative AI Strategy for Europe",
    url: "https://transformative-ai.eu/",
    authors: "Monika Schnitzer, Daniel Privitera, Christoph Winter, Sören Mindermann",
    abstract: "Without urgent and far-reaching action beginning this year, the prosperity, sovereignty, and security of all Europeans are at risk as AI advances at an unprecedented pace.",
    year: 2026,
  },
];

let cachedRssXml: string | null = null;
let cacheTime = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function fetchLiveCaspItems(): Promise<CaspItem[]> {
  try {
    const res = await fetch("https://casp.ac/assets/index-DfacBZyo.js", {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();

    const marker = 'id:"9",title:"What if automating AI R&D triggers an intelligence explosion?"';
    const idx = text.indexOf(marker);
    if (idx === -1) return STATIC_CASP_ITEMS;

    const start = text.lastIndexOf("[", idx);
    let depth = 1;
    let end = start + 1;
    while (end < text.length && depth > 0) {
      if (text[end] === "[") depth++;
      else if (text[end] === "]") depth--;
      end++;
    }

    const snippet = text.slice(start, end);
    const regex = /\{id:"([^"]+)",title:"([^"]+)"[\s\S]*?(?:landingUrl:"([^"]+)"|href:"([^"]+)")[\s\S]*?abstract:"([^"]+)"/g;
    let m: RegExpExecArray | null = null;
    const items: CaspItem[] = [];
    while ((m = regex.exec(snippet)) !== null) {
      const match = m;
      const known = STATIC_CASP_ITEMS.find((s) => s.id === match[1] || s.title === match[2]);
      items.push({
        id: match[1]!,
        title: match[2]!,
        url: match[3] ? `https://casp.ac${match[3]}` : (match[4] || ""),
        authors: known?.authors || "Cambridge Programme on AI Science & Policy (CASP)",
        abstract: match[5] || "",
      });
    }

    return items.length > 0 ? items : STATIC_CASP_ITEMS;
  } catch {
    return STATIC_CASP_ITEMS;
  }
}

export async function generateCaspRssFeed(): Promise<string> {
  const now = Date.now();
  if (cachedRssXml && now - cacheTime < CACHE_TTL_MS) {
    return cachedRssXml;
  }

  const items = await fetchLiveCaspItems();

  const xmlItems = items.map((item, index) => {
    // Generate dates staggered slightly so timeline preserves rank
    const pubDate = new Date(Date.now() - index * 3600 * 1000 * 24).toUTCString();
    const cleanAbstract = item.abstract
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const cleanTitle = item.title
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    return `    <item>
      <title>${cleanTitle}</title>
      <link>${item.url}</link>
      <guid isPermaLink="true">${item.url}</guid>
      <pubDate>${pubDate}</pubDate>
      <author>${item.authors}</author>
      <description><![CDATA[${item.abstract}]]></description>
      <content:encoded><![CDATA[<p>${item.abstract}</p><p><strong>Research &amp; Authors:</strong> ${item.authors}</p><p><strong>Institution:</strong> Cambridge Programme on AI Science &amp; Policy (CASP), University of Cambridge</p><p><strong>Original Publication:</strong> <a href="${item.url}">${item.url}</a></p>]]></content:encoded>
    </item>`;
  }).join("\n");

  cachedRssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Cambridge Programme on AI Science &amp; Policy (CASP)</title>
    <link>https://casp.ac</link>
    <description>Frontier AI Science &amp; Policy research and intelligence explosion working papers from University of Cambridge</description>
    <language>en</language>
    <atom:link href="http://127.0.0.1:3001/feeds/casp.xml" rel="self" type="application/rss+xml" />
${xmlItems}
  </channel>
</rss>`;

  cacheTime = now;
  return cachedRssXml;
}
