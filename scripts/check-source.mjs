import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const existing = await sql`
    SELECT id, name, kind, config, enabled, last_fetch_at, last_error
    FROM sources
    WHERE id ILIKE '%factory%' OR name ILIKE '%factory%' OR config::text ILIKE '%factory.com%'
  `;
  console.log('Existing factory sources in DB:', existing);

  const sampleWebLists = await sql`
    SELECT id, name, kind, config
    FROM sources
    WHERE kind = 'web_list'
    LIMIT 3
  `;
  console.log('Sample web_list sources:', JSON.stringify(sampleWebLists, null, 2));

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
