export type GithubTrendingSince = "daily" | "weekly" | "monthly";

export type GithubTrendingDomain =
  | "all"
  | "multi-agent"
  | "agent"
  | "models"
  | "embodied"
  | "ai-core"
  | "multimodal"
  | "devtools";

export interface GithubTrendingDomainMeta {
  key: GithubTrendingDomain;
  labelZh: string;
  labelEn: string;
}

export const GITHUB_TRENDING_DOMAINS: GithubTrendingDomainMeta[] = [
  { key: "all", labelZh: "全部项目", labelEn: "All" },
  { key: "multi-agent", labelZh: "多 Agent 协同", labelEn: "Multi-Agent" },
  { key: "agent", labelZh: "单 Agent 框架", labelEn: "Agents" },
  { key: "models", labelZh: "模型与权重", labelEn: "Models & Weights" },
  { key: "embodied", labelZh: "具身智能", labelEn: "Embodied AI" },
  { key: "ai-core", labelZh: "AI 核心与算力基建", labelEn: "AI & Infra" },
  { key: "multimodal", labelZh: "多模态视听", labelEn: "Multimodal" },
  { key: "devtools", labelZh: "工具与工程", labelEn: "Tools & Dev" },
];

export interface GithubTrendingRepo {
  id: string; // e.g. "vllm-project/vllm:daily"
  owner: string;
  repo: string;
  name: string; // "owner/repo"
  url: string; // "https://github.com/owner/repo"
  description: string | null;
  /** 中文架构导读亮点 (借鉴 HelloGitHub) */
  summaryZh?: string | null;
  /** 核心痛点突破 (借鉴 HelloGitHub) */
  painPoint?: string | null;
  /** 是否新星黑马 (借鉴 Trendshift early wave) */
  isEarlyStar?: boolean;
  /** 7 点微型增长火花走势 (借鉴 Star History) */
  sparkline?: number[];
  /** 仓库建立时间 */
  repoCreatedAt?: string | null;
  /** 社交社区讨论来源微标 (HN, Reddit, X) */
  socialPlatforms?: string[];
  language: string | null;
  languageColor: string | null;
  domainCategory: GithubTrendingDomain;
  stars: number;
  forks: number;
  currentPeriodStars: number; // e.g. 840 stars today
  since: GithubTrendingSince;
  topics: string[];
  builtBy: Array<{ username: string; avatarUrl: string }>;
  articleId?: string | null;
  articleTitle?: string | null;
  discoveredAt: string;
  updatedAt: string;
}

export interface GithubTrendingResponse {
  items: GithubTrendingRepo[];
  total: number;
  since: GithubTrendingSince;
  domain?: GithubTrendingDomain;
  domains?: GithubTrendingDomainMeta[];
  mode?: "momentum" | "stars";
  language?: string;
  languages?: string[];
  updatedAt: string;
}
