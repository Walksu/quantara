SELECT id, member_id, created_at, expires_at FROM member_sessions ORDER BY created_at DESC LIMIT 5;
SELECT id, key_code, tier, status, duration_days, used_by_member_id, used_at FROM license_keys ORDER BY created_at DESC LIMIT 10;
