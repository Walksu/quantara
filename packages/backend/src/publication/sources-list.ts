// Public read layer for discovering available official intelligence feeds and entities.
import { sql } from "../db.ts";

export interface PublicSourceItem {
  id: string;
  name: string;
  kind: string;
  categoryHint: string | null;
  tags: string[];
  ownerEntityId: string | null;
  articleCount: number;
  latestArticleAt: string | null;
}

export async function listPublicSources(opts: {
  q?: string | null;
  category?: string | null;
  limit?: number;
}): Promise<PublicSourceItem[]> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const q = opts.q?.trim();
  const cat = opts.category?.trim();

  let queryCond = sql``;
  if (q) {
    const lower = q.toLowerCase();
    let pattern = `%${lower}%`;
    if (lower === "hf" || lower === "huggingface" || lower === "抱抱脸") {
      pattern = "%hugging face%";
    } else if (lower === "openai" || lower === "openai blog") {
      pattern = "%openai%";
    } else if (lower === "anthropic") {
      pattern = "%anthropic%";
    } else if (lower === "deepseek") {
      pattern = "%deepseek%";
    }

    queryCond = sql`AND (
      lower(s.name) LIKE ${pattern}
      OR lower(s.id) LIKE ${pattern}
      OR lower(coalesce(s.owner_entity_id, '')) LIKE ${pattern}
      OR EXISTS (SELECT 1 FROM unnest(s.tags) t WHERE lower(t) LIKE ${pattern})
    )`;
  }

  let catCond = sql``;
  if (cat) {
    catCond = sql`AND (
      EXISTS (SELECT 1 FROM unnest(s.tags) t WHERE lower(t) = ${cat.toLowerCase()})
      OR (s.feed_rules->>'category' = ${cat})
    )`;
  }

  const rows = await sql<{
    id: string;
    name: string;
    kind: string;
    tags: string[];
    owner_entity_id: string | null;
    category_hint: string | null;
    cnt: number;
    latest_at: Date | null;
  }[]>`
    SELECT 
      s.id, s.name, s.kind, s.tags, s.owner_entity_id,
      (s.feed_rules->>'category') as category_hint,
      coalesce(stat.cnt, 0) as cnt, stat.latest_at
    FROM sources s
    LEFT JOIN (
      SELECT source_id, count(*)::int as cnt, max(timeline_at) as latest_at
      FROM publications
      WHERE visibility = 'public'
      GROUP BY source_id
    ) stat ON stat.source_id = s.id
    WHERE s.enabled = true AND s.participation_mode <> 'isolated' ${queryCond} ${catCond}
    ORDER BY stat.cnt DESC, s.name ASC
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    categoryHint: r.category_hint,
    tags: r.tags || [],
    ownerEntityId: r.owner_entity_id,
    articleCount: Number(r.cnt) || 0,
    latestArticleAt: r.latest_at?.toISOString() || null,
  }));
}
