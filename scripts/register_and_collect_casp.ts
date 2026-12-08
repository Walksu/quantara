// Register Cambridge CASP source in database and trigger immediate collection
import { sql } from "@aihot/backend/db";
import { collectSource } from "@aihot/backend/sources/collect";

async function main() {
  console.log("Registering Cambridge CASP source in database...");

  const sourceConfig = {
    feedUrl: "http://127.0.0.1:3001/feeds/casp.xml",
    _aihot: {
      initialBackfillLimit: 8,
    },
  };

  const tags = ["智库", "研报", "安全治理"];

  await sql`
    INSERT INTO sources (
      id, name, kind, config, tier, first_party, owner_entity_id,
      participation_mode, interval_minutes, site_fulltext, syndicate_fulltext,
      enabled, tags, next_fetch_at, updated_at
    ) VALUES (
      'rss-cambridge-casp',
      'Cambridge CASP (AI Science & Policy)',
      'rss',
      ${sql.json(sourceConfig)},
      'T1',
      true,
      'cambridge_casp',
      'editorial',
      180,
      true,
      false,
      true,
      ${tags}::text[],
      now(),
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      config = EXCLUDED.config,
      tier = EXCLUDED.tier,
      name = EXCLUDED.name,
      enabled = true,
      next_fetch_at = now(),
      updated_at = now()
  `;

  console.log("Source successfully upserted into sources table.");
  console.log("Triggering collection now...");

  const result = await collectSource("rss-cambridge-casp");
  console.log("Collection completed with result:", result);

  process.exit(0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
