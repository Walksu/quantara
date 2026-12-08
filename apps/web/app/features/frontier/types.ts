export interface ReadingListItem {
  id: string;
  labelEn: string;
  labelZh: string;
}

export interface TopicItem {
  index: string;
  id: string;
  labelEn: string;
  labelZh: string;
  count: number;
}

export interface KeyPointItem {
  index: string;
  leadEn: string;
  leadZh: string;
  bodyEn: string;
  bodyZh: string;
}

export interface FrontierPaper {
  slug: string;
  issueDate: string;
  issueNumber: number | null;
  issueOrder: string;
  topicId: string;
  topicLabelEn: string;
  topicLabelZh: string;
  readingListIds: string[];
  featured?: boolean;
  titleEn: string;
  titleZh: string;
  authors: string;
  affiliations: string;
  publishedEn: string;
  publishedZh: string;
  venueLabel: string;
  arxivId: string;
  arxivUrl: string;
  pdfUrl: string;
  githubUrl?: string | null;
  hfModelUrl?: string | null;
  projectUrl?: string | null;
  firstPageImageUrl?: string | null;
  primaryCategory?: string | null;
  factCheckStatus?: string;
  summaryEn: string;
  summaryZh: string;
  curatorTakeEn: string;
  curatorTakeZh: string;
  keyPoints: KeyPointItem[];
  abstractEn: string;
  abstractZh: string;
  introSnippetEn: string;
}

export interface FrontierStats {
  totalPapers: number;
  totalIssues: number;
  sinceYear: string;
  sinceDate: string;
  latestDate: string;
  archiveMonths: Array<{ ym: string; year: string; month: string; days: number; papers: number }>;
  dailyBars: Array<{ day: string; papers: number }>;
}

export interface FrontierFeedData {
  stats: FrontierStats;
  topics: TopicItem[];
  readingLists: ReadingListItem[];
  papers: FrontierPaper[];
  total: number;
  page: number;
  pageSize: number;
  activeIssueNumber: number | null;
  activeIssueDate: string | null;
}

export const DEFAULT_READING_LISTS: ReadingListItem[] = [
  { id: "harness-engineering", labelEn: "Harness Engineering Paper Collection", labelZh: "Harness 工程与智能体架构合集" },
  { id: "self-improving-agents", labelEn: "Self-Improving Agents", labelZh: "自我进化智能体" },
  { id: "hacker-papers", labelEn: "Hacker Papers", labelZh: "极客硬核论文" },
];

export const DEFAULT_TOPICS: TopicItem[] = [
  { index: "01", id: "agents", labelEn: "Agents", labelZh: "智能体", count: 0 },
  { index: "02", id: "evaluation", labelEn: "Evaluation", labelZh: "评测与基准", count: 0 },
  { index: "03", id: "training", labelEn: "Training", labelZh: "模型训练", count: 0 },
  { index: "04", id: "reasoning", labelEn: "Reasoning", labelZh: "推理与思考", count: 0 },
  { index: "05", id: "memory", labelEn: "Memory", labelZh: "记忆机制", count: 0 },
  { index: "06", id: "safety", labelEn: "Safety", labelZh: "安全与对齐", count: 0 },
  { index: "07", id: "reinforcement-learning", labelEn: "Reinforcement Learning", labelZh: "强化学习", count: 0 },
  { index: "08", id: "code", labelEn: "Code", labelZh: "代码智能", count: 0 },
  { index: "09", id: "efficiency", labelEn: "Efficiency", labelZh: "高效推理", count: 0 },
  { index: "10", id: "multimodal", labelEn: "Multimodal", labelZh: "多模态", count: 0 },
];
