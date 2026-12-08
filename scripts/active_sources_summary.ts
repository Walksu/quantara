import { sql } from "../packages/backend/src/db.ts";

async function main() {
  const activeSources = await sql`
    SELECT
      s.id,
      s.name,
      s.kind,
      s.tier,
      s.enabled,
      count(a.id)::int as total,
      count(an.id)::int as analyzed,
      count(an.id) FILTER (WHERE an.selected IS TRUE)::int as selected,
      round(count(an.id) FILTER (WHERE an.selected IS TRUE)::numeric / NULLIF(count(an.id), 0) * 100, 1) as select_rate,
      round(avg(an.score), 1) as avg_score,
      count(an.id) FILTER (WHERE an.relevance = 'block')::int as block_count,
      round(count(an.id) FILTER (WHERE an.relevance = 'block')::numeric / NULLIF(count(an.id), 0) * 100, 1) as block_rate
    FROM sources s
    JOIN articles a ON a.source_id = s.id
    LEFT JOIN analyses an ON an.article_id = a.id
    GROUP BY s.id
    ORDER BY total DESC
  `;

  console.log(`Active sources count: ${activeSources.length}`);
  for (const s of activeSources) {
    const samples = await sql`
      SELECT a.title, an.score, an.selected
      FROM articles a
      LEFT JOIN analyses an ON an.article_id = a.id
      WHERE a.source_id = ${s.id}
      ORDER BY a.created_at DESC
      LIMIT 3
    `;
    console.log(`[${s.enabled ? 'ENABLED' : 'DISABLED'}] ${s.name} (${s.id}) | total=${s.total}, selected=${s.selected} (${s.select_rate}%), avgScore=${s.avg_score}, blockRate=${s.block_rate}%`);
    for (const sm of samples) {
      console.log(`    * [${sm.score ?? 'N/A'}] ${sm.title}`);
    }
  }

  process.exit(0);
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
