import { useLocation } from "react-router";
import { LEADERBOARD_BOARD_LABELS, LEADERBOARD_PUBLIC_BOARDS } from "@aihot/contracts/taxonomy";
import { PillTabs } from "../../components/ui/Tabs";
import { boardHref } from "./format";
import { useLocale } from "../../i18n/use-locale";

export const LEADERBOARD_BOARD_LABELS_EN: Record<string, string> = {
  overall: "Overall",
  coding: "Coding",
  reasoning: "Reasoning",
  knowledge: "Knowledge",
  work: "Workplace",
};

/** Board switcher. It lives in the shared layout, so the thumb glides between boards. */
export function BoardTabs() {
  const { pathname } = useLocation();
  const locale = useLocale();
  const isEn = locale === "en";
  const active = LEADERBOARD_PUBLIC_BOARDS.find((k) => boardHref(k, locale) === pathname) ?? "overall";
  return (
    <PillTabs
      layoutId="lb-board"
      label={isEn ? "Board" : "榜单"}
      active={active}
      items={LEADERBOARD_PUBLIC_BOARDS.map((k) => ({
        key: k,
        label: isEn ? (LEADERBOARD_BOARD_LABELS_EN[k] || LEADERBOARD_BOARD_LABELS[k]) : LEADERBOARD_BOARD_LABELS[k],
        to: boardHref(k, locale),
      }))}
    />
  );
}
