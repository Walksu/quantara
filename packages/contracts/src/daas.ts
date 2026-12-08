import { MCP_TOOL_NAMES } from "./mcp.ts";

export type DaasPlanTier = "free" | "developer" | "team" | "enterprise";
export type DaasKeyStatus = "active" | "revoked" | "suspended" | "expired";

export interface DaasPlanConfig {
  tier: DaasPlanTier;
  name: string;
  priceLabel: string;
  priceCny: number;
  periodLabel: string;
  rateLimitPerMin: number;
  dailyQuota: number;
  allowedTools: string[];
  sla: string;
  supportLevel: string;
  description: string;
  highlights: string[];
}

export const DAAS_PLANS: Record<DaasPlanTier, DaasPlanConfig> = {
  free: {
    tier: "free",
    name: "公测体验版 (Free)",
    priceLabel: "免费",
    priceCny: 0,
    periodLabel: "永久",
    rateLimitPerMin: 5,
    dailyQuota: 50,
    allowedTools: [
      MCP_TOOL_NAMES.latest,
      MCP_TOOL_NAMES.search,
      MCP_TOOL_NAMES.hot,
      MCP_TOOL_NAMES.story,
      MCP_TOOL_NAMES.daily,
      MCP_TOOL_NAMES.trendingMomentum,
      MCP_TOOL_NAMES.geekSummary,
    ],
    sla: "Best Effort",
    supportLevel: "社区支持",
    description: "适合个人开发者与 AI 智能体尝鲜体验基础资讯、开源黑马动能与极客架构导读工具",
    highlights: ["7 个基础只读与开源黑马/架构工具", "5 QPM 频率限制", "每日 50 次配额", "公开资讯与热榜"],
  },
  developer: {
    tier: "developer",
    name: "个人专业版 (Personal PRO)",
    priceLabel: "¥229 / 年 (或 ¥19 / 月)",
    priceCny: 229,
    periodLabel: "年付 / 月付",
    rateLimitPerMin: 60,
    dailyQuota: 5000,
    allowedTools: [
      MCP_TOOL_NAMES.latest,
      MCP_TOOL_NAMES.search,
      MCP_TOOL_NAMES.hot,
      MCP_TOOL_NAMES.story,
      MCP_TOOL_NAMES.daily,
      MCP_TOOL_NAMES.trendingMomentum,
      MCP_TOOL_NAMES.geekSummary,
      MCP_TOOL_NAMES.proInsight,
      MCP_TOOL_NAMES.radar,
    ],
    sla: "99.0%",
    supportLevel: "工单 / 邮件支持",
    description: "订阅 Quantara PRO 会员即享全量独家架构内参专栏与 5,000次/天商业级 API",
    highlights: [
      "解锁 PRO 独家架构内参全文与白皮书",
      "解锁技术雷达异动监测",
      "60 QPM 高速流控",
      "每日 5,000 次充裕配额",
      "Claude Desktop / Cursor 原生一键接入",
    ],
  },
  team: {
    tier: "team",
    name: "企业团队版 (Team)",
    priceLabel: "¥4,999 / 年",
    priceCny: 4999,
    periodLabel: "年付",
    rateLimitPerMin: 300,
    dailyQuota: 50000,
    allowedTools: Object.values(MCP_TOOL_NAMES),
    sla: "99.5%",
    supportLevel: "专属技术支持群",
    description: "适合企业产研团队、AI 知识库 (Dify/FastGPT) 与投研自动化",
    highlights: [
      "全量解锁 9 项高阶 MCP Tools",
      "含基准评测矩阵与架构师独家访谈实录",
      "300 QPM 团队级并发",
      "每日 50,000 次调用配额",
      "支持开具企业增值税发票",
    ],
  },
  enterprise: {
    tier: "enterprise",
    name: "企业旗舰版 (Enterprise Dedicated)",
    priceLabel: "¥19,999 / 年起",
    priceCny: 19999,
    periodLabel: "年付",
    rateLimitPerMin: 1000,
    dailyQuota: 500000,
    allowedTools: Object.values(MCP_TOOL_NAMES),
    sla: "99.9%",
    supportLevel: "1对1 资深架构师微信支持",
    description: "顶级 AI 基础设施、云厂商、量化机构专享私有节点与全量离线 Feed",
    highlights: [
      "专属私有子域节点与高可用 SLA",
      "1,000+ QPM 极速吞吐与定制配额",
      "定制数据结构流 (Webhook / Kafka Feed)",
      "IP 白名单安全防护",
      "企业定制离线数据 Dump",
    ],
  },
};

export interface DaasApiKey {
  id: string;
  memberId: string | null;
  clientName: string;
  keyPrefix: string;
  planTier: DaasPlanTier;
  status: DaasKeyStatus;
  rateLimitPerMin: number;
  dailyQuota: number;
  totalCalls: number;
  lastUsedAt: string | null;
  expiresAt: string | null;
  allowedIps: string[] | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DaasUsageDaily {
  id: string;
  keyId: string;
  usageDate: string;
  callCount: number;
  errorCount: number;
  toolBreakdown: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface DaasAuditLog {
  id: string;
  keyId: string | null;
  toolName: string;
  status: "ok" | "unauthorized" | "rate_limited" | "quota_exceeded" | "error";
  durationMs: number;
  clientIpHash: string | null;
  userAgent: string | null;
  errorCode: string | null;
  createdAt: string;
}
