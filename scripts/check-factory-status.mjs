import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const sources = await sql`SELECT id, name, health, last_fetch_at, last_error FROM sources WHERE id = 'web-factory-news'`;
  console.log('Sources:', sources);

  const articles = await sql`SELECT id, title, url, created_at, body_status FROM articles WHERE source_id = 'web-factory-news' OR url LIKE '%factory.com%'`;
  console.log('Articles count:', articles.length);
  for (const a of articles) {
    console.log(` - [${a.id}] ${a.title} (${a.body_status})`);
  }

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
