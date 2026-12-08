export interface CommerceKpiOverview {
  totalRevenueCny: number;
  monthRevenueCny: number;
  todayRevenueCny: number;
  channelBreakdown: {
    alipayCny: number;
    wechatCny: number;
    paypalCny: number;
    stripeCny: number;
  };
  totalMembers: number;
  activeProMembers: number;
  expiringProMembers: number;
  freeMembers: number;
  recent30DaysTrend: Array<{
    date: string;
    revenueCny: number;
    orderCount: number;
  }>;
}

export type OrderStatus = "created" | "paid" | "refunded" | "failed" | "closed";
export type OrderProvider = "alipay" | "wechat" | "paypal" | "stripe";
export type OrderSku = "pro_personal" | "product";

export interface CommerceOrderItem {
  id: string;
  memberId: string;
  memberNickname: string;
  memberEmail: string | null;
  memberAvatarUrl: string | null;
  provider: OrderProvider;
  sku: OrderSku;
  productId: string | null;
  description: string;
  amountFen: number;
  amountCny: number;
  providerTradeNo: string | null;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
}

export interface CommerceOrdersResponse {
  items: CommerceOrderItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CommerceMemberItem {
  id: string;
  nickname: string;
  email: string | null;
  avatarUrl: string | null;
  tier: "free" | "pro_personal" | "pro_team";
  validUntil: string | null;
  isPro: boolean;
  remainingDays: number;
  hasWechat: boolean;
  hasGoogle: boolean;
  totalSpentCny: number;
  paidOrderCount: number;
  createdAt: string;
}

export interface CommerceMembersResponse {
  items: CommerceMemberItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdjustMemberInput {
  action: "grant_days" | "set_tier" | "revoke";
  days?: number;
  tier?: "free" | "pro_personal" | "pro_team";
  reason: string;
}
