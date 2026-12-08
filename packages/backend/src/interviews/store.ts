import type {
  InterviewAdminDetail,
  InterviewAdminRow,
  InterviewCategory,
  InterviewDetail,
  InterviewListItem,
  InterviewListResponse,
  InterviewStatus,
  InterviewConfidence,
  GuestLineageProfile,
  InterviewAnnotation,
  RadarLead,
  AlgorithmSimulation,
  TranscriptSegment,
  TranscriptStatus,
  VideoTranscriptData,
} from "@aihot/contracts/interviews";
import { sql } from "../db.ts";

export const INTERVIEW_PAGE_SIZE = 20;

interface InterviewRow {
  id: string;
  source_id: string;
  video_id: string;
  title: string;
  title_zh?: string | null;
  title_en?: string | null;
  channel_name: string;
  category?: InterviewCategory | null;
  interviewee: string | null;
  interviewee_title: string | null;
  interviewee_title_zh?: string | null;
  interviewee_title_en?: string | null;
  topic: string | null;
  topic_zh?: string | null;
  topic_en?: string | null;
  description: string;
  description_zh?: string | null;
  description_en?: string | null;
  thumbnail_url: string;
  published_at: Date;
  status: InterviewStatus;
  model_confidence: InterviewConfidence | null;
  guest_lineage_json?: GuestLineageProfile | null;
  transcript_status?: TranscriptStatus;
  transcript_language?: string | null;
  transcript_is_asr?: boolean;
  transcript_text?: string | null;
  transcript_segments?: TranscriptSegment[] | string | null;
  transcript_fetched_at?: Date | null;
  transcript_error?: string | null;
  created_at: Date;
  updated_at: Date;
  source_name?: string;
}

interface RawAnnotationRow {
  id: string;
  interview_id: string;
  timestamp_seconds: number | null;
  timestamp_label: string | null;
  claim_text: string;
  claim_text_zh?: string | null;
  claim_text_en?: string | null;
  verification_status: "verified" | "disputed" | "unsupported" | "noted";
  curator_note: string;
  curator_note_zh?: string | null;
  curator_note_en?: string | null;
  reference_links: Array<{ title: string; url: string }>;
  status: "pending_review" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date;
}

interface RawRadarLeadRow {
  id: string;
  interview_id: string | null;
  annotation_id: string | null;
  clue_title: string;
  clue_summary: string;
  target_query_or_url: string;
  status: "pending" | "investigated" | "dismissed";
  investigation_id: string | null;
  created_at: Date;
}

interface RawSimulationRow {
  id: string;
  interview_id: string;
  annotation_id: string | null;
  title: string;
  intuition_zh: string;
  theory_breakdown_zh: string;
  language: "javascript" | "python";
  code_snippet: string;
  default_parameters: unknown;
  parameter_schema: unknown;
  benchmark_conclusion: string;
  executed_output: unknown;
  created_at: Date;
}

function toAnnotation(row: RawAnnotationRow): InterviewAnnotation {
  return {
    id: row.id,
    interviewId: row.interview_id,
    timestampSeconds: row.timestamp_seconds,
    timestampLabel: row.timestamp_label,
    claimText: row.claim_text,
    claimTextZh: row.claim_text_zh ?? null,
    claimTextEn: row.claim_text_en ?? null,
    verificationStatus: row.verification_status,
    curatorNote: row.curator_note,
    curatorNoteZh: row.curator_note_zh ?? null,
    curatorNoteEn: row.curator_note_en ?? null,
    referenceLinks: row.reference_links || [],
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toRadarLead(row: RawRadarLeadRow): RadarLead {
  return {
    id: row.id,
    interviewId: row.interview_id,
    annotationId: row.annotation_id,
    clueTitle: row.clue_title,
    clueSummary: row.clue_summary,
    targetQueryOrUrl: row.target_query_or_url,
    status: row.status,
    investigationId: row.investigation_id,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toSimulation(row: RawSimulationRow): AlgorithmSimulation {
  return {
    id: row.id,
    interviewId: row.interview_id,
    annotationId: row.annotation_id,
    title: row.title,
    intuitionZh: row.intuition_zh,
    theoryBreakdownZh: row.theory_breakdown_zh,
    language: row.language,
    codeSnippet: row.code_snippet,
    defaultParameters:
      typeof row.default_parameters === "string"
        ? JSON.parse(row.default_parameters)
        : ((row.default_parameters as Record<string, unknown>) || {}),
    parameterSchema:
      typeof row.parameter_schema === "string"
        ? JSON.parse(row.parameter_schema)
        : ((row.parameter_schema as any[]) || []),
    benchmarkConclusion: row.benchmark_conclusion,
    executedOutput:
      typeof row.executed_output === "string"
        ? JSON.parse(row.executed_output)
        : ((row.executed_output as Record<string, unknown>) || null),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function decodeHtmlEntities(str: string): string {
  if (!str) return "";
  return str
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function toListItem(row: InterviewRow, locale: "zh" | "en" = "zh"): InterviewListItem {
  const isEn = locale === "en";
  const channelName = decodeHtmlEntities(row.channel_name || "");
  const title = isEn
    ? (row.title_en?.trim() || row.title)
    : (row.title_zh?.trim() || row.title);
  const intervieweeTitle = isEn
    ? (row.interviewee_title_en?.trim() || row.interviewee_title)
    : (row.interviewee_title_zh?.trim() || row.interviewee_title);
  const topic = isEn
    ? (row.topic_en?.trim() || row.topic)
    : (row.topic_zh?.trim() || row.topic);

  return {
    id: row.id,
    videoId: row.video_id,
    title: decodeHtmlEntities(title),
    channelName,
    category: row.category ?? "tech",
    interviewee: row.interviewee ? decodeHtmlEntities(row.interviewee) : null,
    intervieweeTitle: intervieweeTitle ? decodeHtmlEntities(intervieweeTitle) : null,
    titleEn: row.title_en ?? null,
    titleZh: row.title_zh ?? null,
    intervieweeTitleEn: row.interviewee_title_en ?? null,
    intervieweeTitleZh: row.interviewee_title_zh ?? null,
    topic: topic ? decodeHtmlEntities(topic) : null,
    topicEn: row.topic_en ?? null,
    topicZh: row.topic_zh ?? null,
    thumbnailUrl: row.thumbnail_url,
    publishedAt: new Date(row.published_at).toISOString(),
  };
}

function parseSegments(raw: unknown): TranscriptSegment[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as TranscriptSegment[];
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }
  return [];
}

function toDetail(
  row: InterviewRow,
  annotations: InterviewAnnotation[] = [],
  simulations: AlgorithmSimulation[] = [],
  locale: "zh" | "en" = "zh"
): InterviewDetail {
  const isEn = locale === "en";
  const desc = isEn
    ? (row.description_en?.trim() || row.description)
    : (row.description_zh?.trim() || row.description);
  return {
    ...toListItem(row, locale),
    description: decodeHtmlEntities(desc),
    descriptionZh: row.description_zh || null,
    summaryZh: row.description_zh || null,
    guestLineage: row.guest_lineage_json || null,
    annotations,
    simulations,
    transcriptStatus: row.transcript_status || "none",
    transcriptLanguage: row.transcript_language || null,
    transcriptIsAsr: row.transcript_is_asr || false,
    transcriptText: row.transcript_text || null,
    transcriptSegments: parseSegments(row.transcript_segments),
  };
}

function toAdminRow(row: InterviewRow): InterviewAdminRow {
  return {
    id: row.id,
    videoId: row.video_id,
    title: row.title,
    channelName: row.channel_name,
    category: row.category ?? "tech",
    interviewee: row.interviewee,
    intervieweeTitle: row.interviewee_title,
    topic: row.topic,
    thumbnailUrl: row.thumbnail_url,
    publishedAt: new Date(row.published_at).toISOString(),
    status: row.status,
    modelConfidence: row.model_confidence,
    createdAt: new Date(row.created_at).toISOString(),
    sourceName: row.source_name || row.channel_name || "未知信源",
    transcriptStatus: row.transcript_status || "none",
  };
}

function toAdminDetail(
  row: InterviewRow,
  annotations: InterviewAnnotation[] = [],
  radarLeads: RadarLead[] = [],
  simulations: AlgorithmSimulation[] = []
): InterviewAdminDetail {
  return {
    ...toAdminRow(row),
    description: row.description,
    guestLineage: row.guest_lineage_json || null,
    annotations,
    radarLeads,
    simulations,
    transcriptLanguage: row.transcript_language || null,
    transcriptIsAsr: row.transcript_is_asr || false,
    transcriptText: row.transcript_text || null,
    transcriptSegments: parseSegments(row.transcript_segments),
    transcriptError: row.transcript_error || null,
    transcriptFetchedAt: row.transcript_fetched_at ? new Date(row.transcript_fetched_at).toISOString() : null,
  };
}

export async function listApproved(
  page = 1,
  pageSize = INTERVIEW_PAGE_SIZE,
  locale: "zh" | "en" = "zh",
  category?: string | null
): Promise<InterviewListResponse> {
  const p = Math.max(1, page);
  const offset = (p - 1) * pageSize;
  const cat = (category && category !== "all") ? category.trim() : null;

  const [{ count }] = cat
    ? await sql<[{ count: string }]>`
        SELECT count(*)::text AS count FROM interviews WHERE status = 'approved' AND category = ${cat}`
    : await sql<[{ count: string }]>`
        SELECT count(*)::text AS count FROM interviews WHERE status = 'approved'`;
  const total = Number.parseInt(count, 10) || 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const rows = cat
    ? await sql<InterviewRow[]>`
        SELECT id, source_id, video_id, title, title_zh, title_en, channel_name, category, interviewee,
               interviewee_title, interviewee_title_zh, interviewee_title_en, topic, topic_zh, topic_en,
               description, description_zh, description_en, thumbnail_url, published_at, status, model_confidence, created_at, updated_at
        FROM interviews
        WHERE status = 'approved' AND category = ${cat}
        ORDER BY published_at DESC, id
        LIMIT ${pageSize} OFFSET ${offset}`
    : await sql<InterviewRow[]>`
        SELECT id, source_id, video_id, title, title_zh, title_en, channel_name, category, interviewee,
               interviewee_title, interviewee_title_zh, interviewee_title_en, topic, topic_zh, topic_en,
               description, description_zh, description_en, thumbnail_url, published_at, status, model_confidence, created_at, updated_at
        FROM interviews
        WHERE status = 'approved'
        ORDER BY published_at DESC, id
        LIMIT ${pageSize} OFFSET ${offset}`;

  return {
    page: p,
    pageCount,
    total,
    items: rows.map((r) => toListItem(r, locale)),
  };
}

export async function getApprovedById(id: string, locale: "zh" | "en" = "zh"): Promise<InterviewDetail | null> {
  const [row] = await sql<InterviewRow[]>`
    SELECT id, source_id, video_id, title, title_zh, title_en, channel_name, category, interviewee,
           interviewee_title, interviewee_title_zh, interviewee_title_en, topic, topic_zh, topic_en,
           description, description_zh, description_en, thumbnail_url, published_at, status, model_confidence, guest_lineage_json,
           transcript_status, transcript_language, transcript_is_asr, transcript_text, transcript_segments, created_at, updated_at
    FROM interviews
    WHERE id = ${id} AND status = 'approved'`;
  if (!row) return null;

  const [annotations, simulations] = await Promise.all([
    sql<RawAnnotationRow[]>`
      SELECT id, interview_id, timestamp_seconds, timestamp_label, claim_text,
             claim_text_zh, claim_text_en,
             verification_status, curator_note, curator_note_zh, curator_note_en,
             reference_links, status,
             reviewed_by, reviewed_at, created_at
      FROM interview_annotations
      WHERE interview_id = ${id} AND status != 'rejected'
      ORDER BY coalesce(timestamp_seconds, 999999) ASC, created_at ASC`,
    sql<RawSimulationRow[]>`
      SELECT id, interview_id, annotation_id, title, intuition_zh,
             theory_breakdown_zh, language, code_snippet, default_parameters,
             parameter_schema, benchmark_conclusion, executed_output, created_at
      FROM interview_simulations
      WHERE interview_id = ${id}
      ORDER BY created_at ASC`,
  ]);

  return toDetail(row, annotations.map(toAnnotation), simulations.map(toSimulation), locale);
}

export async function listAdmin(status?: InterviewStatus | null): Promise<InterviewAdminRow[]> {
  const rows = await sql<InterviewRow[]>`
    SELECT i.id, i.source_id, i.video_id, i.title, i.channel_name, i.category, i.interviewee, i.interviewee_title, i.topic,
           i.description, i.thumbnail_url, i.published_at, i.status, i.model_confidence,
           i.transcript_status, i.created_at, i.updated_at,
           s.name AS source_name
    FROM interviews i
    LEFT JOIN sources s ON s.id = i.source_id
    ${status ? sql`WHERE i.status = ${status}` : sql``}
    ORDER BY i.created_at DESC`;
  return rows.map(toAdminRow);
}

export async function getAdminById(id: string): Promise<InterviewAdminDetail | null> {
  const [row] = await sql<InterviewRow[]>`
    SELECT i.id, i.source_id, i.video_id, i.title, i.channel_name, i.category, i.interviewee, i.interviewee_title, i.topic,
           i.description, i.thumbnail_url, i.published_at, i.status, i.model_confidence, i.guest_lineage_json,
           i.transcript_status, i.transcript_language, i.transcript_is_asr, i.transcript_text, i.transcript_segments,
           i.transcript_error, i.transcript_fetched_at, i.created_at, i.updated_at,
           s.name AS source_name
    FROM interviews i
    LEFT JOIN sources s ON s.id = i.source_id
    WHERE i.id = ${id}`;
  if (!row) return null;

  const [annotations, radarLeads, simulations] = await Promise.all([
    sql<RawAnnotationRow[]>`
      SELECT id, interview_id, timestamp_seconds, timestamp_label, claim_text,
             claim_text_zh, claim_text_en,
             verification_status, curator_note, curator_note_zh, curator_note_en,
             reference_links, status,
             reviewed_by, reviewed_at, created_at
      FROM interview_annotations
      WHERE interview_id = ${id}
      ORDER BY coalesce(timestamp_seconds, 999999) ASC, created_at ASC`,
    sql<RawRadarLeadRow[]>`
      SELECT id, interview_id, annotation_id, clue_title, clue_summary, target_query_or_url,
             status, investigation_id, created_at
      FROM radar_leads
      WHERE interview_id = ${id}
      ORDER BY created_at DESC`,
    sql<RawSimulationRow[]>`
      SELECT id, interview_id, annotation_id, title, intuition_zh,
             theory_breakdown_zh, language, code_snippet, default_parameters,
             parameter_schema, benchmark_conclusion, executed_output, created_at
      FROM interview_simulations
      WHERE interview_id = ${id}
      ORDER BY created_at ASC`,
  ]);

  return toAdminDetail(
    row,
    annotations.map(toAnnotation),
    radarLeads.map(toRadarLead),
    simulations.map(toSimulation)
  );
}

export async function updateStatus(id: string, status: InterviewStatus): Promise<boolean> {
  const res = await sql`
    UPDATE interviews
    SET status = ${status}, updated_at = now()
    WHERE id = ${id}`;
  return res.count > 0;
}

export async function updateMeta(
  id: string,
  fields: {
    interviewee?: string | null;
    intervieweeTitle?: string | null;
    topic?: string | null;
    status?: InterviewStatus;
    category?: InterviewCategory;
  },
): Promise<boolean> {
  const updates: Record<string, unknown> = { updated_at: sql`now()` };
  if (fields.interviewee !== undefined) updates.interviewee = fields.interviewee;
  if (fields.intervieweeTitle !== undefined) updates.interviewee_title = fields.intervieweeTitle;
  if (fields.topic !== undefined) updates.topic = fields.topic;
  if (fields.status !== undefined) updates.status = fields.status;
  if (fields.category !== undefined) updates.category = fields.category;

  const res = await sql`
    UPDATE interviews
    SET ${sql(updates)}
    WHERE id = ${id}`;
  return res.count > 0;
}

export async function deleteInterview(id: string): Promise<boolean> {
  const res = await sql`DELETE FROM interviews WHERE id = ${id}`;
  return res.count > 0;
}

export async function getExistingVideoIds(sourceId: string, videoIds: string[]): Promise<Set<string>> {
  if (videoIds.length === 0) return new Set();
  const rows = await sql<{ video_id: string }[]>`
    SELECT video_id FROM interviews
    WHERE source_id = ${sourceId} AND video_id IN ${sql(videoIds)}`;
  return new Set(rows.map((r) => r.video_id));
}

export interface InsertInterviewParams {
  id: string;
  sourceId: string;
  videoId: string;
  title: string;
  titleZh?: string | null;
  titleEn?: string | null;
  channelName: string;
  category?: InterviewCategory;
  interviewee: string | null;
  intervieweeTitle: string | null;
  intervieweeTitleZh?: string | null;
  intervieweeTitleEn?: string | null;
  topic: string | null;
  topicZh?: string | null;
  topicEn?: string | null;
  description: string;
  descriptionZh?: string | null;
  descriptionEn?: string | null;
  thumbnailUrl: string;
  publishedAt: Date;
  status: InterviewStatus;
  modelConfidence: InterviewConfidence | null;
}

export async function insertInterview(data: InsertInterviewParams): Promise<boolean> {
  const res = await sql`
    INSERT INTO interviews (
      id, source_id, video_id, title, title_zh, title_en, channel_name, category, interviewee,
      interviewee_title, interviewee_title_zh, interviewee_title_en,
      topic, topic_zh, topic_en, description, description_zh, description_en,
      thumbnail_url, published_at, status, model_confidence
    ) VALUES (
      ${data.id}, ${data.sourceId}, ${data.videoId}, ${data.title},
      ${data.titleZh ?? null}, ${data.titleEn ?? null}, ${data.channelName},
      ${data.category ?? "tech"},
      ${data.interviewee}, ${data.intervieweeTitle},
      ${data.intervieweeTitleZh ?? null}, ${data.intervieweeTitleEn ?? null},
      ${data.topic}, ${data.topicZh ?? null}, ${data.topicEn ?? null},
      ${data.description}, ${data.descriptionZh ?? null}, ${data.descriptionEn ?? null},
      ${data.thumbnailUrl}, ${data.publishedAt}, ${data.status}, ${data.modelConfidence}
    )
    ON CONFLICT (source_id, video_id) DO NOTHING`;
  return res.count > 0;
}

export async function listSimulationsByInterview(interviewId: string): Promise<AlgorithmSimulation[]> {
  const rows = await sql<RawSimulationRow[]>`
    SELECT id, interview_id, annotation_id, title, intuition_zh,
           theory_breakdown_zh, language, code_snippet, default_parameters,
           parameter_schema, benchmark_conclusion, executed_output, created_at
    FROM interview_simulations
    WHERE interview_id = ${interviewId}
    ORDER BY created_at ASC
  `;
  return rows.map(toSimulation);
}

export async function getSimulationById(id: string): Promise<AlgorithmSimulation | null> {
  const [row] = await sql<RawSimulationRow[]>`
    SELECT id, interview_id, annotation_id, title, intuition_zh,
           theory_breakdown_zh, language, code_snippet, default_parameters,
           parameter_schema, benchmark_conclusion, executed_output, created_at
    FROM interview_simulations
    WHERE id = ${id}
  `;
  return row ? toSimulation(row) : null;
}

export async function recordInterviewSimulation(input: {
  interviewId: string;
  annotationId?: string | null;
  title: string;
  intuitionZh: string;
  theoryBreakdownZh: string;
  language?: "javascript" | "python";
  codeSnippet: string;
  defaultParameters?: Record<string, unknown>;
  parameterSchema?: unknown[];
  benchmarkConclusion: string;
  executedOutput?: Record<string, unknown> | null;
}): Promise<AlgorithmSimulation> {
  const id = `sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const defaultParamsJson = JSON.stringify(input.defaultParameters || {});
  const schemaJson = JSON.stringify(input.parameterSchema || []);
  const executedOutputJson = input.executedOutput ? JSON.stringify(input.executedOutput) : null;

  const [row] = await sql<RawSimulationRow[]>`
    INSERT INTO interview_simulations (
      id, interview_id, annotation_id, title, intuition_zh,
      theory_breakdown_zh, language, code_snippet, default_parameters,
      parameter_schema, benchmark_conclusion, executed_output
    ) VALUES (
      ${id}, ${input.interviewId}, ${input.annotationId ?? null}, ${input.title}, ${input.intuitionZh},
      ${input.theoryBreakdownZh}, ${input.language ?? "javascript"}, ${input.codeSnippet}, ${defaultParamsJson}::jsonb,
      ${schemaJson}::jsonb, ${input.benchmarkConclusion}, ${executedOutputJson ? sql`${executedOutputJson}::jsonb` : null}
    ) RETURNING id, interview_id, annotation_id, title, intuition_zh,
                theory_breakdown_zh, language, code_snippet, default_parameters,
                parameter_schema, benchmark_conclusion, executed_output, created_at
  `;
  return toSimulation(row);
}

export async function updateSimulationOutput(
  id: string,
  output: Record<string, unknown>
): Promise<void> {
  const outputJson = JSON.stringify(output);
  await sql`
    UPDATE interview_simulations
    SET executed_output = ${outputJson}::jsonb, updated_at = now()
    WHERE id = ${id}
  `;
}

export async function updateInterviewTranscriptStatus(
  id: string,
  status: TranscriptStatus,
  error?: string | null
): Promise<boolean> {
  const res = await sql`
    UPDATE interviews
    SET transcript_status = ${status},
        transcript_error = ${error ?? null},
        updated_at = now()
    WHERE id = ${id}
  `;
  return res.count > 0;
}

export async function saveInterviewTranscript(
  id: string,
  data: VideoTranscriptData
): Promise<boolean> {
  const segmentsJson = JSON.stringify(data.segments);
  const res = await sql`
    UPDATE interviews
    SET transcript_status = 'ready',
        transcript_language = ${data.language},
        transcript_is_asr = ${data.isAutoGenerated},
        transcript_text = ${data.fullText},
        transcript_segments = ${segmentsJson}::jsonb,
        transcript_fetched_at = ${data.fetchedAt},
        transcript_error = NULL,
        updated_at = now()
    WHERE id = ${id}
  `;
  return res.count > 0;
}

export async function getInterviewTranscript(id: string): Promise<{
  fullText: string | null;
  segments: TranscriptSegment[];
  status: TranscriptStatus;
  language: string | null;
  isAsr: boolean;
} | null> {
  const [row] = await sql<Array<{
    transcript_text: string | null;
    transcript_segments: unknown;
    transcript_status: TranscriptStatus;
    transcript_language: string | null;
    transcript_is_asr: boolean;
  }>>`
    SELECT transcript_text, transcript_segments, transcript_status, transcript_language, transcript_is_asr
    FROM interviews
    WHERE id = ${id}
  `;
  if (!row) return null;
  return {
    fullText: row.transcript_text,
    segments: parseSegments(row.transcript_segments),
    status: row.transcript_status || "none",
    language: row.transcript_language,
    isAsr: !!row.transcript_is_asr,
  };
}
