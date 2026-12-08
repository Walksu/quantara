import { createHash, randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import {
  DAAS_PLANS,
  type DaasApiKey,
  type DaasKeyStatus,
  type DaasPlanTier,
  type DaasUsageDaily,
} from "@aihot/contracts/daas";

export interface CreateApiKeyInput {
  memberId?: string | null;
  clientName: string;
  planTier?: DaasPlanTier;
  rateLimitPerMin?: number;
  dailyQuota?: number;
  expiresAt?: Date | null;
  allowedIps?: string[] | null;
  notes?: string | null;
}

export interface ApiKeyWithRaw {
  rawKey: string;
  key: DaasApiKey;
}

interface DaasApiKeyRow {
  id: string;
  member_id: string | null;
  client_name: string;
  key_prefix: string;
  hashed_key: string;
  plan_tier: DaasPlanTier;
  status: DaasKeyStatus;
  rate_limit_per_min: number;
  daily_quota: number;
  total_calls: number;
  last_used_at: Date | null;
  expires_at: Date | null;
  allowed_ips: string[] | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

interface DaasUsageRow {
  id: string;
  key_id: string;
  usage_date: string;
  call_count: number;
  error_count: number;
  tool_breakdown: Record<string, number>;
  created_at: Date;
  updated_at: Date;
}

function toDaasApiKey(row: DaasApiKeyRow): DaasApiKey {
  return {
    id: row.id,
    memberId: row.member_id,
    clientName: row.client_name,
    keyPrefix: row.key_prefix,
    planTier: row.plan_tier,
    status: row.status,
    rateLimitPerMin: Number(row.rate_limit_per_min),
    dailyQuota: Number(row.daily_quota),
    totalCalls: Number(row.total_calls),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    allowedIps: row.allowed_ips,
    notes: row.notes,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function hashRawKey(rawKey: string): string {
  return createHash("sha256").update(rawKey.trim()).digest("hex");
}

export async function createApiKey(input: CreateApiKeyInput): Promise<ApiKeyWithRaw> {
  const plan = DAAS_PLANS[input.planTier ?? "developer"] ?? DAAS_PLANS.developer;
  const rawSecret = randomBytes(16).toString("hex");
  const rawKey = `qtr_live_${rawSecret}`;
  const keyPrefix = rawKey.slice(0, 16);
  const hashedKey = hashRawKey(rawKey);
  const id = `dkey_${randomBytes(8).toString("hex")}`;

  const rateLimit = input.rateLimitPerMin ?? plan.rateLimitPerMin;
  const quota = input.dailyQuota ?? plan.dailyQuota;

  const rows = await sql<DaasApiKeyRow[]>`
    INSERT INTO daas_api_keys (
      id, member_id, client_name, key_prefix, hashed_key,
      plan_tier, status, rate_limit_per_min, daily_quota,
      expires_at, allowed_ips, notes, created_at, updated_at
    ) VALUES (
      ${id}, ${input.memberId ?? null}, ${input.clientName.trim()}, ${keyPrefix}, ${hashedKey},
      ${plan.tier}, 'active', ${rateLimit}, ${quota},
      ${input.expiresAt ? new Date(input.expiresAt).toISOString() : null},
      ${input.allowedIps ?? null}, ${input.notes ?? null},
      NOW(), NOW()
    )
    RETURNING *
  `;

  return {
    rawKey,
    key: toDaasApiKey(rows[0]!),
  };
}

export async function verifyApiKey(rawKey: string): Promise<DaasApiKey | null> {
  if (!rawKey || typeof rawKey !== "string" || !rawKey.startsWith("qtr_live_")) {
    return null;
  }
  const hashed = hashRawKey(rawKey);
  const rows = await sql<DaasApiKeyRow[]>`
    SELECT * FROM daas_api_keys
    WHERE hashed_key = ${hashed}
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  const row = rows[0]!;

  if (row.status !== "active") return null;

  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    await sql`UPDATE daas_api_keys SET status = 'expired', updated_at = NOW() WHERE id = ${row.id}`;
    return null;
  }

  return toDaasApiKey(row);
}

export async function listApiKeys(options?: {
  memberId?: string;
  status?: string;
  planTier?: string;
  limit?: number;
}): Promise<DaasApiKey[]> {
  const limit = options?.limit ?? 50;
  const rows = await sql<DaasApiKeyRow[]>`
    SELECT * FROM daas_api_keys
    WHERE 1=1
      ${options?.memberId ? sql`AND member_id = ${options.memberId}` : sql``}
      ${options?.status ? sql`AND status = ${options.status}` : sql``}
      ${options?.planTier ? sql`AND plan_tier = ${options.planTier}` : sql``}
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map(toDaasApiKey);
}

export async function getApiKeyById(id: string): Promise<DaasApiKey | null> {
  const rows = await sql<DaasApiKeyRow[]>`
    SELECT * FROM daas_api_keys WHERE id = ${id} LIMIT 1
  `;
  if (rows.length === 0) return null;
  return toDaasApiKey(rows[0]!);
}

export async function revokeApiKey(keyId: string, memberId?: string): Promise<boolean> {
  const res = await sql`
    UPDATE daas_api_keys
    SET status = 'revoked', updated_at = NOW()
    WHERE id = ${keyId}
      ${memberId ? sql`AND member_id = ${memberId}` : sql``}
  `;
  return res.count > 0;
}

export async function updateApiKey(
  keyId: string,
  updates: {
    clientName?: string;
    planTier?: DaasPlanTier;
    status?: DaasKeyStatus;
    rateLimitPerMin?: number;
    dailyQuota?: number;
    expiresAt?: Date | null;
    notes?: string | null;
  },
): Promise<DaasApiKey | null> {
  const rows = await sql<DaasApiKeyRow[]>`
    UPDATE daas_api_keys
    SET
      client_name = COALESCE(${updates.clientName ?? null}, client_name),
      plan_tier = COALESCE(${updates.planTier ?? null}, plan_tier),
      status = COALESCE(${updates.status ?? null}, status),
      rate_limit_per_min = COALESCE(${updates.rateLimitPerMin ?? null}, rate_limit_per_min),
      daily_quota = COALESCE(${updates.dailyQuota ?? null}, daily_quota),
      expires_at = ${updates.expiresAt !== undefined ? (updates.expiresAt ? new Date(updates.expiresAt).toISOString() : null) : sql`expires_at`},
      notes = COALESCE(${updates.notes ?? null}, notes),
      updated_at = NOW()
    WHERE id = ${keyId}
    RETURNING *
  `;
  if (rows.length === 0) return null;
  return toDaasApiKey(rows[0]!);
}

export async function getTodayKeyUsage(keyId: string): Promise<{ callCount: number; errorCount: number }> {
  const rows = await sql<{ call_count: number; error_count: number }[]>`
    SELECT call_count, error_count FROM daas_usage_daily
    WHERE key_id = ${keyId} AND usage_date = CURRENT_DATE
    LIMIT 1
  `;
  if (rows.length === 0) return { callCount: 0, errorCount: 0 };
  return {
    callCount: Number(rows[0]!.call_count),
    errorCount: Number(rows[0]!.error_count),
  };
}

export async function recordKeyUsage(params: {
  keyId: string | null;
  toolName: string;
  status: "ok" | "unauthorized" | "rate_limited" | "quota_exceeded" | "error";
  durationMs?: number;
  ipHash?: string;
  userAgent?: string;
  errorCode?: string;
}): Promise<void> {
  const isOk = params.status === "ok";
  const auditId = `daudit_${randomBytes(8).toString("hex")}`;

  try {
    await sql`
      INSERT INTO daas_audit_logs (
        id, key_id, tool_name, status, duration_ms,
        client_ip_hash, user_agent, error_code, created_at
      ) VALUES (
        ${auditId}, ${params.keyId}, ${params.toolName}, ${params.status},
        ${params.durationMs ?? 0}, ${params.ipHash ?? null}::text,
        ${params.userAgent ? params.userAgent.slice(0, 250) : null}::text,
        ${params.errorCode ?? null}::text, NOW()
      )
    `;

    if (params.keyId) {
      await sql`
        UPDATE daas_api_keys
        SET total_calls = total_calls + 1, last_used_at = NOW()
        WHERE id = ${params.keyId}
      `;

      const usageId = `dusage_${randomBytes(8).toString("hex")}`;
      await sql`
        INSERT INTO daas_usage_daily (
          id, key_id, usage_date, call_count, error_count, tool_breakdown, created_at, updated_at
        ) VALUES (
          ${usageId}, ${params.keyId}, CURRENT_DATE,
          ${isOk ? 1 : 0}, ${isOk ? 0 : 1},
          jsonb_build_object(${params.toolName}::text, 1),
          NOW(), NOW()
        )
        ON CONFLICT (key_id, usage_date)
        DO UPDATE SET
          call_count = daas_usage_daily.call_count + (CASE WHEN ${isOk} THEN 1 ELSE 0 END),
          error_count = daas_usage_daily.error_count + (CASE WHEN ${isOk} THEN 0 ELSE 1 END),
          tool_breakdown = jsonb_set(
            daas_usage_daily.tool_breakdown,
            ARRAY[${params.toolName}::text],
            to_jsonb(COALESCE((daas_usage_daily.tool_breakdown->>${params.toolName}::text)::int, 0) + 1),
            true
          ),
          updated_at = NOW()
      `;
    }
  } catch (err) {
    console.error("failed to record daas usage:", err);
  }
}

// In-memory sliding window rate limiter
const rateWindows = new Map<string, { timestamps: number[] }>();

export function checkRateLimit(
  subject: string,
  limitPerMinute: number,
): { allowed: boolean; current: number; retryAfterSeconds: number } {
  const now = Date.now();
  const windowMs = 60_000;
  let entry = rateWindows.get(subject);
  if (!entry) {
    entry = { timestamps: [] };
    rateWindows.set(subject, entry);
  }

  // filter timestamps older than 1 minute
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= limitPerMinute) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfter = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, current: entry.timestamps.length, retryAfterSeconds: retryAfter };
  }

  entry.timestamps.push(now);

  if (rateWindows.size > 2000) {
    // garbage collect idle subjects
    for (const [k, v] of rateWindows.entries()) {
      if (v.timestamps.length === 0 || now - v.timestamps[v.timestamps.length - 1]! > windowMs * 5) {
        rateWindows.delete(k);
      }
    }
  }

  return { allowed: true, current: entry.timestamps.length, retryAfterSeconds: 0 };
}

export async function getDaaSOvreviewStats(): Promise<{
  totalKeys: number;
  activeKeys: number;
  todayCalls: number;
  planCounts: Record<string, number>;
  topTools: Array<{ tool: string; count: number }>;
}> {
  const [totalRes, activeRes, callsRes, plansRes] = await Promise.all([
    sql`SELECT COUNT(*)::int as count FROM daas_api_keys`,
    sql`SELECT COUNT(*)::int as count FROM daas_api_keys WHERE status = 'active'`,
    sql`SELECT COALESCE(SUM(call_count), 0)::int as count FROM daas_usage_daily WHERE usage_date = CURRENT_DATE`,
    sql`SELECT plan_tier, COUNT(*)::int as count FROM daas_api_keys GROUP BY plan_tier`,
  ]);

  const planCounts: Record<string, number> = {
    free: 0,
    developer: 0,
    team: 0,
    enterprise: 0,
  };
  for (const r of plansRes as unknown as Array<{ plan_tier: string; count: number }>) {
    planCounts[r.plan_tier] = Number(r.count);
  }

  const logs = await sql<{ tool_name: string; count: number }[]>`
    SELECT tool_name, COUNT(*)::int as count
    FROM daas_audit_logs
    WHERE created_at >= NOW() - INTERVAL '7 days'
    GROUP BY tool_name
    ORDER BY count DESC
    LIMIT 5
  `;

  return {
    totalKeys: Number(totalRes[0]?.count ?? 0),
    activeKeys: Number(activeRes[0]?.count ?? 0),
    todayCalls: Number(callsRes[0]?.count ?? 0),
    planCounts,
    topTools: logs.map((l) => ({ tool: l.tool_name, count: Number(l.count) })),
  };
}
