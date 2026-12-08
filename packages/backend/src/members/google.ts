import { randomBytes } from "node:crypto";
import { ProxyAgent, fetch as undiciFetch } from "undici";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import type { MemberProfile } from "@aihot/contracts/pro";
import { toMemberProfile, createMemberSession, type MemberSessionOptions } from "./store.ts";

export interface GoogleUserInfo {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
}

export function getGoogleAuthUrl(state = "/"): string {
  if (!config.googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }

  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleRedirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "select_account",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string): Promise<GoogleUserInfo> {
  if (!config.googleClientId || !config.googleClientSecret) {
    throw new Error("Google OAuth credentials are not configured");
  }

  const dispatcher = config.egressProxyUrl ? new ProxyAgent(config.egressProxyUrl) : undefined;

  const body = new URLSearchParams({
    code,
    client_id: config.googleClientId,
    client_secret: config.googleClientSecret,
    redirect_uri: config.googleRedirectUri,
    grant_type: "authorization_code",
  });

  const tokenRes = await undiciFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    dispatcher,
  });

  if (!tokenRes.ok) {
    const errorText = await tokenRes.text();
    throw new Error(`Google token exchange failed (${tokenRes.status}): ${errorText}`);
  }

  const tokens = (await tokenRes.json()) as { access_token?: string; id_token?: string };
  if (!tokens.access_token) {
    throw new Error("No access_token returned by Google");
  }

  const userRes = await undiciFetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
    },
    dispatcher,
  });

  if (!userRes.ok) {
    const errorText = await userRes.text();
    throw new Error(`Google userinfo fetch failed (${userRes.status}): ${errorText}`);
  }

  const userInfo = (await userRes.json()) as GoogleUserInfo;
  if (!userInfo.sub) {
    throw new Error("Invalid Google userinfo: missing sub");
  }

  return userInfo;
}

export async function authenticateWithGoogle(
  userInfo: GoogleUserInfo,
  meta?: MemberSessionOptions
): Promise<{
  member: MemberProfile;
  sessionToken: string;
  isNewUser: boolean;
}> {
  const { sub, email, name, picture } = userInfo;

  // 1. Check if user with this google_id already exists
  const [existingByGoogle] = await sql<any[]>`
    SELECT id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    FROM members
    WHERE google_id = ${sub}
    LIMIT 1
  `;

  if (existingByGoogle) {
    const sessionToken = await createMemberSession(existingByGoogle.id, meta);

    const [updated] = await sql<any[]>`
      UPDATE members
      SET 
        avatar_url = coalesce(${picture || null}, avatar_url),
        email = coalesce(email, ${email || null}),
        updated_at = now()
      WHERE id = ${existingByGoogle.id}
      RETURNING id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
    `;

    return {
      member: toMemberProfile(updated || existingByGoogle),
      sessionToken,
      isNewUser: false,
    };
  }

  // 2. Check if a user with this email exists
  if (email) {
    const [existingByEmail] = await sql<any[]>`
      SELECT id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
      FROM members
      WHERE email = ${email}
      LIMIT 1
    `;

    if (existingByEmail) {
      const sessionToken = await createMemberSession(existingByEmail.id, meta);

      const [updated] = await sql<any[]>`
        UPDATE members
        SET 
          google_id = ${sub},
          avatar_url = coalesce(${picture || null}, avatar_url),
          updated_at = now()
        WHERE id = ${existingByEmail.id}
        RETURNING id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
      `;

      return {
        member: toMemberProfile(updated || existingByEmail),
        sessionToken,
        isNewUser: false,
      };
    }
  }

  // 3. New user registration
  const id = `mem_${randomBytes(8).toString("hex")}`;
  const nickname = name?.trim() || (email ? email.split("@")[0] : null) || `量子基态读者 #${id.slice(-4)}`;

  const [created] = await sql<any[]>`
    INSERT INTO members (id, google_id, email, nickname, avatar_url, tier, valid_until, created_at, updated_at)
    VALUES (${id}, ${sub}, ${email || null}, ${nickname}, ${picture || null}, 'free', null, now(), now())
    RETURNING id, wechat_openid, wechat_unionid, google_id, email, nickname, avatar_url, tier, valid_until, session_token, created_at, updated_at
  `;

  const sessionToken = await createMemberSession(id, meta);

  return {
    member: toMemberProfile(created),
    sessionToken,
    isNewUser: true,
  };
}
