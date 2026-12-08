import postgres from 'postgres';
import dotenv from 'dotenv';

dotenv.config({ path: '/home/ubuntu/quantara/.env' });
const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const sources = await sql`
    SELECT id, name, kind, tier, enabled, config->>'url' as url, config->>'feedUrl' as feed_url, config->>'channelId' as channel_id
    FROM sources
    ORDER BY id
  `;
  console.log(`Total sources in database: ${sources.length}`);
  for (const s of sources) {
    const target = s.url || s.feed_url || s.channel_id || '';
    console.log(`[${s.id}] [${s.kind}] [${s.enabled ? 'ON' : 'OFF'}] ${s.name} -> ${target}`);
  }
  await sql.end();
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
