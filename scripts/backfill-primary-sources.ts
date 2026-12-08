import { sql } from "../packages/backend/src/db.ts";
import { extractPrimarySourcesLocally, upsertPrimarySourceTrace } from "../packages/backend/src/publication/primary-sources.ts";

async function main() {
  console.log("Starting primary source backfill scan...");

  const candidates = await sql<{ id: string; title: string; body_text: string | null; body_html: string | null; url: string }[]>`
    SELECT a.id, a.title, a.body_text, a.body_html, a.url
    FROM articles a
    LEFT JOIN article_primary_sources aps ON aps.article_id = a.id
    WHERE aps.article_id IS NULL
      AND (
        a.body_text ~* 'arxiv|github\.com|openreview|huggingface'
        OR a.body_html ~* 'arxiv|github\.com|openreview|huggingface'
        OR a.title ~* 'arxiv|github|提出.*模型|开源.*模型'
      )
    ORDER BY a.discovered_at DESC
    LIMIT 1000
  `;

  console.log(`Found ${candidates.length} candidate articles without primary source records.`);
  let savedCount = 0;

  for (const c of candidates) {
    try {
      const trace = extractPrimarySourcesLocally(c.id, c.title, c.body_text || "", c.body_html, c.url);
      if (trace && trace.links.length > 0) {
        await upsertPrimarySourceTrace(c.id, trace);
        savedCount++;
        if (savedCount % 50 === 0) {
          console.log(`Saved ${savedCount} primary source traces...`);
        }
      }
    } catch (e) {
      // Non-blocking
    }
  }

  console.log(`Primary source backfill complete! Extracted and saved ${savedCount} primary sources.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill error:", err);
  process.exit(1);
});
