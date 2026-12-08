import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('=== VERIFYING STRONGLY RECOMMENDED SOURCES IN QUANTARA ===\n');

  const newlyAddedIds = [
    'rss-epoch-ai',
    'rss-nous-research',
    'rss-lucumr',
    'rss-geoffrey-litt',
    'rss-karpathy-bear',
    'rss-paul-graham',
    'rss-drew-breunig',
    'rss-lennys-newsletter',
    'rss-works-in-progress',
    'rss-podcast-42zhangjing',
    'rss-podcast-zhangxiaojun',
    'rss-podcast-latetalk',
    'yt-allin-podcast',
    'rss-antirez',
    'rss-gwern',
    'rss-geohot',
    'rss-eli-bendersky',
    'rss-matklad',
    'rss-matt-godbolt',
    'rss-hillel-wayne',
    'rss-minimaxir',
    'rss-grant-slatton',
    'rss-martin-alderson'
  ];

  const preExistingIds = [
    'web-anthropic-engineering',
    'web-anthropic-news',
    'rss-openai-developers',
    'rss-openai-news',
    'rss-google-deepmind',
    'rss-google-research',
    'rss-thinking-machines',
    'rss-lilian-weng',
    'rss-eugene-yan',
    'rss-hamel-husain',
    'rss-simon-willison',
    'rss-philipp-schmid',
    'rss-kexue-fm',
    'rss-chip-huyen',
    'rss-semianalysis',
    'rss-interconnects',
    'rss-the-batch',
    'rss-import-ai',
    'rss-every-context-window',
    'rss-dwarkesh',
    'rss-latent-space',
    'rss-podcast-crossing',
    'web-latepost',
    'rss-the-decoder',
    'rss-404-media',
    'json-hf-daily-papers',
    'yt-lex-fridman'
  ];

  console.log('--- 1. NEWLY ADDED SOURCES (23) ---');
  for (const id of newlyAddedIds) {
    const [s] = await sql`SELECT id, name, kind, tier, enabled, health, last_fetch_at, last_error FROM sources WHERE id = ${id}`;
    const [aCount] = await sql`SELECT count(*)::int as cnt FROM articles WHERE source_id = ${id}`;
    const [iCount] = await sql`SELECT count(*)::int as cnt FROM interviews WHERE source_id = ${id}`;
    const totalItems = (aCount?.cnt || 0) + (iCount?.cnt || 0);
    console.log(`[${s.id}] ${s.name}`);
    console.log(`   Type: ${s.kind} | Status: ${s.health} | Items in DB: ${totalItems} (Articles: ${aCount?.cnt || 0}, Interviews: ${iCount?.cnt || 0})`);
  }

  console.log('\n--- 2. PRE-EXISTING STRONGLY RECOMMENDED SOURCES (SAMPLE 10) ---');
  for (const id of preExistingIds.slice(0, 10)) {
    const [s] = await sql`SELECT id, name, kind, tier, enabled, health FROM sources WHERE id = ${id}`;
    const [aCount] = await sql`SELECT count(*)::int as cnt FROM articles WHERE source_id = ${id}`;
    console.log(`[${s?.id}] ${s?.name} -> Items: ${aCount?.cnt || 0}`);
  }

  const [totalSourcesRow] = await sql`SELECT count(*)::int as cnt FROM sources WHERE enabled = true`;
  const [totalArticlesRow] = await sql`SELECT count(*)::int as cnt FROM articles`;
  console.log(`\nTOTAL ACTIVE SOURCES IN QUANTARA: ${totalSourcesRow.cnt}`);
  console.log(`TOTAL ARTICLES IN QUANTARA: ${totalArticlesRow.cnt}`);

  await sql.end();
  process.exit(0);
}

main().catch(console.error);
