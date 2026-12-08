/**
 * 团队版飞书全量动态定时推送契约 (Team Feishu 4-Hour All Updates Push Contracts)
 */

export interface TeamFeishuSubscription {
  id: string;
  memberId: string;
  name: string;
  webhookUrl: string;
  enabled: boolean;
  lastPushedAt: string | null;
  failCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveTeamFeishuInput {
  name: string;
  webhookUrl: string;
  enabled?: boolean;
}

export interface TestTeamFeishuInput {
  webhookUrl: string;
}

export interface TeamFeishuApiResponse {
  code: "success" | "error";
  data?: {
    subscription?: TeamFeishuSubscription | null;
    message?: string;
    sentCount?: number;
    testSuccess?: boolean;
  };
  error?: {
    code: string;
    message: string;
  };
}
