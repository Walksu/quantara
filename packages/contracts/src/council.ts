// Shared types and contracts for Private Council and Executive Advisory.

export type CouncilSeatTier = "fellow" | "corporate" | "advisory_partner";

export type CouncilApplicationStatus =
  | "submitted"
  | "under_review"
  | "interview_scheduled"
  | "approved"
  | "rejected";

export type CouncilSessionFormat =
  | "offline_dinner"
  | "closed_door_webinar"
  | "annual_summit";

export type CouncilSessionStatus =
  | "upcoming"
  | "in_progress"
  | "completed"
  | "cancelled";

export type CouncilRsvpStatus = "confirmed" | "attended" | "cancelled";

export type CouncilAdvisoryBookingStatus =
  | "requested"
  | "confirmed"
  | "completed"
  | "cancelled";

export interface CouncilMemberProfile {
  id: string;
  memberId: string;
  seatTier: CouncilSeatTier;
  companyName: string;
  title: string;
  industryDomain: string | null;
  contactWechat: string | null;
  contactPhone: string | null;
  assistantEmail: string | null;
  bio: string | null;
  advisoryHoursTotal: number;
  advisoryHoursRemaining: number;
  ndaSigned: boolean;
  ndaSignedAt: string | null;
  status: "active" | "expired" | "suspended";
  validUntil: string;
  createdAt: string;
  isCouncilMember: boolean;
}

export interface CouncilApplicationItem {
  id: string;
  applicantName: string;
  applicantCompany: string;
  applicantTitle: string;
  seatTierInterest: CouncilSeatTier;
  phone: string;
  wechat: string | null;
  workEmail: string;
  referrerName: string | null;
  coreChallenges: string;
  status: CouncilApplicationStatus;
  reviewerNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CouncilApplicationInput {
  applicantName: string;
  applicantCompany: string;
  applicantTitle: string;
  seatTierInterest: CouncilSeatTier;
  phone: string;
  wechat?: string;
  workEmail: string;
  referrerName?: string;
  coreChallenges: string;
}

export interface CouncilSessionItem {
  id: string;
  sessionNo: number;
  title: string;
  topic: string;
  format: CouncilSessionFormat;
  location: string;
  maxSeats: number;
  confirmedSeats: number;
  agenda: Array<{ time: string; activity: string; speaker?: string }>;
  scheduledAt: string;
  status: CouncilSessionStatus;
  isRsvped?: boolean;
  rsvpStatus?: CouncilRsvpStatus | null;
}

export interface CouncilMemoSummary {
  id: string;
  slug: string;
  sessionId: string | null;
  title: string;
  summary: string;
  keyTakeaways: string[];
  readingMinutes: number;
  status: "draft" | "published" | "archived";
  publishedAt: string | null;
  createdAt: string;
}

export interface CouncilMemoDetail extends CouncilMemoSummary {
  contentMarkdown?: string;
  contentHtml?: string;
  fileUrl?: string | null;
  fileName?: string | null;
  hasAccess: boolean;
  watermarkText?: string | null;
}

export interface CouncilAdvisoryBookingItem {
  id: string;
  councilMemberId: string;
  companyName?: string;
  applicantName?: string;
  requestedTopic: string;
  preferredDates: string;
  meetingFormat: "online" | "in_person";
  hoursDeducted: number;
  status: CouncilAdvisoryBookingStatus;
  meetingLink: string | null;
  curatorSummary: string | null;
  scheduledAt: string | null;
  createdAt: string;
}

export interface BookAdvisoryInput {
  requestedTopic: string;
  preferredDates: string;
  meetingFormat?: "online" | "in_person";
  hours?: number;
}
