import { sql } from "@aihot/backend/db";

async function main() {
  const rows = await sql<{ id: string; name: string; kind: string; tier: string }[]>`
    SELECT id, name, kind, tier FROM sources LIMIT 20`;
  console.log('Sample sources:', rows);
  process.exit(0);
}

main().catch(console.error);
