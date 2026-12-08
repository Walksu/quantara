import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  MemberSourceCustomRule,
  MemberSourceItem,
  MemberSourcePreferencesResponse,
  MemberSourceState,
} from "@aihot/contracts/sources";
import { useMember } from "./member";

export type SourceCustomRule = MemberSourceCustomRule;

interface SourcePreferencesContextType {
  sources: MemberSourceItem[];
  followingIds: string[];
  mutedIds: string[];
  followingSet: Set<string>;
  mutedSet: Set<string>;
  followingCount: number;
  mutedCount: number;
  customRules: Record<string, SourceCustomRule>;
  loading: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleFollow: (sourceId: string) => Promise<void>;
  toggleMute: (sourceId: string) => Promise<void>;
  updateCustomRule: (sourceId: string, rule: SourceCustomRule) => Promise<void>;
  getCustomRule: (sourceId: string) => SourceCustomRule | undefined;
  batchFollow: (sourceIds: string[]) => Promise<void>;
  batchReset: (sourceIds: string[]) => Promise<void>;
  isFollowing: (sourceId: string) => boolean;
  isMuted: (sourceId: string) => boolean;
  refresh: () => Promise<void>;

  // Membership & Quota Limits
  maxFollowing: number;
  canFollowMore: boolean;
  tier: "free" | "pro_personal" | "pro_team";
  allowCustomRules: boolean;
  limitModalOpen: boolean;
  limitModalReason: string;
  openLimitModal: (reason?: string) => void;
  closeLimitModal: () => void;
}

const SourcePreferencesContext = createContext<SourcePreferencesContextType | null>(null);

const STORAGE_KEY = "quantara_source_prefs_v1";
export const MUTED_COOKIE_KEY = "quantara_muted";
export const CUSTOM_RULES_COOKIE_KEY = "quantara_source_rules";

interface LocalPrefs {
  following: string[];
  muted: string[];
  customRules?: Record<string, SourceCustomRule>;
}

function loadLocalPrefs(): LocalPrefs {
  if (typeof window === "undefined") return { following: [], muted: [], customRules: {} };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        following: Array.isArray(parsed.following) ? parsed.following : [],
        muted: Array.isArray(parsed.muted) ? parsed.muted : [],
        customRules: parsed.customRules && typeof parsed.customRules === "object" ? parsed.customRules : {},
      };
    }
  } catch {}
  return { following: [], muted: [], customRules: {} };
}

export function syncMutedCookie(muted: string[]) {
  if (typeof document === "undefined") return;
  if (muted.length === 0) {
    document.cookie = `${MUTED_COOKIE_KEY}=; path=/; max-age=0; SameSite=Lax`;
  } else {
    document.cookie = `${MUTED_COOKIE_KEY}=${encodeURIComponent(muted.join(","))}; path=/; max-age=${365 * 86400}; SameSite=Lax`;
  }
}

export function syncCustomRulesCookie(rules: Record<string, SourceCustomRule>) {
  if (typeof document === "undefined") return;
  const activeEntries = Object.entries(rules).filter(([_, r]) => 
    r && (r.hideFromAll || r.hideFromSelected || (r.allowedCategories && r.allowedCategories.length > 0) || (r.deniedCategories && r.deniedCategories.length > 0))
  );
  if (activeEntries.length === 0) {
    document.cookie = `${CUSTOM_RULES_COOKIE_KEY}=; path=/; max-age=0; SameSite=Lax`;
  } else {
    const compact: Record<string, any> = {};
    for (const [id, r] of activeEntries) {
      compact[id] = {};
      if (r.hideFromAll) compact[id].a = 1;
      if (r.hideFromSelected) compact[id].s = 1;
      if (r.allowedCategories?.length) compact[id].al = r.allowedCategories;
      if (r.deniedCategories?.length) compact[id].de = r.deniedCategories;
    }
    document.cookie = `${CUSTOM_RULES_COOKIE_KEY}=${encodeURIComponent(JSON.stringify(compact))}; path=/; max-age=${365 * 86400}; SameSite=Lax`;
  }
}

function saveLocalPrefs(prefs: LocalPrefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
  syncMutedCookie(prefs.muted);
  syncCustomRulesCookie(prefs.customRules || {});
}

export function SourcePreferencesProvider({ children }: { children: ReactNode }) {
  const { member } = useMember();
  const isTeam = Boolean(member?.tier === "pro_team");
  const isPro = Boolean(member?.isPro || isTeam);
  const currentTier: "free" | "pro_personal" | "pro_team" = isTeam ? "pro_team" : isPro ? "pro_personal" : "free";
  const effectiveMaxFollowing = isTeam ? 9999 : isPro ? 50 : 5;
  const effectiveAllowCustomRules = isPro;

  const [sources, setSources] = useState<MemberSourceItem[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    return loadLocalPrefs().following;
  });
  const [mutedIds, setMutedIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    return loadLocalPrefs().muted;
  });
  const [customRules, setCustomRules] = useState<Record<string, SourceCustomRule>>(() => {
    if (typeof window === "undefined") return {};
    return loadLocalPrefs().customRules || {};
  });
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalReason, setLimitModalReason] = useState("");

  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);
  const mutedSet = useMemo(() => new Set(mutedIds), [mutedIds]);

  const openLimitModal = useCallback((reason?: string) => {
    setLimitModalReason(reason || "");
    setLimitModalOpen(true);
  }, []);

  const closeLimitModal = useCallback(() => {
    setLimitModalOpen(false);
    setLimitModalReason("");
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/site/member/sources", {
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.ok) {
        const data: MemberSourcePreferencesResponse = await res.json().catch(() => null);
        if (data && Array.isArray(data.sources)) {
          setSources(data.sources);

          if (member) {
            // User logged in: use backend cloud preferences
            const nextFollowing = data.followingIds || [];
            const nextMuted = data.mutedIds || [];
            const cloudRules: Record<string, SourceCustomRule> = {};
            for (const s of data.sources) {
              if (s.customRules && Object.keys(s.customRules).length > 0) {
                cloudRules[s.id] = s.customRules;
              }
            }
            setFollowingIds(nextFollowing);
            setMutedIds(nextMuted);
            setCustomRules(cloudRules);
            syncMutedCookie(nextMuted);
            syncCustomRulesCookie(cloudRules);
          } else {
            // Anonymous guest: sync with localStorage
            const local = loadLocalPrefs();
            setFollowingIds(local.following);
            setMutedIds(local.muted);
            setCustomRules(local.customRules || {});
            syncMutedCookie(local.muted);
            syncCustomRulesCookie(local.customRules || {});
          }
        }
      }
    } catch (err) {
      console.warn("Failed to load source preferences", err);
    } finally {
      setLoading(false);
    }
  }, [member]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!loading) {
      syncMutedCookie(mutedIds);
      syncCustomRulesCookie(customRules);
    }
  }, [mutedIds, customRules, loading]);

  // Sync anonymous local preferences to cloud when member logs in
  useEffect(() => {
    if (!member) return;
    const local = loadLocalPrefs();
    if (local.following.length > 0 || local.muted.length > 0 || (local.customRules && Object.keys(local.customRules).length > 0)) {
      (async () => {
        try {
          if (local.following.length > 0) {
            await fetch("/api/site/member/sources/batch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sourceIds: local.following, state: "following" }),
            });
          }
          if (local.muted.length > 0) {
            await fetch("/api/site/member/sources/batch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sourceIds: local.muted, state: "muted" }),
            });
          }
          if (local.customRules) {
            for (const [sId, r] of Object.entries(local.customRules)) {
              await fetch("/api/site/member/sources/preference", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sourceId: sId, customRules: r }),
              });
            }
          }
          // Clear local sync stash
          saveLocalPrefs({ following: [], muted: [], customRules: {} });
          await refresh();
        } catch (err) {
          console.warn("Failed to sync local source preferences to cloud", err);
        }
      })();
    }
  }, [member, refresh]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeModal = useCallback(() => setIsDrawerOpen(false), []);

  const toggleFollow = useCallback(
    async (sourceId: string) => {
      const isAlreadyFollowing = followingSet.has(sourceId);
      const nextState: MemberSourceState = isAlreadyFollowing ? "default" : "following";

      if (!isAlreadyFollowing) {
        if (followingIds.length >= effectiveMaxFollowing) {
          openLimitModal(
            currentTier === "free"
              ? `普通读者最多可关注 ${effectiveMaxFollowing} 家信源（当前已达上限 ${followingIds.length}/${effectiveMaxFollowing}）。升级为 PRO 会员即可解锁关注 50 家信源与定制分流规则！`
              : `个人专业版最多可关注 ${effectiveMaxFollowing} 家信源（当前已达上限 ${followingIds.length}/${effectiveMaxFollowing}）。升级为企业团队版即可享无限制信源全量关注！`
          );
          return;
        }
      }

      // Optimistic update
      setFollowingIds((prev) =>
        isAlreadyFollowing ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
      );
      setMutedIds((prev) => prev.filter((id) => id !== sourceId));
      setSources((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, state: nextState } : s))
      );

      if (!member) {
        const local = loadLocalPrefs();
        const nextFollowing = isAlreadyFollowing
          ? local.following.filter((id) => id !== sourceId)
          : [...local.following, sourceId];
        const nextMuted = local.muted.filter((id) => id !== sourceId);
        saveLocalPrefs({ following: nextFollowing, muted: nextMuted, customRules: local.customRules });
        return;
      }

      try {
        const res = await fetch("/api/site/member/sources/preference", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceId, state: nextState }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          openLimitModal(errData?.detail || "更新关注状态失败");
          await refresh();
        }
      } catch (err) {
        console.error("Failed to update follow preference", err);
        refresh();
      }
    },
    [followingSet, followingIds.length, effectiveMaxFollowing, currentTier, openLimitModal, member, refresh]
  );

  const toggleMute = useCallback(
    async (sourceId: string) => {
      const isAlreadyMuted = mutedSet.has(sourceId);
      const nextState: MemberSourceState = isAlreadyMuted ? "default" : "muted";

      // Optimistic update
      setMutedIds((prev) =>
        isAlreadyMuted ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
      );
      setFollowingIds((prev) => prev.filter((id) => id !== sourceId));
      setSources((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, state: nextState } : s))
      );

      if (!member) {
        const local = loadLocalPrefs();
        const nextMuted = isAlreadyMuted
          ? local.muted.filter((id) => id !== sourceId)
          : [...local.muted, sourceId];
        const nextFollowing = local.following.filter((id) => id !== sourceId);
        saveLocalPrefs({ following: nextFollowing, muted: nextMuted, customRules: local.customRules });
        return;
      }

      try {
        await fetch("/api/site/member/sources/preference", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceId, state: nextState }),
        });
      } catch (err) {
        console.error("Failed to update mute preference", err);
        refresh();
      }
    },
    [mutedSet, member, refresh]
  );

  const updateCustomRule = useCallback(
    async (sourceId: string, rule: SourceCustomRule) => {
      const hasActive = rule && Object.values(rule).some((v) => v !== undefined && (Array.isArray(v) ? v.length > 0 : !!v));
      if (hasActive && !effectiveAllowCustomRules) {
        openLimitModal("信源高级分流与分类过滤属于 PRO 会员专属特权，升级 PRO 即可精确掌控各个信源的展示范围与分类。");
        return;
      }

      // Optimistic update
      setCustomRules((prev) => {
        const next = { ...prev, [sourceId]: rule };
        return next;
      });
      setSources((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, customRules: rule } : s))
      );

      if (!member) {
        const local = loadLocalPrefs();
        const nextRules = { ...(local.customRules || {}), [sourceId]: rule };
        saveLocalPrefs({ following: local.following, muted: local.muted, customRules: nextRules });
        return;
      }

      try {
        const res = await fetch("/api/site/member/sources/preference", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceId, customRules: rule }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          openLimitModal(errData?.detail || "设置过滤规则失败");
          await refresh();
        }
      } catch (err) {
        console.error("Failed to update custom rule", err);
        refresh();
      }
    },
    [effectiveAllowCustomRules, openLimitModal, member, refresh]
  );

  const getCustomRule = useCallback(
    (sourceId: string) => {
      return customRules[sourceId];
    },
    [customRules]
  );

  const batchFollow = useCallback(
    async (sourceIds: string[]) => {
      const toAdd = sourceIds.filter((id) => !followingSet.has(id));
      if (toAdd.length === 0) return;

      if (followingIds.length + toAdd.length > effectiveMaxFollowing) {
        openLimitModal(
          currentTier === "free"
            ? `一键批量关注需要 ${toAdd.length} 个关注名额，普通读者关注上限为 ${effectiveMaxFollowing} 家。升级 PRO 即可一键关注全网顶尖 AI 实验室！`
            : `关注数量超出当前套餐最大上限 (${effectiveMaxFollowing} 家)，请升级企业团队版以获取无限制全量关注。`
        );
        return;
      }

      setFollowingIds((prev) => Array.from(new Set([...prev, ...sourceIds])));
      setMutedIds((prev) => prev.filter((id) => !sourceIds.includes(id)));
      setSources((prev) =>
        prev.map((s) => (sourceIds.includes(s.id) ? { ...s, state: "following" } : s))
      );

      if (!member) {
        const local = loadLocalPrefs();
        const nextFollowing = Array.from(new Set([...local.following, ...sourceIds]));
        const nextMuted = local.muted.filter((id) => !sourceIds.includes(id));
        saveLocalPrefs({ following: nextFollowing, muted: nextMuted, customRules: local.customRules });
        return;
      }

      try {
        const res = await fetch("/api/site/member/sources/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceIds, state: "following" }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          openLimitModal(errData?.detail || "批量关注失败");
          await refresh();
        }
      } catch (err) {
        console.error("Failed to batch follow", err);
        refresh();
      }
    },
    [followingSet, followingIds.length, effectiveMaxFollowing, currentTier, openLimitModal, member, refresh]
  );

  const batchReset = useCallback(
    async (sourceIds: string[]) => {
      setFollowingIds((prev) => prev.filter((id) => !sourceIds.includes(id)));
      setMutedIds((prev) => prev.filter((id) => !sourceIds.includes(id)));
      setSources((prev) =>
        prev.map((s) => (sourceIds.includes(s.id) ? { ...s, state: "default" } : s))
      );

      if (!member) {
        const local = loadLocalPrefs();
        const nextFollowing = local.following.filter((id) => !sourceIds.includes(id));
        const nextMuted = local.muted.filter((id) => !sourceIds.includes(id));
        saveLocalPrefs({ following: nextFollowing, muted: nextMuted, customRules: local.customRules });
        return;
      }

      try {
        await fetch("/api/site/member/sources/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceIds, state: "default" }),
        });
      } catch (err) {
        console.error("Failed to batch reset", err);
        refresh();
      }
    },
    [member, refresh]
  );

  const isFollowing = useCallback((sourceId: string) => followingSet.has(sourceId), [followingSet]);
  const isMuted = useCallback((sourceId: string) => mutedSet.has(sourceId), [mutedSet]);

  return (
    <SourcePreferencesContext.Provider
      value={{
        sources,
        followingIds,
        mutedIds,
        followingSet,
        mutedSet,
        followingCount: followingIds.length,
        mutedCount: mutedIds.length,
        customRules,
        loading,
        isDrawerOpen,
        openDrawer,
        closeDrawer: closeModal,
        toggleFollow,
        toggleMute,
        updateCustomRule,
        getCustomRule,
        batchFollow,
        batchReset,
        isFollowing,
        isMuted,
        refresh,
        maxFollowing: effectiveMaxFollowing,
        canFollowMore: followingIds.length < effectiveMaxFollowing,
        tier: currentTier,
        allowCustomRules: effectiveAllowCustomRules,
        limitModalOpen,
        limitModalReason,
        openLimitModal,
        closeLimitModal,
      }}
    >
      {children}
    </SourcePreferencesContext.Provider>
  );
}

export function useSourcePreferences() {
  const ctx = useContext(SourcePreferencesContext);
  if (!ctx) {
    throw new Error("useSourcePreferences must be used within a SourcePreferencesProvider");
  }
  return ctx;
}
