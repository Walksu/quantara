// Syncs all paper-only sources from industry/sources.json into PostgreSQL.
// Ensures name="quantara", interval_minutes=1440 (once daily), and paper-only feed_rules.
// Usage: node --env-file=.env scripts/sync-paper-sources.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "@aihot/backend/config";
import { closeDb, sql } from "@aihot/backend/db";
import { assertSupportedConfig } from "@aihot/backend/sources/config-keys";
import type { SourceRow } from "@aihot/backend/sources/types";

interface SeedSource {
  id: string;
  name: string;
  kind: SourceRow["kind"];
  config: Record<string, unknown>;
  tier?: string;
  first_party?: boolean;
  owner_entity_id?: string | null;
  participation_mode?: string;
  interval_minutes?: number;
  tags?: string[];
  site_fulltext?: boolean;
  syndicate_fulltext?: boolean;
  enabled?: boolean;
  feed_rules?: Record<string, unknown>;
}

const rawSources = JSON.parse(readFileSync(path.join(REPO_ROOT, "industry/sources.json"), "utf8"));
const sources: SeedSource[] = Array.isArray(rawSources) ? rawSources : rawSources.sources ?? [];
const paperSources = sources.filter((s) => s.feed_rules?.force_category === "paper");

let synced = 0;
for (const s of paperSources) {
  assertSupportedConfig(s.kind, s.config);
  const staggerMinutes = synced * 5;
  await sql`
    INSERT INTO sources (
      id, name, kind, config, tier, first_party, owner_entity_id,
      participation_mode, interval_minutes, tags, site_fulltext, syndicate_fulltext,
      enabled, next_fetch_at, feed_rules
    )
    VALUES (
      ${s.id}, ${"quantara"}, ${s.kind}, ${sql.json(s.config as never)}, ${s.tier ?? "T1"}, ${s.first_party ?? false}, ${s.owner_entity_id ?? null},
      ${s.participation_mode ?? "editorial"}, ${1440}, ${s.tags ?? []}, ${s.site_fulltext ?? false}, ${s.syndicate_fulltext ?? false},
      ${s.enabled ?? true}, now() + make_interval(mins => ${staggerMinutes}), ${sql.json((s.feed_rules ?? {}) as never)}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      kind = EXCLUDED.kind,
      config = EXCLUDED.config,
      tier = EXCLUDED.tier,
      first_party = EXCLUDED.first_party,
      owner_entity_id = EXCLUDED.owner_entity_id,
      participation_mode = EXCLUDED.participation_mode,
      interval_minutes = EXCLUDED.interval_minutes,
      tags = EXCLUDED.tags,
      site_fulltext = EXCLUDED.site_fulltext,
      syndicate_fulltext = EXCLUDED.syndicate_fulltext,
      enabled = EXCLUDED.enabled,
      next_fetch_at = EXCLUDED.next_fetch_at,
      feed_rules = EXCLUDED.feed_rules,
      updated_at = now()`;
  synced += 1;
}

console.log(`Synced ${synced} paper sources (name=quantara, interval_minutes=1440, paper-only feed_rules).`);
await closeDb();
