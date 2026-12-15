// Job queue on PostgreSQL (pg-boss). Business code enqueues by name; the worker process owns handlers.
import { PgBoss, type SendOptions } from "pg-boss";
import { config } from "../config.ts";
import { sql, type Db } from "../db.ts";

let boss: PgBoss | null = null;
let starting: Promise<PgBoss> | null = null;

export const QUEUES = {
  analyze: "content.analyze",
  translate: "content.translate",
  extractBody: "content.extract-body",
  group: "events.group",
  digest: "events.digest",
  fetchSource: "sources.fetch",
  fetchXShard: "sources.fetch-x",
  mpCheck: "sources.mp",
  fetchYouTubeChannel: "interviews.fetch-youtube",
  fetchInterviewTranscript: "interviews.fetch-transcript",

  notifySelected: "notify.selected",
  republishSource: "publication.republish-source",

  prepareMedia: "media.prepare",
  synthesizeAudio: "audio.synthesize",

  agentFactCheck: "agent.fact-check",
  deconstructInterview: "interviews.deconstruct",

  frontierReview: "frontier.review",
  frontierRescue: "frontier.rescue",
} as const;

type QueueOptions = NonNullable<Parameters<PgBoss["createQueue"]>[1]>;

/** Queue definitions in one place; created on first use by any process. */
export const QUEUE_OPTIONS: Record<string, QueueOptions> = {
  [QUEUES.analyze]: { policy: "short", retryLimit: 4, retryDelay: 30, retryBackoff: true, expireInSeconds: 600 },
  [QUEUES.translate]: { policy: "short", retryLimit: 3, retryDelay: 60, retryBackoff: true, expireInSeconds: 900 },
  [QUEUES.extractBody]: { policy: "short", retryLimit: 2, retryDelay: 120, expireInSeconds: 300 },
  [QUEUES.group]: { policy: "short", retryLimit: 4, retryDelay: 20, retryBackoff: true, expireInSeconds: 600 },
  [QUEUES.digest]: { policy: "short", retryLimit: 3, retryDelay: 60, retryBackoff: true, expireInSeconds: 900 },
  [QUEUES.fetchSource]: { policy: "short", retryLimit: 0, expireInSeconds: 600 },
  [QUEUES.fetchXShard]: { policy: "short", retryLimit: 0, expireInSeconds: 900 },
  [QUEUES.mpCheck]: { policy: "short", retryLimit: 3, retryDelay: 60, retryBackoff: true, expireInSeconds: 600 },
  [QUEUES.fetchYouTubeChannel]: { policy: "short", retryLimit: 1, retryDelay: 60, expireInSeconds: 600 },
  [QUEUES.fetchInterviewTranscript]: { policy: "short", retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 600 },
  [QUEUES.notifySelected]: { policy: "short", retryLimit: 0, expireInSeconds: 300 },
  [QUEUES.republishSource]: { policy: "short", retryLimit: 2, retryDelay: 60, expireInSeconds: 3600 },

  [QUEUES.prepareMedia]: { policy: "short", retryLimit: 1, retryDelay: 120, expireInSeconds: 600 },
  [QUEUES.synthesizeAudio]: { policy: "short", retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 600 },

  [QUEUES.agentFactCheck]: { policy: "short", retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 600 },
  [QUEUES.deconstructInterview]: { policy: "short", retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 900 },

  [QUEUES.frontierReview]: { policy: "short", retryLimit: 0, expireInSeconds: 600 },
  [QUEUES.frontierRescue]: { policy: "short", retryLimit: 0, expireInSeconds: 600 },
};

const ensured = new Set<string>();

export async function getBoss(): Promise<PgBoss> {
  if (boss) return boss;
  starting ??= (async () => {
    const b = new PgBoss({ connectionString: config.databaseUrl, max: 4, schema: "pgboss", application_name: "aihot-jobs" });
    b.on("error", (err) => console.error("[pg-boss]", err));
    await b.start();
    boss = b;
    return b;
  })();
  return starting;
}

/**
 * Aborted when the process starts shutting down: long loops stop between items, and a paid call
 * already in flight is allowed to finish, so a deploy does not leave "outcome unknown" receipts.
 */
export const shutdownSignal = new AbortController();
/** The longest single paid call (a translation batch, 180 s) plus margin; systemd waits longer. */
export const STOP_TIMEOUT_MS = 195_000;

export async function stopBoss(): Promise<void> {
  shutdownSignal.abort();
  if (boss) await boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  boss = null;
  starting = null;
}

export async function ensureQueue(name: string, options: QueueOptions = QUEUE_OPTIONS[name] ?? {}): Promise<void> {
  if (ensured.has(name)) return;
  const b = await getBoss();
  const existing = await b.getQueue(name);
  if (!existing) await b.createQueue(name, options);
  ensured.add(name);
}

/** Enqueues a job. With `tx`, the job commits atomically with the caller's business write. */
export async function enqueue(name: string, data: object, options: SendOptions = {}, tx?: Db): Promise<string | null> {
  await ensureQueue(name);
  const b = await getBoss();
  if (tx) {
    const db = { executeSql: async (text: string, values?: unknown[]) => ({ rows: await tx.unsafe(text, (values ?? []) as never[]) }) };
    return b.send(name, data, { ...options, db });
  }
  return b.send(name, data, options);
}

// ---------------------------------------------------------------------------
// Scheduled task bookkeeping: every run leaves a row, so operators see the latest result.
// ---------------------------------------------------------------------------

export async function recordRun<T>(job: string, fn: () => Promise<T>): Promise<T> {
  const [row] = await sql<{ id: number }[]>`INSERT INTO job_runs (job) VALUES (${job}) RETURNING id`;
  try {
    const result = await fn();
    const detail = result && typeof result === "object" ? result : { result };
    await sql`UPDATE job_runs SET status = 'ok', finished_at = now(), detail = ${sql.json(detail as never)} WHERE id = ${row!.id}`;
    return result;
  } catch (error) {
    await sql`UPDATE job_runs SET status = 'failed', finished_at = now(), error = ${String(error).slice(0, 4000)} WHERE id = ${row!.id}`;
    throw error;
  }
}

/** Written on job_runs when the worker dies between start and finish. The runs page shows this as 中断. */
export const INTERRUPTED_RUN = "进程中断";

/**
 * A live handler inserts job_runs just after pg-boss marks the job active. A start this close to an
 * active job is that handler. Anything older, with no such job, is a process that was killed.
 */
export const RUN_ATTACH_MS = 120_000;

const SLOW_CRON_JOBS = new Set([
  "reports.daily",
  "mail.daily",
  "reports.weekly",
  "reports.monthly",
  "reports.catch-up",
  "reports.source-health",
  "agent.radar-scout",
  "ops.retention",
  "ops.backup",
  "leaderboard.round",
  "sources.icons",
]);

/**
 * Lease for one cron queue. Frequent jobs expire in 10 minutes; a daily job that really runs long
 * keeps an hour. Heartbeats are what free the queue: pg-boss fails the job about one heartbeat after
 * the process stops refreshing it, instead of waiting out the whole lease. `exclusive` keeps a single
 * queued-or-active job, so a stuck run cannot stack a copy per minute.
 */
export function cronQueueOptions(jobName: string): QueueOptions {
  const slow = SLOW_CRON_JOBS.has(jobName);
  return {
    policy: "exclusive",
    retryLimit: 1,
    expireInSeconds: slow ? 3600 : 600,
    heartbeatSeconds: slow ? 60 : 30,
  };
}

/**
 * Creates the cron queue, or rebuilds it when an older boot left `singleton` in place. pg-boss
 * refuses to change policy on a queue that already exists, and singleton allows an unlimited pile
 * of queued jobs behind the one active job. Rebuilding drops that pile; cron payloads are empty.
 * Heartbeat and expiry are updated on every boot, because ensure-if-missing would leave the old numbers.
 */
export async function prepareCronQueue(boss: PgBoss, queueName: string, jobName: string): Promise<void> {
  const options = cronQueueOptions(jobName);
  const existing = await boss.getQueue(queueName);
  if (!existing) {
    await boss.createQueue(queueName, options);
  } else if (existing.policy !== "exclusive") {
    await boss.unschedule(queueName);
    await boss.deleteQueue(queueName);
    await boss.createQueue(queueName, options);
    console.log(JSON.stringify({ level: "info", msg: "cron queue recreated", queue: queueName, from: existing.policy }));
  } else {
    await boss.updateQueue(queueName, {
      retryLimit: options.retryLimit,
      expireInSeconds: options.expireInSeconds,
      heartbeatSeconds: options.heartbeatSeconds,
    });
  }
  ensured.add(queueName);
}

/** Closes job_runs a dead process left on "running". Safe at startup, before this process records any. */
export async function closeInterruptedRuns(): Promise<number> {
  const rows = await sql<{ id: number }[]>`
    UPDATE job_runs
    SET status = 'failed', finished_at = now(), error = ${INTERRUPTED_RUN}
    WHERE finished_at IS NULL AND status = 'running'
    RETURNING id`;
  return rows.length;
}

/** Latest-run label for the operations page. Stored rows stay "running" until the worker closes them. */
export function operatorRunStatus(
  row: { status: string; started_at: Date | string; finished_at: Date | string | null },
  activeStartedAt: ReadonlyArray<Date | string>,
): string {
  if (row.status !== "running" || row.finished_at) return row.status;
  const at = new Date(row.started_at).getTime();
  const live = activeStartedAt.some((started) => Math.abs(new Date(started).getTime() - at) <= RUN_ATTACH_MS);
  return live ? "running" : "interrupted";
}
