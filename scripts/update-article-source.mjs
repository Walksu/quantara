import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const [a] = await sql`SELECT id, source_id, title, url FROM articles WHERE id = 'd1hqthkweva81unopakzszp05'`;
  console.log('Article source_id:', a.source_id);
  if (a.source_id !== 'web-factory-news') {
    await sql`UPDATE articles SET source_id = 'web-factory-news', updated_at = now() WHERE id = 'd1hqthkweva81unopakzszp05'`;
    console.log('Updated source_id to web-factory-news');
  }
  await sql.end();
}

main().catch(console.error);
