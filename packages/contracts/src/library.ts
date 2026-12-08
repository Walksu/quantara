// Shared JSON shapes for the hand-uploaded library. Interviews and PRO are not part of this.

export type LibraryKind = "markdown" | "pdf";
export type LibraryStatus = "draft" | "published" | "withdrawn";

export type DossierHealthStatus = "active" | "caveat" | "deprecated";
export type DossierEventType = "milestone" | "caveat" | "release" | "benchmark_shift" | "deprecation";

export interface DossierTimelineEvent {
  id: string;
  articleId: string;
  eventType: DossierEventType;
  title: string;
  summaryZh: string;
  sourceUrl: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export type ProbeStatus = "pending" | "investigating" | "answered" | "rejected";
export type ProbeVerdict = "corroborated" | "refuted" | "boundary_clarified" | "inconclusive";

export interface ArticleProbeEvidence {
  title: string;
  url: string;
  sourceTier?: string;
}

export interface ArticleProbeTicket {
  id: string;
  articleId: string;
  articleSlug?: string;
  memberId?: string | null;
  guestEmail?: string | null;
  highlightedText: string;
  question: string;
  status: ProbeStatus;
  agentVerdict?: ProbeVerdict | null;
  confidenceScore?: number | null;
  resolutionAppendixZh?: string | null;
  evidenceSources?: ArticleProbeEvidence[];
  createdAt: string;
  updatedAt: string;
}

export interface SubmitProbeInput {
  highlightedText: string;
  question: string;
  guestEmail?: string | null;
}

export interface LibraryOutlineItem {
  id: string;
  text: string;
}

export interface LibraryTranslationPeer {
  id: string;
  slug: string;
  title: string;
  locale: "zh" | "en";
  status: LibraryStatus;
}

export interface LibraryListItem {
  slug: string;
  kind: LibraryKind;
  title: string;
  summary: string;
  author: string | null;
  publishedAt: string;
  /** Earliest uploaded picture, or null when the piece has none. */
  cover: string | null;
  healthStatus?: DossierHealthStatus;
  locale?: "zh" | "en";
  translationSlug?: string | null;
}

export interface LibraryListResponse {
  page: number;
  pageCount: number;
  total: number;
  items: LibraryListItem[];
}

/** A published piece. Markdown fills html and outline; PDF fills the file fields. */
export interface LibraryArticle {
  id?: string;
  slug: string;
  kind: LibraryKind;
  title: string;
  summary: string;
  author: string | null;
  publishedAt: string;
  html: string | null;
  outline: LibraryOutlineItem[];
  pdfOriginalName: string | null;
  pdfBytes: number | null;
  healthStatus?: DossierHealthStatus;
  sentinelRepoUrl?: string | null;
  sentinelLastCheckedAt?: string | null;
  timelineEvents?: DossierTimelineEvent[];
  probeTickets?: ArticleProbeTicket[];
  locale?: "zh" | "en";
  translationId?: string | null;
  translation?: LibraryTranslationPeer | null;
}

export interface LibraryImage {
  originalName: string;
  contentType: string;
  bytes: number;
  width: number;
  height: number;
  sha256: string;
  createdAt: string;
}

export interface LibraryAdminRow {
  id: string;
  slug: string;
  kind: LibraryKind;
  status: LibraryStatus;
  title: string;
  summary: string;
  author: string | null;
  publishedAt: string | null;
  /** Beijing calendar day the editor chose, or null when the reader time is the publish instant. */
  displayOn: string | null;
  healthStatus?: DossierHealthStatus;
  sentinelRepoUrl?: string | null;
  sentinelLastCheckedAt?: string | null;
  updatedAt: string;
  locale: "zh" | "en";
  translationId?: string | null;
  translationTitle?: string | null;
  translationSlug?: string | null;
  translationLocale?: "zh" | "en" | null;
  translationStatus?: LibraryStatus | null;
}

export interface LibraryAdminDetail extends LibraryAdminRow {
  markdown: string | null;
  html: string | null;
  outline: LibraryOutlineItem[];
  pdfOriginalName: string | null;
  pdfBytes: number | null;
  contentSha: string;
  images: LibraryImage[];
  createdBy: string;
  createdAt: string;
  timelineEvents?: DossierTimelineEvent[];
  translation?: LibraryTranslationPeer | null;
}

export interface LibraryPreviewExisting {
  id: string;
  title: string;
  kind: LibraryKind;
  status: LibraryStatus;
}

export interface LibraryPreview {
  title: string;
  summary: string;
  slug: string | null;
  slugError: string | null;
  date: string | null;
  dateError: string | null;
  author: string | null;
  html: string;
  outline: LibraryOutlineItem[];
  missingImages: string[];
  externalImages: string[];
  existing: LibraryPreviewExisting | null;
}

export interface EBookChapter {
  id: string;
  bookId: string;
  volumeTitle: string;
  chapterIndex: number;
  title: string;
  summary: string | null;
  markdown: string;
  html: string;
  estimatedReadMin: number;
  createdAt: string;
  updatedAt: string;
}

export interface EBookChapterSummary {
  id: string;
  bookId: string;
  volumeTitle: string;
  chapterIndex: number;
  title: string;
  summary: string | null;
  estimatedReadMin: number;
}

export interface EBookVolume {
  volumeTitle: string;
  chapters: EBookChapterSummary[];
}

export interface EBookManifest {
  bookId: string;
  bookTitle: string;
  bookSummary?: string;
  bookSlug: string;
  volumes: EBookVolume[];
  totalChapters: number;
  totalEstimatedReadMin: number;
}

export interface ReadingProgressRecord {
  chapterId: string;
  scrollPercentage: number;
  updatedAt: string;
}

