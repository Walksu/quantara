import {
  FRONTIER_FREE_WEEKLY_ASK_LIMIT,
  FRONTIER_FREE_WEEKLY_EXPORT_LIMIT,
  FRONTIER_QUOTA_WINDOW_DAYS,
} from "@aihot/contracts/pricing";
import type {
  FrontierQuotaAction,
  FrontierQuotaStatus,
  MemberProfile,
} from "@aihot/contracts/pro";
import type { FrontierPaperDto } from "./read.ts";

const WINDOW_MS = FRONTIER_QUOTA_WINDOW_DAYS * 86_400_000;
const SWEEP_INTERVAL_MS = 15 * 60_000;

interface QuotaBucket {
  timestamps: number[];
  lastSeen: number;
}

const quotaStore = new Map<string, QuotaBucket>();
let sweepTimer: NodeJS.Timeout | null = null;

function ensureSweepTimer() {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of quotaStore.entries()) {
      bucket.timestamps = bucket.timestamps.filter((t) => now - t < WINDOW_MS);
      if (bucket.timestamps.length === 0 && now - bucket.lastSeen > WINDOW_MS) {
        quotaStore.delete(key);
      }
    }
  }, SWEEP_INTERVAL_MS);
  if (sweepTimer.unref) sweepTimer.unref();
}

export function limitForFrontierAction(action: FrontierQuotaAction): number {
  return action === "ask" ? FRONTIER_FREE_WEEKLY_ASK_LIMIT : FRONTIER_FREE_WEEKLY_EXPORT_LIMIT;
}

export function isUnlimitedFrontierMember(
  member: Pick<MemberProfile, "tier" | "isPro"> | null | undefined,
): boolean {
  if (!member) return false;
  return Boolean(member.isPro) && (member.tier === "pro_personal" || member.tier === "pro_team");
}

export function frontierQuotaSubject(
  member: Pick<MemberProfile, "id"> | null | undefined,
  ip: string,
): string {
  if (member?.id) return `member:${member.id}`;
  const normalizedIp = (ip || "unknown").trim() || "unknown";
  return `ip:${normalizedIp}`;
}

function unlimitedQuotaStatus(
  action: FrontierQuotaAction,
  member: Pick<MemberProfile, "tier">,
): FrontierQuotaStatus {
  return {
    action,
    tier: member.tier,
    unlimited: true,
    limit: null,
    used: 0,
    remaining: null,
    windowDays: FRONTIER_QUOTA_WINDOW_DAYS,
    resetAt: null,
  };
}

function readBucketTimestamps(key: string, now: number): number[] {
  const bucket = quotaStore.get(key);
  if (!bucket) return [];
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < WINDOW_MS);
  bucket.lastSeen = now;
  if (bucket.timestamps.length === 0) {
    quotaStore.delete(key);
    return [];
  }
  return bucket.timestamps;
}

function buildFreeQuotaStatus(
  action: FrontierQuotaAction,
  timestamps: number[],
): FrontierQuotaStatus {
  const limit = limitForFrontierAction(action);
  const used = timestamps.length;
  const remaining = Math.max(0, limit - used);
  const resetAt = timestamps.length > 0 ? new Date(timestamps[0]! + WINDOW_MS).toISOString() : null;
  return {
    action,
    tier: "free",
    unlimited: false,
    limit,
    used,
    remaining,
    windowDays: FRONTIER_QUOTA_WINDOW_DAYS,
    resetAt,
  };
}

export interface FrontierQuotaCheckInput {
  action: FrontierQuotaAction;
  member?: Pick<MemberProfile, "id" | "tier" | "isPro"> | null;
  ip: string;
  now?: number;
}

export interface FrontierQuotaCheckResult {
  allowed: boolean;
  quota: FrontierQuotaStatus;
}

/**
 * Checks remaining 7-day rolling quota without consuming a unit.
 */
export function peekFrontierQuota(input: FrontierQuotaCheckInput): FrontierQuotaCheckResult {
  if (isUnlimitedFrontierMember(input.member)) {
    return {
      allowed: true,
      quota: unlimitedQuotaStatus(input.action, input.member!),
    };
  }
  const now = input.now ?? Date.now();
  const key = `${input.action}:${frontierQuotaSubject(input.member, input.ip)}`;
  const timestamps = readBucketTimestamps(key, now);
  const quota = buildFreeQuotaStatus(input.action, timestamps);
  return {
    allowed: (quota.remaining ?? 0) > 0,
    quota,
  };
}

/**
 * Checks and consumes 1 unit from the 7-day rolling quota if available.
 * PRO / Team members bypass quota limits without recording usage.
 */
export function consumeFrontierQuota(input: FrontierQuotaCheckInput): FrontierQuotaCheckResult {
  if (isUnlimitedFrontierMember(input.member)) {
    return {
      allowed: true,
      quota: unlimitedQuotaStatus(input.action, input.member!),
    };
  }
  ensureSweepTimer();
  const now = input.now ?? Date.now();
  const key = `${input.action}:${frontierQuotaSubject(input.member, input.ip)}`;
  const timestamps = readBucketTimestamps(key, now);
  const limit = limitForFrontierAction(input.action);

  if (timestamps.length >= limit) {
    return {
      allowed: false,
      quota: buildFreeQuotaStatus(input.action, timestamps),
    };
  }

  const next = [...timestamps, now];
  quotaStore.set(key, { timestamps: next, lastSeen: now });
  return {
    allowed: true,
    quota: buildFreeQuotaStatus(input.action, next),
  };
}

export function resetFrontierQuota(subject: string, action?: FrontierQuotaAction): void {
  if (action) {
    quotaStore.delete(`${action}:${subject}`);
    return;
  }
  quotaStore.delete(`ask:${subject}`);
  quotaStore.delete(`export:${subject}`);
}

export function clearFrontierQuotas(): void {
  quotaStore.clear();
}

function yamlString(value: string): string {
  return JSON.stringify(String(value ?? "").replace(/\r?\n/g, " ").trim());
}

function buildBibtexBlock(paper: FrontierPaperDto): string {
  const firstAuthor =
    paper.authors
      .split(",")[0]
      ?.trim()
      .split(/\s+/)
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z]/g, "") || "author";
  const year = paper.issueDate.slice(0, 4) || "2026";
  const cleanId = paper.arxivId.replace(/[^a-zA-Z0-9]/g, "");
  return `@article{${firstAuthor}${year}${cleanId},\n  title={${paper.titleEn}},\n  author={${paper.authors}},\n  journal={arXiv preprint arXiv:${paper.arxivId}},\n  year={${year}}\n}`;
}

/**
 * Formats a published Frontier paper into Obsidian / Notion-ready Markdown
 * with YAML frontmatter, Core Summary, Curator Take, Quantitative Key Points, Links & BibTeX.
 */
export function formatFrontierPaperMarkdown(
  paper: FrontierPaperDto,
  opts: { locale?: "zh" | "en"; siteUrl?: string } = {},
): { markdown: string; filename: string } {
  const locale = opts.locale === "en" ? "en" : "zh";
  const isEn = locale === "en";
  const base = (opts.siteUrl || "https://quantara.ai").replace(/\/+$/, "");
  const canonicalUrl = `${base}${isEn ? "/en" : ""}/frontier/${paper.slug}`;
  const title = isEn ? paper.titleEn : paper.titleZh;
  const topic = isEn ? paper.topicLabelEn : paper.topicLabelZh;
  const tags = Array.from(
    new Set(
      [
        "ai-frontier",
        paper.topicId,
        ...paper.readingListIds,
        ...(paper.primaryCategory ? [paper.primaryCategory] : []),
      ].filter(Boolean),
    ),
  );

  const lines: string[] = [
    "---",
    `title: ${yamlString(title)}`,
    `arxiv_id: ${yamlString(paper.arxivId)}`,
    `issue_date: ${yamlString(paper.issueDate)}`,
    `topic: ${yamlString(topic)}`,
    `tags: [${tags.map((t) => yamlString(t)).join(", ")}]`,
    `url: ${yamlString(canonicalUrl)}`,
    "---",
    "",
    `# ${title}`,
    "",
  ];

  if (!isEn && paper.titleEn && paper.titleEn !== paper.titleZh) {
    lines.push(`> ${paper.titleEn}`, "");
  }

  lines.push(
    `- **${isEn ? "Authors" : "作者"}**: ${paper.authors}`,
    ...(paper.affiliations ? [`- **${isEn ? "Affiliations" : "机构"}**: ${paper.affiliations}`] : []),
    `- **${isEn ? "Published" : "发布"}**: ${isEn ? paper.publishedEn : paper.publishedZh} (${paper.venueLabel})`,
    `- **arXiv**: [${paper.arxivId}](${paper.arxivUrl})`,
    "",
    `## ${isEn ? "Core Summary" : "核心摘要 (Core Summary)"}`,
    "",
    isEn ? paper.summaryEn : paper.summaryZh,
    "",
    `## ${isEn ? "Curator Take" : "策展人锐评 (Curator Take)"}`,
    "",
    `> ${isEn ? paper.curatorTakeEn : paper.curatorTakeZh}`,
    "",
    `## ${isEn ? "Quantitative Key Points" : "核心要点与量化结论 (Quantitative Key Points)"}`,
    "",
  );

  if (paper.keyPoints.length > 0) {
    for (const pt of paper.keyPoints) {
      const lead = (isEn ? pt.leadEn : pt.leadZh).trim();
      const body = (isEn ? pt.bodyEn : pt.bodyZh).trim();
      lines.push(`- **${pt.index} ${lead}** ${body}`.trimEnd());
    }
  } else {
    lines.push(isEn ? "_No key points recorded._" : "_暂无要点记录。_");
  }

  lines.push(
    "",
    `## ${isEn ? "Links & BibTeX" : "原文链接与 BibTeX 引用"}`,
    "",
    `- **Quantara**: ${canonicalUrl}`,
    `- **arXiv**: ${paper.arxivUrl}`,
    `- **PDF**: ${paper.pdfUrl}`,
  );
  if (paper.githubUrl) lines.push(`- **GitHub**: ${paper.githubUrl}`);
  if (paper.hfModelUrl) lines.push(`- **Hugging Face**: ${paper.hfModelUrl}`);
  if (paper.projectUrl) lines.push(`- **Project Page**: ${paper.projectUrl}`);

  lines.push("", "```bibtex", buildBibtexBlock(paper), "```", "");

  return {
    markdown: lines.join("\n"),
    filename: `${paper.slug}.md`,
  };
}
