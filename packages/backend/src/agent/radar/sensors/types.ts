export interface CandidateSignal {
  type: "github_trending" | "hn_hot" | "hf_papers" | "interview_lead";
  title: string;
  url: string;
  metrics: string; // e.g. "⭐ 1,420 stars today" or "💬 145 comments"
  description: string;
  authorOrOrg?: string;
}
