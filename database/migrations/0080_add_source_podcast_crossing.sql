-- 0080_add_source_podcast_crossing.sql
-- Add top-tier AI podcast "十字路口 Crossing" as T1 source

BEGIN;

INSERT INTO sources (
    id, 
    name, 
    kind, 
    config, 
    tier, 
    participation_mode, 
    interval_minutes, 
    first_party, 
    tags, 
    site_fulltext, 
    syndicate_fulltext, 
    enabled,
    health,
    fail_count,
    feed_rules,
    next_fetch_at
)
VALUES (
    'rss-podcast-crossing',
    '十字路口 Crossing (Koji AI深度访谈播客)',
    'rss',
    '{"feedUrl": "https://feed.xyzfm.space/68fyjknth9hj", "_aihot": {"initialBackfillLimit": 8}}'::jsonb,
    'T1',
    'editorial',
    720,
    false,
    ARRAY['播客', '深度访谈', 'AI创业', '大佬观点'],
    false,
    false,
    true,
    'unknown',
    0,
    '{}'::jsonb,
    now()
)
ON CONFLICT (id) DO UPDATE SET
    tier = 'T1',
    enabled = true,
    config = EXCLUDED.config,
    updated_at = now();

INSERT INTO audit_log (actor, action, subject, reason, after)
VALUES (
    'admin', 
    'source.create', 
    'source:rss-podcast-crossing', 
    'Add 十字路口 Crossing as T1 podcast source', 
    jsonb_build_object('id', 'rss-podcast-crossing', 'tier', 'T1', 'kind', 'rss', 'feedUrl', 'https://feed.xyzfm.space/68fyjknth9hj')
);

COMMIT;
