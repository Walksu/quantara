/**
 * 读者求证与倒置需求探针工单数据层 (Demand-Driven Reader Probes)
 */

import { sql } from "../db.ts";
import type {
  ArticleProbeEvidence,
  ArticleProbeTicket,
  ProbeStatus,
  ProbeVerdict,
  SubmitProbeInput,
} from "@aihot/contracts/library";

interface RawProbeRow {
  id: string;
  library_article_id: string;
  article_slug?: string;
  member_id: string | null;
  guest_email: string | null;
  highlighted_text: string;
  question: string;
  status: ProbeStatus;
  agent_verdict: ProbeVerdict | null;
  confidence_score: number | string | null;
  resolution_appendix_zh: string | null;
  evidence_sources: unknown;
  created_at: Date;
  updated_at: Date;
}

function toProbeTicket(row: RawProbeRow): ArticleProbeTicket {
  let evidences: ArticleProbeEvidence[] = [];
  if (Array.isArray(row.evidence_sources)) {
    evidences = row.evidence_sources as ArticleProbeEvidence[];
  } else if (typeof row.evidence_sources === "string") {
    try {
      evidences = JSON.parse(row.evidence_sources);
    } catch {
      evidences = [];
    }
  }

  return {
    id: row.id,
    articleId: row.library_article_id,
    articleSlug: row.article_slug,
    memberId: row.member_id,
    guestEmail: row.guest_email,
    highlightedText: row.highlighted_text,
    question: row.question,
    status: row.status,
    agentVerdict: row.agent_verdict,
    confidenceScore: row.confidence_score !== null ? Number(row.confidence_score) : null,
    resolutionAppendixZh: row.resolution_appendix_zh,
    evidenceSources: evidences,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/**
 * 读者提交技术质疑或延伸求证工单
 */
export async function submitProbeTicket(
  articleId: string,
  input: SubmitProbeInput,
  memberId?: string | null
): Promise<ArticleProbeTicket> {
  const id = `prb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const [row] = await sql<RawProbeRow[]>`
    INSERT INTO article_probe_tickets (
      id, library_article_id, member_id, guest_email,
      highlighted_text, question, status
    ) VALUES (
      ${id}, ${articleId}, ${memberId ?? null}, ${input.guestEmail ?? null},
      ${input.highlightedText}, ${input.question}, 'pending'
    ) RETURNING id, library_article_id, member_id, guest_email,
                highlighted_text, question, status, agent_verdict,
                confidence_score, resolution_appendix_zh, evidence_sources,
                created_at, updated_at
  `;

  return toProbeTicket(row);
}

/**
 * 列出某研报下的探针列表 (前台默认展示 status = 'answered')
 */
export async function listProbesByArticle(
  articleId: string,
  statusOnly?: ProbeStatus
): Promise<ArticleProbeTicket[]> {
  const rows = await sql<RawProbeRow[]>`
    SELECT p.id, p.library_article_id, a.slug AS article_slug, p.member_id, p.guest_email,
           p.highlighted_text, p.question, p.status, p.agent_verdict,
           p.confidence_score, p.resolution_appendix_zh, p.evidence_sources,
           p.created_at, p.updated_at
    FROM article_probe_tickets p
    JOIN library_articles a ON a.id = p.library_article_id
    WHERE p.library_article_id = ${articleId}
      ${statusOnly ? sql`AND p.status = ${statusOnly}` : sql``}
    ORDER BY p.created_at DESC
  `;
  return rows.map(toProbeTicket);
}

/**
 * 管理后台查询探针工单
 */
export async function listAdminProbes(status?: ProbeStatus): Promise<ArticleProbeTicket[]> {
  const rows = await sql<RawProbeRow[]>`
    SELECT p.id, p.library_article_id, a.slug AS article_slug, p.member_id, p.guest_email,
           p.highlighted_text, p.question, p.status, p.agent_verdict,
           p.confidence_score, p.resolution_appendix_zh, p.evidence_sources,
           p.created_at, p.updated_at
    FROM article_probe_tickets p
    JOIN library_articles a ON a.id = p.library_article_id
    ${status ? sql`WHERE p.status = ${status}` : sql``}
    ORDER BY p.created_at DESC
    LIMIT 100
  `;
  return rows.map(toProbeTicket);
}

/**
 * 按 ID 获取工单
 */
export async function getProbeById(id: string): Promise<ArticleProbeTicket | null> {
  const [row] = await sql<RawProbeRow[]>`
    SELECT p.id, p.library_article_id, a.slug AS article_slug, p.member_id, p.guest_email,
           p.highlighted_text, p.question, p.status, p.agent_verdict,
           p.confidence_score, p.resolution_appendix_zh, p.evidence_sources,
           p.created_at, p.updated_at
    FROM article_probe_tickets p
    JOIN library_articles a ON a.id = p.library_article_id
    WHERE p.id = ${id}
  `;
  return row ? toProbeTicket(row) : null;
}

/**
 * 回写特工复核结果与附录
 */
export async function resolveProbeTicket(
  id: string,
  update: {
    status?: ProbeStatus;
    verdict?: ProbeVerdict | null;
    confidenceScore?: number | null;
    resolutionAppendixZh?: string | null;
    evidenceSources?: ArticleProbeEvidence[];
    agentTraces?: unknown;
  }
): Promise<ArticleProbeTicket | null> {
  const evidenceJson = update.evidenceSources ? JSON.stringify(update.evidenceSources) : "[]";
  const tracesJson = update.agentTraces ? JSON.stringify(update.agentTraces) : null;

  const [row] = await sql<RawProbeRow[]>`
    UPDATE article_probe_tickets
    SET
      status = COALESCE(${update.status ?? null}, 'answered'),
      agent_verdict = COALESCE(${update.verdict ?? null}, agent_verdict),
      confidence_score = COALESCE(${update.confidenceScore ?? null}, confidence_score),
      resolution_appendix_zh = COALESCE(${update.resolutionAppendixZh ?? null}, resolution_appendix_zh),
      evidence_sources = ${evidenceJson}::jsonb,
      agent_traces = ${tracesJson ? sql`${tracesJson}::jsonb` : null},
      updated_at = now()
    WHERE id = ${id}
    RETURNING id, library_article_id, member_id, guest_email,
              highlighted_text, question, status, agent_verdict,
              confidence_score, resolution_appendix_zh, evidence_sources,
              created_at, updated_at
  `;

  return row ? toProbeTicket(row) : null;
}
