import { guardedFetch } from "../lib/http-fetch.ts";
import { collapseWhitespace, stripTags } from "../lib/text.ts";
import type { Candidate, SourceRow } from "./types.ts";

const DIRECT_PAPER_URL_RE =
  /^https?:\/\/(?:(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/\d{4}\.\d{4,5}|openreview\.net\/forum\?id=|doi\.org\/10\.|aclanthology\.org\/\d{4}\.|proceedings\.mlr\.press\/v\d+\/|www\.nature\.com\/articles\/|www\.science\.org\/doi\/|ieeexplore\.ieee\.org\/document\/|dl\.acm\.org\/doi\/|research\.nvidia\.com\/publication\/|paperswithcode\.co\/paper\/|huggingface\.co\/papers\/\d{4}\.\d{4,5}|(?:www\.)?alphaxiv\.org\/abs\/|papers\.cool\/arxiv\/)/i;

export function isDirectPaperUrl(url: string): boolean {
  return DIRECT_PAPER_URL_RE.test(url);
}

function extractArxivIds(text: string): string[] {
  const ids = new Set<string>();
  for (const m of text.matchAll(/arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})(?:v\d+)?/gi)) {
    if (m[1]) ids.add(m[1]);
  }
  return [...ids];
}

function extractDois(text: string): string[] {
  const dois = new Set<string>();
  for (const m of text.matchAll(/https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/gi)) {
    if (m[1]) dois.add(m[1].replace(/[.,;)\]]+$/, ""));
  }
  return [...dois];
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function fetchArxivBatch(ids: string[]): Promise<Candidate[]> {
  if (ids.length === 0) return [];
  const out: Candidate[] = [];
  for (let i = 0; i < ids.length; i += 25) {
    const chunk = ids.slice(i, i + 25);
    try {
      const res = await guardedFetch(
        `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(chunk.join(","))}&max_results=${chunk.length}`,
        { timeoutMs: 20_000 },
      );
      if (res.status !== 200) continue;
      const xml = res.text();
      for (const entry of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
        const block = entry[1] ?? "";
        const idRaw = /<id>([\s\S]*?)<\/id>/i.exec(block)?.[1]?.trim() ?? "";
        const idMatch = /(\d{4}\.\d{4,5})/.exec(idRaw);
        if (!idMatch) continue;
        const arxivId = idMatch[1]!;
        const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] ?? "";
        const summaryRaw = /<summary>([\s\S]*?)<\/summary>/i.exec(block)?.[1] ?? "";
        const publishedRaw = /<published>([\s\S]*?)<\/published>/i.exec(block)?.[1]?.trim() ?? "";
        const authors = [...block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)]
          .map((m) => collapseWhitespace(decodeXml(m[1] ?? "")))
          .filter(Boolean)
          .slice(0, 8)
          .join(", ");
        const title = collapseWhitespace(decodeXml(stripTags(titleRaw)));
        const summary = collapseWhitespace(decodeXml(stripTags(summaryRaw)));
        if (!title) continue;
        const pubMs = Date.parse(publishedRaw);
        out.push({
          url: `https://arxiv.org/abs/${arxivId}`,
          title,
          author: authors || null,
          publishedAt: Number.isFinite(pubMs) ? new Date(pubMs) : null,
          excerpt: summary ? summary.slice(0, 2000) : null,
          bodyText: summary || null,
          bodyStatus: summary ? "ok" : "pending",
          raw: { externalId: arxivId, category: "paper" },
        });
      }
    } catch {
      // Best effort batch lookup
    }
  }
  return out;
}

async function fetchOpenAlexByDoi(doi: string): Promise<Candidate | null> {
  try {
    const res = await guardedFetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`, {
      headers: { accept: "application/json" },
      timeoutMs: 12_000,
    });
    if (res.status !== 200) return null;
    const w = JSON.parse(res.text()) as Record<string, any>;
    if (w.type && w.type !== "article") return null;
    const title = typeof w.title === "string" ? collapseWhitespace(stripTags(w.title)) : "";
    const url = w.primary_location?.landing_page_url || w.doi || `https://doi.org/${doi}`;
    if (!title || !url) return null;
    const pubMs = w.publication_date ? Date.parse(String(w.publication_date)) : NaN;
    return {
      url,
      title,
      publishedAt: Number.isFinite(pubMs) ? new Date(pubMs) : null,
      raw: { externalId: w.id ?? doi, category: "paper" },
    };
  } catch {
    return null;
  }
}

/**
 * Resolves indirect blog posts / weekly digests into the actual underlying research papers
 * referenced inside them (arXiv / DOI / direct paper URLs). Posts with no paper links are dropped.
 */
export async function resolvePapersFromCandidates(candidates: Candidate[], source: SourceRow): Promise<Candidate[]> {
  if (source.config.resolvePapersFromLinks !== true) return candidates;
  const resolved: Candidate[] = [];
  const seenUrls = new Set<string>();
  const arxivQueue = new Set<string>();
  const doiQueue = new Set<string>();

  for (const c of candidates) {
    if (isDirectPaperUrl(c.url)) {
      const arxivInUrl = extractArxivIds(c.url);
      if (arxivInUrl.length && (!c.excerpt || c.excerpt.length < 40)) {
        for (const id of arxivInUrl) arxivQueue.add(id);
      } else if (!seenUrls.has(c.url)) {
        seenUrls.add(c.url);
        resolved.push(c);
      }
      continue;
    }

    let hay = `${c.url}\n${c.excerpt ?? ""}\n${c.bodyText ?? ""}`;
    try {
      const page = await guardedFetch(c.url, { timeoutMs: 15_000 });
      if (page.status === 200) hay += `\n${page.text()}`;
    } catch {
      // Use already-fetched listing text if page fetch fails
    }

    for (const id of extractArxivIds(hay)) arxivQueue.add(id);
    for (const doi of extractDois(hay).slice(0, 5)) doiQueue.add(doi);
  }

  if (arxivQueue.size > 0) {
    const arxivPapers = await fetchArxivBatch([...arxivQueue]);
    for (const p of arxivPapers) {
      if (!seenUrls.has(p.url)) {
        seenUrls.add(p.url);
        resolved.push(p);
      }
    }
  }

  for (const doi of [...doiQueue].slice(0, 10)) {
    const p = await fetchOpenAlexByDoi(doi);
    if (p && !seenUrls.has(p.url)) {
      seenUrls.add(p.url);
      resolved.push(p);
    }
  }

  return resolved;
}
