// Cron queues must drop a duplicate tick, and a killed worker must not leave "running" on the board.
import "./setup.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import {
  INTERRUPTED_RUN,
  closeInterruptedRuns,
  cronQueueOptions,
  getBoss,
  operatorRunStatus,
  prepareCronQueue,
  stopBoss,
} from "@aihot/backend/jobs/queue";

after(async () => {
  await stopBoss();
  await closeDb();
});

test("fast cron jobs heartbeat sooner than jobs that are allowed to run long", () => {
  const fast = cronQueueOptions("sources.schedule");
  const slow = cronQueueOptions("leaderboard.round");
  assert.equal(fast.policy, "exclusive");
  assert.equal(fast.heartbeatSeconds, 30);
  assert.equal(fast.expireInSeconds, 600);
  assert.equal(slow.policy, "exclusive");
  assert.equal(slow.heartbeatSeconds, 60);
  assert.equal(slow.expireInSeconds, 3600);
  assert.equal(cronQueueOptions("agent.radar-scout").expireInSeconds, 3600);
  assert.equal(cronQueueOptions("reports.daily").expireInSeconds, 3600);
});

test("an open run with no active job is interrupted, a matching active job stays running", () => {
  const started = new Date("2026-10-12T04:37:11.000Z");
  const row = { status: "running", started_at: started, finished_at: null };
  assert.equal(operatorRunStatus(row, []), "interrupted");
  assert.equal(operatorRunStatus(row, [new Date(started.getTime() + 500)]), "running");
  assert.equal(operatorRunStatus(row, [new Date(started.getTime() - 3_600_000)]), "interrupted");
  assert.equal(operatorRunStatus({ ...row, status: "ok", finished_at: started }, []), "ok");
});

test("closeInterruptedRuns finishes rows a dead process left open", async () => {
  const job = `test-interrupt-${Date.now()}`;
  const [row] = await sql<{ id: number }[]>`INSERT INTO job_runs (job) VALUES (${job}) RETURNING id`;
  await closeInterruptedRuns();
  const [done] = await sql<{ status: string; error: string; finished_at: Date | null }[]>`
    SELECT status, error, finished_at FROM job_runs WHERE id = ${row!.id}`;
  assert.equal(done!.status, "failed");
  assert.equal(done!.error, INTERRUPTED_RUN);
  assert.ok(done!.finished_at);
  await sql`DELETE FROM job_runs WHERE id = ${row!.id}`;
});

test("prepareCronQueue replaces singleton and refuses a second job", async () => {
  const name = `cron.test-lease-${Date.now()}`;
  const boss = await getBoss();
  await boss.createQueue(name, { policy: "singleton", retryLimit: 1, expireInSeconds: 3600 });
  await prepareCronQueue(boss, name, "sources.schedule");
  const queue = await boss.getQueue(name);
  assert.equal(queue?.policy, "exclusive");
  assert.equal(queue?.heartbeatSeconds, 30);
  assert.equal(queue?.expireInSeconds, 600);
  const first = await boss.send(name, {});
  const second = await boss.send(name, {});
  assert.ok(first);
  assert.equal(second, null);
  const [counts] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM pgboss.job WHERE name = ${name} AND state IN ('created', 'retry', 'active')`;
  assert.equal(counts!.n, 1);
  await boss.deleteQueue(name);
});
