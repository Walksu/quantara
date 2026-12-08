import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { guardedFetch } from "../lib/http-fetch.ts";
import { collapseWhitespace } from "../lib/text.ts";
import { detectTopLabs, isAffiliationAuthorDuplicate } from "./taxonomy.ts";

const execFileAsync = promisify(execFile);

export interface ExtractedSections {
  intro: string;
  method: string;
  experiments: string;
  limitations: string;
}

export interface EnrichedPaperAssets {
  abstract: string | null;
  affiliations: string | null;
  matchedLabs: string[];
  sections: ExtractedSections;
  fulltextSource: "arxiv_html" | "ar5iv" | "arxiv_api" | "abstract_only";
  firstPageImageUrl: string | null;
  codeUrl: string | null;
  hfModelUrl: string | null;
  projectUrl: string | null;
}

export function frontierPagesDir(): string {
  const dataDir = process.env.AIHOT_DATA_DIR || "/data";
  return path.join(dataDir, "frontier", "pages");
}

function cleanText(raw: string): string {
  return collapseWhitespace(raw).replace(/\s+([.,;:!?])/g, "$1").trim();
}

export function isUsefulAffiliation(raw: string | null | undefined, authors: string | null | undefined): string | null {
  let src = raw ?? "";
  if (/\borganization=/i.test(src)) {
    const orgs = [...src.matchAll(/\borganization=([^,;]+)/gi)]
      .map((m) => m[1]?.trim() ?? "")
      .filter(Boolean);
    if (orgs.length > 0) src = [...new Set(orgs)].join("; ");
  }
  const cleaned = cleanText(src)
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/(?:(?:(?<=[^A-Za-z])|(?<=[a-z])(?=[A-Z]))Code\s*:|Models\s*(?:&|and)\s*data\s*:|&\s*data\s*:|(?:Open-source\s+Model|Project\s+Page|Website|Dataset|Interactive\s+viewer|Data\s+and\s+code|Try\s+it)\s*[:;]?)\s*.*$/i, "")
    .replace(/\b(?:github\.com|huggingface\.co|[a-z0-9.-]+\.(?:github\.io|edu|ai|org|dev|io))(?:\/\S*)?/gi, "")
    .replace(/\*?\s*Part\s+of\s+work\s+done\b.*$/i, "")
    .replace(/\b(?:ORCID\s*[:：]?\s*)?\d{4}-\d{4}-\d{4}-\d{3}[0-9X]\b/gi, "")
    .replace(/[†*‡§¶]*\s*Corresponding\s+author[s]?\.?/gi, "")
    .replace(/,\s*(?:[A-Z]{2}\s+)?\d{5,6}(?:-\d{4})?\b/g, "")
    .replace(/\[\s*\]|\(\s*\)/g, "")
    .replace(/^(?:affiliations?|address|corresponding author)\s*:\s*/i, "")
    .replace(/^(?:[†*‡§¶\d,\s]+)+/, "")
    .replace(/[;,\s]+$/, "")
    .trim();
  if (!cleaned || cleaned.length < 4 || cleaned.length > 360) return null;
  if (/^[\[\]().,;:\s†*‡§¶0-9-]+$/.test(cleaned)) return null;
  if (/full author list|work done during|equal contribution|correspondence to/i.test(cleaned)) return null;
  const alnumCount = (cleaned.match(/[A-Za-z\u4e00-\u9fff]/g) ?? []).length;
  if (alnumCount < 4) return null;
  if (isAffiliationAuthorDuplicate(cleaned, authors)) return null;
  return cleaned;
}

function extractUrlsFromText(hay: string): { codeUrl: string | null; hfModelUrl: string | null; projectUrl: string | null } {
  const ghMatches = [...hay.matchAll(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gi)]
    .map((m) => m[0].replace(/[.,;)\]]+$/, ""))
    .filter((u) => !/\/(?:issues|pull|blob|tree)\//i.test(u));
  const hfMatches = [...hay.matchAll(/https?:\/\/huggingface\.co\/(?:spaces\/|datasets\/)?[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gi)]
    .map((m) => m[0].replace(/[.,;)\]]+$/, ""))
    .filter((u) => !u.includes("/papers/"));
  const projMatches = [...hay.matchAll(/https?:\/\/[A-Za-z0-9.-]+\.(?:github\.io|ai|org|dev|io)(?:\/[A-Za-z0-9_./-]*)?/gi)]
    .map((m) => m[0].replace(/[.,;)\]]+$/, ""))
    .filter((u) => !/arxiv\.org|ar5iv|doi\.org|github\.com|huggingface\.co|twitter\.com|x\.com|openreview\.net|semanticscholar\.org/i.test(u));

  return {
    codeUrl: ghMatches[0] ?? null,
    hfModelUrl: hfMatches[0] ?? null,
    projectUrl: projMatches[0] ?? null,
  };
}

async function verifyUrlAlive(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await guardedFetch(url, { method: "HEAD", timeoutMs: 5_000 });
    if (res.status >= 200 && res.status < 400) return url;
    if (res.status === 405 || res.status === 403) return url; // Many project hosts reject HEAD
    return null;
  } catch {
    return null;
  }
}

function parseArxivHtmlSections(html: string, authors: string | null): {
  abstract: string | null;
  affiliations: string | null;
  sections: ExtractedSections;
  linksHay: string;
} {
  const $ = cheerio.load(html);
  // Strip MathML annotations & scripts so numbers in formulas are never duplicated (e.g. 1717 / double text)
  $("annotation, annotation-xml, script, style").remove();

  const absRaw = $(".ltx_abstract p").map((_, el) => $(el).text()).get().join(" ");
  const abstract = cleanText(absRaw).slice(0, 2600) || null;

  // Strict author/header zone affiliation extraction ONLY (prefer structured institution nodes over general author notes)
  let rawParts = $(".ltx_affiliation_institution, .ltx_role_affiliation")
    .map((_, el) => cleanText($(el).text()).replace(/^(?:affiliations?)\s*:\s*/i, ""))
    .get();
  if (rawParts.length === 0) {
    rawParts = $(".ltx_author_notes")
      .map((_, el) => cleanText($(el).text()).replace(/^(?:affiliations?|corresponding author)\s*:\s*/i, ""))
      .get();
  }
  const affParts = rawParts
    .map((s) => isUsefulAffiliation(s, authors))
    .filter((s): s is string => Boolean(s))
    .filter((s) => !s.includes("@"));
  const rawAff = [...new Set(affParts)].slice(0, 6).join("; ");
  const affiliations = isUsefulAffiliation(rawAff, authors);

  const introArr: string[] = [];
  const methodArr: string[] = [];
  const expArr: string[] = [];
  const limArr: string[] = [];

  $("section.ltx_section").each((idx, sec) => {
    const heading = cleanText($(sec).find("h2.ltx_title").first().text()).toLowerCase();
    const paras = $(sec)
      .find("p.ltx_p, .ltx_caption")
      .map((_, p) => cleanText($(p).text()))
      .get()
      .filter((t) => t.length > 25);
    if (paras.length === 0) return;
    const block = `## ${cleanText($(sec).find("h2.ltx_title").first().text())}\n${paras.join("\n")}`;

    if (idx === 0 || /intro|overview|motivation/.test(heading)) {
      introArr.push(block);
    } else if (/method|approach|framework|architecture|algorithm|design|formulation|model/.test(heading)) {
      methodArr.push(block);
    } else if (/experiment|evaluation|result|ablation|benchmark|analysis|empirical/.test(heading)) {
      expArr.push(block);
    } else if (/limitation|discussion|conclusion|future|ethical|broader/.test(heading)) {
      limArr.push(block);
    } else if (methodArr.join("\n").length < 2200) {
      methodArr.push(block);
    }
  });

  if (introArr.length === 0) {
    const fallback = $("p.ltx_p").slice(0, 12).map((_, p) => cleanText($(p).text())).get().filter((t) => t.length > 35);
    introArr.push(fallback.join("\n"));
  }

  // Explicitly harvest Ablation / Sensitivity / Component Analysis subsections so truncation never drops them
  const ablationArr: string[] = [];
  $("section.ltx_section, section.ltx_subsection").each((_, sub) => {
    const h = cleanText($(sub).find("h2.ltx_title, h3.ltx_title").first().text());
    if (/ablation|analysis|sensitivity|component/i.test(h)) {
      const ps = $(sub)
        .find("p.ltx_p")
        .map((__, p) => cleanText($(p).text()))
        .get()
        .filter((t) => t.length > 25);
      if (ps.length > 0) ablationArr.push(`### ${h}\n${ps.slice(0, 4).join("\n")}`);
    }
  });

  const mainExp = expArr.join("\n\n").slice(0, 3800);
  const ablBlock = ablationArr.join("\n\n").slice(0, 1800);
  const experiments = ablBlock ? `${mainExp}\n\n${ablBlock}` : mainExp;

  const headerLinks = $("a[href]")
    .slice(0, 40)
    .map((_, a) => $(a).attr("href") || "")
    .get()
    .join(" ");

  return {
    abstract,
    affiliations,
    sections: {
      intro: introArr.join("\n\n").slice(0, 3200),
      method: methodArr.join("\n\n").slice(0, 3200),
      experiments,
      limitations: limArr.join("\n\n").slice(0, 1800),
    },
    linksHay: `${headerLinks}\n${abstract ?? ""}\n${introArr.join(" ").slice(0, 2000)}`,
  };
}

function slicePlainTextSections(fullText: string, authors: string | null): {
  affiliations: string | null;
  sections: ExtractedSections;
  linksHay: string;
} {
  const normalized = fullText.replace(/\r/g, "");
  const absIdx = normalized.search(/\bAbstract\b/i);
  const preAbstract = absIdx > 0 ? normalized.slice(0, Math.min(absIdx, 1800)) : normalized.slice(0, 1200);

  // Extract institution lines sitting between authors and Abstract
  const headerLines = preAbstract
    .split("\n")
    .map((l) => isUsefulAffiliation(l.trim(), authors))
    .filter((l): l is string => Boolean(l))
    .filter((l) =>
      l.length < 180 &&
      /(university|institute|lab|research|ai|google|openai|anthropic|meta|microsoft|nvidia|alibaba|deepseek|berkeley|stanford|cmu|mit|tsinghua|peking|eth)/i.test(l),
    );
  const affiliations = isUsefulAffiliation([...new Set(headerLines)].slice(0, 5).join("; "), authors);

  const body = absIdx >= 0 ? normalized.slice(absIdx) : normalized;
  const secRe = /\n\s*(\d+(?:\.\d+)?\s+[A-Z][^\n]{2,60})\n/g;
  const markers: Array<{ title: string; index: number }> = [];
  for (const m of body.matchAll(secRe)) {
    if (m.index !== undefined && m[1]) markers.push({ title: m[1].trim(), index: m.index });
  }

  let intro = "";
  let method = "";
  let experiments = "";
  let limitations = "";

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i]!.index;
    const end = i + 1 < markers.length ? markers[i + 1]!.index : Math.min(body.length, start + 6000);
    const chunk = cleanText(body.slice(start, end));
    const t = markers[i]!.title.toLowerCase();
    if (/intro|overview|1\s/.test(t) && !intro) intro = chunk.slice(0, 3200);
    else if (/method|approach|framework|architecture|2\s|3\s/.test(t)) method = `${method}\n${chunk}`.trim().slice(0, 3200);
    else if (/experiment|eval|result|ablation|4\s|5\s/.test(t)) experiments = `${experiments}\n${chunk}`.trim().slice(0, 4200);
    else if (/limit|conclu|discuss/.test(t)) limitations = `${limitations}\n${chunk}`.trim().slice(0, 1800);
  }

  if (!intro) intro = cleanText(body.slice(0, 3200));

  return {
    affiliations,
    sections: { intro, method, experiments, limitations },
    linksHay: normalized.slice(0, 4500),
  };
}

/**
 * Downloads arXiv PDF, renders Page 1 PNG via pdftoppm -> 1200px WebP via sharp under /data/frontier/pages,
 * and optionally returns raw text extracted via pdftotext when HTML is unavailable.
 */
async function renderPdfAndExtractText(
  arxivId: string,
  pdfUrl: string,
  needPlainText: boolean,
): Promise<{ imageUrl: string | null; plainText: string | null }> {
  const dir = frontierPagesDir();
  const filename = `${arxivId}-p1.webp`;
  const targetWebp = path.join(dir, filename);
  const publicUrl = `/api/site/frontier/pages/${filename}`;
  const alreadyHasImage = existsSync(targetWebp);

  if (alreadyHasImage && !needPlainText) {
    return { imageUrl: publicUrl, plainText: null };
  }

  let tmpDir: string | null = null;
  try {
    const pdfRes = await guardedFetch(pdfUrl, { timeoutMs: 35_000, maxBytes: 35 * 1024 * 1024 });
    if (pdfRes.status !== 200) {
      return { imageUrl: alreadyHasImage ? publicUrl : null, plainText: null };
    }
    const buf = pdfRes.body;
    if (!buf || buf.length < 2000) {
      return { imageUrl: alreadyHasImage ? publicUrl : null, plainText: null };
    }

    tmpDir = await mkdtemp(path.join(os.tmpdir(), "frontier-pdf-"));
    const pdfPath = path.join(tmpDir, `${arxivId}.pdf`);
    await writeFile(pdfPath, buf);

    let imageUrl: string | null = alreadyHasImage ? publicUrl : null;
    if (!alreadyHasImage) {
      try {
        const pngPrefix = path.join(tmpDir, "page");
        await execFileAsync("pdftoppm", ["-png", "-f", "1", "-l", "1", "-r", "150", "-singlefile", pdfPath, pngPrefix], {
          timeout: 20_000,
        });
        const pngPath = `${pngPrefix}.png`;
        if (existsSync(pngPath)) {
          await mkdir(dir, { recursive: true });
          const pngBuf = await readFile(pngPath);
          await sharp(pngBuf)
            .resize({ width: 1200, withoutEnlargement: true })
            .webp({ quality: 84 })
            .toFile(targetWebp);
          imageUrl = publicUrl;
        }
      } catch (err) {
        console.warn("[frontier-v2] pdftoppm/sharp failed for", arxivId, err);
      }
    }

    let plainText: string | null = null;
    if (needPlainText) {
      try {
        const { stdout } = await execFileAsync("pdftotext", ["-f", "1", "-l", "10", pdfPath, "-"], {
          timeout: 20_000,
          maxBuffer: 4 * 1024 * 1024,
        });
        plainText = stdout || null;
      } catch {
        plainText = null;
      }
    }

    return { imageUrl, plainText };
  } catch {
    return { imageUrl: alreadyHasImage ? publicUrl : null, plainText: null };
  } finally {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

/**
 * Stage 3: Full asset enrichment (HTML/PDF 4-section slicing, strict header affiliations, PDF p1 WebP, link checks).
 */
export async function enrichFrontierPaperAssets(opts: {
  arxivId: string;
  pdfUrl: string;
  authors: string | null;
  existingAbstract: string | null;
  existingAffiliations: string | null;
  existingCodeUrl: string | null;
}): Promise<EnrichedPaperAssets> {
  let abstract = opts.existingAbstract;
  let affiliations = isUsefulAffiliation(opts.existingAffiliations, opts.authors);
  let sections: ExtractedSections = {
    intro: "",
    method: "",
    experiments: "",
    limitations: "",
  };
  let fulltextSource: EnrichedPaperAssets["fulltextSource"] = "abstract_only";
  let linksHay = opts.existingAbstract ?? "";

  const htmlTargets: Array<{ url: string; source: "arxiv_html" | "ar5iv" }> = [
    { url: `https://arxiv.org/html/${opts.arxivId}`, source: "arxiv_html" },
    { url: `https://ar5iv.labs.arxiv.org/html/${opts.arxivId}`, source: "ar5iv" },
  ];

  for (const target of htmlTargets) {
    try {
      const res = await guardedFetch(target.url, { timeoutMs: 12_000 });
      if (res.status !== 200) continue;
      const html = res.text();
      if (!html || !html.includes("ltx_")) continue;
      const parsed = parseArxivHtmlSections(html, opts.authors);
      if (parsed.sections.intro || parsed.abstract) {
        abstract = parsed.abstract && parsed.abstract.length > (abstract?.length ?? 0) ? parsed.abstract : abstract;
        if (!affiliations && parsed.affiliations) affiliations = parsed.affiliations;
        sections = parsed.sections;
        linksHay = `${linksHay}\n${parsed.linksHay}`;
        fulltextSource = target.source;
        break;
      }
    } catch {
      // Fallback to next HTML source or PDF
    }
  }

  const needPlainText = fulltextSource === "abstract_only";
  const pdfAssets = await renderPdfAndExtractText(opts.arxivId, opts.pdfUrl, needPlainText);
  if (needPlainText && pdfAssets.plainText) {
    const sliced = slicePlainTextSections(pdfAssets.plainText, opts.authors);
    if (!affiliations && sliced.affiliations) affiliations = sliced.affiliations;
    sections = sliced.sections;
    linksHay = `${linksHay}\n${sliced.linksHay}`;
    fulltextSource = "arxiv_api";
  }

  if (!sections.intro && abstract) {
    sections.intro = abstract.slice(0, 2600);
  }

  const rawLinks = extractUrlsFromText(linksHay);
  const [codeUrl, hfModelUrl, projectUrl] = await Promise.all([
    verifyUrlAlive(opts.existingCodeUrl || rawLinks.codeUrl),
    verifyUrlAlive(rawLinks.hfModelUrl),
    verifyUrlAlive(rawLinks.projectUrl),
  ]);

  const labCheck = affiliations ? detectTopLabs(affiliations) : { isTopLab: false, matchedLabs: [] };

  return {
    abstract,
    affiliations,
    matchedLabs: labCheck.matchedLabs,
    sections,
    fulltextSource,
    firstPageImageUrl: pdfAssets.imageUrl,
    codeUrl: codeUrl || opts.existingCodeUrl,
    hfModelUrl,
    projectUrl,
  };
}
