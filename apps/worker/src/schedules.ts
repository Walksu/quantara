// Cron-style schedules (Asia/Shanghai). Each run is recorded in job_runs; missed slots run once.
import type { PgBoss } from "pg-boss";
import { sql } from "@aihot/backend/db";
import { FEATURES } from "@aihot/industry/features";
import { credential } from "@aihot/backend/config";
import { prepareCronQueue, recordRun } from "@aihot/backend/jobs/queue";
import { sweepUnprocessed } from "@aihot/backend/jobs/content";
import { translatePending } from "@aihot/backend/editorial/translate";
import { adaptIntervals, scheduleDueSources } from "@aihot/backend/sources/collect";
import { scheduleDueYouTubeChannels } from "@aihot/backend/interviews/collect";
import { scheduleMpReconcile } from "@aihot/backend/sources/mp";
import { refreshSourceIcons } from "@aihot/backend/sources/icons";
import { computeHotRanking, snapshotHeat } from "@aihot/backend/events/hot";
import { refreshStoryStatuses } from "@aihot/backend/events/digest";
import { linkRelatedStories } from "@aihot/backend/events/group";
import { catchUpReports, composeDaily, composeMonthly, composeWeekly } from "@aihot/backend/reports/compose";
import { deliverDueDailyMail } from "@aihot/backend/mail/daily";
import { addDays, beijingDate, isoWeekLabel } from "@aihot/contracts/time";
import { runLeaderboardRound } from "@aihot/backend/leaderboard/method/run";
import { refreshLeaderboard } from "@aihot/backend/leaderboard/fetch/refresh";
import { monitorTick } from "@aihot/backend/monitor/scan";
import { dailyRetention } from "@aihot/backend/operations/retention";
import { submitIndexNow } from "@aihot/backend/operations/indexnow";
import { checkAlerts, sendDigest } from "@aihot/backend/operations/alerts";
import { autoReleaseUnknownReceipts } from "@aihot/backend/admin/runs";
import { forwardPendingFeedback } from "@aihot/backend/operations/feedback";
import { backupConfigured, runBackup } from "@aihot/backend/operations/backup";
import { sourceHealthWeekly } from "@aihot/backend/operations/reports";
import { markStalePendingReceipts } from "@aihot/backend/providers/receipts";
import { markStaleDeliveries } from "@aihot/backend/notify/deliver";
import { executeRadarScoutRun } from "@aihot/backend/agent/radar/runner";
import { runSentinelBatchSweep } from "@aihot/backend/agent/sentinel/runner";
import { sweepIdleUnverifiedArticles } from "@aihot/backend/agent/personas/idle-verifier";
import { sweepDueMemberSandboxSources } from "@aihot/backend/pro/sandbox";
import { executeInboxScoutRun } from "@aihot/backend/agent/inbox/runner";
import { executeSourceScoutRun } from "@aihot/backend/agent/sources/runner";
import { refreshTrendingRepos } from "@aihot/backend/github-trending/store";
import { runTeamFeishu4HourDigest } from "@aihot/backend/pro/team-feishu";
import { runFrontierPipeline, runFrontierXRadarJob } from "@aihot/backend/frontier/pipeline";

interface Scheduled {
  name: string;
  cron: string;
  run: () => Promise<unknown>;
  missed?: "skip" | "once";
}

const collecting = process.env.COLLECT_ENABLED !== "false";

export const SCHEDULES: Scheduled[] = [
  { name: "content.sweep", cron: "*/5 * * * *", run: sweepUnprocessed },
  // Full-text translations of newly selected items (model calls; off with MODEL_CALLS_ENABLED=false).
  { name: "content.translate", cron: "*/5 * * * *", run: () => translatePending() },
  { name: "hot.rank", cron: "*/5 * * * *", run: () => computeHotRanking() },
  { name: "hot.snapshot", cron: "2 * * * *", run: () => snapshotHeat() },
  { name: "stories.status", cron: "7 * * * *", run: refreshStoryStatuses },
  { name: "stories.links", cron: "12 * * * *", run: linkRelatedStories },
  {
    name: "reports.daily",
    cron: "0 8 * * *",
    missed: "once",
    run: async () => {
      const now = Date.now();
      const report = await composeDaily(beijingDate(now));
      const mail = await deliverDueDailyMail(now);
      return { report, mail };
    },
  },
  // Retries today's full morning edition only. A letter already sent is not sent again. Catch-up of older reports does not mail.
  { name: "mail.daily", cron: "20 8-12 * * *", missed: "once", run: () => deliverDueDailyMail() },
  { name: "reports.weekly", cron: "0 10 * * 1", missed: "once", run: () => composeWeekly(isoWeekLabel(addDays(beijingDate(Date.now()), -7))) },
  {
    name: "reports.monthly",
    cron: "30 10 1 * *",
    missed: "once",
    run: () => {
      const [y, m] = beijingDate(Date.now()).split("-").map(Number) as [number, number];
      return composeMonthly(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`);
    },
  },
  { name: "reports.catch-up", cron: "15 * * * *", run: () => catchUpReports() },
  // Native Agent Radar: Autonomous Topic Hunter cruising 3 times daily (09:00, 14:00, 20:00)
  { name: "agent.radar-scout", cron: "0 9,14,20 * * *", missed: "once", run: () => executeRadarScoutRun() },
  // Living Dossier Sentinel: Daily sweep of monitored open-source repositories at 04:00 Asia/Shanghai
  { name: "agent.sentinel-sweep", cron: "0 4 * * *", missed: "once", run: () => runSentinelBatchSweep() },
  // Idle Epistemic Verifier: Re-checks unverified/pending claims via crawler during idle periods (01:30, 05:30, 13:30 Asia/Shanghai)
  { name: "agent.idle-reverify", cron: "30 1,5,13 * * *", missed: "skip", run: () => sweepIdleUnverifiedArticles() },
  // PRO Member Personal Sandbox: Sweep due private sources every 10 minutes
  { name: "sandbox.sources-sweep", cron: "*/10 * * * *", missed: "once", run: () => sweepDueMemberSandboxSources() },
  // Inbox Intelligence Scout: Daily sweep of Google mailbox newsletters at 06:30 Asia/Shanghai
  { name: "agent.inbox-scout", cron: "30 6 * * *", missed: "once", run: () => executeInboxScoutRun() },
  // Source Discovery Scout: Daily sweep of untraced incoming articles to discover high-value sources at 07:00 Asia/Shanghai
  { name: "agent.source-scout", cron: "0 7 * * *", missed: "once", run: () => executeSourceScoutRun() },
  // GitHub Trending Sweep: Refresh real-time trending projects every 2 hours
  { name: "github.trending-sweep", cron: "0 */2 * * *", missed: "once", run: () => refreshTrendingRepos() },
  // Team Edition: 4-Hour All Updates Feishu Digest push (00:00, 04:00, 08:00, 12:00, 16:00, 20:00 Asia/Shanghai)
  { name: "team.feishu-4h-digest", cron: "0 0,4,8,12,16,20 * * *", missed: "once", run: () => runTeamFeishu4HourDigest() },
  // Frontier Research 4-Layer Pre-Screening Funnel: Daily run at 09:30 Asia/Shanghai (after 08:00-09:00 CST arXiv & HF announcements)
  { name: "frontier.daily-funnel", cron: "30 9 * * *", missed: "once", run: () => runFrontierPipeline() },
  // Dedicated Frontier X Radar (155 scholars across 12 DAIR.AI topic groups -> frontier_candidates only, every 3h)
  { name: "frontier.x-radar", cron: "15 */3 * * *", missed: "skip", run: () => runFrontierXRadarJob() },
  { name: "ops.retention", cron: "30 3 * * *", missed: "once", run: () => dailyRetention() },
  { name: "ops.vacuum", cron: "15 4 * * 0", missed: "skip", run: async () => { await sql`VACUUM (ANALYZE) articles, events, stories;`; } },
  { name: "sources.icons", cron: "40 4 * * *", missed: "once", run: () => refreshSourceIcons() },
  // IndexNow for new indexable pages (off unless INDEXNOW_SUBMIT_ENABLED).
  { name: "seo.indexnow", cron: "50 5 * * *", missed: "once", run: () => submitIndexNow() },
  // Work a stopped process left half way becomes visible, and unknown paid requests get their one
  // automatic release, before the alerts look.
  {
    name: "ops.recover",
    cron: "*/10 * * * *",
    run: async () => ({ receipts: await markStalePendingReceipts(), released: await autoReleaseUnknownReceipts(), deliveries: await markStaleDeliveries() }),
  },
  { name: "ops.alerts", cron: "*/10 * * * *", run: () => checkAlerts() },
  // One message with the follow-ups that do not touch readers (nothing when there are none).
  { name: "ops.digest", cron: "0 9 * * *", missed: "once", run: () => sendDigest() },
  // Feedback that did not reach the internal Feishu chat when it was sent (off with FEISHU_INTERNAL_ENABLED).
  { name: "feedback.forward", cron: "*/10 * * * *", run: () => forwardPendingFeedback() },
  ...(backupConfigured() ? [{ name: "ops.backup", cron: "10 4 * * *", missed: "once" as const, run: () => runBackup() }] : []),
  { name: "reports.source-health", cron: "0 9 * * 1", missed: "once", run: () => sourceHealthWeekly() },
  // Four upstream checks a day; a new run is published only when the evidence changed. With collection
  // off only the computation runs, over the snapshots already stored.
  ...(FEATURES.leaderboard
    ? [{ name: "leaderboard.round", cron: "5 2,8,14,20 * * *", missed: "once" as const, run: () => (collecting ? refreshLeaderboard() : runLeaderboardRound()) }]
    : []),
  ...(collecting
    ? [
        { name: "sources.schedule", cron: "* * * * *", run: () => scheduleDueSources() },
        { name: "sources.adapt-intervals", cron: "20 4 * * *", run: adaptIntervals },
        // WeChat official accounts (paid), each once per its interval.
        { name: "sources.mp-reconcile", cron: "*/15 * * * *", run: () => scheduleMpReconcile() },
        { name: "interviews.schedule", cron: "* * * * *", run: () => scheduleDueYouTubeChannels() },
      ]
    : []),
  // Codex reset monitor: checked every minute, scanned every 5 (every 3 while hot). It reads X through
  // SocialData, so without that key there is nothing to run.
  ...(collecting && FEATURES.codexResetMonitor && (credential("collectors", "SOCIALDATA_API_KEY") || credential("collectors", "TWITTERAPI_IO_API_KEY"))
    ? [
        { name: "monitor.tick", cron: "* * * * *", run: () => monitorTick() },
        { name: "monitor.lookback", cron: "40 4 * * *", run: () => monitorTick({ lookbackHours: 48 }) },
      ]
    : []),
];

export async function registerSchedules(boss: PgBoss) {
  for (const s of SCHEDULES) {
    const queue = `cron.${s.name}`;
    await prepareCronQueue(boss, queue, s.name);
    await boss.schedule(queue, s.cron, {}, { tz: "Asia/Shanghai", missed: s.missed ?? "skip" });
    // Schedules fire at minute boundaries; a 15 s pickup keeps them on time with a third of the polling.
    await boss.work(queue, { pollingIntervalSeconds: 15 }, async () => recordRun(s.name, s.run));
  }
  // A schedule removed from the table (a module switched off) must not keep firing from an earlier run.
  const names = new Set(SCHEDULES.map((s) => `cron.${s.name}`));
  for (const existing of await boss.getSchedules()) {
    if (existing.name.startsWith("cron.") && !names.has(existing.name)) await boss.unschedule(existing.name);
  }
}
