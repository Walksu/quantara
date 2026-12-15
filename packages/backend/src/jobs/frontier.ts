// Serialized review & concurrency-capped rescue queues for non-blocking Frontier Admin operations.
import type { PgBoss } from "pg-boss";
import { sql } from "../db.ts";
import {
  approveCandidate,
  batchApproveCandidates,
  rejectCandidate,
  rescueAndDraftCandidate,
  setHeadlinePaper,
  updateCandidateLabels,
  type BatchApproveItemInput,
} from "../frontier/layer4-review.ts";
import { ensureQueue, enqueue, QUEUES } from "./queue.ts";

export type FrontierReviewAction = "approve" | "batch_approve" | "reject" | "feature" | "rescue" | "labels";
export type FrontierReviewJobStatus = "queued" | "running" | "completed" | "failed";

export interface FrontierReviewJobDto {
  id: number;
  candidateId: number | null;
  issueDate: string | null;
  action: FrontierReviewAction;
  status: FrontierReviewJobStatus;
  error: string | null;
  batchCandidateIds: number[];
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface FrontierQueueStatusDto {
  active: FrontierReviewJobDto[];
  recent: FrontierReviewJobDto[];
  summary: {
    queuedCount: number;
    runningCount: number;
    activeCount: number;
  };
}

function mapJobRow(r: Record<string, any>): FrontierReviewJobDto {
  const payload = (r.payload ?? {}) as { items?: Array<{ id?: unknown }> };
  const batchCandidateIds =
    r.action === "batch_approve" && Array.isArray(payload.items)
      ? payload.items.map((it) => Number(it?.id)).filter((id) => Number.isInteger(id) && id > 0)
      : [];
  return {
    id: Number(r.id),
    candidateId: r.candidate_id == null ? null : Number(r.candidate_id),
    issueDate: r.issue_date ? String(r.issue_date) : null,
    action: String(r.action) as FrontierReviewAction,
    status: String(r.status) as FrontierReviewJobStatus,
    error: r.error ? String(r.error) : null,
    batchCandidateIds,
    createdAt: new Date(r.created_at).toISOString(),
    startedAt: r.started_at ? new Date(r.started_at).toISOString() : null,
    finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : null,
  };
}

export async function enqueueFrontierReviewJob(opts: {
  candidateId?: number | null;
  issueDate?: string | null;
  action: FrontierReviewAction;
  actor: string;
  payload?: Record<string, unknown>;
}): Promise<{ ok: true; queued: true; deduplicated?: boolean; jobId: number; action: FrontierReviewAction; candidateId: number | null } | null> {
  const candidateId = opts.candidateId ?? null;
  let issueDate = opts.issueDate ?? null;

  if (candidateId != null) {
    const [cand] = await sql<{ id: number; issue_date: string }[]>`
      SELECT id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date
      FROM frontier_candidates
      WHERE id = ${candidateId}
    `;
    if (!cand) return null;
    issueDate ??= cand.issue_date;

    // Avoid duplicate concurrent LLM rescue jobs for the exact same candidate.
    if (opts.action === "rescue") {
      const [existing] = await sql<{ id: number }[]>`
        SELECT id
        FROM frontier_review_jobs
        WHERE candidate_id = ${candidateId}
          AND action = 'rescue'
          AND status IN ('queued', 'running')
        ORDER BY id DESC
        LIMIT 1
      `;
      if (existing) {
        return { ok: true, queued: true, deduplicated: true, jobId: Number(existing.id), action: opts.action, candidateId };
      }
    }
  } else if (!issueDate && opts.action === "batch_approve") {
    const items = (opts.payload?.items as BatchApproveItemInput[] | undefined) ?? [];
    const firstId = items[0]?.id;
    if (firstId) {
      const [cand] = await sql<{ issue_date: string }[]>`
        SELECT to_char(issue_date, 'YYYY-MM-DD') AS issue_date FROM frontier_candidates WHERE id = ${firstId}
      `;
      issueDate = cand?.issue_date ?? null;
    }
  }

  const [row] = await sql<{ id: number }[]>`
    INSERT INTO frontier_review_jobs (candidate_id, issue_date, action, status, actor, payload)
    VALUES (${candidateId}, ${issueDate}::date, ${opts.action}, 'queued', ${opts.actor}, ${sql.json((opts.payload ?? {}) as never)})
    RETURNING id
  `;
  const jobId = Number(row!.id);
  const queueName = opts.action === "rescue" ? QUEUES.frontierRescue : QUEUES.frontierReview;

  try {
    const bossJobId = await enqueue(queueName, { jobRowId: jobId });
    await sql`UPDATE frontier_review_jobs SET boss_job_id = ${bossJobId} WHERE id = ${jobId}`;
  } catch (err) {
    await sql`
      UPDATE frontier_review_jobs
      SET status = 'failed', error = ${String(err).slice(0, 1000)}, finished_at = now()
      WHERE id = ${jobId}
    `;
    throw err;
  }

  return { ok: true, queued: true, jobId, action: opts.action, candidateId };
}

export async function processFrontierJobRow(jobRowId: number): Promise<unknown> {
  const [job] = await sql<{
    id: number;
    candidate_id: number | null;
    action: FrontierReviewAction;
    actor: string;
    payload: Record<string, any>;
  }[]>`
    UPDATE frontier_review_jobs
    SET status = 'running', started_at = now()
    WHERE id = ${jobRowId} AND status = 'queued'
    RETURNING id, candidate_id, action, actor, payload
  `;
  if (!job) return { skipped: true };

  try {
    const candidateId = job.candidate_id == null ? null : Number(job.candidate_id);
    const p = job.payload ?? {};
    let result: unknown = null;

    switch (job.action) {
      case "approve": {
        if (candidateId == null) throw new Error("Missing candidateId for approve");
        result = await approveCandidate(candidateId, {
          actor: job.actor,
          topicId: p.topicId,
          readingListIds: p.readingListIds,
          tags: p.tags,
          note: p.note,
          featured: Boolean(p.featured),
        });
        break;
      }
      case "batch_approve": {
        const items = Array.isArray(p.items) ? (p.items as BatchApproveItemInput[]) : [];
        result = await batchApproveCandidates({ actor: job.actor, items });
        break;
      }
      case "reject": {
        if (candidateId == null) throw new Error("Missing candidateId for reject");
        result = await rejectCandidate(candidateId, { actor: job.actor, tags: p.tags, note: p.note });
        break;
      }
      case "feature": {
        if (candidateId == null) throw new Error("Missing candidateId for feature");
        result = await setHeadlinePaper(candidateId);
        break;
      }
      case "rescue": {
        if (candidateId == null) throw new Error("Missing candidateId for rescue");
        result = await rescueAndDraftCandidate(candidateId);
        break;
      }
      case "labels": {
        if (candidateId == null) throw new Error("Missing candidateId for labels");
        result = await updateCandidateLabels(candidateId, {
          topicId: p.topicId,
          readingListIds: p.readingListIds,
          tags: p.tags,
          note: p.note,
        });
        break;
      }
    }

    await sql`
      UPDATE frontier_review_jobs
      SET status = 'completed', finished_at = now()
      WHERE id = ${jobRowId}
    `;
    return result;
  } catch (err) {
    await sql`
      UPDATE frontier_review_jobs
      SET status = 'failed', error = ${String(err).slice(0, 1000)}, finished_at = now()
      WHERE id = ${jobRowId}
    `;
    throw err;
  }
}

export async function getFrontierQueueStatus(opts: { sinceId?: number } = {}): Promise<FrontierQueueStatusDto> {
  const sinceId = Number.isFinite(opts.sinceId) && (opts.sinceId ?? 0) > 0 ? Number(opts.sinceId) : 0;
  const [activeRows, recentRows] = await Promise.all([
    sql<Record<string, any>[]>`
      SELECT id, candidate_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date,
             action, status, error, payload, created_at, started_at, finished_at
      FROM frontier_review_jobs
      WHERE status IN ('queued', 'running')
      ORDER BY id ASC
      LIMIT 200
    `,
    sql<Record<string, any>[]>`
      SELECT id, candidate_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date,
             action, status, error, payload, created_at, started_at, finished_at
      FROM frontier_review_jobs
      WHERE status IN ('completed', 'failed')
        AND (finished_at > now() - interval '2 minutes' OR (${sinceId} > 0 AND id >= ${sinceId}))
      ORDER BY id DESC
      LIMIT 100
    `,
  ]);

  const active = activeRows.map(mapJobRow);
  const recent = recentRows.map(mapJobRow);
  const queuedCount = active.filter((j) => j.status === "queued").length;
  const runningCount = active.filter((j) => j.status === "running").length;

  return {
    active,
    recent,
    summary: {
      queuedCount,
      runningCount,
      activeCount: active.length,
    },
  };
}

export async function registerFrontierJobs(boss: PgBoss) {
  await sql`
    UPDATE frontier_review_jobs
    SET status = 'failed', error = 'worker restarted', finished_at = now()
    WHERE status = 'running'
  `.catch(() => {});

  await ensureQueue(QUEUES.frontierReview);
  await ensureQueue(QUEUES.frontierRescue);

  // Serialized review lane guarantees FIFO ordering and zero race conditions on issue_order / headline state.
  await boss.work<{ jobRowId: number }>(
    QUEUES.frontierReview,
    { localConcurrency: 1, pollingIntervalSeconds: 1 },
    async ([job]) => {
      if (!job) return;
      return processFrontierJobRow(job.data.jobRowId);
    },
  );

  // Bounded-concurrency rescue lane protects LLM rate limits while letting the operator enqueue many rescues rapidly.
  await boss.work<{ jobRowId: number }>(
    QUEUES.frontierRescue,
    { localConcurrency: 2, pollingIntervalSeconds: 1 },
    async ([job]) => {
      if (!job) return;
      return processFrontierJobRow(job.data.jobRowId);
    },
  );
}
