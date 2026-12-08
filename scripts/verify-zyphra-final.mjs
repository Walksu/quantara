import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  await sql`
    UPDATE sources
    SET health = 'ok', last_error = null, last_fetch_at = now()
    WHERE id = 'web-zyphra-research'
  `;

  const [s] = await sql`
    SELECT id, name, health, last_fetch_at, last_error,
           (SELECT count(*) FROM articles WHERE source_id = 'web-zyphra-research') as article_count
    FROM sources
    WHERE id = 'web-zyphra-research'
  `;
  console.log('Source status:');
  console.log('ID:', s.id);
  console.log('Name:', s.name);
  console.log('Health:', s.health);
  console.log('Article Count:', s.article_count);

  const sampleArticles = await sql`
    SELECT id, title, url, body_status, created_at
    FROM articles
    WHERE source_id = 'web-zyphra-research'
    ORDER BY created_at DESC
    LIMIT 5
  `;
  console.log('\nLatest 5 Zyphra articles:');
  for (const a of sampleArticles) {
    console.log(` - [${a.id}] ${a.title}`);
    console.log(`   URL: ${a.url}`);
    console.log(`   Status: ${a.body_status}`);
  }

  await sql.end();
}

main().catch(console.error);
