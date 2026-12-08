import { sql } from "../packages/backend/src/db.ts";

async function main() {
  const sources = await sql`
    SELECT
      s.id,
      s.name,
      s.kind,
      s.tier,
      s.enabled,
      s.health,
      s.fail_count,
      s.last_error,
      s.config->>'feedUrl' as feed_url,
      count(a.id)::int as total,
      count(an.id)::int as analyzed,
      count(an.id) FILTER (WHERE an.selected IS TRUE)::int as selected,
      round(count(an.id) FILTER (WHERE an.selected IS TRUE)::numeric / NULLIF(count(an.id), 0) * 100, 1) as select_rate,
      round(avg(an.score), 1) as avg_score,
      round(count(an.id) FILTER (WHERE an.relevance = 'block')::numeric / NULLIF(count(an.id), 0) * 100, 1) as block_rate
    FROM sources s
    LEFT JOIN articles a ON a.source_id = s.id
    LEFT JOIN analyses an ON an.article_id = a.id
    WHERE s.enabled IS TRUE
    GROUP BY s.id
  `;

  console.log("=== CHECKING ALL ENABLED SOURCES ===");
  const badContentSources = [];
  const failingSources = [];
  const noConfigSources = [];

  for (const s of sources) {
    if (s.health === "failing" || s.health === "degraded" || s.fail_count > 0) {
      if (s.last_error?.includes("SOCIALDATA_API_KEY is not configured")) {
        noConfigSources.push(s);
      } else {
        failingSources.push(s);
      }
    }

    if (s.total >= 10 && (s.selected === 0 || s.avg_score < 40 || s.block_rate > 50)) {
      const samples = await sql`
        SELECT a.title, an.score, an.selected
        FROM articles a
        LEFT JOIN analyses an ON an.article_id = a.id
        WHERE a.source_id = ${s.id}
        ORDER BY a.created_at DESC
        LIMIT 5
      `;
      badContentSources.push({
        ...s,
        samples: samples.map(x => `[${x.score ?? 'N/A'}] ${x.title}`)
      });
    }
  }

  console.log("=== 1. BAD CONTENT / NOISE SOURCES (Low Score, High Block, 0 Selected, Irrelevant) ===");
  console.log(JSON.stringify(badContentSources, null, 2));

  console.log("=== 2. FAILING / BROKEN URL SOURCES ===");
  console.log(JSON.stringify(failingSources, null, 2));

  console.log("=== 3. SOCIALDATA_API_KEY NOT CONFIGURED (X SOURCES) ===");
  console.log(`Count of unconfigured X sources: ${noConfigSources.length}`);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
