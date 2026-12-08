import { collectSource } from './packages/backend/src/sources/collect.ts';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('Testing collectSource for rss-gwern...');
  try {
    const res = await collectSource('rss-gwern', { force: true });
    console.log('rss-gwern collect result:', res);
  } catch (e) {
    console.error('rss-gwern error:', e);
  }

  const articles = await sql`SELECT id, title, url FROM articles WHERE source_id = 'rss-gwern'`;
  console.log('Articles in DB for rss-gwern:', articles);

  await sql.end();
  process.exit(0);
}

main().catch(console.error);
