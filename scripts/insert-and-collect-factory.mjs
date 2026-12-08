import postgres from 'postgres';
import { collectSource } from './packages/backend/src/sources/collect.ts';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('Inserting source: web-factory-news into sources table...');

  const sourceConfig = {
    url: 'https://factory.com/news',
    itemSelector: 'a[href*="/news/"][aria-label]',
    allowUrlPrefixes: ['https://factory.com/news/'],
    denyUrlPrefixes: ['https://factory.com/news#', 'https://factory.com/news/page'],
    _aihot: {
      initialBackfillLimit: 20
    }
  };

  const tags = ['AI编程', '代码智能体', '软件工程', 'Agent架构', '大模型路由'];

  await sql`
    INSERT INTO sources (
      id, name, kind, config, tags, tier, participation_mode, interval_minutes,
      enabled, health, first_party, created_at, updated_at
    ) VALUES (
      'web-factory-news',
      'Factory AI (Droid Coding Agent & Frontier Harness)',
      'web_list',
      ${sql.json(sourceConfig)},
      ${tags},
      'T1',
      'editorial',
      60,
      true,
      'ok',
      false,
      now(),
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      config = EXCLUDED.config,
      tags = EXCLUDED.tags,
      tier = EXCLUDED.tier,
      enabled = true,
      health = 'ok',
      updated_at = now();
  `;

  console.log('Source web-factory-news registered successfully.');

  console.log('Running collectSource for web-factory-news...');
  const result = await collectSource('web-factory-news', { force: true });
  console.log('Collect result:', result);

  const storedArticles = await sql`
    SELECT id, title, url, published_at, created_at
    FROM articles
    WHERE source_id = 'web-factory-news'
    ORDER BY created_at DESC
  `;

  console.log(`Stored ${storedArticles.length} articles from Factory AI:`);
  for (const a of storedArticles) {
    console.log(` - [${a.id}] ${a.title} (${a.url})`);
  }

  const [frontierPost] = await sql`
    SELECT id, title, url, body_status, length(body_text) as body_len
    FROM articles
    WHERE url = 'https://factory.com/news/frontier-harness'
  `;
  console.log('Frontier Harness article status in DB:', frontierPost);

  await sql.end();
}

main().catch(err => {
  console.error('Failed to insert and collect Factory source:', err);
  process.exit(1);
});
