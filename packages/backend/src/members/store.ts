import { randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import type {
  LicenseKeyCreateInput,
  LicenseKeyItem,
  LicenseKeyListResponse,
  MemberProfile,
  MemberTier,
  RedeemKeyResponse,
  WechatPollResponse,
  WechatQrResponse,
} from "@aihot/contracts/pro";
import type { ProductInsightDetail } from "@aihot/contracts/products";

export const MEMBER_COOKIE = "quantara_member_token";
export const MEMBER_COOKIE_DAYS = 90;

interface MemberDbRow {
  id: string;
  wechat_openid: string | null;
  wechat_unionid: string | null;
  google_id: string | null;
  email: string | null;
  nickname: string;
  avatar_url: string | null;
  tier: MemberTier;
  valid_until: Date | null;
  session_token: string | null;
  created_at: Date;
  updated_at: Date;
}

interface LicenseKeyDbRow {
  id: string;
  key_code: string;
  tier: "pro_personal" | "pro_team";
  valid_days: number;
  status: "unused" | "used" | "revoked";
  max_seats: number;
  used_seats: number;
  redeemed_by: string | null;
  note: string | null;
  created_at: Date;
  redeemed_at: Date | null;
}

const KEY_CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateKeyCode(): string {
  let g1 = "";
  let g2 = "";
  for (let i = 0; i < 4; i++) {
    g1 += KEY_CHARSET[Math.floor(Math.random() * KEY_CHARSET.length)];
    g2 += KEY_CHARSET[Math.floor(Math.random() * KEY_CHARSET.length)];
  }
  return `QTR-PRO-${g1}-${g2}`;
}

export function toMemberProfile(row: MemberDbRow): MemberProfile {
  const now = Date.now();
  const validUntilTime = row.valid_until ? new Date(row.valid_until).getTime() : 0;
  const isPro = row.tier !== "free" && validUntilTime > now;
  const remainingDays = isPro
    ? Math.max(0, Math.ceil((validUntilTime - now) / (86400 * 1000)))
    : 0;

  return {
    id: row.id,
    nickname: row.nickname,
    avatarUrl: row.avatar_url,
    tier: row.tier,
    validUntil: row.valid_until ? row.valid_until.toISOString() : null,
    isPro,
    remainingDays,
    hasWechatBound: Boolean(row.wechat_openid),
    hasGoogleBound: Boolean(row.google_id),
    email: row.email || null,
  };
}

function toLicenseKeyItem(row: LicenseKeyDbRow): LicenseKeyItem {
  return {
    id: row.id,
    keyCode: row.key_code,
    tier: row.tier,
    validDays: row.valid_days,
    status: row.status,
    maxSeats: row.max_seats,
    usedSeats: row.used_seats,
    redeemedBy: row.redeemed_by,
    note: row.note,
    createdAt: row.created_at.toISOString(),
    redeemedAt: row.redeemed_at ? row.redeemed_at.toISOString() : null,
  };
}

export interface MemberSessionOptions {
  userAgent?: string;
  ipAddress?: string;
  expiresInDays?: number;
}

export async function createMemberSession(
  memberId: string,
  options?: MemberSessionOptions
): Promise<string> {
  const token = `qtr_${randomBytes(24).toString("base64url")}`;
  const sessId = `sess_${randomBytes(12).toString("hex")}`;
  const days = options?.expiresInDays || MEMBER_COOKIE_DAYS;

  try {
    await sql`
      INSERT INTO member_sessions (id, member_id, token, user_agent, ip_address, expires_at, last_used_at)
      VALUES (
        ${sessId},
        ${memberId},
        ${token},
        ${options?.userAgent || null},
        ${options?.ipAddress || null},
        now() + (${days} || ' days')::interval,
        now()
      )
    `;
  } catch (err: any) {
    // If member_sessions table is pending migration, log warning and continue
    console.warn("createMemberSession fallback:", err.message);
  }

  // Keep members.session_token synchronized with latest token for backward compatibility
  await sql`
    UPDATE members
    SET session_token = ${token}, updated_at = now()
    WHERE id = ${memberId}
  `.catch(() => {});

  return token;
}

export async function revokeMemberSession(token: string): Promise<void> {
  if (!token || !token.trim()) return;
  const clean = token.trim();
  try {
    await sql`DELETE FROM member_sessions WHERE token = ${clean}`;
  } catch {}
  await sql`UPDATE members SET session_token = NULL WHERE session_token = ${clean}`.catch(() => {});
}

export async function getMemberByToken(token: string | undefined): Promise<MemberProfile | null> {
  if (!token || !token.trim()) return null;
  const clean = token.trim();

  // 1. Check member_sessions table first
  try {
    const [sessionRow] = await sql<{ member_id: string }[]>`
      SELECT member_id
      FROM member_sessions
      WHERE token = ${clean} AND expires_at > now()
      LIMIT 1
    `;

    if (sessionRow) {
      // Refresh last_used_at in background
      sql`UPDATE member_sessions SET last_used_at = now() WHERE token = ${clean}`.catch(() => {});
      return getMemberById(sessionRow.member_id);
    }
  } catch {
    // Table not created or query error, fall through to fallback
  }

  // 2. Fallback to members.session_token
  const [row] = await sql<MemberDbRow[]>`
    SELECT id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    FROM members
    WHERE session_token = ${clean}
    LIMIT 1
  `;

  if (row) {
    // Auto-migrate legacy token into member_sessions
    const sessId = `sess_${randomBytes(12).toString("hex")}`;
    sql`
      INSERT INTO member_sessions (id, member_id, token, expires_at, last_used_at)
      VALUES (${sessId}, ${row.id}, ${clean}, now() + interval '90 days', now())
      ON CONFLICT (token) DO NOTHING
    `.catch(() => {});
    return toMemberProfile(row);
  }

  return null;
}

export async function getMemberById(id: string): Promise<MemberProfile | null> {
  const [row] = await sql<MemberDbRow[]>`
    SELECT id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    FROM members
    WHERE id = ${id}
    LIMIT 1
  `;
  return row ? toMemberProfile(row) : null;
}

export async function createAnonymousMember(): Promise<{ profile: MemberProfile; sessionToken: string }> {
  const id = `mem_${randomBytes(8).toString("hex")}`;
  const nickname = `极客读者 #${id.slice(-4)}`;

  const [row] = await sql<MemberDbRow[]>`
    INSERT INTO members (id, nickname, tier, valid_until)
    VALUES (${id}, ${nickname}, 'free', null)
    RETURNING id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
  `;

  const sessionToken = await createMemberSession(id);
  return { profile: toMemberProfile(row), sessionToken };
}

export async function createLicenseKeys(input: LicenseKeyCreateInput): Promise<LicenseKeyItem[]> {
  const tier = input.tier === "pro_team" ? "pro_team" : "pro_personal";
  const validDays = Number.isInteger(input.validDays) && input.validDays! > 0 ? input.validDays! : 365;
  const count = Math.max(1, Math.min(100, input.count || 1));
  const maxSeats = input.maxSeats && input.maxSeats > 0 ? input.maxSeats : tier === "pro_team" ? 5 : 1;
  const note = input.note?.trim() || null;

  const createdRows: LicenseKeyDbRow[] = [];

  for (let i = 0; i < count; i++) {
    const id = `key_${randomBytes(8).toString("hex")}`;
    const keyCode = generateKeyCode();

    const [row] = await sql<LicenseKeyDbRow[]>`
      INSERT INTO license_keys (id, key_code, tier, valid_days, status, max_seats, used_seats, note)
      VALUES (${id}, ${keyCode}, ${tier}, ${validDays}, 'unused', ${maxSeats}, 0, ${note})
      RETURNING id, key_code, tier, valid_days, status, max_seats, used_seats, redeemed_by, note, created_at, redeemed_at
    `;
    if (row) createdRows.push(row);
  }

  return createdRows.map(toLicenseKeyItem);
}

export async function listLicenseKeys(params?: {
  status?: string;
  tier?: string;
  limit?: number;
  page?: number;
}): Promise<LicenseKeyListResponse> {
  const page = Math.max(1, params?.page || 1);
  const limit = Math.max(1, Math.min(100, params?.limit || 50));
  const offset = (page - 1) * limit;

  const status = params?.status && ["unused", "used", "revoked"].includes(params.status) ? params.status : null;
  const tier = params?.tier && ["pro_personal", "pro_team"].includes(params.tier) ? params.tier : null;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count
    FROM license_keys
    WHERE (${status}::text IS NULL OR status = ${status})
      AND (${tier}::text IS NULL OR tier = ${tier})
  `;
  const total = Number(count);

  const rows = await sql<LicenseKeyDbRow[]>`
    SELECT id, key_code, tier, valid_days, status, max_seats, used_seats, redeemed_by, note, created_at, redeemed_at
    FROM license_keys
    WHERE (${status}::text IS NULL OR status = ${status})
      AND (${tier}::text IS NULL OR tier = ${tier})
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return {
    items: rows.map(toLicenseKeyItem),
    total,
  };
}

export async function revokeLicenseKey(id: string): Promise<boolean> {
  const res = await sql`
    UPDATE license_keys
    SET status = 'revoked'
    WHERE id = ${id}
  `;
  return res.count > 0;
}

export async function redeemLicenseKey(params: {
  keyCode: string;
  memberId?: string;
  sessionToken?: string;
}): Promise<RedeemKeyResponse> {
  const rawCode = params.keyCode.trim().toUpperCase();
  if (!rawCode) {
    throw new Error("请输入有效的 16 位激活授权码");
  }

  // 1. Check license key
  const [keyRow] = await sql<LicenseKeyDbRow[]>`
    SELECT id, key_code, tier, valid_days, status, max_seats, used_seats, redeemed_by, note, created_at, redeemed_at
    FROM license_keys
    WHERE key_code = ${rawCode}
    LIMIT 1
  `;

  if (!keyRow) {
    throw new Error("激活码不存在，请检查后重新输入");
  }
  if (keyRow.status === "revoked") {
    throw new Error("该激活码已被撤销或作废");
  }
  if (keyRow.status === "used" || keyRow.used_seats >= keyRow.max_seats) {
    throw new Error("该激活码已达到最大兑换上限，已被全部使用");
  }

  // 2. Resolve member
  let member: MemberDbRow | null = null;
  let activeToken = params.sessionToken?.trim();

  if (params.memberId) {
    const [found] = await sql<MemberDbRow[]>`
      SELECT id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
      FROM members WHERE id = ${params.memberId} LIMIT 1
    `;
    if (found) member = found;
  } else if (activeToken) {
    const [found] = await sql<MemberDbRow[]>`
      SELECT id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
      FROM members WHERE session_token = ${activeToken} LIMIT 1
    `;
    if (found) member = found;
  }

  if (!member) {
    const created = await createAnonymousMember();
    const [found] = await sql<MemberDbRow[]>`
      SELECT id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
      FROM members WHERE id = ${created.profile.id} LIMIT 1
    `;
    member = found;
    activeToken = created.sessionToken;
  }

  if (!activeToken) {
    activeToken = member.session_token || `qtr_${randomBytes(24).toString("base64url")}`;
  }

  // 3. Compute extended validity
  const now = Date.now();
  const currentExpiry = member.valid_until ? new Date(member.valid_until).getTime() : 0;
  const baseTime = currentExpiry > now ? currentExpiry : now;
  const newValidUntil = new Date(baseTime + keyRow.valid_days * 86400 * 1000);

  // Determine new tier
  const newTier: MemberTier =
    member.tier === "pro_team" || keyRow.tier === "pro_team" ? "pro_team" : "pro_personal";

  // 4. Update key usage
  const nextUsedSeats = keyRow.used_seats + 1;
  const nextStatus = nextUsedSeats >= keyRow.max_seats ? "used" : "unused";

  await sql`
    UPDATE license_keys
    SET
      used_seats = ${nextUsedSeats},
      status = ${nextStatus},
      redeemed_by = coalesce(redeemed_by, ${member.id}),
      redeemed_at = coalesce(redeemed_at, now())
    WHERE id = ${keyRow.id}
  `;

  // 5. Update member
  const [updatedMember] = await sql<MemberDbRow[]>`
    UPDATE members
    SET
      tier = ${newTier},
      valid_until = ${newValidUntil},
      session_token = ${activeToken},
      updated_at = now()
    WHERE id = ${member.id}
    RETURNING id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
  `;

  // 6. Auto upgrade DaaS API Keys to team tier if member upgraded to pro_team
  if (newTier === "pro_team") {
    await sql`
      UPDATE daas_api_keys
      SET plan_tier = 'team', rate_limit_per_min = 300, daily_quota = 50000, updated_at = now()
      WHERE member_id = ${member.id} AND plan_tier IN ('free', 'developer')
    `.catch(() => {});
  }

  return {
    success: true,
    member: toMemberProfile(updatedMember),
    sessionToken: activeToken,
    message: `兑换成功！已为您开通 ${keyRow.tier === "pro_team" ? "企业团队版" : "个人专业版"}，有效期至 ${newValidUntil.toLocaleDateString("zh-CN")}`,
  };
}

// ---------------------------------------------------------------------------
// WeChat Ticket Management (Scan Simulation & Future OAuth integration)
// ---------------------------------------------------------------------------

interface WechatTicketEntry {
  ticket: string;
  memberId?: string;
  sessionToken?: string;
  status: "pending" | "confirmed" | "expired";
  createdAt: number;
  expiresAt: number;
}

const ticketStore = new Map<string, WechatTicketEntry>();

// Purge expired tickets periodically
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of ticketStore.entries()) {
    if (v.expiresAt <= now) ticketStore.delete(k);
  }
}, 60_000).unref();

export function createWechatLoginTicket(): WechatQrResponse {
  const ticket = `wx_t_${randomBytes(16).toString("hex")}`;
  const now = Date.now();
  const expiresInSeconds = 300; // 5 minutes

  ticketStore.set(ticket, {
    ticket,
    status: "pending",
    createdAt: now,
    expiresAt: now + expiresInSeconds * 1000,
  });

  return {
    ticket,
    qrUrl: `/api/site/auth/wechat/qr-svg?ticket=${ticket}`,
    expiresInSeconds,
  };
}

export async function pollWechatLoginTicket(ticket: string): Promise<WechatPollResponse> {
  const entry = ticketStore.get(ticket);
  if (!entry || entry.expiresAt <= Date.now()) {
    return { status: "expired" };
  }

  if (entry.status === "confirmed" && entry.memberId && entry.sessionToken) {
    const profile = await getMemberById(entry.memberId);
    if (profile) {
      return {
        status: "confirmed",
        member: profile,
        sessionToken: entry.sessionToken,
      };
    }
  }

  return { status: "pending" };
}

export async function confirmWechatLogin(
  ticket: string,
  wechatInfo?: { openid?: string; nickname?: string; avatarUrl?: string },
  meta?: { userAgent?: string; ipAddress?: string }
): Promise<boolean> {
  const entry = ticketStore.get(ticket);
  if (!entry || entry.expiresAt <= Date.now()) return false;

  const openid = wechatInfo?.openid || `wx_mock_${randomBytes(6).toString("hex")}`;
  const nickname = wechatInfo?.nickname || `微信读者 #${openid.slice(-4)}`;
  const avatarUrl = wechatInfo?.avatarUrl || null;

  // Find or create member by openid
  let [member] = await sql<MemberDbRow[]>`
    SELECT id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    FROM members
    WHERE wechat_openid = ${openid}
    LIMIT 1
  `;

  if (member) {
    [member] = await sql<MemberDbRow[]>`
      UPDATE members
      SET
        nickname = coalesce(${nickname}, nickname),
        avatar_url = coalesce(${avatarUrl}, avatar_url),
        updated_at = now()
      WHERE id = ${member.id}
      RETURNING id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    `;
  } else {
    const id = `mem_${randomBytes(8).toString("hex")}`;
    [member] = await sql<MemberDbRow[]>`
      INSERT INTO members (id, wechat_openid, nickname, avatar_url, tier)
      VALUES (${id}, ${openid}, ${nickname}, ${avatarUrl}, 'free')
      RETURNING id, wechat_openid, wechat_unionid, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    `;
  }

  const sessionToken = await createMemberSession(member.id, meta);

  entry.status = "confirmed";
  entry.memberId = member.id;
  entry.sessionToken = sessionToken;

  return true;
}

// ---------------------------------------------------------------------------
// Paywall Content Sanitization Helper
// ---------------------------------------------------------------------------

/**
 * Truncates HTML content cleanly at the end of the second or third paragraph for paywall gating.
 */
export function truncateHtmlForPaywall(html: string): string {
  if (!html) return "";
  // Look for closing </p> tags
  const matches = [...html.matchAll(/<\/p>/gi)];
  if (matches.length >= 2) {
    const secondParagraphEnd = matches[Math.min(1, matches.length - 1)].index! + 4;
    return html.slice(0, secondParagraphEnd);
  }
  // Fallback: character cutoff with ellipsis
  if (html.length > 500) {
    return `${html.slice(0, 500)}...`;
  }
  return html;
}

export function sanitizeProductDetailForPaywall(
  item: ProductInsightDetail,
  isPro: boolean
): ProductInsightDetail {
  if (!item.isProExclusive || isPro) {
    return item;
  }

  return {
    ...item,
    contentMarkdown: "", // Strip markdown completely to prevent client-side inspect bypass
    contentHtml: truncateHtmlForPaywall(item.contentHtml),
  };
}
