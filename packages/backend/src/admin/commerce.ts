import type {
  CommerceKpiOverview,
  CommerceMemberItem,
  CommerceMembersResponse,
  CommerceOrderItem,
  CommerceOrdersResponse,
  AdjustMemberInput,
  OrderProvider,
  OrderStatus,
  OrderSku,
} from "@aihot/contracts";
import { sql } from "../db.ts";
import { audit } from "./auth.ts";
import { syncCnCheckout, type CnOrderView } from "../payments/cn-orders.ts";
import { syncStripeOrderByAdmin } from "../payments/stripe-orders.ts";

const ALL_ORDERS_SQL = sql`
  SELECT
    id, member_id, provider, sku, product_id, description,
    amount_fen, amount_cny, provider_trade_no, status, created_at, paid_at, refunded_at
  FROM cn_orders
  UNION ALL
  SELECT
    id, member_id, 'paypal'::text AS provider, sku, product_id, description,
    (amount_cny * 100)::int AS amount_fen, amount_cny,
    coalesce(capture_id, paypal_order_id) AS provider_trade_no,
    CASE WHEN status = 'captured' THEN 'paid' ELSE status END AS status,
    created_at, captured_at AS paid_at, refunded_at
  FROM paypal_orders
  UNION ALL
  SELECT
    id, member_id, 'stripe'::text AS provider, sku, product_id, description,
    (amount_cny * 100)::int AS amount_fen, amount_cny,
    coalesce(charge_id, payment_intent_id) AS provider_trade_no,
    status, created_at, paid_at, refunded_at
  FROM stripe_orders
`;

export async function getCommerceKpi(): Promise<CommerceKpiOverview> {
  const [rev] = await sql<{
    total_cny: number | null;
    month_cny: number | null;
    today_cny: number | null;
    alipay_cny: number | null;
    wechat_cny: number | null;
    paypal_cny: number | null;
    stripe_cny: number | null;
  }[]>`
    WITH all_orders AS (${ALL_ORDERS_SQL})
    SELECT
      COALESCE(SUM(amount_cny), 0) AS total_cny,
      COALESCE(SUM(CASE WHEN paid_at >= date_trunc('month', now()) THEN amount_cny ELSE 0 END), 0) AS month_cny,
      COALESCE(SUM(CASE WHEN paid_at >= date_trunc('day', now()) THEN amount_cny ELSE 0 END), 0) AS today_cny,
      COALESCE(SUM(CASE WHEN provider = 'alipay' THEN amount_cny ELSE 0 END), 0) AS alipay_cny,
      COALESCE(SUM(CASE WHEN provider = 'wechat' THEN amount_cny ELSE 0 END), 0) AS wechat_cny,
      COALESCE(SUM(CASE WHEN provider = 'paypal' THEN amount_cny ELSE 0 END), 0) AS paypal_cny,
      COALESCE(SUM(CASE WHEN provider = 'stripe' THEN amount_cny ELSE 0 END), 0) AS stripe_cny
    FROM all_orders
    WHERE status = 'paid'
  `;

  const [mems] = await sql<{
    total_members: number;
    active_pro: number;
    expiring_pro: number;
    free_members: number;
  }[]>`
    SELECT
      COUNT(*)::int AS total_members,
      COUNT(*) FILTER (WHERE tier != 'free' AND valid_until > now())::int AS active_pro,
      COUNT(*) FILTER (WHERE tier != 'free' AND valid_until > now() AND valid_until <= now() + interval '7 days')::int AS expiring_pro,
      COUNT(*) FILTER (WHERE tier = 'free' OR valid_until IS NULL OR valid_until <= now())::int AS free_members
    FROM members
  `;

  const trend = await sql<{ day: string; revenue_cny: number; order_count: number }[]>`
    WITH days AS (
      SELECT generate_series(
        date_trunc('day', now() - interval '29 days'),
        date_trunc('day', now()),
        '1 day'::interval
      )::date AS d
    ),
    all_orders AS (${ALL_ORDERS_SQL})
    SELECT
      to_char(days.d, 'YYYY-MM-DD') AS day,
      COALESCE(SUM(o.amount_cny), 0)::int AS revenue_cny,
      COUNT(o.id)::int AS order_count
    FROM days
    LEFT JOIN all_orders o ON o.status = 'paid' AND date_trunc('day', o.paid_at) = days.d
    GROUP BY days.d
    ORDER BY days.d ASC
  `;

  return {
    totalRevenueCny: Number(rev?.total_cny ?? 0),
    monthRevenueCny: Number(rev?.month_cny ?? 0),
    todayRevenueCny: Number(rev?.today_cny ?? 0),
    channelBreakdown: {
      alipayCny: Number(rev?.alipay_cny ?? 0),
      wechatCny: Number(rev?.wechat_cny ?? 0),
      paypalCny: Number(rev?.paypal_cny ?? 0),
      stripeCny: Number(rev?.stripe_cny ?? 0),
    },
    totalMembers: mems?.total_members ?? 0,
    activeProMembers: mems?.active_pro ?? 0,
    expiringProMembers: mems?.expiring_pro ?? 0,
    freeMembers: mems?.free_members ?? 0,
    recent30DaysTrend: trend.map((t) => ({
      date: t.day,
      revenueCny: Number(t.revenue_cny),
      orderCount: Number(t.order_count),
    })),
  };
}

export async function listCommerceOrders(params: {
  q?: string;
  provider?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<CommerceOrdersResponse> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const keyword = params.q?.trim() ? `%${params.q.trim()}%` : null;
  const provider = params.provider && params.provider !== "all" ? params.provider : null;
  const status = params.status && params.status !== "all" ? params.status : null;

  const [countRes] = await sql<{ total: number }[]>`
    WITH all_orders AS (${ALL_ORDERS_SQL})
    SELECT COUNT(*)::int AS total
    FROM all_orders o
    LEFT JOIN members m ON m.id = o.member_id
    WHERE
      (${keyword}::text IS NULL OR o.id ILIKE ${keyword} OR o.provider_trade_no ILIKE ${keyword} OR m.nickname ILIKE ${keyword} OR m.email ILIKE ${keyword})
      AND (${provider}::text IS NULL OR o.provider = ${provider})
      AND (${status}::text IS NULL OR o.status = ${status})
  `;

  const rows = await sql<{
    id: string;
    member_id: string;
    member_nickname: string | null;
    member_email: string | null;
    member_avatar_url: string | null;
    provider: OrderProvider;
    sku: OrderSku;
    product_id: string | null;
    description: string;
    amount_fen: number;
    amount_cny: number;
    provider_trade_no: string | null;
    status: OrderStatus;
    created_at: Date;
    paid_at: Date | null;
    refunded_at: Date | null;
  }[]>`
    WITH all_orders AS (${ALL_ORDERS_SQL})
    SELECT
      o.id,
      o.member_id,
      m.nickname AS member_nickname,
      m.email AS member_email,
      m.avatar_url AS member_avatar_url,
      o.provider,
      o.sku,
      o.product_id,
      o.description,
      o.amount_fen,
      o.amount_cny,
      o.provider_trade_no,
      o.status,
      o.created_at,
      o.paid_at,
      o.refunded_at
    FROM all_orders o
    LEFT JOIN members m ON m.id = o.member_id
    WHERE
      (${keyword}::text IS NULL OR o.id ILIKE ${keyword} OR o.provider_trade_no ILIKE ${keyword} OR m.nickname ILIKE ${keyword} OR m.email ILIKE ${keyword})
      AND (${provider}::text IS NULL OR o.provider = ${provider})
      AND (${status}::text IS NULL OR o.status = ${status})
    ORDER BY o.created_at DESC
    LIMIT ${pageSize} OFFSET ${offset}
  `;

  return {
    items: rows.map((r) => ({
      id: r.id,
      memberId: r.member_id,
      memberNickname: r.member_nickname ?? "匿名读者",
      memberEmail: r.member_email,
      memberAvatarUrl: r.member_avatar_url,
      provider: r.provider,
      sku: r.sku,
      productId: r.product_id,
      description: r.description,
      amountFen: r.amount_fen,
      amountCny: r.amount_cny,
      providerTradeNo: r.provider_trade_no,
      status: r.status,
      createdAt: r.created_at.toISOString(),
      paidAt: r.paid_at ? r.paid_at.toISOString() : null,
      refundedAt: r.refunded_at ? r.refunded_at.toISOString() : null,
    })),
    total: countRes?.total ?? 0,
    page,
    pageSize,
  };
}

export async function listCommerceMembers(params: {
  q?: string;
  tier?: string;
  page?: number;
  pageSize?: number;
}): Promise<CommerceMembersResponse> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const keyword = params.q?.trim() ? `%${params.q.trim()}%` : null;
  const filterTier = params.tier && params.tier !== "all" ? params.tier : null;

  const [countRes] = await sql<{ total: number }[]>`
    SELECT COUNT(*)::int AS total
    FROM members m
    WHERE
      (${keyword}::text IS NULL OR m.id ILIKE ${keyword} OR m.nickname ILIKE ${keyword} OR m.email ILIKE ${keyword})
      AND (
        ${filterTier}::text IS NULL
        OR (${filterTier} = 'pro' AND m.tier != 'free' AND m.valid_until > now())
        OR (${filterTier} = 'expiring' AND m.tier != 'free' AND m.valid_until > now() AND m.valid_until <= now() + interval '7 days')
        OR (${filterTier} = 'free' AND (m.tier = 'free' OR m.valid_until IS NULL OR m.valid_until <= now()))
      )
  `;

  const rows = await sql<{
    id: string;
    nickname: string;
    email: string | null;
    avatar_url: string | null;
    tier: "free" | "pro_personal" | "pro_team";
    valid_until: Date | null;
    wechat_openid: string | null;
    google_id: string | null;
    created_at: Date;
    total_spent_cny: number | null;
    paid_order_count: number | null;
  }[]>`
    SELECT
      m.id,
      m.nickname,
      m.email,
      m.avatar_url,
      m.tier,
      m.valid_until,
      m.wechat_openid,
      m.google_id,
      m.created_at,
      COALESCE(orders.spent_cny, 0)::int AS total_spent_cny,
      COALESCE(orders.order_count, 0)::int AS paid_order_count
    FROM members m
    LEFT JOIN (
      WITH all_orders AS (${ALL_ORDERS_SQL})
      SELECT member_id, SUM(amount_cny) AS spent_cny, COUNT(*) AS order_count
      FROM all_orders
      WHERE status = 'paid'
      GROUP BY member_id
    ) orders ON orders.member_id = m.id
    WHERE
      (${keyword}::text IS NULL OR m.id ILIKE ${keyword} OR m.nickname ILIKE ${keyword} OR m.email ILIKE ${keyword})
      AND (
        ${filterTier}::text IS NULL
        OR (${filterTier} = 'pro' AND m.tier != 'free' AND m.valid_until > now())
        OR (${filterTier} = 'expiring' AND m.tier != 'free' AND m.valid_until > now() AND m.valid_until <= now() + interval '7 days')
        OR (${filterTier} = 'free' AND (m.tier = 'free' OR m.valid_until IS NULL OR m.valid_until <= now()))
      )
    ORDER BY m.created_at DESC
    LIMIT ${pageSize} OFFSET ${offset}
  `;

  const now = Date.now();
  return {
    items: rows.map((r) => {
      const validUntilTime = r.valid_until ? new Date(r.valid_until).getTime() : 0;
      const isPro = r.tier !== "free" && validUntilTime > now;
      const remainingDays = isPro ? Math.max(0, Math.ceil((validUntilTime - now) / 86400000)) : 0;
      return {
        id: r.id,
        nickname: r.nickname,
        email: r.email,
        avatarUrl: r.avatar_url,
        tier: r.tier,
        validUntil: r.valid_until ? r.valid_until.toISOString() : null,
        isPro,
        remainingDays,
        hasWechat: Boolean(r.wechat_openid),
        hasGoogle: Boolean(r.google_id),
        totalSpentCny: Number(r.total_spent_cny ?? 0),
        paidOrderCount: Number(r.paid_order_count ?? 0),
        createdAt: r.created_at.toISOString(),
      };
    }),
    total: countRes?.total ?? 0,
    page,
    pageSize,
  };
}

export async function adjustMemberAccess(
  memberId: string,
  input: AdjustMemberInput,
  actor: string
): Promise<{ success: boolean; validUntil: string | null; tier: string }> {
  if (!input.reason?.trim()) {
    throw new Error("必须提供调整原因以供审计留痕");
  }

  const [before] = await sql<{ id: string; tier: string; valid_until: Date | null }[]>`
    SELECT id, tier, valid_until FROM members WHERE id = ${memberId} LIMIT 1
  `;
  if (!before) throw new Error("目标用户不存在");

  let nextTier = before.tier;
  let nextValidUntil = before.valid_until;

  if (input.action === "grant_days") {
    const days = Math.max(1, Math.min(3650, Number(input.days) || 30));
    nextTier = before.tier === "pro_team" ? "pro_team" : "pro_personal";
    const base = before.valid_until && new Date(before.valid_until).getTime() > Date.now()
      ? new Date(before.valid_until)
      : new Date();
    nextValidUntil = new Date(base.getTime() + days * 86400000);
  } else if (input.action === "set_tier") {
    if (!input.tier) throw new Error("请指定会员等级");
    nextTier = input.tier;
    if (nextTier === "free") {
      nextValidUntil = null;
    } else if (!before.valid_until || new Date(before.valid_until).getTime() <= Date.now()) {
      nextValidUntil = new Date(Date.now() + 365 * 86400000);
    }
  } else if (input.action === "revoke") {
    nextTier = "free";
    nextValidUntil = null;
  }

  const [after] = await sql<{ id: string; tier: string; valid_until: Date | null }[]>`
    UPDATE members
    SET tier = ${nextTier}, valid_until = ${nextValidUntil}, updated_at = now()
    WHERE id = ${memberId}
    RETURNING id, tier, valid_until
  `;

  await audit(
    actor,
    `member.adjust.${input.action}`,
    `member:${memberId}`,
    input.reason.trim(),
    { tier: before.tier, valid_until: before.valid_until?.toISOString() ?? null },
    { tier: after!.tier, valid_until: after!.valid_until?.toISOString() ?? null }
  );

  return {
    success: true,
    validUntil: after!.valid_until ? after!.valid_until.toISOString() : null,
    tier: after!.tier,
  };
}

export async function syncCommerceOrder(orderId: string): Promise<CnOrderView | { id: string; status: string }> {
  if (orderId.startsWith("st_")) {
    return syncStripeOrderByAdmin(orderId);
  }
  const [order] = await sql<{ id: string; member_id: string }[]>`
    SELECT id, member_id FROM cn_orders WHERE id = ${orderId} LIMIT 1
  `;
  if (!order) throw new Error("订单不存在");
  return syncCnCheckout({ memberId: order.member_id, paymentId: order.id });
}
