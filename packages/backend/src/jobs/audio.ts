// Background worker job: automated speech synthesis pipeline.
// Runs with strictly controlled local concurrency (1) to safeguard CPU resources while providing
// instantaneous zero-buffering audio playback for readers.
import type { PgBoss } from "pg-boss";
import { synthesizeArticleAudio } from "../audio/tts.ts";
import { ensureQueue, QUEUES } from "./queue.ts";

export async function registerAudioJobs(boss: PgBoss, concurrency = 1) {
  await ensureQueue(QUEUES.synthesizeAudio);
  await boss.work<{ articleId: string }>(
    QUEUES.synthesizeAudio,
    { localConcurrency: concurrency, pollingIntervalSeconds: 3 },
    async ([job]) => {
      if (!job) return;
      const { articleId } = job.data;
      try {
        const result = await synthesizeArticleAudio(articleId);
        return {
          ok: true,
          articleId,
          durationSeconds: result.durationSeconds,
          audioUrl: result.audioUrl,
        };
      } catch (err: any) {
        console.error(`[AudioJob] Failed to synthesize audio for article ${articleId}:`, err?.message || err);
        throw err;
      }
    },
  );
}
