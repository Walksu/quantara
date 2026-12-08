-- Align Frontier X Scholar Radar with DAIR.AI 10 Topics + 155 S/A/B Weighted Accounts

ALTER TABLE frontier_scholar_watchlist
  ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'A' CHECK (tier IN ('S', 'A', 'B')),
  ADD COLUMN IF NOT EXISTS topic_hint text,
  ADD COLUMN IF NOT EXISTS reading_list_hint text,
  ADD COLUMN IF NOT EXISTS source_group_id text;

ALTER TABLE frontier_candidates
  ADD COLUMN IF NOT EXISTS x_weighted_score numeric(8, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS x_s_tier_hits integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS topic_hints text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reading_list_hints text[] NOT NULL DEFAULT '{}';
