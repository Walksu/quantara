// Authentication & Key Management for Agentic Control Gateway
import { sql } from "../db.ts";
import { newUuid, newShortId, sha256 } from "../lib/ids.ts";
import type { ControlPrincipal, ControlScope } from "@aihot/contracts/control";

export function hasScope(principal: ControlPrincipal, requiredScope: ControlScope): boolean {
  if (principal.isMaster) return true;
  if (principal.scopes.includes("admin:full")) return true;
  return principal.scopes.includes(requiredScope);
}

export async function verifyControlToken(
  rawToken: string,
  clientIp?: string
): Promise<ControlPrincipal | null> {
  const token = rawToken.trim();
  if (!token) return null;

  // 1. Check Master Control Token from Environment (QUANTARA_CONTROL_TOKEN)
  const masterToken = process.env.QUANTARA_CONTROL_TOKEN;
  if (masterToken && token === masterToken) {
    return {
      keyId: null,
      name: "Master Environment Controller",
      scopes: ["admin:full"],
      isMaster: true,
      rateLimitPerMin: 1000,
    };
  }

  // 2. Check Database Keys (control_api_keys)
  const keyHash = sha256(token);
  const rows = await sql<
    Array<{
      id: string;
      name: string;
      scopes: string[];
      ip_whitelist: string[] | null;
      rate_limit_per_min: number;
      is_active: boolean;
    }>
  >`
    SELECT id, name, scopes, ip_whitelist, rate_limit_per_min, is_active
    FROM control_api_keys
    WHERE key_hash = ${keyHash} AND is_active = TRUE
    LIMIT 1
  `;

  const found = rows[0];
  if (!found) return null;

  // IP Whitelist Check (if configured)
  if (clientIp && found.ip_whitelist && found.ip_whitelist.length > 0) {
    const allowed = found.ip_whitelist.some((ip) => ip === clientIp || ip === "0.0.0.0/0");
    if (!allowed) {
      return null;
    }
  }

  // Asynchronously record last_used_at
  sql`UPDATE control_api_keys SET last_used_at = now() WHERE id = ${found.id}`.catch(() => {});

  return {
    keyId: found.id,
    name: found.name,
    scopes: found.scopes as ControlScope[],
    isMaster: false,
    rateLimitPerMin: found.rate_limit_per_min,
  };
}

export async function createControlApiKey(input: {
  name: string;
  scopes?: ControlScope[];
  ipWhitelist?: string[];
  rateLimitPerMin?: number;
}): Promise<{ rawKey: string; keyId: string; name: string; scopes: ControlScope[] }> {
  const secretPart = newShortId(24);
  const rawKey = `qnt_ctrl_${secretPart}`;
  const keyHash = sha256(rawKey);
  const keyPrefix = rawKey.slice(0, 16);
  const id = `ck_${newUuid().replace(/-/g, "").slice(0, 16)}`;
  const scopes: ControlScope[] = input.scopes && input.scopes.length > 0 ? input.scopes : (["admin:full"] as ControlScope[]);
  const rateLimit = input.rateLimitPerMin ?? 120;
  const ipWhitelist = input.ipWhitelist ?? null;

  await sql`
    INSERT INTO control_api_keys (
      id, name, key_prefix, key_hash, scopes, ip_whitelist, rate_limit_per_min, is_active, created_at
    ) VALUES (
      ${id}, ${input.name}, ${keyPrefix}, ${keyHash}, ${scopes}, ${ipWhitelist}, ${rateLimit}, TRUE, now()
    )
  `;

  return {
    rawKey,
    keyId: id,
    name: input.name,
    scopes,
  };
}

export async function listControlApiKeys(): Promise<
  Array<{
    id: string;
    name: string;
    keyPrefix: string;
    scopes: ControlScope[];
    rateLimitPerMin: number;
    isActive: boolean;
    createdAt: string;
    lastUsedAt: string | null;
  }>
> {
  const rows = await sql<
    Array<{
      id: string;
      name: string;
      key_prefix: string;
      scopes: string[];
      rate_limit_per_min: number;
      is_active: boolean;
      created_at: Date;
      last_used_at: Date | null;
    }>
  >`
    SELECT id, name, key_prefix, scopes, rate_limit_per_min, is_active, created_at, last_used_at
    FROM control_api_keys
    ORDER BY created_at DESC
  `;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.key_prefix,
    scopes: r.scopes as ControlScope[],
    rateLimitPerMin: r.rate_limit_per_min,
    isActive: r.is_active,
    createdAt: r.created_at.toISOString(),
    lastUsedAt: r.last_used_at ? r.last_used_at.toISOString() : null,
  }));
}

export async function revokeControlApiKey(keyId: string): Promise<boolean> {
  const res = await sql`
    UPDATE control_api_keys
    SET is_active = FALSE
    WHERE id = ${keyId}
  `;
  return res.count > 0;
}

export async function toggleControlApiKey(keyId: string, isActive: boolean): Promise<boolean> {
  const res = await sql`
    UPDATE control_api_keys
    SET is_active = ${isActive}
    WHERE id = ${keyId}
  `;
  return res.count > 0;
}
