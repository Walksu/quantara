/**
 * Quantara 垂直知识库多智能体调研契约 (Agent Research Contracts)
 */

export type AgentResearchFocusMode = "all" | "interviews" | "radar" | "products" | "reports";

export type AgentResearchMode = "fast" | "deep" | "auto";

export type AgentResearchStep = "planning" | "scouting" | "verifying" | "writing" | "done" | "error";

export interface AgentResearchProgress {
  step: AgentResearchStep;
  currentQuery?: string;
  totalTasks: number;
  completedTasks: number;
  message: string;
}

export interface AgentResearchCitation {
  sourceType: "article" | "interview" | "product" | "radar" | "report";
  sourceId: string;
  title: string;
  url?: string;
  timestampSeconds?: number;
  learning: string;
  quote?: string;
  publishedAt?: string;
}

export interface AgentResearchReport {
  id: string;
  sessionId?: string;
  title: string;
  markdown: string;
  citations: AgentResearchCitation[];
  focusMode: AgentResearchFocusMode;
  mode: "fast" | "deep";
  tokensUsed?: number;
  createdAt: string;
}

export interface AgentResearchStreamEvent {
  event: "step" | "classified" | "progress" | "report" | "finish" | "error";
  data: any;
}

export interface AgentResearchApiRequest {
  query: string;
  mode?: AgentResearchMode;
  focusMode?: AgentResearchFocusMode;
  timeframeDays?: number;
}

export interface AgentResearchApiResponse {
  code: "success" | "error";
  data?: {
    sessionId: string;
    title: string;
    mode: AgentResearchMode;
    focusMode: AgentResearchFocusMode;
    markdown: string;
    citations: AgentResearchCitation[];
    classification?: Record<string, unknown>;
    usage?: {
      callCountToday: number;
      dailyQuota: number;
      remainingQuota: number;
    };
  };
  error?: {
    code: string;
    message: string;
  };
}

/**
 * 垂直知识库工蜂检索探针契约 (Knowledge Base Scout & RAG Retriever Contracts)
 */

export type ScoutSourceType = "interview" | "radar" | "article" | "product" | "report";

export interface ScoutEvidence extends AgentResearchCitation {
  authorOrInterviewee?: string;
  relevanceScore?: number;
  metadata?: Record<string, unknown>;
}

export interface ScoutSearchRequest {
  query: string;
  keywords?: string[];
  focusMode?: AgentResearchFocusMode;
  sourceTypes?: ScoutSourceType[];
  timeframeDays?: number;
  limit?: number;
}

export interface ScoutSearchResponse {
  code: "success" | "error";
  data?: {
    query: string;
    keywords?: string[];
    totalResults: number;
    evidences: ScoutEvidence[];
    usage?: {
      callCountToday: number;
      dailyQuota: number;
      remainingQuota: number;
    };
  };
  error?: {
    code: string;
    message: string;
  };
}
