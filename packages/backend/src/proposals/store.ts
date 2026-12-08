// Proposal and voting store for community curated sources
import { sql } from "../db.ts";
import { sha256, newShortId } from "../lib/ids.ts";
import { runProbeScout } from "./probe.ts";
import { createSource, fetchNow } from "../admin/sources.ts";
import type {
  CreateProposalRequest,
  CreateProposalResponse,
  ProposalsListResponse,
  SourceProposalItem,
  SourceProposalOrigin,
  SourceProposalStatus,
  VoteProposalResponse,
} from "@aihot/contracts/proposals";
import type { ProbeScoutResult } from "./probe.ts";

export function ipToHash(ip: string): string {
  return sha256(ip + "_quantara_salt").slice(0, 32);
}

function mapProposalRow(row: any, hasVoted = false): SourceProposalItem {
  return {
    id: row.id,
    url: row.url,
    name: row.name,
    kind: row.kind,
    feedUrl: row.feed_url,
    category: row.category,
    reason: row.reason,
    submitterName: row.submitter_name,
    submitterId: row.submitter_id,
    status: row.status as SourceProposalStatus,
    origin: (row.origin as SourceProposalOrigin) || "community",
    referringArticleIds: Array.isArray(row.referring_article_ids) ? row.referring_article_ids : [],
    probeScore: row.probe_score !== null ? Number(row.probe_score) : null,
    probeSummary: row.probe_summary,
    probeDetails: row.probe_details || null,
    voteCount: Number(row.vote_count) || 0,
    hasVoted,
    targetSourceId: row.target_source_id,
    adminNotes: row.admin_notes,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export async function submitSourceProposal(
  req: CreateProposalRequest,
  clientIp: string,
  member?: { id: string; name?: string } | null
): Promise<CreateProposalResponse> {
  const url = req.url.trim();
  const ipHash = ipToHash(clientIp);

  // 1. Check if URL is already in active sources table
  const [existingSource] = await sql<Array<{ id: string; name: string }>>`
    SELECT id, name FROM sources
    WHERE config::text ILIKE ${`%${url}%`} OR id = ${url}
    LIMIT 1
  `;
  if (existingSource) {
    return {
      success: false,
      isExistingSource: true,
      message: `该信源已被收录在官方监测库中（ID: ${existingSource.id}，名称: ${existingSource.name}）`,
      proposal: {
        id: existingSource.id,
        url,
        name: existingSource.name,
        kind: "rss",
        category: "research",
        reason: "已收录",
        submitterName: "官方智库",
        status: "approved",
        probeScore: 100,
        probeSummary: "官方已在监测运行中",
        probeDetails: null,
        voteCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  }

  // 2. Check if identical active proposal already exists
  const [existingProposal] = await sql`
    SELECT * FROM source_proposals
    WHERE url = ${url} AND status IN ('pending_review', 'approved')
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (existingProposal) {
    const [vote] = await sql`
      SELECT 1 FROM source_proposal_votes
      WHERE proposal_id = ${existingProposal.id}
        AND (ip_hash = ${ipHash} OR (${member?.id ?? null}::text IS NOT NULL AND member_id = ${member?.id ?? null}))
      LIMIT 1
    `;
    return {
      success: true,
      message: "该信源已由其他读者发起共建提案，已为您导向投票池！",
      proposal: mapProposalRow(existingProposal, !!vote),
    };
  }

  // 3. Trigger AI Probe Scout
  const scout = await runProbeScout(url, req.reason, req.name);

  const proposalId = `prop_${newShortId(8).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
  // 探针分数只作参考。打不开或低于 30 分也不自动驳回，是否入库由管理员决定。
  const initialStatus: SourceProposalStatus = "pending_review";
  const submitterName = member?.name || req.submitterName?.trim() || "社区极客";

  const probeDetailsJson = {
    isAccessible: scout.isAccessible,
    httpStatus: scout.httpStatus,
    latestPostAt: scout.latestPostAt,
    detectedKind: scout.detectedKind,
    sampleTitles: scout.sampleTitles,
    suggestedTier: scout.suggestedTier,
    feedUrl: scout.feedUrl,
  };

  const [inserted] = await sql`
    INSERT INTO source_proposals (
      id, url, name, kind, feed_url, category, reason, submitter_id, submitter_name,
      status, probe_score, probe_summary, probe_details, vote_count, created_at, updated_at
    ) VALUES (
      ${proposalId},
      ${url},
      ${scout.canonicalName},
      ${scout.detectedKind === "youtube" ? "rss" : scout.detectedKind},
      ${scout.feedUrl ?? null},
      ${scout.suggestedCategory || req.category || "research"},
      ${req.reason.trim()},
      ${member?.id ?? null},
      ${submitterName},
      ${initialStatus},
      ${scout.probeScore},
      ${scout.probeSummary},
      ${sql.json(probeDetailsJson as never)},
      1,
      now(),
      now()
    ) RETURNING *
  `;

  // 4. Initial vote by submitter
  const voteId = `vote_${newShortId(8)}`;
  await sql`
    INSERT INTO source_proposal_votes (id, proposal_id, member_id, ip_hash, created_at)
    VALUES (${voteId}, ${proposalId}, ${member?.id ?? null}, ${ipHash}, now())
    ON CONFLICT DO NOTHING
  `;

  return {
    success: true,
    message: "提案已提交。探针评分已记录，是否加入全站信源由管理员审核决定。",
    proposal: mapProposalRow(inserted, true),
  };
}

export async function listSourceProposals(
  options: {
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  },
  clientIp: string,
  memberId?: string | null
): Promise<ProposalsListResponse> {
  const page = Math.max(1, options.page || 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize || 20));
  const offset = (page - 1) * pageSize;
  const ipHash = ipToHash(clientIp);

  const statusFilter = options.status && options.status !== "all" ? options.status : null;
  const searchFilter = options.search?.trim() ? `%${options.search.trim()}%` : null;

  const rows = await sql`
    SELECT 
      p.*,
      EXISTS(
        SELECT 1 FROM source_proposal_votes v
        WHERE v.proposal_id = p.id
          AND (v.ip_hash = ${ipHash} OR (${memberId ?? null}::text IS NOT NULL AND v.member_id = ${memberId ?? null}))
      ) as has_voted
    FROM source_proposals p
    WHERE (${statusFilter}::text IS NULL OR p.status = ${statusFilter})
      AND (${searchFilter}::text IS NULL OR p.name ILIKE ${searchFilter} OR p.url ILIKE ${searchFilter} OR p.reason ILIKE ${searchFilter})
    ORDER BY 
      CASE WHEN p.status = 'pending_review' THEN 0 WHEN p.status = 'approved' THEN 1 ELSE 2 END,
      p.vote_count DESC,
      p.created_at DESC
    LIMIT ${pageSize} OFFSET ${offset}
  `;

  const [counts] = await sql<Array<{
    pending: string;
    approved: string;
    rejected: string;
    total: string;
  }>>`
    SELECT
      count(*) FILTER (WHERE status = 'pending_review') as pending,
      count(*) FILTER (WHERE status = 'approved') as approved,
      count(*) FILTER (WHERE status = 'rejected') as rejected,
      count(*) as total
    FROM source_proposals
  `;

  const total = Number(counts?.total) || 0;
  const items = rows.map((r) => mapProposalRow(r, !!r.has_voted));

  return {
    items,
    total,
    page,
    pageSize,
    counts: {
      pending: Number(counts?.pending) || 0,
      approved: Number(counts?.approved) || 0,
      rejected: Number(counts?.rejected) || 0,
      total,
    },
  };
}

export async function voteSourceProposal(
  proposalId: string,
  clientIp: string,
  memberId?: string | null
): Promise<VoteProposalResponse> {
  const ipHash = ipToHash(clientIp);

  const [proposal] = await sql`
    SELECT id, status, vote_count FROM source_proposals WHERE id = ${proposalId}
  `;
  if (!proposal) {
    throw new Error(`提案 ${proposalId} 不存在`);
  }

  // Check if already voted
  const [existingVote] = await sql`
    SELECT id FROM source_proposal_votes
    WHERE proposal_id = ${proposalId}
      AND (ip_hash = ${ipHash} OR (${memberId ?? null}::text IS NOT NULL AND member_id = ${memberId ?? null}))
    LIMIT 1
  `;

  if (existingVote) {
    // If already voted, toggle remove vote (or keep voted)
    await sql`
      DELETE FROM source_proposal_votes WHERE id = ${existingVote.id}
    `;
    const [updated] = await sql`
      UPDATE source_proposals
      SET vote_count = (SELECT count(*) FROM source_proposal_votes WHERE proposal_id = ${proposalId}),
          updated_at = now()
      WHERE id = ${proposalId}
      RETURNING vote_count
    `;
    return {
      success: true,
      proposalId,
      voteCount: Number(updated?.vote_count) || 0,
      hasVoted: false,
    };
  }

  const voteId = `vote_${newShortId(8)}`;
  await sql`
    INSERT INTO source_proposal_votes (id, proposal_id, member_id, ip_hash, created_at)
    VALUES (${voteId}, ${proposalId}, ${memberId ?? null}, ${ipHash}, now())
  `;

  const [updated] = await sql`
    UPDATE source_proposals
    SET vote_count = (SELECT count(*) FROM source_proposal_votes WHERE proposal_id = ${proposalId}),
        updated_at = now()
    WHERE id = ${proposalId}
    RETURNING vote_count
  `;

  return {
    success: true,
    proposalId,
    voteCount: Number(updated?.vote_count) || 1,
    hasVoted: true,
  };
}

export async function adminApproveProposal(
  proposalId: string,
  actor: string,
  options?: { tier?: "T1" | "T1_5" | "T2"; notes?: string }
): Promise<{ success: boolean; sourceId: string; proposal: SourceProposalItem }> {
  const [proposal] = await sql`
    SELECT * FROM source_proposals WHERE id = ${proposalId}
  `;
  if (!proposal) {
    throw new Error(`提案 ${proposalId} 不存在`);
  }

  // 1. Generate safe lowercase source id that strictly matches /^[a-z0-9][a-z0-9-]{2,79}$/
  const isWebList = proposal.kind === "web_list" && !proposal.feed_url;
  const kind = isWebList ? "web_list" : "rss";
  const cleanName = (proposal.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 25) || "source";
  const cleanSuffix = proposal.id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-6) || Math.random().toString(36).slice(2, 6);
  const prefix = isWebList ? "web" : "rss";
  let sourceId = `${prefix}-${cleanName}-${cleanSuffix}`.replace(/--+/g, "-");
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(sourceId)) {
    sourceId = `src-${cleanSuffix}-${Date.now().toString(36)}`;
  }

  const config = isWebList
    ? { url: proposal.url.trim() }
    : { feedUrl: (proposal.feed_url || proposal.url).trim() };

  const tier = options?.tier || proposal.probe_details?.suggestedTier || "T2";

  // 2. Insert or reuse source in sources table
  const [existingSource] = await sql<Array<{ id: string }>>`
    SELECT id FROM sources WHERE id = ${sourceId} LIMIT 1
  `;

  if (!existingSource) {
    await createSource(
      {
        id: sourceId,
        name: proposal.name,
        kind,
        config,
        tier,
        participation_mode: "editorial",
        interval_minutes: 60,
        first_party: false,
        tags: [proposal.category || "research"],
        site_fulltext: false,
        syndicate_fulltext: false,
      },
      actor
    );
  }

  // 3. Trigger immediate fetch run in the background
  try {
    await fetchNow(sourceId, actor);
  } catch (fetchErr: any) {
    console.warn(`[adminApproveProposal] fetchNow initial run note: ${fetchErr.message}`);
  }

  // 4. Update proposal status and link target source
  const [updated] = await sql`
    UPDATE source_proposals
    SET status = 'approved',
        target_source_id = ${sourceId},
        admin_notes = ${options?.notes || "通过审核并已入库上线"},
        updated_at = now()
    WHERE id = ${proposalId}
    RETURNING *
  `;

  return {
    success: true,
    sourceId,
    proposal: mapProposalRow(updated, false),
  };
}

export async function adminRejectProposal(
  proposalId: string,
  actor: string,
  notes?: string
): Promise<{ success: boolean; proposal: SourceProposalItem }> {
  const [updated] = await sql`
    UPDATE source_proposals
    SET status = 'rejected',
        admin_notes = ${notes || "暂未通过审核"},
        updated_at = now()
    WHERE id = ${proposalId}
    RETURNING *
  `;
  if (!updated) {
    throw new Error(`提案 ${proposalId} 不存在`);
  }

  return {
    success: true,
    proposal: mapProposalRow(updated, false),
  };
}

export interface AgentDiscoveryInput {
  url: string;
  name: string;
  feedUrl?: string | null;
  category?: string;
  reason: string;
  probeResult: ProbeScoutResult;
  referringArticleIds?: string[];
}

export async function recordAgentDiscoveredProposal(
  input: AgentDiscoveryInput
): Promise<{ success: boolean; proposalId?: string; isExisting?: boolean; message?: string }> {
  const url = input.url.trim();
  const feedUrl = input.feedUrl?.trim() || null;
  let domain = "";
  try {
    domain = new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    domain = url.split("/")[0] || url;
  }

  // 1. Check if already in active sources table
  const [existingSource] = await sql<Array<{ id: string; name: string }>>`
    SELECT id, name FROM sources
    WHERE config::text ILIKE ${`%${domain}%`} OR id ILIKE ${`%${domain}%`}
    LIMIT 1
  `;
  if (existingSource) {
    return {
      success: false,
      isExisting: true,
      message: `信源已存在于官方监测库中 (${existingSource.name})`,
    };
  }

  // 2. Check if already in source_proposals
  const [existingProp] = await sql<Array<{ id: string; referring_article_ids: string[] }>>`
    SELECT id, referring_article_ids FROM source_proposals
    WHERE url ILIKE ${`%${domain}%`} OR (feed_url IS NOT NULL AND feed_url ILIKE ${`%${domain}%`})
    LIMIT 1
  `;
  if (existingProp) {
    const currentRefs = Array.isArray(existingProp.referring_article_ids) ? existingProp.referring_article_ids : [];
    const newRefs = Array.from(new Set([...currentRefs, ...(input.referringArticleIds || [])]));
    await sql`
      UPDATE source_proposals
      SET referring_article_ids = ${newRefs},
          updated_at = now()
      WHERE id = ${existingProp.id}
    `;
    return {
      success: true,
      proposalId: existingProp.id,
      isExisting: true,
      message: `已将新关联文章合并至候选信源提案 ${existingProp.id}`,
    };
  }

  // 3. Insert new proposal
  const proposalId = `prop_${newShortId(8)}`;
  const referringArticles = input.referringArticleIds || [];

  await sql`
    INSERT INTO source_proposals (
      id, url, name, kind, feed_url, category, reason,
      submitter_name, submitter_id, status, origin, referring_article_ids,
      probe_score, probe_summary, probe_details, vote_count, created_at, updated_at
    ) VALUES (
      ${proposalId},
      ${url},
      ${input.name.trim() || input.probeResult.canonicalName || domain},
      ${input.probeResult.detectedKind || 'rss'},
      ${feedUrl || input.probeResult.feedUrl || null},
      ${input.category || input.probeResult.suggestedCategory || 'industry'},
      ${input.reason},
      '情报拓荒特工',
      'agent:source-scout',
      'pending_review',
      'agent_discovery',
      ${referringArticles},
      ${input.probeResult.probeScore},
      ${input.probeResult.probeSummary},
      ${sql.json(input.probeResult as any)},
      1,
      now(),
      now()
    )
  `;

  return {
    success: true,
    proposalId,
    message: `成功为高质量信源创建待审提案 ${proposalId}`,
  };
}
