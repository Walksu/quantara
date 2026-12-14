// Site navigation, one place for the desktop sidebar, the mobile tab bar and the mobile "更多" page.
import { FEATURES } from "@aihot/industry/features";
import type { ReactNode } from "react";
import type { MessageKey } from "../../i18n/messages";
import { stripLocale } from "../../i18n/locale";
import {
  IconApps, IconBolt, IconBookmark, IconChart, IconDoc, IconFlame, IconGlobe, IconGrid, IconHeart, IconHistory, IconList, IconMail, IconMessage, IconPlug, IconSparkles, IconUsers, IconVideo,
} from "../icons";

export interface NavItem {
  to: string;
  /** Chinese label kept for call sites that have not moved to `labelKey`. */
  label: string;
  labelKey: MessageKey;
  icon: (p: { size?: number }) => ReactNode;
  /** Match the path exactly (the home page). */
  end?: boolean;
  /** Shows the unread dot while the changelog has news. */
  changelog?: boolean;
}

export const SIDEBAR: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "内容",
    items: [
      { to: "/", labelKey: "nav.featured", label: "今日精选", icon: IconBolt, end: true },
      { to: "/frontier", labelKey: "nav.frontier", label: "前沿论文", icon: IconSparkles },
      { to: "/daily", labelKey: "nav.daily", label: "AI 日报", icon: IconDoc },
      { to: "/deep-dives", labelKey: "nav.deepDives", label: "深度拆解", icon: IconApps },
      { to: "/explore", labelKey: "nav.explore", label: "基态探索 / Agent 问答", icon: IconSparkles },
      { to: "/all", labelKey: "nav.all", label: "全部动态", icon: IconList },
      { to: "/hot", labelKey: "nav.hot", label: "热点榜", icon: IconFlame },
      { to: "/topics", labelKey: "nav.topics", label: "主题", icon: IconGrid },
      { to: "/library", labelKey: "nav.library", label: "文章库", icon: IconDoc },
      { to: "/watch", labelKey: "nav.watch", label: "视听", icon: IconVideo },
      { to: "/interviews", labelKey: "nav.interviews", label: "访谈", icon: IconUsers },
      { to: "/sources", labelKey: "nav.sources", label: "信源共建", icon: IconGlobe },
      { to: "/pro", labelKey: "nav.proLong", label: "PRO通讯订阅", icon: IconMail },
      { to: "/reports", labelKey: "nav.reports", label: "白皮书研报", icon: IconDoc },
      { to: "/council", labelKey: "nav.council", label: "私享智囊团", icon: IconUsers },
      { to: "/products", labelKey: "nav.products", label: "行业产品", icon: IconApps },
      { to: "/starred", labelKey: "nav.starred", label: "收藏", icon: IconBookmark },
    ],
  },
  // The optional AI-only modules (industry/features.ts).
  ...(FEATURES.leaderboard || FEATURES.codexResetMonitor
    ? [
        {
          title: "模型",
          items: [
            ...(FEATURES.leaderboard ? [{ to: "/leaderboard", labelKey: "nav.leaderboard" as const, label: "模型榜", icon: IconChart }] : []),
            ...(FEATURES.codexResetMonitor ? [{ to: "/codex-reset", labelKey: "nav.codex" as const, label: "Tibo重置监控", icon: IconHistory }] : []),
          ],
        },
      ]
    : []),
  {
    title: "更多",
    items: [
      { to: "/sponsor", labelKey: "nav.sponsor", label: "商业合作", icon: IconBolt },
      { to: "/developer", labelKey: "nav.developer", label: "开放平台 / API", icon: IconPlug },
      { to: "/agent", labelKey: "nav.agent", label: "Agent 接入", icon: IconPlug },
      { to: "/about", labelKey: "nav.about", label: "关于", icon: IconHeart },
      { to: "/changelog", labelKey: "nav.changelog", label: "更新日志", icon: IconHistory, changelog: true },
      { to: "/feedback", labelKey: "nav.feedback", label: "反馈", icon: IconMessage },
    ],
  },
];

export const TABBAR: NavItem[] = [
  { to: "/", labelKey: "nav.featured", label: "精选", icon: IconBolt, end: true },
  { to: "/all", labelKey: "nav.allShort", label: "全部", icon: IconList },
  { to: "/daily", labelKey: "nav.daily", label: "日报", icon: IconDoc },
  { to: "/more", labelKey: "nav.more", label: "更多", icon: IconApps, changelog: true },
];

/** Pages reached from the mobile "更多" tab keep that tab highlighted. */
export const MORE_PATHS = ["/more", "/frontier", "/deep-dives", "/sources", "/hot", "/topics", "/library", "/watch", "/interviews", "/pro", "/reports", "/council", "/products", "/sponsor", "/starred", "/leaderboard", "/codex-reset", "/agent", "/developer", "/about", "/changelog", "/feedback", "/terms", "/privacy"];

/** Desktop top bar: converged 4+1 navigation. Secondary entries live in TOP_NAV_MORE. */
export const TOP_NAV: NavItem[] = [
  { to: "/", labelKey: "nav.featured", label: "今日精选", icon: IconBolt, end: true },
  { to: "/frontier", labelKey: "nav.frontier", label: "前沿论文", icon: IconSparkles },
  { to: "/daily", labelKey: "nav.daily", label: "AI 日报", icon: IconDoc },
  { to: "/deep-dives", labelKey: "nav.deepDives", label: "深度拆解", icon: IconApps },
  { to: "/pro", labelKey: "nav.pro", label: "PRO", icon: IconMail },
];

/** Secondary and expansion modules shown in the More dropdown and mobile drawer. */
export const TOP_NAV_MORE: NavItem[] = [
  { to: "/hot", labelKey: "nav.hot", label: "热点榜", icon: IconFlame },
  { to: "/all", labelKey: "nav.all", label: "全部动态", icon: IconList },
  { to: "/topics", labelKey: "nav.topics", label: "主题", icon: IconGrid },
  { to: "/sources", labelKey: "nav.sources" as const, label: "信源共建", icon: IconGlobe },
  { to: "/reports", labelKey: "nav.reports", label: "白皮书研报", icon: IconDoc },
  { to: "/council", labelKey: "nav.council", label: "私享智囊团", icon: IconUsers },
  ...(FEATURES.leaderboard ? [{ to: "/leaderboard", labelKey: "nav.leaderboard" as const, label: "模型榜", icon: IconChart }] : []),
  ...(FEATURES.codexResetMonitor ? [{ to: "/codex-reset", labelKey: "nav.codex" as const, label: "Tibo重置监控", icon: IconHistory }] : []),
  { to: "/developer", labelKey: "nav.developer" as const, label: "开放平台 / API", icon: IconPlug },
  { to: "/agent", labelKey: "nav.agent", label: "Agent 接入", icon: IconPlug },
  { to: "/sponsor", labelKey: "nav.sponsor", label: "商业合作", icon: IconBolt },
  { to: "/about", labelKey: "nav.about", label: "关于", icon: IconHeart },
];

/** Secondary places in the site footer. The top bar already carries the daily reading list. */
export const FOOTER_PLACES: Array<{ to: string; labelKey: MessageKey }> = [
  { to: "/deep-dives", labelKey: "nav.deepDives" },
  { to: "/sources", labelKey: "nav.sources" },
  { to: "/daily", labelKey: "footer.daily" },
  { to: "/reports", labelKey: "footer.reports" },
  { to: "/developer", labelKey: "nav.developer" },
  { to: "/about", labelKey: "nav.about" },
];

/** Legal links. The disclaimer is section 5 of the terms page, rendered as #s5. */
export const FOOTER_LEGAL: Array<{ to: string; labelKey: MessageKey }> = [
  { to: "/terms", labelKey: "footer.terms" },
  { to: "/privacy", labelKey: "footer.privacy" },
  { to: "/terms#s5", labelKey: "footer.disclaimer" },
];

export function tabIsActive(item: NavItem, pathname: string): boolean {
  const path = stripLocale(pathname);
  if (item.end) return path === item.to;
  if (item.to === "/more") return MORE_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (item.to === "/daily") return /^\/(daily|weekly|monthly)(\/|$)/.test(path);
  if (item.to === "/deep-dives") return /^\/(deep-dives|products|library|interviews|watch)(\/|$)/.test(path);
  return path === item.to || path.startsWith(`${item.to}/`);
}
