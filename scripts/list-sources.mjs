import { sql } from '@aihot/backend/db';

async function main() {
  const sources = await sql`
    SELECT id, name, kind, tier, enabled, config->>'url' as url, config->>'channelId' as channel_id, config->>'feedUrl' as feed_url
    FROM sources
    ORDER BY id
  `;
  console.log('Total sources in DB:', sources.length);
  for (const s of sources) {
    console.log(`- [${s.id}] [${s.kind}] [${s.enabled ? 'ON' : 'OFF'}] ${s.name} (url: ${s.url || s.feed_url || s.channel_id})`);
  }
  await sql.end();
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
