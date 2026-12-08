-- 0079_enable_all_x_sources.sql
-- Enable all X (Twitter) sources (kind = 'x_search')

BEGIN;

UPDATE sources
SET enabled = true
WHERE kind = 'x_search' AND NOT enabled;

INSERT INTO audit_log (actor, action, subject, reason, after)
SELECT 
    'admin', 
    'source.edit', 
    'source:' || id, 
    'Enable all X sources per user request', 
    jsonb_build_object('enabled', true)
FROM sources
WHERE kind = 'x_search';

COMMIT;
