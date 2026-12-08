import { sql } from "../../db.ts";
import {
  runInterviewDeconstructorAgent,
  type InterviewDeconstructionPayload,
} from "../personas/interview-deconstructor.ts";
import { executeRadarScoutRun } from "../radar/runner.ts";
import type {
  AnnotationStatus,
  InterviewAnnotation,
  RadarLead,
} from "@aihot/contracts/interviews";

interface InterviewRecord {
  id: string;
  title: string;
  channel_name: string;
  interviewee: string | null;
  interviewee_title: string | null;
  topic: string | null;
  description: string;
}

interface AnnotationRow {
  id: string;
  interview_id: string;
  timestamp_seconds: number | null;
  timestamp_label: string | null;
  claim_text: string;
  verification_status: "verified" | "disputed" | "unsupported" | "noted";
  curator_note: string;
  reference_links: Array<{ title: string; url: string }>;
  status: AnnotationStatus;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date;
}

interface RadarLeadRow {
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

function toAnnotation(row: AnnotationRow): InterviewAnnotation {
  return {
    id: row.id,
    interviewId: row.interview_id,
    timestampSeconds: row.timestamp_seconds,
    timestampLabel: row.timestamp_label,
    claimText: row.claim_text,
    verificationStatus: row.verification_status,
    curatorNote: row.curator_note,
    referenceLinks: row.reference_links || [],
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toRadarLead(row: RadarLeadRow): RadarLead {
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

/**
 * 启动特工对指定访谈进行三层深度穿透解构：
 * 1. 挖掘受访专家学术/技术谱系 (Lineage Grounding) ➔ 写入 interviews.guest_lineage_json
 * 2. 提取争议论点并进行事实交叉核验 (Fact-Check) ➔ 写入 interview_annotations (待审)
 * 3. 捕捉前沿暗线并生成雷达派单工单 (Radar Leads) ➔ 写入 radar_leads
 */
export async function deconstructInterview(
  interviewId: string,
  opts?: { transcriptText?: string }
): Promise<{
  interviewId: string;
  payload: InterviewDeconstructionPayload;
  savedAnnotationIds: string[];
  savedLeadIds: string[];
} | null> {
  const [record] = await sql<Array<InterviewRecord & { transcript_text: string | null }>>`
    SELECT id, title, channel_name, interviewee, interviewee_title, topic, description, transcript_text
    FROM interviews
    WHERE id = ${interviewId}
  `;

  if (!record) {
    console.warn(`[interview-deconstruct] Interview ${interviewId} not found.`);
    return null;
  }

  const effectiveTranscript = opts?.transcriptText || record.transcript_text || undefined;

  // 1. 运行穿透特工 Persona
  const result = await runInterviewDeconstructorAgent({
    interviewId: record.id,
    title: record.title,
    channelName: record.channel_name,
    interviewee: record.interviewee,
    intervieweeTitle: record.interviewee_title,
    topic: record.topic,
    description: record.description,
    transcriptText: effectiveTranscript,
  });

  const { payload } = result;

  // 2. 将受访专家技术谱系画像写入 interviews 表
  await sql`
    UPDATE interviews
    SET guest_lineage_json = ${sql.json(payload.guestLineage as never)}, updated_at = now()
    WHERE id = ${interviewId}
  `;

  // 3. 将核验批注写入 interview_annotations (无需人工审核，直接自动通过 approved)
  const savedAnnotationIds: string[] = [];
  for (const item of payload.annotations) {
    const annId = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await sql`
      INSERT INTO interview_annotations (
        id, interview_id, timestamp_seconds, timestamp_label, claim_text,
        claim_text_zh, verification_status, curator_note, curator_note_zh, curator_note_en,
        reference_links, status
      ) VALUES (
        ${annId}, ${interviewId}, ${item.timestampSeconds}, ${item.timestampLabel}, ${item.claimText},
        ${item.claimTextZh ?? item.claimText}, ${item.verificationStatus}, ${item.curatorNote},
        ${item.curatorNoteZh ?? item.curatorNote}, ${item.curatorNoteEn ?? item.curatorNote},
        ${sql.json(item.referenceLinks as never)}, 'approved'
      )
    `;
    savedAnnotationIds.push(annId);
  }

  // 4. 将雷达暗线线索写入 radar_leads 表
  const savedLeadIds: string[] = [];
  for (const lead of payload.radarLeads) {
    const leadId = `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await sql`
      INSERT INTO radar_leads (
        id, interview_id, clue_title, clue_summary, target_query_or_url, status
      ) VALUES (
        ${leadId}, ${interviewId}, ${lead.clueTitle}, ${lead.clueSummary}, ${lead.targetQueryOrUrl}, 'pending'
      )
    `;
    savedLeadIds.push(leadId);
  }

  return {
    interviewId,
    payload,
    savedAnnotationIds,
    savedLeadIds,
  };
}

/**
 * 获取某访谈的穿透核验批注
 */
export async function listInterviewAnnotations(
  interviewId: string,
  status?: AnnotationStatus | null
): Promise<InterviewAnnotation[]> {
  const rows = await sql<AnnotationRow[]>`
    SELECT id, interview_id, timestamp_seconds, timestamp_label, claim_text,
           verification_status, curator_note, reference_links, status,
           reviewed_by, reviewed_at, created_at
    FROM interview_annotations
    WHERE interview_id = ${interviewId}
      ${status ? sql`AND status = ${status}` : sql``}
    ORDER BY coalesce(timestamp_seconds, 999999) ASC, created_at ASC
  `;
  return rows.map(toAnnotation);
}

/**
 * 主理人审核通过某条访谈穿透批注
 */
export async function approveAnnotation(
  annotationId: string,
  reviewer = "admin"
): Promise<boolean> {
  const res = await sql`
    UPDATE interview_annotations
    SET status = 'approved', reviewed_by = ${reviewer}, reviewed_at = now(), updated_at = now()
    WHERE id = ${annotationId}
  `;
  return res.count > 0;
}

/**
 * 主理人驳回/隐藏某条访谈穿透批注
 */
export async function rejectAnnotation(
  annotationId: string,
  reviewer = "admin"
): Promise<boolean> {
  const res = await sql`
    UPDATE interview_annotations
    SET status = 'rejected', reviewed_by = ${reviewer}, reviewed_at = now(), updated_at = now()
    WHERE id = ${annotationId}
  `;
  return res.count > 0;
}

/**
 * 获取待处理的雷达暗线工单列表
 */
export async function listRadarLeads(opts?: {
  status?: "pending" | "investigated" | "dismissed";
  interviewId?: string;
}): Promise<RadarLead[]> {
  const rows = await sql<RadarLeadRow[]>`
    SELECT id, interview_id, annotation_id, clue_title, clue_summary, target_query_or_url,
           status, investigation_id, created_at
    FROM radar_leads
    WHERE 1=1
      ${opts?.status ? sql`AND status = ${opts.status}` : sql``}
      ${opts?.interviewId ? sql`AND interview_id = ${opts.interviewId}` : sql``}
    ORDER BY created_at DESC
  `;
  return rows.map(toRadarLead);
}

/**
 * 双核联动核心：将访谈中发现的暗线工单派发至雷达猎手特工立项深挖
 */
export async function scoutRadarLead(
  leadId: string,
  reviewer = "admin"
): Promise<{
  leadId: string;
  investigationId: string;
  articleId: string;
} | null> {
  const [lead] = await sql<RadarLeadRow[]>`
    SELECT id, interview_id, clue_title, clue_summary, target_query_or_url, status
    FROM radar_leads
    WHERE id = ${leadId}
  `;

  if (!lead) return null;

  // 1. 将 lead 包装为 CandidateSignal 派发给雷达特工
  const signalUrl = lead.target_query_or_url.startsWith("http")
    ? lead.target_query_or_url
    : `https://github.com/search?q=${encodeURIComponent(lead.target_query_or_url)}`;

  const scoutResult = await executeRadarScoutRun({
    signal: {
      type: "interview_lead",
      title: lead.clue_title,
      url: signalUrl,
      metrics: "顶会/播客长访谈深度穿透线索",
      description: lead.clue_summary,
    },
  });

  if (!scoutResult) return null;

  // 2. 更新 radar_leads 状态为已完成深挖，并关联调查研报 ID
  await sql`
    UPDATE radar_leads
    SET status = 'investigated', investigation_id = ${scoutResult.investigationId}, updated_at = now()
    WHERE id = ${leadId}
  `;

  return {
    leadId,
    investigationId: scoutResult.investigationId,
    articleId: scoutResult.articleId,
  };
}
