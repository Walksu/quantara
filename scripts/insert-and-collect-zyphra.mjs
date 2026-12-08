import postgres from 'postgres';
import { collectSource } from './packages/backend/src/sources/collect.ts';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('Inserting source: web-zyphra-research into sources table...');

  const sourceConfig = {
    url: 'https://zyphra.com/our-work',
    itemSelector: 'a[href*="/our-work/"]',
    titleSelector: 'h3',
    allowUrlPrefixes: ['https://zyphra.com/our-work/'],
    denyUrlPrefixes: ['https://zyphra.com/our-work#', 'https://zyphra.com/our-work?'],
    _aihot: {
      initialBackfillLimit: 25
    }
  };

  const tags = ['SSM', 'Mamba架构', '混合注意力', '小模型', '高效推理', 'MoE', '端侧模型'];

  await sql`
    INSERT INTO sources (
      id, name, kind, config, tags, tier, participation_mode, interval_minutes,
      enabled, health, first_party, created_at, updated_at
    ) VALUES (
      'web-zyphra-research',
      'Zyphra AI Research (SSM/Mamba & Small Foundation Models)',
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

  console.log('Source web-zyphra-research registered successfully.');

  console.log('Running collectSource for web-zyphra-research...');
  const result = await collectSource('web-zyphra-research', { force: true });
  console.log('Collect result:', result);

  const storedArticles = await sql`
    SELECT id, title, url, created_at
    FROM articles
    WHERE source_id = 'web-zyphra-research'
    ORDER BY created_at DESC
  `;

  console.log(`Stored ${storedArticles.length} articles from Zyphra AI Research:`);
  for (const a of storedArticles.slice(0, 10)) {
    console.log(` - [${a.id}] ${a.title} (${a.url})`);
  }

  await sql.end();
  process.exit(0);
}

main().catch(err => {
  console.error('Failed to insert and collect Zyphra source:', err);
  process.exit(1);
});
