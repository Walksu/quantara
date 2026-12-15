import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import type { RecalledSignal } from "./layer1-recall.ts";
import { detectLabTier, extractArxivIdsFromText, isAffiliationAuthorDuplicate } from "./taxonomy.ts";

const TIER1_OPENALEX_IDS = [
  "I1291425158", // Google
  "I4210090411", // Google DeepMind
  "I4210161460", // OpenAI
  "I4387930290", // Anthropic
  "I4210127875", // NVIDIA
  "I4210113369", // Microsoft Research Asia
  "I4210156221", // Allen Institute for AI
  "I4387154989", // Hugging Face
  "I4405257960", // DeepSeek
  "I45928872",   // Alibaba Group
  "I4405256866", // ByteDance
].join("|");

const TIER2_OPENALEX_IDS = [
  "I97018004",  // Stanford University
  "I63966007",  // MIT
  "I95457486",  // UC Berkeley
  "I74973139",  // Carnegie Mellon University
  "I99065089",  // Tsinghua University
  "I20231570",  // Peking University
  "I20089843",  // Princeton University
  "I35440088",  // ETH Zurich
].join("|");

function shiftDateYmd(ymd: string, deltaDays: number): string {
  const base = new Date(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(base.getTime())) return ymd;
  const shifted = new Date(base.getTime() + deltaDays * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

function recentArxivMonthPrefixes(issueDate: string): Set<string> {
  const prefixes = new Set<string>();
  const end = new Date(`${issueDate}T00:00:00Z`);
  if (!Number.isFinite(end.getTime())) return prefixes;
  for (const offsetDays of [0, -25]) {
    const d = new Date(end.getTime() + offsetDays * 86_400_000);
    const yy = String(d.getUTCFullYear()).slice(-2);
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    prefixes.add(`${yy}${mm}`);
  }
  return prefixes;
}

function makeBaseSignal(
  partial: Omit<Partial<RecalledSignal>, "arxivId" | "title" | "sourceTag"> & {
    arxivId: string;
    title: string;
    sourceTag: string;
  },
): RecalledSignal {
  return {
    authors: "",
    affiliations: undefined,
    abstract: undefined,
    primaryCategory: undefined,
    publishedAt: null,
    pdfUrl: undefined,
    githubUrl: undefined,
    hfUpvotes: 0,
    hfRank: undefined,
    alphaxivScore: 0,
    xHandles: [],
    xWeightedScore: 0,
    xSTierHits: 0,
    topicHints: [],
    readingListHints: [],
    hasCode: false,
    isTopLab: false,
    matchedLabs: [],
    githubStars: 0,
    ...partial,
  };
}

/**
 * Load arXiv IDs already published in frontier_papers or rejected in the past 14 days.
 */
export async function loadExcludedArxivIds(issueDate: string): Promise<Set<string>> {
  const [publishedRows, rejectedRows] = await Promise.all([
    sql<{ arxiv_id: string }[]>`
      SELECT arxiv_id FROM frontier_papers WHERE arxiv_id IS NOT NULL
    `,
    sql<{ arxiv_id: string }[]>`
      SELECT DISTINCT arxiv_id
      FROM frontier_candidates
      WHERE arxiv_id IS NOT NULL
        AND review_status = 'rejected'
        AND issue_date < ${issueDate}::date
        AND issue_date >= (${issueDate}::date - interval '14 days')::date
    `,
  ]);

  const excluded = new Set<string>();
  for (const r of publishedRows) {
    if (r.arxiv_id) excluded.add(r.arxiv_id);
  }
  for (const r of rejectedRows) {
    if (r.arxiv_id) excluded.add(r.arxiv_id);
  }
  return excluded;
}

/**
 * Recall recent CS arXiv works authored by Tier 1 Frontier Labs and Tier 2 Top Universities via OpenAlex.
 */
export async function recallTopInstitutionsOpenAlex(issueDate: string): Promise<RecalledSignal[]> {
  const fromDate = shiftDateYmd(issueDate, -14);
  const validPrefixes = recentArxivMonthPrefixes(issueDate);
  const batches: Array<{ tag: string; lineage: string }> = [
    { tag: "openalex:tier1-lab", lineage: TIER1_OPENALEX_IDS },
    { tag: "openalex:tier2-uni", lineage: TIER2_OPENALEX_IDS },
  ];

  const signals: RecalledSignal[] = [];

  for (let bIdx = 0; bIdx < batches.length; bIdx += 1) {
    const batch = batches[bIdx]!;
    if (bIdx > 0) await new Promise((r) => setTimeout(r, 300));
    try {
      const filter = [
        "locations.source.id:S4306400194",
        `from_publication_date:${fromDate}`,
        "primary_topic.field.id:fields/17",
        `authorships.institutions.lineage:${batch.lineage}`,
      ].join(",");
      const url = `https://api.openalex.org/works?filter=${encodeURIComponent(filter)}&sort=publication_date:desc&per-page=50&select=id,title,doi,ids,locations,publication_date,authorships&mailto=research@quantara.cn`;
      let res = await guardedFetch(url, { headers: { accept: "application/json" }, timeoutMs: 18_000 });
      if (res.status === 429 || res.status >= 500) {
        console.warn(`[frontier-v2] openalex ${batch.tag} HTTP ${res.status}, retrying after 800ms`);
        await new Promise((r) => setTimeout(r, 800));
        res = await guardedFetch(url, { headers: { accept: "application/json" }, timeoutMs: 18_000 });
      }
      if (res.status !== 200) {
        console.warn(`[frontier-v2] openalex ${batch.tag} skipped with HTTP ${res.status}`);
        continue;
      }

      const json = JSON.parse(res.text()) as { results?: Array<Record<string, any>> };
      for (const work of json.results ?? []) {
        const idBlob = [
          String(work.doi ?? ""),
          String(work.ids?.arxiv ?? ""),
          ...(Array.isArray(work.locations)
            ? work.locations.map((l: Record<string, any>) => `${l?.landing_page_url ?? ""} ${l?.pdf_url ?? ""}`)
            : []),
        ].join(" ");
        const extracted = extractArxivIdsFromText(idBlob);
        const arxivId = extracted[0] ?? null;
        if (!arxivId) continue;

        const yymm = arxivId.slice(0, 4);
        if (validPrefixes.size > 0 && !validPrefixes.has(yymm)) continue;

        const title = String(work.title ?? "").replace(/\s+/g, " ").trim();
        if (!title) continue;

        const authorList: string[] = [];
        const instNames = new Set<string>();
        const matchedLabs = new Set<string>();
        for (const auth of work.authorships ?? []) {
          const name = auth?.author?.display_name;
          if (name && authorList.length < 10) authorList.push(String(name));
          for (const inst of auth?.institutions ?? []) {
            if (inst?.display_name) instNames.add(String(inst.display_name).trim());
          }
          for (const rawAff of auth?.raw_affiliation_strings ?? []) {
            const cleanAff = String(rawAff)
              .replace(/https?:\/\/\S+/gi, "")
              .replace(/\b(?:ORCID\s*[:：]?\s*)?\d{4}-\d{4}-\d{4}-\d{3}[0-9X]\b/gi, "")
              .replace(/\s+/g, " ")
              .trim();
            const det = detectLabTier(cleanAff);
            for (const m of det.matchedLabs) matchedLabs.add(m);
            if ((auth?.institutions ?? []).length === 0 && cleanAff.length >= 4 && cleanAff.length <= 120) {
              instNames.add(cleanAff);
            }
          }
        }
        const authorsStr = authorList.join(", ");
        const instStr = [...instNames].slice(0, 5).join(", ");
        const instDet = detectLabTier(instStr);
        for (const m of instDet.matchedLabs) matchedLabs.add(m);

        const affiliations =
          instStr && !isAffiliationAuthorDuplicate(instStr, authorsStr) ? instStr : undefined;

        signals.push(
          makeBaseSignal({
            arxivId,
            title,
            authors: authorsStr,
            affiliations,
            publishedAt: work.publication_date ? new Date(`${work.publication_date}T00:00:00Z`) : null,
            pdfUrl: `https://arxiv.org/pdf/${arxivId}`,
            sourceTag: batch.tag,
            isTopLab: matchedLabs.size > 0,
            matchedLabs: [...matchedLabs],
          }),
        );
      }
    } catch (err) {
      console.warn(`[frontier-v2] openalex ${batch.tag} failed:`, err);
    }
  }

  return signals;
}

const LAB_BLOG_FEEDS: Array<{ slug: string; lab: string; url: string }> = [
  { slug: "huggingface", lab: "Hugging Face", url: "https://huggingface.co/blog/feed.xml" },
  { slug: "deepmind", lab: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml" },
  { slug: "openai", lab: "OpenAI", url: "https://openai.com/news/rss.xml" },
  { slug: "bair", lab: "UC Berkeley", url: "https://bair.berkeley.edu/blog/feed.xml" },
  { slug: "anthropic", lab: "Anthropic", url: "https://www.anthropic.com/research" },
  { slug: "meta-fair", lab: "Meta FAIR", url: "https://ai.meta.com/research/" },
];

/**
 * Extract recent arXiv IDs published on Tier 1 AI lab official blogs and research feeds.
 */
export async function recallTier1LabBlogs(issueDate: string): Promise<RecalledSignal[]> {
  const validPrefixes = recentArxivMonthPrefixes(issueDate);
  const signals: RecalledSignal[] = [];

  await Promise.all(
    LAB_BLOG_FEEDS.map(async (feed) => {
      try {
        const res = await guardedFetch(feed.url, {
          headers: { accept: "application/rss+xml, application/xml, text/html" },
          timeoutMs: 8_000,
        });
        if (res.status !== 200) return;
        const ids = extractArxivIdsFromText(res.text());
        for (const arxivId of ids.slice(0, 20)) {
          const yymm = arxivId.slice(0, 4);
          if (validPrefixes.size > 0 && !validPrefixes.has(yymm)) continue;
          signals.push(
            makeBaseSignal({
              arxivId,
              title: `arXiv:${arxivId}`,
              affiliations: feed.lab,
              pdfUrl: `https://arxiv.org/pdf/${arxivId}`,
              sourceTag: `lab-blog:${feed.slug}`,
              isTopLab: true,
              matchedLabs: [feed.lab],
            }),
          );
        }
      } catch {
        // Optional feed; skip silently if network/403 blocked
      }
    }),
  );

  return signals;
}

interface ArxivTrackSpec {
  topicId: string;
  terms: string;
}

const ARXIV_CAT_SCOPE = "(cat:cs.AI OR cat:cs.CL OR cat:cs.LG OR cat:cs.SE OR cat:cs.MA OR cat:cs.RO OR cat:cs.CV OR cat:stat.ML)";

const NICHE_ARXIV_TRACKS: ArxivTrackSpec[] = [
  {
    topicId: "memory",
    terms: '(ti:"kv cache" OR abs:"kv cache" OR ti:"agent memory" OR abs:"episodic memory" OR ti:"context compression" OR abs:"long-term memory")',
  },
  {
    topicId: "safety",
    terms: '(ti:"mechanistic interpretability" OR abs:"jailbreak" OR ti:"red teaming" OR abs:"deceptive alignment" OR abs:"reward hacking" OR ti:"unlearning")',
  },
  {
    topicId: "efficiency",
    terms: '(ti:"speculative decoding" OR ti:"quantization" OR abs:"sparse attention" OR abs:"flashattention" OR ti:"mixture of experts" OR abs:"pagedattention")',
  },
  {
    topicId: "code",
    terms: '(cat:cs.SE OR ti:"swe-bench" OR ti:"coding agent" OR abs:"repository-level" OR abs:"automated program repair" OR abs:"program synthesis")',
  },
  {
    topicId: "evaluation",
    terms: '((ti:"benchmark" AND (abs:"llm" OR abs:"agent" OR abs:"reasoning")) OR abs:"llm-as-a-judge" OR abs:"data contamination")',
  },
  {
    topicId: "reinforcement-learning",
    terms: '(ti:"grpo" OR abs:"rlvr" OR ti:"verifiable rewards" OR abs:"policy optimization" OR ti:"reinforcement learning")',
  },
  {
    topicId: "reasoning",
    terms: '(ti:"test-time" OR abs:"chain-of-thought" OR ti:"mathematical reasoning" OR abs:"theorem proving")',
  },
  {
    topicId: "agents",
    terms: '(ti:"tool use" OR ti:"computer use" OR ti:"browser agent" OR ti:"multi-agent" OR ti:"agentic")',
  },
  {
    topicId: "training",
    terms: '(ti:"pretraining" OR ti:"post-training" OR abs:"scaling laws" OR ti:"synthetic data" OR abs:"muon optimizer")',
  },
  {
    topicId: "multimodal",
    terms: '(ti:"vision-language-action" OR abs:"vla" OR ti:"multimodal" OR ti:"vision-language")',
  },
  {
    topicId: "world-models",
    terms: '(ti:"jepa" OR abs:"jepa" OR ti:"joint-embedding predictive" OR abs:"joint-embedding predictive" OR ti:"world model" OR abs:"world model" OR ti:"world modeling" OR abs:"world modeling" OR abs:"predictive world")',
  },
];

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractXmlTag(block: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  return m?.[1] ? decodeXmlEntities(m[1].replace(/\s+/g, " ").trim()) : "";
}

/**
 * Targeted per-track arXiv Atom API recall so even niche categories (memory, safety, efficiency, code)
 * maintain deep fresh candidate pools every issue.
 */
export async function recallNicheArxivTracks(issueDate: string): Promise<RecalledSignal[]> {
  const validPrefixes = recentArxivMonthPrefixes(issueDate);
  const signals: RecalledSignal[] = [];

  for (let i = 0; i < NICHE_ARXIV_TRACKS.length; i += 1) {
    const track = NICHE_ARXIV_TRACKS[i]!;
    if (i > 0) await new Promise((r) => setTimeout(r, 550));
    try {
      const q = `(${ARXIV_CAT_SCOPE} AND ${track.terms})`;
      const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&sortBy=submittedDate&sortOrder=descending&max_results=15`;
      let resText: string | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const res = await guardedFetch(url, {
            headers: { "user-agent": "Quantara-Frontier/2.0 (mailto:research@quantara.cn)" },
            timeoutMs: 15_000,
          });
          if (res.status === 200) {
            resText = res.text();
            break;
          }
          if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
        } catch (err) {
          if (attempt === 1) throw err;
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
      if (!resText) continue;

      const entries = resText.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
      for (const entry of entries) {
        const rawId = extractXmlTag(entry, "id");
        const arxivId = /(\d{4}\.\d{4,5})/.exec(rawId)?.[1] ?? null;
        if (!arxivId) continue;

        const yymm = arxivId.slice(0, 4);
        if (validPrefixes.size > 0 && !validPrefixes.has(yymm)) continue;

        const title = extractXmlTag(entry, "title");
        if (!title) continue;
        const abstract = extractXmlTag(entry, "summary") || undefined;
        const publishedRaw = extractXmlTag(entry, "published");
        const publishedAt = publishedRaw ? new Date(publishedRaw) : null;

        const catMatch = /<arxiv:primary_category[^>]*term="([^"]+)"/i.exec(entry);
        const primaryCategory = catMatch?.[1] ?? undefined;

        const authorList: string[] = [];
        for (const m of entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)) {
          const name = m[1]?.replace(/\s+/g, " ").trim();
          if (name && authorList.length < 10) authorList.push(decodeXmlEntities(name));
        }
        const authorsStr = authorList.join(", ");

        const affList: string[] = [];
        for (const m of entry.matchAll(/<arxiv:affiliation[^>]*>([\s\S]*?)<\/arxiv:affiliation>/gi)) {
          const a = m[1]?.replace(/\s+/g, " ").trim();
          if (a) affList.push(decodeXmlEntities(a));
        }
        const rawAff = affList.length > 0 ? [...new Set(affList)].slice(0, 5).join(", ") : "";
        const labDet = rawAff ? detectLabTier(rawAff) : { isTopLab: false, labTier: 0 as const, matchedLabs: [] };

        signals.push(
          makeBaseSignal({
            arxivId,
            title,
            authors: authorsStr,
            affiliations: rawAff && !isAffiliationAuthorDuplicate(rawAff, authorsStr) ? rawAff : undefined,
            abstract,
            primaryCategory,
            publishedAt: publishedAt && Number.isFinite(publishedAt.getTime()) ? publishedAt : null,
            pdfUrl: `https://arxiv.org/pdf/${arxivId}`,
            sourceTag: `arxiv-track:${track.topicId}`,
            topicHints: [track.topicId],
            isTopLab: labDet.isTopLab,
            matchedLabs: labDet.matchedLabs,
          }),
        );
      }
    } catch (err) {
      console.warn(`[frontier-v2] arxiv-track:${track.topicId} failed:`, err);
    }
  }

  return signals;
}
