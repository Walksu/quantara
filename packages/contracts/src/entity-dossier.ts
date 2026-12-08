import type { PrimarySourceTrace } from "./site.ts";

export type EntityEventType =
  | "milestone"
  | "release"
  | "benchmark_shift"
  | "caveat"
  | "deprecation"
  | "funding"
  | "research_breakthrough"
  | "strategic_partnership";

export interface EntityTimelineEvent {
  id: string;
  entityId: string;
  eventType: EntityEventType;
  title: string;
  titleEn?: string | null;
  summaryZh: string;
  summaryEn?: string | null;
  eventDate: string; // YYYY-MM-DD
  sourceUrl?: string | null;
  articleId?: string | null;
  importanceScore: number; // 0-100
  primaryTrace?: PrimarySourceTrace | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface EntityDossierStats {
  totalMilestones: number;
  latestReleaseDate: string | null;
  primarySourceCount: number;
  coverageChannels: string[];
}

export interface EntityDossierProfile {
  entityId: string;
  name: string;
  summaryZh: string;
  summaryEn?: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  githubOrg?: string | null;
  huggingfaceOrg?: string | null;
  status: "active" | "watching" | "deprecated";
  stats: EntityDossierStats;
  events: EntityTimelineEvent[];
  updatedAt: string;
}

export interface EntityDossierSummary {
  entityId: string;
  name: string;
  summaryZh: string;
  summaryEn?: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  milestoneCount: number;
  latestEventTitle?: string | null;
  latestEventDate?: string | null;
}
