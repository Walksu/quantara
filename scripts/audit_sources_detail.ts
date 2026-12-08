import { sql } from "../packages/backend/src/db.ts";

async function main() {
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

  // 1. Sources with actual articles (content health & relevance check)
  const activeSources = sources.filter(s => s.article_count > 0);

  // For active sources, inspect sample titles
  const contentAudit = [];
  for (const s of activeSources) {
    const samples = await sql`
      SELECT a.title, an.score, an.selected, an.relevance
      FROM articles a
      LEFT JOIN analyses an ON an.article_id = a.id
      WHERE a.source_id = ${s.id}
      ORDER BY a.created_at DESC
      LIMIT 5
    `;
    contentAudit.push({
      id: s.id,
      name: s.name,
      kind: s.kind,
      tier: s.tier,
      enabled: s.enabled,
      health: s.health,
      total: s.article_count,
      analyzed: s.analyzed_count,
      selected: s.selected_count,
      selectRate: s.analyzed_count > 0 ? (s.selected_count / s.analyzed_count * 100).toFixed(1) + "%" : "0%",
      avgScore: s.avg_score,
      blockRate: s.analyzed_count > 0 ? (s.block_count / s.analyzed_count * 100).toFixed(1) + "%" : "0%",
      samples: samples.map(x => `[${x.score ?? '未打分'}${x.selected ? '·精选' : ''}] ${x.title}`)
    });
  }

  // Sort by selectRate ascending and total descending to spot bad/noisy sources
  console.log("=== ACTIVE SOURCES AUDIT (BY ARTICLE VOLUME) ===");
  for (const item of contentAudit) {
    console.log(`\nSource: ${item.name} (${item.id}) [${item.kind}, ${item.tier}, enabled=${item.enabled}]`);
    console.log(`  Articles: ${item.total} | Analyzed: ${item.analyzed} | Selected: ${item.selected} (${item.selectRate}) | AvgScore: ${item.avgScore} | BlockRate: ${item.blockRate}`);
    console.log(`  Sample titles:`);
    for (const t of item.samples) {
      console.log(`    - ${t}`);
    }
  }

  // 2. Failing sources (technical health check)
  const failingSources = sources.filter(s => s.enabled && (s.health === "failing" || s.health === "degraded" || s.fail_count > 0));
  console.log("\n=== FAILING / DEGRADED SOURCES ===");
  console.log(`Total failing: ${failingSources.length}`);
  for (const f of failingSources) {
    console.log(`- ${f.name} (${f.id}): health=${f.health}, fail_count=${f.fail_count}, error=${f.last_error}`);
  }

  process.exit(0);
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
