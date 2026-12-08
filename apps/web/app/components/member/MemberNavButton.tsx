import { useMember } from "../../lib/member";
import { useLocale, useT } from "../../i18n/use-locale";
import { IconUser } from "../icons";

const compactButton = "inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-full border text-ink transition-colors sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 sm:text-[12.5px]";

export function MemberNavButton() {
  const tr = useT();
  const locale = useLocale();
  const isEn = locale === "en";
  const { member, isPro, remainingDays, openModal, loading } = useMember();

  if (loading) {
    return (
      <div suppressHydrationWarning className="size-9 shrink-0 animate-pulse rounded-full bg-surface-2 sm:h-8 sm:w-20" />
    );
  }

  if (member && isPro) {
    const label = isEn ? `Active PRO Member, ${remainingDays} days remaining` : `已开通 PRO 会员，剩余 ${remainingDays} 天`;
    return (
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => openModal()}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-[11px] font-semibold text-ink hover:border-line-strong hover:bg-surface sm:px-3 sm:py-1.5 sm:text-[12.5px]"
        title={label}
        aria-label={label}
      >
        <span className="size-1.5 rounded-full bg-emerald-500" />
        <span className="text-[11px] font-semibold sm:hidden">PRO</span>
        <span className="hidden sm:inline">
          {member.tier === "pro_team" ? (isEn ? "Team" : "团队版") : "PRO"}
        </span>
        <span className="hidden font-mono text-[11px] font-medium text-ink-3 sm:inline">({remainingDays}d)</span>
      </button>
    );
  }

  if (member && !isPro) {
    const label = isEn ? `Signed in: ${member.nickname}. Upgrade PRO` : `已登录：${member.nickname}。升级 PRO`;
    return (
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => openModal("google")}
        className={`${compactButton} border-line-soft bg-surface font-medium text-ink-2 hover:border-line hover:bg-surface-2`}
        title={label}
        aria-label={label}
      >
        <span className="grid size-5 place-items-center rounded-full bg-ink text-[10px] font-bold text-bg sm:size-4">
          {member.nickname.slice(0, 1)}
        </span>
        <span className="hidden max-w-[80px] truncate font-medium text-ink-2 sm:inline">
          {member.nickname}
        </span>
        <span className="hidden font-semibold text-ink sm:inline">{isEn ? "Upgrade PRO" : "升级 PRO"}</span>
      </button>
    );
  }

  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={() => openModal("google")}
      className={`${compactButton} border-line bg-surface font-medium shadow-2xs hover:border-line-strong hover:bg-surface-2`}
      aria-label={tr("chrome.signIn")}
    >
      <IconUser size={16} className="sm:hidden" />
      <span className="hidden font-semibold sm:inline">{tr("chrome.signIn")}</span>
    </button>
  );
}
