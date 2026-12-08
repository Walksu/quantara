import crypto from 'node:crypto';
import fs from 'node:fs';

const memberId = process.env.MEMBER_ID || 'mem_example';
const clientName = process.env.CLIENT_NAME || 'Team Agent';
const rawSecret = crypto.randomBytes(16).toString('hex');
const rawKey = `qtr_live_${rawSecret}`;
const keyPrefix = rawKey.slice(0, 16);
const hashedKey = crypto.createHash('sha256').update(rawKey).digest('hex');
const keyId = `dkey_${crypto.randomBytes(8).toString('hex')}`;

const sql = `
INSERT INTO daas_api_keys (
  id, member_id, client_name, key_prefix, hashed_key,
  plan_tier, status, rate_limit_per_min, daily_quota,
  expires_at, allowed_ips, notes, created_at, updated_at
) VALUES (
  '${keyId}',
  '${memberId}',
  '${clientName}',
  '${keyPrefix}',
  '${hashedKey}',
  'team',
  'active',
  300,
  50000,
  '2099-12-31 23:59:59+00',
  NULL,
  'Enterprise Team Plan Key provisioned for ${clientName}',
  NOW(),
  NOW()
) ON CONFLICT (hashed_key) DO NOTHING;
`;

fs.writeFileSync('quantara/scripts/provision-team-key.sql', sql, 'utf8');
console.log('Generated SQL for Team Key:');
console.log('Key ID:', keyId);
console.log('Member ID:', memberId);
console.log('Raw Key:', rawKey);
console.log('Plan Tier: team (300 QPM, 50,000 quota/day)');
