import { sql } from "../db.ts";
import type {
  PrimaryLinkType,
  PrimarySourceArchetype,
  PrimarySourceEntity,
  PrimarySourceLink,
  PrimarySourceTrace,
} from "@aihot/contracts/site";

interface PrimarySourceRow {
  article_id: string;
  archetype: PrimarySourceArchetype;
  title: string;
  subtitle: string | null;
  published_on: string | null;
  entities: unknown;
  links: unknown;
  summary: string | null;
  status: string;
  confidence_score: number | null;
}

export async function getPrimarySourceTrace(articleId: string): Promise<PrimarySourceTrace | null> {
  const [row] = await sql<PrimarySourceRow[]>`
    SELECT article_id, archetype, title, subtitle, published_on, entities, links, summary, status, confidence_score
    FROM article_primary_sources
    WHERE article_id = ${articleId}
  `;
  if (!row) return null;
  return toTrace(row);
}

export async function upsertPrimarySourceTrace(
  articleId: string,
  trace: PrimarySourceTrace
): Promise<PrimarySourceTrace> {
  const entitiesJson = JSON.stringify(trace.entities || []);
  const linksJson = JSON.stringify(trace.links || []);

  const [row] = await sql<PrimarySourceRow[]>`
    INSERT INTO article_primary_sources (
      article_id, archetype, title, subtitle, published_on,
      entities, links, summary, status, confidence_score, updated_at
    ) VALUES (
      ${articleId}, ${trace.archetype}, ${trace.title}, ${trace.subtitle ?? null}, ${trace.publishedOn ?? null},
      ${entitiesJson}::jsonb, ${linksJson}::jsonb, ${trace.summary ?? null},
      ${trace.status || "verified"}, ${trace.confidenceScore ?? 90}, now()
    )
    ON CONFLICT (article_id) DO UPDATE SET
      archetype = EXCLUDED.archetype,
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      published_on = EXCLUDED.published_on,
      entities = EXCLUDED.entities,
      links = EXCLUDED.links,
      summary = EXCLUDED.summary,
      status = EXCLUDED.status,
      confidence_score = EXCLUDED.confidence_score,
      updated_at = now()
    RETURNING article_id, archetype, title, subtitle, published_on, entities, links, summary, status, confidence_score
  `;

  return toTrace(row!);
}

function toTrace(row: PrimarySourceRow): PrimarySourceTrace {
  const entities: PrimarySourceEntity[] = Array.isArray(row.entities)
    ? (row.entities as PrimarySourceEntity[])
    : typeof row.entities === "string"
    ? JSON.parse(row.entities)
    : [];

  const links: PrimarySourceLink[] = Array.isArray(row.links)
    ? (row.links as PrimarySourceLink[])
    : typeof row.links === "string"
    ? JSON.parse(row.links)
    : [];

  return {
    archetype: row.archetype,
    title: row.title,
    subtitle: row.subtitle,
    publishedOn: row.published_on,
    entities,
    links,
    summary: row.summary,
    status: (row.status as any) || "verified",
    confidenceScore: row.confidence_score,
  };
}

/**
 * Heuristic extractor that parses primary links and entities directly from article content.
 * Resolves arXiv, GitHub, Hugging Face, OpenReview, Project Pages, and key institutions.
 */
export function extractPrimarySourcesLocally(
  articleId: string,
  title: string,
  bodyText: string,
  bodyHtml?: string | null,
  originalUrl?: string
): PrimarySourceTrace | null {
  const combined = `${title}\n${bodyText || ""}\n${bodyHtml || ""}\n${originalUrl || ""}`;
  const links: PrimarySourceLink[] = [];
  const seenUrls = new Set<string>();

  function addLink(link: PrimarySourceLink) {
    if (!link.url || seenUrls.has(link.url)) return;
    seenUrls.add(link.url);
    links.push(link);
  }

  // 1. arXiv extraction
  const arxivMatch = combined.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arXiv:\s*)([0-9]{4}\.[0-9]{4,5}(?:v[0-9]+)?)/i);
  let arxivId: string | null = null;
  if (arxivMatch) {
    arxivId = arxivMatch[1];
    addLink({
      label: "arXiv 论文原文",
      url: `https://arxiv.org/abs/${arxivId}`,
      type: "paper_page",
      domain: "arxiv.org",
    });
    addLink({
      label: "PDF 直接下载",
      url: `https://arxiv.org/pdf/${arxivId}.pdf`,
      type: "paper_pdf",
      domain: "arxiv.org",
    });
  }

  // 2. OpenReview extraction
  const openReviewMatch = combined.match(/openreview\.net\/(?:forum|pdf)\?id=([a-zA-Z0-9_-]+)/i);
  if (openReviewMatch) {
    const orId = openReviewMatch[1];
    addLink({
      label: "OpenReview 论文主页",
      url: `https://openreview.net/forum?id=${orId}`,
      type: "paper_page",
      domain: "openreview.net",
    });
    addLink({
      label: "OpenReview PDF 直链",
      url: `https://openreview.net/pdf?id=${orId}`,
      type: "paper_pdf",
      domain: "openreview.net",
    });
  }

  // 3. GitHub repository extraction
  const githubMatches = combined.matchAll(/https?:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\/)?/gi);
  for (const m of githubMatches) {
    const owner = m[1];
    const repo = m[2].replace(/\.git$/, "");
    if (!["features", "topics", "site", "sponsors", "pricing", "about"].includes(owner.toLowerCase())) {
      addLink({
        label: `GitHub 开源代码 (${owner}/${repo})`,
        url: `https://github.com/${owner}/${repo}`,
        type: "code_repo",
        domain: "github.com",
      });
      break;
    }
  }

  // 4. Hugging Face model/paper extraction
  const hfPaperMatch = combined.match(/huggingface\.co\/papers\/([0-9]{4}\.[0-9]{4,5})/i);
  if (hfPaperMatch) {
    addLink({
      label: "Hugging Face Paper 讨论页",
      url: `https://huggingface.co/papers/${hfPaperMatch[1]}`,
      type: "paper_page",
      domain: "huggingface.co",
    });
  }
  const hfModelMatch = combined.match(/huggingface\.co\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/i);
  if (hfModelMatch && !combined.includes(`huggingface.co/papers/`)) {
    addLink({
      label: `Hugging Face 权重卡片 (${hfModelMatch[1]}/${hfModelMatch[2]})`,
      url: `https://huggingface.co/${hfModelMatch[1]}/${hfModelMatch[2]}`,
      type: "model_weights",
      domain: "huggingface.co",
    });
  }

  // 5. Project page extraction (github.io or dedicated domains)
  const projectPageMatch = combined.match(/https?:\/\/([a-zA-Z0-9_-]+\.github\.io\/[a-zA-Z0-9_/-]*)/i);
  if (projectPageMatch) {
    addLink({
      label: "官方项目与演示主页",
      url: projectPageMatch[0].replace(/[.,;'"\)]+$/, ""),
      type: "project_page",
      domain: new URL(projectPageMatch[0]).hostname,
    });
  }

  // 6. Official Announcements / Company blog extraction
  const officialBlogMatches = combined.matchAll(/https?:\/\/((?:openai\.com\/index|anthropic\.com\/news|blogs\.microsoft\.com|research\.google|blog\.google|deepmind\.google|adobe\.com)\/[a-zA-Z0-9_/-]+)/gi);
  for (const ob of officialBlogMatches) {
    const url = ob[0].replace(/[.,;'"\)]+$/, "");
    addLink({
      label: "官方发布首发博客",
      url,
      type: "official_blog",
      domain: new URL(url).hostname,
    });
  }

  // 7. Author X/Twitter thread extraction
  const xThreadMatch = combined.match(/https?:\/\/(?:twitter\.com|x\.com)\/([a-zA-Z0-9_]+)\/status\/([0-9]+)/i);
  if (xThreadMatch) {
    addLink({
      label: `@${xThreadMatch[1]} 一手解读推文`,
      url: `https://x.com/${xThreadMatch[1]}/status/${xThreadMatch[2]}`,
      type: "author_thread",
      domain: "x.com",
    });
  }

  // 8. Extract Institutions / Entities
  const entities: PrimarySourceEntity[] = [];
  const knownEntities: Array<{ pattern: RegExp; name: string; role: PrimarySourceEntity["role"] }> = [
    { pattern: /UCLA|加州大学洛杉矶分校/i, name: "UCLA", role: "institution" },
    { pattern: /Adobe\s*Research|Adobe/i, name: "Adobe Research", role: "company" },
    { pattern: /Stanford|斯坦福/i, name: "Stanford University", role: "institution" },
    { pattern: /MIT|麻省理工/i, name: "MIT", role: "institution" },
    { pattern: /UC\s*Berkeley|伯克利/i, name: "UC Berkeley", role: "institution" },
    { pattern: /CMU|卡耐基梅隆/i, name: "Carnegie Mellon", role: "institution" },
    { pattern: /Google\s*DeepMind|DeepMind/i, name: "Google DeepMind", role: "company" },
    { pattern: /OpenAI/i, name: "OpenAI", role: "company" },
    { pattern: /Anthropic/i, name: "Anthropic", role: "company" },
    { pattern: /Meta\s*FAIR|Meta/i, name: "Meta FAIR", role: "company" },
    { pattern: /DeepSeek|深度求索/i, name: "DeepSeek", role: "company" },
    { pattern: /清华大学|Tsinghua/i, name: "Tsinghua University", role: "institution" },
    { pattern: /北京大学|Peking\s*Univ/i, name: "Peking University", role: "institution" },
  ];

  for (const ke of knownEntities) {
    if (ke.pattern.test(title) || ke.pattern.test(bodyText.slice(0, 500))) {
      entities.push({ name: ke.name, role: ke.role });
    }
  }

  // Determine Archetype
  let archetype: PrimarySourceArchetype = "deep_dive";
  if (arxivId || openReviewMatch || /论文|arXiv|预印本|提出.*模型|Paper/i.test(title)) {
    archetype = "paper";
  } else if (links.some((l) => l.type === "code_repo") || /开源|代码|仓库|GitHub/i.test(title)) {
    archetype = "open_source";
  } else if (links.some((l) => l.type === "model_weights") || /权重|模型发布|大模型/i.test(title)) {
    archetype = "model_release";
  } else if (links.some((l) => l.type === "official_blog") || /官方宣布|官方博客|发布/i.test(title)) {
    archetype = "official_announcement";
  }

  // Derive Canonical Primary Title
  let primaryTitle = title;
  const englishTitleMatch = bodyText.match(/(?:论文标题|Paper Title|Title)[：:]\s*([^\n\r<]{8,120})/i);
  if (englishTitleMatch) {
    primaryTitle = englishTitleMatch[1].trim();
  } else {
    // If title has pattern like "提出Tev" or "推出XYZ"
    const verbMatch = title.match(/(?:提出|推出|发布|开源)\s*([A-Za-z0-9_.-]+(?:模型|框架|架构|Agent)?)/);
    if (verbMatch && verbMatch[1] && verbMatch[1].length >= 2 && !/^[0-9]+[BbMm]$/.test(verbMatch[1])) {
      primaryTitle = verbMatch[1].replace(/模型|框架|架构|系统|Agent$/i, "").trim();
    } else {
      const colonParts = title.split(/[：:]/);
      if (colonParts.length > 1) {
        const candidate = colonParts.find((p) => /(?:提出|开源|[A-Z][a-zA-Z0-9]+)/.test(p));
        if (candidate) primaryTitle = candidate.trim();
      }
    }
    if (arxivId && !primaryTitle.includes(arxivId)) {
      primaryTitle = `${primaryTitle} (arXiv:${arxivId})`;
    }
  }

  // If no links and no entities found, cannot form a credible trace locally
  if (links.length === 0 && entities.length === 0) {
    return null;
  }

  return {
    archetype,
    title: primaryTitle,
    subtitle: arxivId ? `arXiv:${arxivId}` : entities.map((e) => e.name).join(" × "),
    publishedOn: null,
    entities,
    links,
    summary: bodyText.slice(0, 140).trim(),
    status: "verified",
    confidenceScore: links.length >= 2 ? 95 : 85,
  };
}

/**
 * Traces an article's primary source on demand, persisting and returning the trace.
 */
export async function traceArticlePrimarySource(articleId: string): Promise<PrimarySourceTrace | null> {
  // 1. Check existing
  const existing = await getPrimarySourceTrace(articleId);
  if (existing) return existing;

  // 2. Fetch article content
  const [row] = await sql<{ id: string; title: string; body_text: string | null; body_html: string | null; url: string }[]>`
    SELECT a.id, a.title, a.body_text, a.body_html, a.url
    FROM articles a
    WHERE a.id = ${articleId}
  `;
  if (!row) return null;

  // 3. Extract locally
  let trace = extractPrimarySourcesLocally(row.id, row.title, row.body_text || "", row.body_html, row.url);

  // Fallback heuristic if title mentions identifiable project/paper
  if (!trace && row.title) {
    const isPaper = /论文|arXiv|UCLA|Adobe|Stanford|MIT|Google|DeepMind|提出/i.test(row.title);
    trace = {
      archetype: isPaper ? "paper" : "deep_dive",
      title: row.title.split(/[：:]/)[0] || row.title,
      subtitle: "一手信源探查",
      publishedOn: null,
      entities: [],
      links: [
        {
          label: "原始报道出处",
          url: row.url,
          type: "project_page",
          domain: new URL(row.url).hostname,
        },
      ],
      summary: (row.body_text || "").slice(0, 120).trim(),
      status: "verified",
      confidenceScore: 75,
    };
  }

  if (trace) {
    return upsertPrimarySourceTrace(articleId, trace);
  }

  return null;
}
