import { sql } from "../packages/backend/src/db.ts";

async function main() {
  console.log("=== AUDITING ALL SOURCES IN DB ===");

  // 1. Get all sources with article & analysis statistics
  const sources = await sql`
    SELECT
      s.id,
      s.name,
      s.kind,
      s.enabled,
      s.tier,
      s.health,
      s.fail_count,
      s.last_error,
      s.config->>'feedUrl' as feed_url,
      s.config->>'url' as url,
      count(a.id)::int as article_count,
      count(an.id)::int as analyzed_count,
      count(an.id) FILTER (WHERE an.selected IS TRUE)::int as selected_count,
      count(an.id) FILTER (WHERE an.relevance = 'block')::int as block_count,
      count(an.id) FILTER (WHERE an.relevance = 'pass')::int as pass_count,
      round(avg(an.score), 1) as avg_score
    FROM sources s
    LEFT JOIN articles a ON a.source_id = s.id
    LEFT JOIN analyses an ON an.article_id = a.id
    GROUP BY s.id
    ORDER BY s.enabled DESC, count(a.id) DESC
  `;

  console.log(`Total sources in DB: ${sources.length}`);

  // For sources with articles, let's also fetch a 3-article title sample
  const detailed = [];
  for (const s of sources) {
    let sampleTitles: string[] = [];
    if (s.article_count > 0) {
      const samples = await sql`
        SELECT title, score, selected
        FROM (
          SELECT a.title, an.score, an.selected, a.created_at
          FROM articles a
          LEFT JOIN analyses an ON an.article_id = a.id
          WHERE a.source_id = ${s.id}
          ORDER BY a.created_at DESC
          LIMIT 3
        ) sub
      `;
      sampleTitles = samples.map(x => `[${x.score ?? '未打分'}${x.selected ? '·精选' : ''}] ${x.title}`);
    }
    detailed.push({
      ...s,
      samples: sampleTitles,
    });
  }

  // Print sources that are either:
  // 1. Failing/unhealthy
  // 2. High article count (>10) but selected_count == 0 or avg_score < 45
  // 3. Or enabled sources with general news risk
  console.log("=== FULL REPORT JSON ===");
  console.log(JSON.stringify(detailed, null, 2));

  process.exit(0);
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
