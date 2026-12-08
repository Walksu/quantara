// scripts/check_anthropic_config.mjs
import { sql, closeDb } from "../packages/backend/src/db.ts";

async function main() {
  const configs = await sql`
    SELECT id, name, kind, tier, interval_minutes, config, tags, participation_mode, first_party
    FROM sources
    WHERE id IN ('web-anthropic-news', 'web-anthropic-engineering')
  `;
  console.log("Configs:", JSON.stringify(configs, null, 2));
  await closeDb();
}

main().catch(console.error);
