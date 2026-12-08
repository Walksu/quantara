import { sql } from "../db.ts";
import { proxiedImage } from "../media/imgproxy.ts";
import { SOURCE_FOLLOWING_LIMITS } from "@aihot/contracts/sources";
import { getMemberById } from "./store.ts";
import type {
  MemberSourceItem,
  MemberSourcePreferencesResponse,
  MemberSourceState,
  UpdateSourcePreferenceResponse,
  BatchUpdateSourcePreferencesResponse,
} from "@aihot/contracts/sources";

export async function getMemberSourcePreferences(
  memberId: string | null
): Promise<MemberSourcePreferencesResponse> {
  const member = memberId ? await getMemberById(memberId) : null;
  const isTeam = member?.tier === "pro_team";
  const isPro = Boolean(member?.isPro || isTeam);
  const tier: "free" | "pro_personal" | "pro_team" = isTeam ? "pro_team" : isPro ? "pro_personal" : "free";
  const maxFollowing = SOURCE_FOLLOWING_LIMITS[tier];
  const allowCustomRules = isPro;
  interface DbSourceRow {
    id: string;
    name: string;
    kind: string;
    tier: string;
    participation_mode: string;
    first_party: boolean;
    icon_url: string | null;
    article_count: string | number;
    latest_article_at: Date | null;
    feed_rules: Record<string, unknown> | null;
    state: string | null;
    custom_rules: Record<string, unknown> | null;
  }

  const rows = await sql<DbSourceRow[]>`
    SELECT 
      s.id,
      s.name,
      s.kind,
      s.tier,
      s.participation_mode,
      s.first_party,
      s.icon_url,
      s.feed_rules,
      coalesce(stats.cnt, 0) as article_count,
      stats.latest_at as latest_article_at,
      msp.state,
      msp.custom_rules
    FROM sources s
    LEFT JOIN (
      SELECT source_id, count(*) as cnt, max(timeline_at) as latest_at
      FROM publications
      WHERE visibility = 'public'
      GROUP BY source_id
    ) stats ON stats.source_id = s.id
    LEFT JOIN member_source_preferences msp 
      ON msp.source_id = s.id AND msp.member_id = ${memberId ?? "none"}
    WHERE s.enabled = true
    ORDER BY 
      CASE WHEN s.tier = 'T1' THEN 1 WHEN s.tier = 'T1_5' THEN 2 WHEN s.tier = 'T2' THEN 3 ELSE 4 END,
      coalesce(stats.cnt, 0) DESC,
      s.name ASC
  `;

  const sources: MemberSourceItem[] = [];
  const followingIds: string[] = [];
  const mutedIds: string[] = [];

  for (const r of rows) {
    const rawState = r.state as MemberSourceState | null;
    const state: MemberSourceState =
      rawState === "following" || rawState === "muted" ? rawState : "default";

    if (state === "following") followingIds.push(r.id);
    if (state === "muted") mutedIds.push(r.id);

    sources.push({
      id: r.id,
      name: r.name,
      kind: r.kind,
      tier: r.tier,
      participationMode: r.participation_mode,
      firstParty: r.first_party,
      iconUrl: proxiedImage(r.icon_url, "avatar"),
      articleCount: Number(r.article_count) || 0,
      latestArticleAt: r.latest_article_at?.toISOString() || null,
      state,
      feedRules: (r.feed_rules as any) || undefined,
      customRules: (r.custom_rules as any) || undefined,
    });
  }

  return {
    sources,
    followingIds,
    mutedIds,
    followingCount: followingIds.length,
    mutedCount: mutedIds.length,
    maxFollowing,
    canFollowMore: followingIds.length < maxFollowing,
    tier,
    allowCustomRules,
  };
}

export async function setMemberSourcePreference(
  memberId: string,
  sourceId: string,
  state?: MemberSourceState,
  customRules?: any
): Promise<UpdateSourcePreferenceResponse> {
  const [source] = await sql<{ id: string }[]>`
    SELECT id FROM sources WHERE id = ${sourceId} AND enabled = true
  `;
  if (!source) {
    throw new Error(`信源 "${sourceId}" 不存在或已被停用`);
  }

  const member = await getMemberById(memberId);
  const isTeam = member?.tier === "pro_team";
  const isPro = Boolean(member?.isPro || isTeam);
  const tier: "free" | "pro_personal" | "pro_team" = isTeam ? "pro_team" : isPro ? "pro_personal" : "free";
  const maxFollowing = SOURCE_FOLLOWING_LIMITS[tier];

  // 1. Gating custom filtering rules (Exclusive for PRO members)
  const hasCustomRulesInput =
    customRules !== undefined &&
    customRules !== null &&
    typeof customRules === "object" &&
    Object.values(customRules).some((v) => v !== undefined && (Array.isArray(v) ? v.length > 0 : !!v));
  if (hasCustomRulesInput && !isPro) {
    throw new Error("信源高级分流与分类过滤属于 PRO 会员专属特权，请先升级会员后解锁。");
  }

  // 2. Gating following quota
  if (state === "following") {
    const [existingFollow] = await sql<{ state: string }[]>`
      SELECT state FROM member_source_preferences WHERE member_id = ${memberId} AND source_id = ${sourceId}
    `;
    if (existingFollow?.state !== "following") {
      const [currentFollow] = await sql<{ count: string }[]>`
        SELECT count(*) as count FROM member_source_preferences WHERE member_id = ${memberId} AND state = 'following'
      `;
      const currentCount = Number(currentFollow?.count || 0);
      if (currentCount >= maxFollowing) {
        if (tier === "free") {
          throw new Error(
            `普通读者最多可关注 ${maxFollowing} 家信源（当前已达上限 ${currentCount}/${maxFollowing}）。升级为 PRO 会员即可解锁关注 50 家信源及定制分流规则！`
          );
        } else if (tier === "pro_personal") {
          throw new Error(
            `个人专业版最多可关注 ${maxFollowing} 家信源（当前已达上限 ${currentCount}/${maxFollowing}）。升级为企业团队版即可享无限制信源全量关注！`
          );
        }
      }
    }
  }

  const [existing] = await sql<{ state: string; custom_rules: Record<string, unknown> }[]>`
    SELECT state, custom_rules FROM member_source_preferences WHERE member_id = ${memberId} AND source_id = ${sourceId}
  `;

  const finalState = state ?? (existing?.state as MemberSourceState) ?? "default";
  const finalRules = customRules !== undefined ? customRules : (existing?.custom_rules ?? {});
  const hasRules = finalRules && Object.values(finalRules).some((v) => v !== undefined && (Array.isArray(v) ? v.length > 0 : !!v));

  if (finalState === "default" && !hasRules) {
    await sql`
      DELETE FROM member_source_preferences
      WHERE member_id = ${memberId} AND source_id = ${sourceId}
    `;
  } else {
    await sql`
      INSERT INTO member_source_preferences (member_id, source_id, state, custom_rules, created_at, updated_at)
      VALUES (${memberId}, ${sourceId}, ${finalState}, ${sql.json(finalRules as never)}, now(), now())
      ON CONFLICT (member_id, source_id)
      DO UPDATE SET state = ${finalState}, custom_rules = ${sql.json(finalRules as never)}, updated_at = now()
    `;
  }

  const [counts] = await sql<{ following_count: string; muted_count: string }[]>`
    SELECT 
      count(*) filter (where state = 'following') as following_count,
      count(*) filter (where state = 'muted') as muted_count
    FROM member_source_preferences
    WHERE member_id = ${memberId}
  `;

  const fCount = Number(counts?.following_count) || 0;
  return {
    success: true,
    sourceId,
    state: finalState,
    customRules: hasRules ? finalRules : undefined,
    followingCount: fCount,
    mutedCount: Number(counts?.muted_count) || 0,
    maxFollowing,
    canFollowMore: fCount < maxFollowing,
  };
}

export async function batchSetMemberSourcePreferences(
  memberId: string,
  sourceIds: string[],
  state: MemberSourceState
): Promise<BatchUpdateSourcePreferencesResponse> {
  const member = await getMemberById(memberId);
  const isTeam = member?.tier === "pro_team";
  const isPro = Boolean(member?.isPro || isTeam);
  const tier: "free" | "pro_personal" | "pro_team" = isTeam ? "pro_team" : isPro ? "pro_personal" : "free";
  const maxFollowing = SOURCE_FOLLOWING_LIMITS[tier];

  if (!sourceIds.length) {
    const [counts] = await sql<{ following_count: string; muted_count: string }[]>`
      SELECT 
        count(*) filter (where state = 'following') as following_count,
        count(*) filter (where state = 'muted') as muted_count
      FROM member_source_preferences
      WHERE member_id = ${memberId}
    `;
    const fCount = Number(counts?.following_count) || 0;
    return {
      success: true,
      updatedCount: 0,
      followingCount: fCount,
      mutedCount: Number(counts?.muted_count) || 0,
      maxFollowing,
      canFollowMore: fCount < maxFollowing,
    };
  }

  // Filter only existing and active sources
  const validRows = await sql<{ id: string }[]>`
    SELECT id FROM sources WHERE id IN ${sql(sourceIds)} AND enabled = true
  `;
  const validIds = validRows.map((r) => r.id);

  if (state === "following" && validIds.length > 0) {
    const [currentFollow] = await sql<{ count: string }[]>`
      SELECT count(*) as count FROM member_source_preferences 
      WHERE member_id = ${memberId} AND state = 'following' AND source_id NOT IN ${sql(validIds)}
    `;
    const countExcluding = Number(currentFollow?.count || 0);
    if (countExcluding + validIds.length > maxFollowing) {
      if (tier === "free") {
        throw new Error(
          `一键关注需要 ${validIds.length} 个关注名额，普通读者上限为 ${maxFollowing} 家。升级 PRO 即可一键关注全网顶尖 AI 实验室！`
        );
      } else {
        throw new Error(
          `关注数量超出当前套餐最大上限 (${maxFollowing} 家)，请升级企业团队版以获取无限制全量关注。`
        );
      }
    }
  }

  if (validIds.length > 0) {
    if (state === "default") {
      await sql`
        DELETE FROM member_source_preferences
        WHERE member_id = ${memberId} AND source_id IN ${sql(validIds)}
      `;
    } else {
      for (const sid of validIds) {
        await sql`
          INSERT INTO member_source_preferences (member_id, source_id, state, created_at, updated_at)
          VALUES (${memberId}, ${sid}, ${state}, now(), now())
          ON CONFLICT (member_id, source_id)
          DO UPDATE SET state = ${state}, updated_at = now()
        `;
      }
    }
  }

  const [counts] = await sql<{ following_count: string; muted_count: string }[]>`
    SELECT 
      count(*) filter (where state = 'following') as following_count,
      count(*) filter (where state = 'muted') as muted_count
    FROM member_source_preferences
    WHERE member_id = ${memberId}
  `;

  const fCount = Number(counts?.following_count) || 0;
  return {
    success: true,
    updatedCount: validIds.length,
    followingCount: fCount,
    mutedCount: Number(counts?.muted_count) || 0,
    maxFollowing,
    canFollowMore: fCount < maxFollowing,
  };
}
