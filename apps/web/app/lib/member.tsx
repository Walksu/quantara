import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { MemberProfile, RedeemKeyResponse } from "@aihot/contracts/pro";

interface MemberContextType {
  member: MemberProfile | null;
  loading: boolean;
  isPro: boolean;
  isTeam: boolean;
  remainingDays: number;
  isModalOpen: boolean;
  modalTab: "google" | "key" | "wechat";
  openModal: (tab?: "google" | "key" | "wechat") => void;
  closeModal: () => void;
  refresh: () => Promise<void>;
  redeemKey: (keyCode: string) => Promise<RedeemKeyResponse>;
  loginWithGoogle: (returnUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const MEMBER_CACHE_KEY = "quantara_member_cached";

export function readCachedMember(): MemberProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(MEMBER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.id) {
      return parsed as MemberProfile;
    }
  } catch {
    // Ignore corrupt storage
  }
  return null;
}

export function writeCachedMember(profile: MemberProfile | null): void {
  if (typeof window === "undefined") return;
  try {
    if (profile) {
      localStorage.setItem(MEMBER_CACHE_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(MEMBER_CACHE_KEY);
    }
  } catch {}
}

const MemberContext = createContext<MemberContextType | null>(null);

export function MemberProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"google" | "key" | "wechat">("google");

  // Immediately restore cached member on client hydration to eliminate loading flicker
  useEffect(() => {
    const cached = readCachedMember();
    if (cached) {
      setMember(cached);
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/site/auth/me", {
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const current = data?.member || null;
        setMember(current);
        writeCachedMember(current);
      } else if (res.status === 401 || res.status === 403) {
        setMember(null);
        writeCachedMember(null);
      }
    } catch (err) {
      console.warn("Failed to check member status", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openModal = useCallback((tab: "google" | "key" | "wechat" = "google") => {
    setModalTab(tab);
    setIsModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const loginWithGoogle = useCallback(async (returnUrl?: string) => {
    try {
      const state = returnUrl || window.location.pathname;
      const res = await fetch(`/api/site/auth/google/url?state=${encodeURIComponent(state)}`);
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        const text = await res.text().catch(() => "");
        throw new Error(text || "后端服务暂时未就绪 (502)，请稍后重试");
      }
      if (!res.ok || !data?.url) {
        throw new Error(data?.detail || data?.message || "获取 Google 登录地址失败");
      }
      window.location.href = data.url;
    } catch (err: any) {
      console.error("Google login redirect failed", err);
      alert(err.message || "无法连接到 Google 登录服务，请检查网络或后端状态");
    }
  }, []);

  const redeemKey = useCallback(
    async (keyCode: string): Promise<RedeemKeyResponse> => {
      const res = await fetch("/api/site/auth/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyCode }),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        const text = await res.text().catch(() => "");
        throw new Error(text || "后端服务暂时未就绪，请稍后重试");
      }
      if (!res.ok || !data) {
        throw new Error(data?.detail || data?.message || "兑换激活失败，请核对授权码");
      }
      setMember(data.member);
      writeCachedMember(data.member);
      return data;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/site/auth/logout", { method: "POST" });
    } finally {
      setMember(null);
      writeCachedMember(null);
    }
  }, []);

  const isPro = Boolean(member?.isPro);
  const isTeam = member?.tier === "pro_team";
  const remainingDays = member?.remainingDays || 0;

  return (
    <MemberContext.Provider
      value={{
        member,
        loading,
        isPro,
        isTeam,
        remainingDays,
        isModalOpen,
        modalTab,
        openModal,
        closeModal,
        refresh,
        redeemKey,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </MemberContext.Provider>
  );
}

export function useMember(): MemberContextType {
  const ctx = useContext(MemberContext);
  if (!ctx) {
    return {
      member: null,
      loading: false,
      isPro: false,
      isTeam: false,
      remainingDays: 0,
      isModalOpen: false,
      modalTab: "google",
      openModal: () => {},
      closeModal: () => {},
      refresh: async () => {},
      redeemKey: async () => ({ success: false, message: "Not initialized" }),
      loginWithGoogle: async () => {},
      logout: async () => {},
    };
  }
  return ctx;
}
