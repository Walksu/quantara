// Batch audio synthesis script for selected articles
import { sql } from "@aihot/backend/db";
import { synthesizeArticleAudio } from "@aihot/backend/audio/tts";

async function main() {
  console.log("Starting batch audio synthesis for selected articles...");
  const articles = await sql<{ id: string; title: string; audio_status: string }[]>`
    SELECT p.article_id AS id, p.title, a.audio_status
    FROM publications p
    JOIN articles a ON a.id = p.article_id
    WHERE p.selected = true
      AND p.visibility = 'public'
    ORDER BY p.timeline_at DESC
    LIMIT 10`;

  console.log(`Found ${articles.length} selected articles to process.`);
  let count = 0;

  for (const art of articles) {
    if (art.audio_status === "ready") {
      console.log(`[Skip] Already ready: ${art.id} - ${art.title.slice(0, 30)}...`);
      count += 1;
      continue;
    }
    try {
      console.log(`[Synthesizing] ${art.id} - ${art.title.slice(0, 30)}...`);
      const res = await synthesizeArticleAudio(art.id);
      console.log(`  -> OK (${res.durationSeconds}s)`);
      count += 1;
    } catch (err: any) {
      console.error(`  -> Failed for ${art.id}:`, err.message);
    }
  }

  console.log(`Batch synthesis completed. ${count}/${articles.length} ready.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
