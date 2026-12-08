import { randomUUID } from "node:crypto";
import { sql } from "../db.ts";
import type {
  EntityDossierProfile,
  EntityDossierStats,
  EntityDossierSummary,
  EntityEventType,
  EntityTimelineEvent,
} from "@aihot/contracts/entity-dossier";
import type { PrimarySourceTrace } from "@aihot/contracts/site";
import { ENTITIES } from "@aihot/industry/taxonomy";
import { getPrimarySourceTrace } from "../publication/primary-sources.ts";

interface EntityDossierRow {
  entity_id: string;
  name: string;
  summary_zh: string;
  summary_en: string | null;
  logo_url: string | null;
  website_url: string | null;
  github_org: string | null;
  huggingface_org: string | null;
  status: string;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface TimelineEventRow {
  id: string;
  entity_id: string;
  library_article_id: string | null;
  article_id: string | null;
  event_type: EntityEventType;
  title: string;
  title_en: string | null;
  summary_zh: string;
  summary_en: string | null;
  event_date: string | null;
  source_url: string | null;
  importance_score: number;
  metadata: Record<string, unknown>;
  created_at: Date;
  aps_archetype?: string | null;
  aps_title?: string | null;
  aps_subtitle?: string | null;
  aps_published_on?: string | null;
  aps_entities?: unknown;
  aps_links?: unknown;
  aps_summary?: string | null;
  aps_status?: string | null;
  aps_confidence_score?: number | null;
}

export async function upsertEntityProfile(input: {
  entityId: string;
  name: string;
  summaryZh: string;
  summaryEn?: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  githubOrg?: string | null;
  huggingfaceOrg?: string | null;
  status?: "active" | "watching" | "deprecated";
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const metadataJson = JSON.stringify(input.metadata || {});
  await sql`
    INSERT INTO entity_dossiers (
      entity_id, name, summary_zh, summary_en,
      logo_url, website_url, github_org, huggingface_org,
      status, metadata, updated_at
    ) VALUES (
      ${input.entityId}, ${input.name}, ${input.summaryZh}, ${input.summaryEn ?? null},
      ${input.logoUrl ?? null}, ${input.websiteUrl ?? null}, ${input.githubOrg ?? null}, ${input.huggingfaceOrg ?? null},
      ${input.status || "active"}, ${metadataJson}::jsonb, now()
    )
    ON CONFLICT (entity_id) DO UPDATE SET
      name = EXCLUDED.name,
      summary_zh = EXCLUDED.summary_zh,
      summary_en = EXCLUDED.summary_en,
      logo_url = EXCLUDED.logo_url,
      website_url = EXCLUDED.website_url,
      github_org = EXCLUDED.github_org,
      huggingface_org = EXCLUDED.huggingface_org,
      status = EXCLUDED.status,
      metadata = EXCLUDED.metadata,
      updated_at = now()
  `;
}

export async function upsertEntityTimelineEvent(input: {
  id?: string;
  entityId: string;
  eventType: EntityEventType;
  title: string;
  titleEn?: string | null;
  summaryZh: string;
  summaryEn?: string | null;
  eventDate: string; // YYYY-MM-DD
  sourceUrl?: string | null;
  articleId?: string | null;
  importanceScore?: number;
  metadata?: Record<string, unknown>;
}): Promise<EntityTimelineEvent> {
  const eventId = input.id || `evt_${input.entityId}_${input.eventDate.replace(/-/g, "")}_${randomUUID().slice(0, 8)}`;
  const metadataJson = JSON.stringify(input.metadata || {});
  const importance = Math.max(0, Math.min(100, input.importanceScore ?? 50));

  const [row] = await sql<TimelineEventRow[]>`
    INSERT INTO dossier_timeline_events (
      id, entity_id, event_type, title, title_en,
      summary_zh, summary_en, event_date, source_url,
      article_id, importance_score, metadata, created_at
    ) VALUES (
      ${eventId}, ${input.entityId}, ${input.eventType}, ${input.title}, ${input.titleEn ?? null},
      ${input.summaryZh}, ${input.summaryEn ?? null}, ${input.eventDate}::date, ${input.sourceUrl ?? null},
      ${input.articleId ?? null}, ${importance}, ${metadataJson}::jsonb, now()
    )
    ON CONFLICT (id) DO UPDATE SET
      entity_id = EXCLUDED.entity_id,
      event_type = EXCLUDED.event_type,
      title = EXCLUDED.title,
      title_en = EXCLUDED.title_en,
      summary_zh = EXCLUDED.summary_zh,
      summary_en = EXCLUDED.summary_en,
      event_date = EXCLUDED.event_date,
      source_url = EXCLUDED.source_url,
      article_id = EXCLUDED.article_id,
      importance_score = EXCLUDED.importance_score,
      metadata = EXCLUDED.metadata
    RETURNING
      id, entity_id, library_article_id, article_id, event_type,
      title, title_en, summary_zh, summary_en, event_date::text,
      source_url, importance_score, metadata, created_at
  `;

  let primaryTrace: PrimarySourceTrace | null = null;
  if (row.article_id) {
    primaryTrace = await getPrimarySourceTrace(row.article_id);
  }

  return mapTimelineEventRow(row, primaryTrace);
}

function mapTimelineEventRow(row: TimelineEventRow, primaryTrace?: PrimarySourceTrace | null): EntityTimelineEvent {
  const trace: PrimarySourceTrace | null = primaryTrace ?? (row.aps_archetype ? {
    archetype: row.aps_archetype as any,
    title: row.aps_title ?? "",
    subtitle: row.aps_subtitle ?? null,
    publishedOn: row.aps_published_on ?? null,
    entities: Array.isArray(row.aps_entities) ? row.aps_entities : (typeof row.aps_entities === "string" ? JSON.parse(row.aps_entities) : []),
    links: Array.isArray(row.aps_links) ? row.aps_links : (typeof row.aps_links === "string" ? JSON.parse(row.aps_links) : []),
    summary: row.aps_summary ?? null,
    status: (row.aps_status as any) || "verified",
    confidenceScore: row.aps_confidence_score ?? null,
  } : null);

  return {
    id: row.id,
    entityId: row.entity_id,
    eventType: row.event_type,
    title: row.title,
    titleEn: row.title_en,
    summaryZh: row.summary_zh,
    summaryEn: row.summary_en,
    eventDate: row.event_date ? String(row.event_date).slice(0, 10) : row.created_at.toISOString().slice(0, 10),
    sourceUrl: row.source_url,
    articleId: row.article_id,
    importanceScore: row.importance_score ?? 50,
    primaryTrace: trace,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listEntityTimelineEvents(
  entityId: string,
  limit = 50,
  minImportance = 0
): Promise<EntityTimelineEvent[]> {
  const rows = await sql<TimelineEventRow[]>`
    SELECT
      e.id, e.entity_id, e.library_article_id, e.article_id, e.event_type,
      e.title, e.title_en, e.summary_zh, e.summary_en, e.event_date::text,
      e.source_url, e.importance_score, e.metadata, e.created_at,
      aps.archetype AS aps_archetype, aps.title AS aps_title, aps.subtitle AS aps_subtitle,
      aps.published_on AS aps_published_on, aps.entities AS aps_entities, aps.links AS aps_links,
      aps.summary AS aps_summary, aps.status AS aps_status, aps.confidence_score AS aps_confidence_score
    FROM dossier_timeline_events e
    LEFT JOIN article_primary_sources aps ON aps.article_id = e.article_id
    WHERE e.entity_id = ${entityId}
      AND e.importance_score >= ${minImportance}
    ORDER BY COALESCE(e.event_date, e.created_at::date) DESC, e.importance_score DESC, e.created_at DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => mapTimelineEventRow(r));
}

export async function getEntityDossier(
  entityId: string,
  options?: { limit?: number; minImportance?: number }
): Promise<EntityDossierProfile | null> {
  const [profileRow] = await sql<EntityDossierRow[]>`
    SELECT entity_id, name, summary_zh, summary_en, logo_url, website_url, github_org, huggingface_org, status, metadata, created_at, updated_at
    FROM entity_dossiers
    WHERE entity_id = ${entityId}
  `;

  const fallbackTaxonomy = ENTITIES[entityId];
  if (!profileRow && !fallbackTaxonomy) {
    return null;
  }

  // Self-healing / live auto-sync: automatically extract recent authoritative publications
  try {
    const recentCandidates = await sql<Array<{ article_id: string }>>`
      SELECT p.article_id
      FROM publications p
      WHERE ${`entity:${entityId}`} = ANY(p.tags)
        AND (p.score >= 85 OR p.first_party)
        AND NOT EXISTS (
          SELECT 1 FROM dossier_timeline_events e
          WHERE e.article_id = p.article_id AND e.entity_id = ${entityId}
        )
      ORDER BY p.timeline_at DESC
      LIMIT 10
    `;
    for (const c of recentCandidates) {
      await autoExtractEntityMilestoneFromArticle(c.article_id);
    }
  } catch {}

  const events = await listEntityTimelineEvents(
    entityId,
    options?.limit ?? 50,
    options?.minImportance ?? 0
  );

  const primarySourceCount = events.filter((e) => !!e.primaryTrace || !!e.sourceUrl).length;
  const latestRelease = events.find((e) => e.eventType === "release" || e.eventType === "milestone");

  const stats: EntityDossierStats = {
    totalMilestones: events.length,
    latestReleaseDate: latestRelease ? latestRelease.eventDate : null,
    primarySourceCount,
    coverageChannels: ["news", "firstParty", "github", "arxiv"],
  };

  const name = profileRow?.name || fallbackTaxonomy?.name || entityId.toUpperCase();
  const summaryZh = profileRow?.summary_zh || `前沿人工智能核心主体 ${name} 全球产业演化与研发情报档案。`;

  return {
    entityId,
    name,
    summaryZh,
    summaryEn: profileRow?.summary_en ?? null,
    logoUrl: profileRow?.logo_url ?? null,
    websiteUrl: profileRow?.website_url ?? null,
    githubOrg: profileRow?.github_org ?? null,
    huggingfaceOrg: profileRow?.huggingface_org ?? null,
    status: (profileRow?.status as any) || "active",
    stats,
    events,
    updatedAt: (profileRow?.updated_at || new Date()).toISOString(),
  };
}

export async function listEntitySummaries(): Promise<EntityDossierSummary[]> {
  const rows = await sql<Array<{
    entity_id: string;
    name: string;
    summary_zh: string;
    summary_en: string | null;
    logo_url: string | null;
    website_url: string | null;
    milestone_count: number;
    latest_event_title: string | null;
    latest_event_date: string | null;
  }>>`
    SELECT
      d.entity_id,
      d.name,
      d.summary_zh,
      d.summary_en,
      d.logo_url,
      d.website_url,
      COUNT(e.id)::int AS milestone_count,
      (
        SELECT title FROM dossier_timeline_events sub
        WHERE sub.entity_id = d.entity_id
        ORDER BY COALESCE(sub.event_date, sub.created_at::date) DESC, sub.importance_score DESC
        LIMIT 1
      ) AS latest_event_title,
      (
        SELECT event_date::text FROM dossier_timeline_events sub
        WHERE sub.entity_id = d.entity_id
        ORDER BY COALESCE(sub.event_date, sub.created_at::date) DESC, sub.importance_score DESC
        LIMIT 1
      ) AS latest_event_date
    FROM entity_dossiers d
    LEFT JOIN dossier_timeline_events e ON e.entity_id = d.entity_id
    GROUP BY d.entity_id, d.name, d.summary_zh, d.summary_en, d.logo_url, d.website_url, d.updated_at
    ORDER BY milestone_count DESC, d.updated_at DESC
  `;

  return rows.map((r) => ({
    entityId: r.entity_id,
    name: r.name,
    summaryZh: r.summary_zh,
    summaryEn: r.summary_en,
    logoUrl: r.logo_url,
    websiteUrl: r.website_url,
    milestoneCount: r.milestone_count,
    latestEventTitle: r.latest_event_title,
    latestEventDate: r.latest_event_date,
  }));
}

/**
 * Automatically inspects an article and creates an entity milestone event if it represents
 * an authoritative release or breakthrough from a key AI organization.
 */
export async function autoExtractEntityMilestoneFromArticle(
  articleId: string
): Promise<EntityTimelineEvent | null> {
  const [row] = await sql<Array<{
    id: string;
    title: string;
    summary: string | null;
    tags: string[];
    url: string;
    published_at: Date | null;
    created_at: Date;
    score: number | null;
  }>>`
    SELECT a.id, a.title, p.summary, p.tags, a.url, a.published_at, a.created_at, p.score
    FROM articles a
    JOIN publications p ON p.article_id = a.id
    WHERE a.id = ${articleId}
  `;

  if (!row) return null;

  // 1. Identify entity from tags: entity:<id>
  const entityTag = row.tags.find((t) => t.startsWith("entity:"));
  if (!entityTag) return null;
  const entityId = entityTag.slice(7).trim();
  if (!entityId || !ENTITIES[entityId]) return null;

  // 2. Check if a timeline event already exists for this article
  const [existing] = await sql<TimelineEventRow[]>`
    SELECT id, entity_id, library_article_id, article_id, event_type,
           title, title_en, summary_zh, summary_en, event_date::text,
           source_url, importance_score, metadata, created_at
    FROM dossier_timeline_events
    WHERE article_id = ${articleId} AND entity_id = ${entityId}
  `;
  if (existing) {
    const trace = await getPrimarySourceTrace(articleId);
    return mapTimelineEventRow(existing, trace);
  }

  // 3. Determine if article qualifies as high-signal milestone
  // Filter out low-signal clickbait, rumors, complaints, or sensational commentary
  if (/封号|天塌了|自曝|装乖|垃圾墙|瞒不住|人均月烧|拖累|暴跌|吓坏|抄袭|红线|黑料|避险/i.test(row.title)) {
    return null;
  }

  const isMilestoneKeyword = /发布|推出|开源|上线|重大更新|新架构|新范式|里程碑|战略合作|全量开放|正式商用|招股书|IPO|融资|估值|突破|登顶|首发/i.test(row.title);
  const isAuthoritative = (row.score !== null && row.score >= 85) || isMilestoneKeyword;

  if (!isAuthoritative) return null;

  let eventType: EntityEventType = "release";
  if (/融资|估值|收购|并购|IPO|招股书|上市|领投/i.test(row.title)) {
    eventType = "funding";
  } else if (/论文|预印本|提出|架构|机理|可解释性|对齐|基础理论/i.test(row.title)) {
    eventType = "research_breakthrough";
  } else if (/里程碑|突破|登顶|第一|基准刷新|新纪元/i.test(row.title)) {
    eventType = "milestone";
  } else if (/合作|战略|联盟|生态|接入|集成|Marketplace/i.test(row.title)) {
    eventType = "strategic_partnership";
  }

  const eventDate = (row.published_at || row.created_at).toISOString().slice(0, 10);
  const summaryZh = row.summary || row.title;
  const importanceScore = Math.max(70, Math.min(100, Math.round(Number(row.score ?? 80))));

  return upsertEntityTimelineEvent({
    entityId,
    eventType,
    title: row.title,
    summaryZh,
    eventDate,
    sourceUrl: row.url,
    articleId,
    importanceScore,
  });
}
