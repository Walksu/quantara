export type SourceProposalStatus = "probing" | "pending_review" | "approved" | "rejected";

export type SourceProposalOrigin = "community" | "agent_discovery";

export interface SourceProposalProbeDetails {
  isAccessible: boolean;
  httpStatus?: number;
  latestPostAt?: string | null;
  detectedKind?: string;
  sampleTitles?: string[];
  suggestedTier?: string;
  suggestedCategory?: string;
  feedUrl?: string | null;
}

export interface SourceProposalItem {
  id: string;
  url: string;
  name: string;
  kind: string;
  feedUrl?: string | null;
  category: string;
  reason: string;
  submitterName: string;
  submitterId?: string | null;
  status: SourceProposalStatus;
  origin?: SourceProposalOrigin;
  referringArticleIds?: string[];
  probeScore: number | null;
  probeSummary: string | null;
  probeDetails: SourceProposalProbeDetails | null;
  voteCount: number;
  hasVoted?: boolean;
  targetSourceId?: string | null;
  adminNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProposalRequest {
  url: string;
  name?: string;
  category?: string;
  reason: string;
  submitterName?: string;
}

export interface CreateProposalResponse {
  success: boolean;
  proposal: SourceProposalItem;
  message?: string;
  isExistingSource?: boolean;
}

export interface VoteProposalRequest {
  proposalId: string;
}

export interface VoteProposalResponse {
  success: boolean;
  proposalId: string;
  voteCount: number;
  hasVoted: boolean;
}

export interface ProposalsListResponse {
  items: SourceProposalItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    pending: number;
    approved: number;
    rejected: number;
    total: number;
  };
}

export interface AdminApproveProposalRequest {
  tier?: "T1" | "T1_5" | "T2";
  notes?: string;
}

export interface AdminRejectProposalRequest {
  notes?: string;
}
