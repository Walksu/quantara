export type MemberSourceState = "following" | "muted" | "default";

export const SOURCE_FOLLOWING_LIMITS = {
  free: 5,
  pro_personal: 50,
  pro_team: 9999, // unlimited
} as const;

/** Plan A: Global platform/editorial feed rules set on sources table */
export interface SourceFeedRules {
  exclude_from_all?: boolean;
  exclude_from_selected?: boolean;
  allowed_categories?: string[];
  denied_categories?: string[];
}

/** Plan B: Member-specific custom source filtering preferences */
export interface MemberSourceCustomRule {
  hideFromAll?: boolean;
  hideFromSelected?: boolean;
  allowedCategories?: string[];
  deniedCategories?: string[];
}

export interface MemberSourceItem {
  id: string;
  name: string;
  kind: string;
  tier: string;
  participationMode: string;
  firstParty: boolean;
  iconUrl: string | null;
  articleCount?: number;
  latestArticleAt?: string | null;
  state: MemberSourceState;
  feedRules?: SourceFeedRules;
  customRules?: MemberSourceCustomRule;
}

export interface MemberSourcePreferencesResponse {
  sources: MemberSourceItem[];
  followingIds: string[];
  mutedIds: string[];
  followingCount: number;
  mutedCount: number;
  maxFollowing?: number;
  canFollowMore?: boolean;
  tier?: "free" | "pro_personal" | "pro_team";
  allowCustomRules?: boolean;
}

export interface UpdateSourcePreferenceRequest {
  sourceId: string;
  state?: MemberSourceState;
  customRules?: MemberSourceCustomRule;
}

export interface UpdateSourcePreferenceResponse {
  success: boolean;
  sourceId: string;
  state: MemberSourceState;
  customRules?: MemberSourceCustomRule;
  followingCount: number;
  mutedCount: number;
  maxFollowing?: number;
  canFollowMore?: boolean;
}

export interface BatchUpdateSourcePreferencesRequest {
  sourceIds: string[];
  state: MemberSourceState;
}

export interface BatchUpdateSourcePreferencesResponse {
  success: boolean;
  updatedCount: number;
  followingCount: number;
  mutedCount: number;
  maxFollowing?: number;
  canFollowMore?: boolean;
}
