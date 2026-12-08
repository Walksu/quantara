import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useMember } from "../../lib/member";
import { useSourcePreferences } from "../../lib/source-preferences";
import { useLocale } from "../../i18n/use-locale";
import { IconBolt, IconClose } from "../icons";
import { DailyMailCard } from "./DailyMailCard";

function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

export function MemberModal() {
  const locale = useLocale();
  const isEn = locale === "en";
  const {
    member,
    isPro,
    remainingDays,
    isModalOpen,
    modalTab,
    closeModal,
    redeemKey,
    loginWithGoogle,
    refresh,
    logout,
  } = useMember();

  const { followingCount, openDrawer } = useSourcePreferences();

  const [activeTab, setActiveTab] = useState<"google" | "key" | "wechat">(modalTab);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [keyCode, setKeyCode] = useState("");
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemError, setRedeemError] = useState("");
  const [redeemSuccess, setRedeemSuccess] = useState("");

  // WeChat QR state
  const [ticket, setTicket] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrExpired, setQrExpired] = useState(false);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    setActiveTab(modalTab);
    setRedeemError("");
    setRedeemSuccess("");
    setGoogleLoading(false);
  }, [modalTab, isModalOpen]);

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch {
      setGoogleLoading(false);
    }
  };

  // Load WeChat QR Code when tab is wechat
  useEffect(() => {
    if (!isModalOpen || activeTab !== "wechat" || member) return;

    let intervalId: any = null;
    let cancelled = false;

    async function loadQr() {
      setQrLoading(true);
      setQrExpired(false);
      try {
        const res = await fetch("/api/site/auth/wechat/qrcode");
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          setTicket(data.ticket);
          setQrUrl(data.qrUrl);

          // Start polling
          intervalId = setInterval(async () => {
            try {
              const pollRes = await fetch(
                `/api/site/auth/wechat/poll?ticket=${encodeURIComponent(data.ticket)}`
              );
              if (pollRes.ok) {
                const pollData = await pollRes.json();
                if (pollData.status === "confirmed") {
                  clearInterval(intervalId);
                  await refresh();
                  closeModal();
                } else if (pollData.status === "expired") {
                  clearInterval(intervalId);
                  setQrExpired(true);
                }
              }
            } catch (pollErr) {
              console.warn("Poll wechat failed", pollErr);
            }
          }, 2000);
        }
      } catch (err) {
        console.error("Failed to fetch wechat qrcode", err);
      } finally {
        if (!cancelled) setQrLoading(false);
      }
    }

    loadQr();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [isModalOpen, activeTab, member, refresh, closeModal]);

  if (!isModalOpen) return null;

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyCode.trim()) return;

    setRedeemLoading(true);
    setRedeemError("");
    setRedeemSuccess("");

    try {
      const res = await redeemKey(keyCode.trim().toUpperCase());
      setRedeemSuccess(res.message);
      setKeyCode("");
      setTimeout(() => {
        closeModal();
      }, 1500);
    } catch (err: any) {
      setRedeemError(err.message || "兑换失败，请核对授权码");
    } finally {
      setRedeemLoading(false);
    }
  };

  const handleSimulateWechat = async () => {
    if (!ticket) return;
    setSimulating(true);
    try {
      const res = await fetch("/api/site/auth/wechat/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket }),
      });
      if (res.ok) {
        // Will be picked up by the next poll or direct refresh
        setTimeout(async () => {
          await refresh();
          closeModal();
        }, 600);
      }
    } catch (err) {
      console.error("Simulation failed", err);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line-soft bg-surface p-6 shadow-2xl sm:p-8 text-ink animate-in fade-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          type="button"
          onClick={closeModal}
          className="absolute right-5 top-5 grid size-8 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
          aria-label={isEn ? "Close dialog" : "关闭弹窗"}
        >
          <IconClose size={18} />
        </button>

        {/* Modal Header */}
        <div className="text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-line-soft px-3 py-1 text-[11.5px] font-semibold text-ink-2">
            <span>{isEn ? "Quantara PRO Membership & Access" : "量子基态 PRO 会员与通行证"}</span>
          </div>
          <h2 className="mt-3 font-serif text-[22px] font-bold tracking-tight sm:text-[24px]">
            {member
              ? (isEn ? "Membership & Account" : "会员身份与状态")
              : (isEn ? "Sign In or Activate PRO" : "登录或激活 PRO 权限")}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
            {member
              ? (isEn ? "View your membership validity and linked accounts, or enter a license key to renew." : "查看您的会员有效期与绑定账号，或输入新授权码续期")
              : (isEn ? "One-click Google sign in or enterprise license key activation." : "支持 Google 账号一键快捷登录与企业授权码兑换")}
          </p>
        </div>

        {/* If member already logged in: Profile summary */}
        {member && (
          <div className="mt-5 rounded-2xl border border-gold-deep/20 bg-amber-soft/30 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-full bg-gold-deep text-white font-bold text-[16px]">
                  {member.nickname.slice(0, 1)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[14.5px]">{member.nickname}</span>
                    <span className="rounded-full bg-gold-deep px-2 py-0.5 text-[10.5px] font-bold text-white uppercase">
                      {member.tier === "pro_team" ? (isEn ? "Team PRO" : "企业团队版") : member.isPro ? (isEn ? "Personal PRO" : "个人专业版") : (isEn ? "Standard Reader" : "普通读者")}
                    </span>
                  </div>
                  {member.email && (
                    <div className="mt-0.5 text-[12px] text-ink-3 font-mono">
                      {member.email}
                    </div>
                  )}
                  <div className="mt-0.5 text-[12px] text-ink-3">
                    {member.isPro
                      ? (isEn
                          ? `Validity: ${remainingDays} days remaining (until ${new Date(member.validUntil!).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })})`
                          : `有效天数：剩余 ${remainingDays} 天 (至 ${new Date(member.validUntil!).toLocaleDateString("zh-CN")})`)
                      : (isEn ? "Currently inactive. Enter an activation key or upgrade." : "当前为未开通状态，请输入激活码升级")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="text-[12px] text-ink-4 hover:text-hot hover:underline"
              >
                {isEn ? "Sign out" : "退出登录"}
              </button>
            </div>
          </div>
        )}

        {member && (
          <div className="mt-4">
            <DailyMailCard />
          </div>
        )}

        {!isPro && (
          <Link
            to={isEn ? "/en/pro?tab=membership#pricing" : "/pro?tab=membership#pricing"}
            onClick={closeModal}
            className="mt-4 flex items-center justify-between rounded-2xl border border-line-strong bg-surface p-3.5 text-ink hover:border-ink transition-all group shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="text-left">
                <div className="text-[13.5px] font-bold text-ink transition-colors">
                  {isEn ? "Upgrade to Quantara PRO (Single Pass)" : "开通 Quantara PRO 全域通行证"}
                </div>
                <div className="text-[11.5px] text-ink-3">
                  {isEn ? "Exclusive columns · Whitepapers free · 5,000 req/day DaaS API" : "独家架构专栏 · 历年白皮书全免 · 5,000次/日商业 API"}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-ink px-3 py-1 text-[12px] font-semibold text-bg shrink-0 transition-opacity group-hover:opacity-90">
              {isEn ? "$39/yr or ¥229/yr →" : "¥229/年 →"}
            </span>
          </Link>
        )}

        {/* Tabs switcher */}
        <div className="mt-6 flex rounded-xl bg-surface-2 p-1 border border-line-soft">
          <button
            type="button"
            onClick={() => setActiveTab("google")}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] font-medium transition-all ${
              activeTab === "google"
                ? "bg-surface text-ink shadow-xs font-semibold"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            <GoogleIcon size={14} />
            <span>Google</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("key")}
            className={`flex-1 rounded-lg py-2 text-[12.5px] font-medium transition-all ${
              activeTab === "key"
                ? "bg-surface text-ink shadow-xs font-semibold"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            🔑 {isEn ? "License Key" : "授权码"}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("wechat")}
            className={`flex-1 rounded-lg py-2 text-[12.5px] font-medium transition-all ${
              activeTab === "wechat"
                ? "bg-surface text-ink shadow-xs font-semibold"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            💬 {isEn ? "WeChat" : "微信"}
          </button>
        </div>

        {/* Tab 0: Google Sign-In */}
        {activeTab === "google" && (
          <div className="mt-5 space-y-4">
            {member ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-line-soft bg-surface-2/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-ink-3">{isEn ? "Authentication Method" : "当前账号认证方式"}</span>
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <GoogleIcon size={14} />
                      {member.hasGoogleBound ? (isEn ? "Google Account Linked" : "已绑定 Google 账号") : (isEn ? "Google Not Linked" : "未绑定 Google")}
                    </span>
                  </div>
                  {member.email && (
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-ink-3">{isEn ? "Linked Email" : "关联邮箱"}</span>
                      <span className="text-[12.5px] font-mono text-ink">{member.email}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-ink-3">{isEn ? "Display Name" : "用户昵称"}</span>
                    <span className="text-[12.5px] font-medium text-ink">{member.nickname}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-ink-3">{isEn ? "Account ID" : "账号标识"}</span>
                    <span className="text-[11px] font-mono text-ink-3 truncate max-w-[200px]">
                      {member.id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-line-soft pt-2.5">
                    <span className="text-[12px] font-medium text-ink-3">{isEn ? "Custom Feeds" : "信源定制"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        closeModal();
                        openDrawer();
                      }}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent hover:underline"
                    >
                      <span>{isEn ? `${followingCount} followed sources · Manage` : `已关注 ${followingCount} 个信源 · 管理`}</span>
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                  </div>
                </div>

                {!member.hasGoogleBound ? (
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleLoading}
                    className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-surface hover:bg-surface-2 py-2.5 px-4 text-[13.5px] font-semibold text-ink shadow-xs transition-all disabled:opacity-50"
                  >
                    {googleLoading ? (
                      <div className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                    ) : (
                      <GoogleIcon size={18} />
                    )}
                    <span>{isEn ? "Link / Switch Google Account" : "关联 / 切换 Google 账号"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full rounded-xl border border-line-soft bg-surface py-2 text-[13px] font-medium text-hot hover:bg-red-500/5 transition-colors"
                  >
                    {isEn ? "Sign out" : "退出登录"}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-line-soft bg-surface-2/40 p-3.5 space-y-2">
                  <div className="flex items-start gap-2.5 text-[12.5px] text-ink-2">
                    <span className="font-mono text-[11px] text-ink-4 uppercase shrink-0 pt-0.5">01</span>
                    <div>
                      <span className="font-semibold text-ink">{isEn ? "One-Click Instant Access: " : "一键即开即用："}</span>
                      <span className="text-ink-3">{isEn ? "No password needed, direct official OAuth 2.0 flow" : "无需密码，官方 OAuth 2.0 协议直连"}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 text-[12.5px] text-ink-2">
                    <span className="font-mono text-[11px] text-ink-4 uppercase shrink-0 pt-0.5">02</span>
                    <div>
                      <span className="font-semibold text-ink">{isEn ? "Cross-Device Sync: " : "个性化信源定制："}</span>
                      <span className="text-ink-3">{isEn ? "Sync your bookmarks and followed sources across devices" : "多端同步关注列表，打造私属情报 Timeline"}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 text-[12.5px] text-ink-2">
                    <span className="font-mono text-[11px] text-ink-4 uppercase shrink-0 pt-0.5">03</span>
                    <div>
                      <span className="font-semibold text-ink">{isEn ? "PRO Entitlements: " : "会员特权打通："}</span>
                      <span className="text-ink-3">{isEn ? "Automatically connects your active personal or team seats" : "自动关联已持有的个人或团队 PRO 席位"}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={googleLoading}
                  className="w-full flex items-center justify-center gap-3 rounded-2xl border border-line-strong bg-white text-zinc-800 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 py-3 px-4 text-[14px] font-semibold shadow-xs transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  {googleLoading ? (
                    <>
                      <div className="size-4 animate-spin rounded-full border-2 border-zinc-600 border-t-transparent" />
                      <span>{isEn ? "Connecting to Google OAuth..." : "正在启动 Google 安全授权..."}</span>
                    </>
                  ) : (
                    <>
                      <GoogleIcon size={19} />
                      <span>{isEn ? "Continue with Google" : "使用 Google 账号继续"}</span>
                    </>
                  )}
                </button>

                <p className="text-center text-[11px] leading-relaxed text-ink-4">
                  {isEn ? "By continuing, you agree to Quantara's " : "点击继续即表示同意量子基态"}
                  <Link
                    to={isEn ? "/en/terms" : "/terms"}
                    target="_blank"
                    rel="noreferrer"
                    className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
                  >
                    {isEn ? "Terms of Service" : "《使用规则》"}
                  </Link>
                  {isEn ? " and " : "与"}
                  <Link
                    to={isEn ? "/en/privacy" : "/privacy"}
                    target="_blank"
                    rel="noreferrer"
                    className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
                  >
                    {isEn ? "Privacy Policy" : "《隐私说明》"}
                  </Link>
                  {isEn ? ". We only use your basic Google profile for authentication." : "。系统仅使用 Google 基础资料进行身份认证与数据同步。"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab 1: License Key Redeem */}
        {activeTab === "key" && (
          <form onSubmit={handleRedeem} className="mt-5 space-y-4">
            <div>
              <label htmlFor="key-code" className="block text-[12.5px] font-semibold text-ink-2 mb-1.5">
                {isEn ? "Enter 16-Character License Key" : "输入 16 位授权码 (License Key)"}
              </label>
              <input
                id="key-code"
                type="text"
                required
                placeholder={isEn ? "e.g. QTR-PRO-8F2A-99E1" : "例如：QTR-PRO-8F2A-99E1"}
                value={keyCode}
                onChange={(e) => setKeyCode(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 font-mono text-[14px] text-ink uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-4 focus:border-gold-deep focus:outline-hidden"
              />
              <p className="mt-1.5 text-[11.5px] text-ink-4">
                {isEn ? "Purchase personal PRO ($39/yr) or enterprise team tier ($499/yr) to receive your activation key." : "购买个人版 (¥229/年) 或企业团队版 (¥2,999/年) 均可获取专属激活码。"}
              </p>
            </div>

            {redeemError && (
              <div className="rounded-lg bg-red-500/10 p-3 text-[12.5px] text-red-600 dark:text-red-400">
                {redeemError}
              </div>
            )}

            {redeemSuccess && (
              <div className="rounded-lg bg-emerald-500/10 p-3 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400">
                {redeemSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={redeemLoading || !keyCode.trim()}
              className="w-full rounded-xl bg-accent py-2.5 text-[14px] font-semibold text-accent-contrast shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {redeemLoading ? (isEn ? "Verifying and activating..." : "正在核验并激活...") : (isEn ? "Activate PRO Access" : "立即激活 PRO 权益")}
            </button>

            <div className="pt-2 text-center text-[12px] text-ink-4">
              {isEn ? "Don't have a license key? " : "未持有授权码？"}
              <Link
                to={isEn ? "/en/pro#membership" : "/pro#membership"}
                onClick={closeModal}
                className="font-medium text-accent hover:underline ml-1"
              >
                {isEn ? "View tiers & procurement guide →" : "查看权益与采购指南 →"}
              </Link>
            </div>

            <p className="text-center text-[11px] leading-relaxed text-ink-4">
              {isEn ? "Redeeming indicates agreement to Quantara's " : "兑换激活即表示同意量子基态"}
              <Link
                to={isEn ? "/en/terms" : "/terms"}
                target="_blank"
                rel="noreferrer"
                className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
              >
                {isEn ? "Terms of Service" : "《使用规则》"}
              </Link>
              {isEn ? " and " : "与"}
              <Link
                to={isEn ? "/en/privacy" : "/privacy"}
                target="_blank"
                rel="noreferrer"
                className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
              >
                {isEn ? "Privacy Policy" : "《隐私说明》"}
              </Link>
              。
            </p>
          </form>
        )}

        {/* Tab 2: WeChat QR Code */}
        {activeTab === "wechat" && (
          <div className="mt-5 flex flex-col items-center">
            {qrLoading ? (
              <div className="grid h-48 w-48 place-items-center rounded-2xl bg-surface-2 text-[13px] text-ink-4">
                {isEn ? "Generating login QR code..." : "正在生成安全登录码..."}
              </div>
            ) : qrExpired ? (
              <div className="flex h-48 w-48 flex-col items-center justify-center rounded-2xl bg-surface-2 p-4 text-center">
                <span className="text-[13px] text-ink-3">{isEn ? "QR code expired" : "二维码已过期"}</span>
                <button
                  type="button"
                  onClick={() => setActiveTab("key")}
                  className="mt-2 text-[12px] font-semibold text-accent hover:underline"
                >
                  {isEn ? "Click to refresh" : "点击重新获取"}
                </button>
              </div>
            ) : (
              qrUrl && (
                <div className="overflow-hidden rounded-2xl border border-line-soft bg-white p-3 shadow-xs">
                  <img src={qrUrl} alt={isEn ? "WeChat Scan Login" : "微信扫码登录"} className="h-44 w-44 object-contain" />
                </div>
              )
            )}

            <p className="mt-3 text-[12.5px] text-ink-3">
              {isEn ? "Scan with WeChat mobile app for passwordless sign-in" : "打开手机微信扫一扫，无密码安全登录"}
            </p>

            <p className="mt-1.5 text-center text-[11px] leading-relaxed text-ink-4">
              {isEn ? "Signing in indicates agreement to Quantara's " : "扫码登录即表示同意量子基态"}
              <Link
                to={isEn ? "/en/terms" : "/terms"}
                target="_blank"
                rel="noreferrer"
                className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
              >
                {isEn ? "Terms of Service" : "《使用规则》"}
              </Link>
              {isEn ? " and " : "与"}
              <Link
                to={isEn ? "/en/privacy" : "/privacy"}
                target="_blank"
                rel="noreferrer"
                className="mx-0.5 text-ink-2 underline transition-colors hover:text-accent"
              >
                {isEn ? "Privacy Policy" : "《隐私说明》"}
              </Link>
              。
            </p>

            {/* Test Simulation Button for Demo & Verification */}
            <div className="mt-4 w-full pt-3 border-t border-line-soft">
              <button
                type="button"
                onClick={handleSimulateWechat}
                disabled={simulating || !ticket}
                className="w-full rounded-lg border border-dashed border-line-strong bg-surface-2 py-1.5 text-[12px] font-medium text-ink-3 transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
              >
                {simulating ? (isEn ? "Simulating scan..." : "正在模拟扫码认证...") : (isEn ? "🧪 Simulate WeChat Login (Test Env)" : "🧪 一键模拟扫码成功 (演示环境)")}
              </button>
              <p className="mt-1 text-center text-[11px] text-ink-4">
                {isEn ? "(Bypasses WeChat credentials for local verification)" : "（免配置微信开放平台凭证，方便即时联调测试）"}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
