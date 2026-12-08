// One morning letter for every active PRO member who turned reception on.
// The clock is 08:00 Asia/Shanghai for every recipient. The site does not know a
// reader's country, and the letter is not shifted per timezone.
// Membership expiry and unsubscribe both stop the mail.

import { randomBytes } from "node:crypto";
import { SITE } from "@aihot/industry/site";
import { beijingDate, beijingMidnight } from "@aihot/contracts/time";
import type { MemberProfile } from "@aihot/contracts/pro";
import { sql } from "../db.ts";
import { dailyUrl, itemUrl, siteUrl } from "../publication/links.ts";
import { candidates, sectionLabel, sectionOrder } from "../reports/compose.ts";
import { sendSmtp, smtpSettings, type OutboundMail } from "./smtp.ts";

export class MailError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  constructor(status: number, code: string, detail: string) {
    super(detail);
    this.name = "MailError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export type DailyMailLocale = "zh" | "en" | "bilingual" | "auto";

export interface DailyMailSubscription {
  email: string;
  status: "active" | "unsubscribed";
  locale: DailyMailLocale;
}

export interface DailyMailView {
  configured: boolean;
  eligible: boolean;
  subscription: DailyMailSubscription | null;
}

export interface DailyMailRun {
  date: string;
  status: "before-window" | "empty" | "unconfigured" | "done";
  sent: number;
  failed: number;
}

export interface DailyLetterItem {
  title: string;
  titleEn?: string | null;
  summary: string;
  summaryEn?: string | null;
  source: string;
  href: string;
}

export interface DailyLetterGroup {
  label: string;
  items: DailyLetterItem[];
}

export interface DailyLetter {
  groups: DailyLetterGroup[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) throw new MailError(400, "invalid_email", "请填写有效的邮箱");
  return email;
}

function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function dailyMailView(member: MemberProfile): Promise<DailyMailView> {
  const [row] = await sql<{ email: string; status: "active" | "unsubscribed"; locale: DailyMailLocale }[]>`
    SELECT email, status, coalesce(locale, 'auto') as locale FROM daily_mail_subscriptions WHERE member_id = ${member.id}`;
  return {
    configured: smtpSettings().enabled,
    eligible: member.isPro,
    subscription: row ? { email: row.email, status: row.status, locale: row.locale } : null,
  };
}

/** Turns reception on for an active subscriber. A stored login email is not used unless they submit it. */
export async function subscribeDailyMail(
  member: MemberProfile,
  rawEmail: string,
  preferredLocale?: DailyMailLocale
): Promise<DailyMailSubscription> {
  if (!member.isPro) throw new MailError(403, "subscribers_only", "此服务仅订阅用户可用");
  const email = normalizeEmail(rawEmail);
  const token = newToken();
  const validLocales = ["zh", "en", "bilingual", "auto"];
  const locale: DailyMailLocale = preferredLocale && validLocales.includes(preferredLocale) ? preferredLocale : "auto";

  const [row] = await sql<{ email: string; status: "active" | "unsubscribed"; locale: DailyMailLocale }[]>`
    INSERT INTO daily_mail_subscriptions (member_id, email, status, token, locale)
    VALUES (${member.id}, ${email}, 'active', ${token}, ${locale})
    ON CONFLICT (member_id) DO UPDATE SET
      email = EXCLUDED.email,
      status = 'active',
      locale = CASE WHEN EXCLUDED.locale <> 'auto' THEN EXCLUDED.locale ELSE daily_mail_subscriptions.locale END,
      token = CASE
        WHEN daily_mail_subscriptions.status <> 'active' OR daily_mail_subscriptions.email <> EXCLUDED.email THEN EXCLUDED.token
        ELSE daily_mail_subscriptions.token
      END,
      unsubscribed_at = NULL,
      updated_at = now()
    RETURNING email, status, locale`;
  return row!;
}

export async function switchLocaleByToken(token: string, toLocale: DailyMailLocale): Promise<"ok" | "missing"> {
  const clean = token.trim();
  if (!clean) return "missing";
  const validLocales: DailyMailLocale[] = ["zh", "en", "bilingual"];
  const target = validLocales.includes(toLocale) ? toLocale : "zh";
  const [row] = await sql<{ member_id: string }[]>`
    UPDATE daily_mail_subscriptions
    SET locale = ${target}, updated_at = now()
    WHERE token = ${clean} AND status = 'active'
    RETURNING member_id`;
  return row ? "ok" : "missing";
}

export async function detectMemberLocale(memberId: string): Promise<"zh" | "en"> {
  try {
    const [paypal] = await sql<{ id: string }[]>`
      SELECT id FROM paypal_orders WHERE member_id = ${memberId} AND status = 'COMPLETED' LIMIT 1`;
    if (paypal) return "en";
  } catch {}

  try {
    const [cnPay] = await sql<{ id: string }[]>`
      SELECT id FROM cn_orders WHERE member_id = ${memberId} AND status = 'PAID' LIMIT 1`;
    if (cnPay) return "zh";
  } catch {}

  try {
    const [m] = await sql<{ wechat_openid: string | null }[]>`
      SELECT wechat_openid FROM members WHERE id = ${memberId} LIMIT 1`;
    if (m?.wechat_openid) return "zh";
  } catch {}

  return "zh";
}

export async function stopDailyMail(memberId: string): Promise<boolean> {
  const [row] = await sql<{ member_id: string }[]>`
    UPDATE daily_mail_subscriptions
    SET status = 'unsubscribed', unsubscribed_at = coalesce(unsubscribed_at, now()), updated_at = now()
    WHERE member_id = ${memberId} AND status = 'active'
    RETURNING member_id`;
  return Boolean(row);
}

export async function unsubscribeByToken(token: string): Promise<"stopped" | "already" | "missing"> {
  const clean = token.trim();
  if (!clean) return "missing";
  const [row] = await sql<{ status: string }[]>`
    SELECT status FROM daily_mail_subscriptions WHERE token = ${clean}`;
  if (!row) return "missing";
  if (row.status !== "active") return "already";
  await sql`
    UPDATE daily_mail_subscriptions
    SET status = 'unsubscribed', unsubscribed_at = now(), updated_at = now()
    WHERE token = ${clean} AND status = 'active'`;
  return "stopped";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

/** A stored summary is the public blurb. Keep the whole blurb unless a row is pathologically long. */
const SUMMARY_MAX = 800;

function brief(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= SUMMARY_MAX) return text;
  return `${text.slice(0, SUMMARY_MAX)}…`;
}

function pathSegment(value: string): string {
  return encodeURIComponent(value);
}

/** Beijing date D covers [D-1 08:00, D 08:00), the same window as the on-site daily report. */
export function editionWindow(date: string): { start: Date; end: Date } {
  const end = new Date(beijingMidnight(date).getTime() + 8 * 3600_000);
  const start = new Date(end.getTime() - 86_400_000);
  return { start, end };
}

function kept(items: DailyLetterItem[]): DailyLetterItem[] {
  return items.filter((item) => item.title.trim());
}

/**
 * Everything public in that morning window: every selected news item (no per-section cap),
 * library articles and approved interviews published then, and newly listed reports.
 * Report letters carry the public abstract only. Third-party bodies are not copied in.
 */
export async function loadDailyEdition(date: string): Promise<DailyLetter> {
  const { start, end } = editionWindow(date);
  const grouped = new Map<string, DailyLetterItem[]>();
  for (const item of await candidates(start, end)) {
    const label = sectionLabel(item.category);
    const list = grouped.get(label) ?? [];
    list.push({
      title: item.title.trim(),
      titleEn: item.titleEn?.trim() || null,
      summary: brief(item.summary),
      summaryEn: item.summaryEn ? brief(item.summaryEn) : null,
      source: item.sourceName.trim(),
      href: itemUrl(item.itemId),
    });
    grouped.set(label, list);
  }
  const groups: DailyLetterGroup[] = [];
  for (const label of sectionOrder()) {
    const items = kept(grouped.get(label) ?? []);
    if (items.length) groups.push({ label, items });
  }

  const pieces = await sql<{ slug: string; title: string; summary: string; locale: string }[]>`
    SELECT slug, title, summary, locale FROM library_articles
    WHERE status = 'published' AND published_at >= ${start} AND published_at < ${end}
    ORDER BY published_at, id`;
  const articles = kept(pieces.map((row) => ({
    title: row.title.trim(),
    titleEn: row.locale === 'en' ? row.title.trim() : null,
    summary: brief(row.summary ?? ""),
    summaryEn: row.locale === 'en' ? brief(row.summary ?? "") : null,
    source: "",
    href: siteUrl(`/library/${pathSegment(row.slug)}`),
  })));
  if (articles.length) groups.push({ label: "文章库", items: articles });

  const talks = await sql<{ id: string; title: string; title_en: string | null; description: string; channel_name: string }[]>`
    SELECT id, title, title_en, description, channel_name FROM interviews
    WHERE status = 'approved' AND published_at >= ${start} AND published_at < ${end}
    ORDER BY published_at, id`;
  const interviews = kept(talks.map((row) => ({
    title: row.title.trim(),
    titleEn: row.title_en?.trim() || null,
    summary: brief(row.description ?? ""),
    summaryEn: null,
    source: row.channel_name.trim(),
    href: siteUrl(`/interviews/${pathSegment(row.id)}`),
  })));
  if (interviews.length) groups.push({ label: "访谈", items: interviews });

  const papers = await sql<{ slug: string; title: string; title_en: string | null; abstract: string; abstract_en: string | null }[]>`
    SELECT slug, title, title_en, abstract, abstract_en FROM digital_products
    WHERE status = 'published' AND published_at >= ${start} AND published_at < ${end}
    ORDER BY published_at, id`;
  const reports = kept(papers.map((row) => ({
    title: row.title.trim(),
    titleEn: row.title_en?.trim() || null,
    summary: brief(row.abstract ?? ""),
    summaryEn: row.abstract_en ? brief(row.abstract_en) : null,
    source: "",
    href: siteUrl(`/reports/${pathSegment(row.slug)}`),
  })));
  if (reports.length) groups.push({ label: "白皮书研报", items: reports });

  return { groups };
}

interface CategoryStyle {
  icon: string;
  badgeBg: string;
  badgeColor: string;
  badgeBorder: string;
  accentBar: string;
}

function categoryStyle(label: string): CategoryStyle {
  const norm = label.toLowerCase();
  if (/模型|算法|架构|paper|论文/i.test(norm)) {
    return { icon: "🤖", badgeBg: "#eff6ff", badgeColor: "#1d4ed8", badgeBorder: "#bfdbfe", accentBar: "#3b82f6" };
  }
  if (/访谈|对话|interview/i.test(norm)) {
    return { icon: "🎙️", badgeBg: "#f5f3ff", badgeColor: "#6d28d9", badgeBorder: "#ddd6fe", accentBar: "#8b5cf6" };
  }
  if (/研报|白皮书|report/i.test(norm)) {
    return { icon: "📊", badgeBg: "#fffbeb", badgeColor: "#b45309", badgeBorder: "#fde68a", accentBar: "#f59e0b" };
  }
  if (/文章|智库|library/i.test(norm)) {
    return { icon: "📚", badgeBg: "#f0fdf4", badgeColor: "#15803d", badgeBorder: "#bbf7d0", accentBar: "#10b981" };
  }
  if (/开源|生态|github/i.test(norm)) {
    return { icon: "⚡", badgeBg: "#ecfeff", badgeColor: "#0e7490", badgeBorder: "#a5f3fc", accentBar: "#06b6d4" };
  }
  if (/产业|投资|融资|商业|资本/i.test(norm)) {
    return { icon: "💼", badgeBg: "#fdf4ff", badgeColor: "#86198f", badgeBorder: "#f5d0fe", accentBar: "#d946ef" };
  }
  return { icon: "📰", badgeBg: "#f1f5f9", badgeColor: "#334155", badgeBorder: "#cbd5e1", accentBar: "#64748b" };
}

function parseDateParts(isoDate: string) {
  const parts = isoDate.split("-");
  const year = parts[0] || "2026";
  const monthNum = Number(parts[1]) || 1;
  const dayNum = Number(parts[2]) || 1;
  const dayStr = String(dayNum).padStart(2, "0");
  const d = new Date(`${isoDate}T00:00:00+08:00`);
  const weekdaysZh = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const weekdaysFullZh = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const weekdaysEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdaysFullEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthsFullEn = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const wIdx = isNaN(d.getDay()) ? 0 : d.getDay();
  return {
    year,
    monthNum,
    dayNum,
    dayStr,
    weekdayZh: weekdaysZh[wIdx],
    weekdayFullZh: weekdaysFullZh[wIdx],
    weekdayEn: weekdaysEn[wIdx],
    weekdayFullEn: weekdaysFullEn[wIdx],
    monthEn: monthsEn[monthNum - 1] || "Jan",
    monthFullEn: monthsFullEn[monthNum - 1] || "January",
  };
}

function formatDateZh(isoDate: string): string {
  const dp = parseDateParts(isoDate);
  return `${dp.year} 年 ${dp.monthNum} 月 ${dp.dayNum} 日 · ${dp.weekdayFullZh}`;
}

function formatDateEn(isoDate: string): string {
  const dp = parseDateParts(isoDate);
  return `${dp.weekdayFullEn}, ${dp.monthFullEn} ${dp.dayNum}, ${dp.year}`;
}

const CATEGORY_NAMES_EN: Record<string, string> = {
  "AI 模型": "Frontier AI Models",
  "ai-models": "Frontier AI Models",
  "模型发布/更新": "Model Releases & Updates",
  "产品发布/更新": "Product Launches & Updates",
  "行业动态": "Industry Trends & Dynamics",
  "论文研究": "Research Papers & Benchmarks",
  "技巧与观点": "Insights & Perspectives",
  "金融科技": "FinTech & Quantitative AI",
  "AI趣闻": "AI Curiosities & Novelties",
  "开源生态": "Open-Source Ecosystem",
  "open-source": "Open-Source Ecosystem",
  "产业要闻": "Industry & Investments",
  "industry": "Industry & Investments",
  "深度访谈": "Exclusive Interviews",
  "访谈": "Exclusive Interviews",
  "文章库": "Research Library",
  "智库文章": "Research Library",
  "白皮书研报": "Whitepapers & Reports",
  "内容": "Curated Highlights",
};

function categoryLabel(label: string, loc: DailyMailLocale): string {
  if (loc === "en") return CATEGORY_NAMES_EN[label] || label;
  if (loc === "bilingual") {
    const en = CATEGORY_NAMES_EN[label];
    return en && en !== label ? `${label} · ${en}` : label;
  }
  return label;
}

export function renderDailyMail(
  date: string,
  letter: DailyLetter,
  token: string,
  targetLocale: DailyMailLocale = "zh"
): { subject: string; text: string; html: string; entries: number } {
  const groups = letter.groups
    .map((group) => ({ label: group.label.trim() || "内容", items: kept(group.items) }))
    .filter((group) => group.items.length > 0);
  const entries = groups.reduce((sum, group) => sum + group.items.length, 0);
  const page = dailyUrl(date);
  const stop = siteUrl(`/daily-mail/unsubscribe?token=${encodeURIComponent(token)}`);
  const switchZhUrl = siteUrl(`/api/site/daily-mail/switch-locale?token=${encodeURIComponent(token)}&to=zh`);
  const switchEnUrl = siteUrl(`/api/site/daily-mail/switch-locale?token=${encodeURIComponent(token)}&to=en`);
  const switchBiUrl = siteUrl(`/api/site/daily-mail/switch-locale?token=${encodeURIComponent(token)}&to=bilingual`);

  const loc: "zh" | "en" | "bilingual" = targetLocale === "en" ? "en" : targetLocale === "bilingual" ? "bilingual" : "zh";
  const clock = "每天北京时间早晨 8:00 发送，所有收件人同一时间。";
  const dp = parseDateParts(date);

  // 1. Plaintext fallback construction
  const subject = loc === "en"
    ? `${SITE.nameEn} Daily Brief · ${date}`
    : loc === "bilingual"
    ? `${SITE.nameZh} · ${SITE.nameEn} 双语早报 / Bilingual Daily · ${date}`
    : `${SITE.nameZh}日报 · ${date}`;

  let textParts: string[] = [];
  if (loc === "en") {
    textParts = [
      `【${SITE.nameEn} Executive Brief · ${date}】`,
      `Delivered daily at 08:00 AM Beijing Time.`,
      `Total Curated Insights: ${entries}`,
      "",
    ];
    for (const group of groups) {
      textParts.push(`■ ${categoryLabel(group.label, "en")} (${group.items.length})`);
      for (const item of group.items) {
        const itemTitle = item.titleEn?.trim() || item.title;
        const itemSummary = item.summaryEn?.trim() || item.summary;
        textParts.push(`- ${itemTitle}${item.source ? ` (${item.source})` : ""}`);
        if (itemSummary) textParts.push(`  ${itemSummary}`);
        if (item.href) textParts.push(`  ${item.href}`);
      }
      textParts.push("");
    }
    textParts.push(
      `Web Edition: ${page}`,
      `Unsubscribe: ${stop}`,
      "",
      `© 2026 QUANTARA · Star Harbor Technology · ICP 鲁ICP备2025144651号-1`
    );
  } else if (loc === "bilingual") {
    textParts = [`${SITE.nameZh} · ${SITE.nameEn} 双语早报 · ${date}`, clock, ""];
    for (const group of groups) {
      textParts.push(`■ ${categoryLabel(group.label, "bilingual")} (${group.items.length})`);
      for (const item of group.items) {
        const titleLine = item.titleEn && item.titleEn !== item.title
          ? `- ${item.title} / ${item.titleEn}${item.source ? `（${item.source}）` : ""}`
          : `- ${item.title}${item.source ? `（${item.source}）` : ""}`;
        textParts.push(titleLine);
        if (item.summary) textParts.push(`  ${item.summary}`);
        if (item.summaryEn && item.summaryEn !== item.summary) textParts.push(`  [EN] ${item.summaryEn}`);
        if (item.href) textParts.push(`  ${item.href}`);
      }
      textParts.push("");
    }
    textParts.push(`站内精简日报：${page}`, `停止接收：${stop}`);
  } else {
    // Standard Chinese text
    textParts = [`${SITE.nameZh}日报 · ${date}`, clock, ""];
    for (const group of groups) {
      textParts.push(group.label);
      for (const item of group.items) {
        textParts.push(`- ${item.title}${item.source ? `（${item.source}）` : ""}`);
        if (item.summary) textParts.push(`  ${item.summary}`);
        if (item.href) textParts.push(`  ${item.href}`);
      }
      textParts.push("");
    }
    textParts.push(`站内精简日报：${page}`, `停止接收：${stop}`);
  }

  // 2. Editorial Lead & Overview Pills
  const overviewPillsHtml = groups
    .map((g) => {
      const labelText = categoryLabel(g.label, loc);
      return `<span style="display:inline-block;margin:3px 6px 3px 0;background-color:#ffffff;border:1px solid #e4e6eb;padding:3px 8px;border-radius:4px;font-size:11.5px;color:#3a4048;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">`
        + `<strong style="color:#1c1e22;font-weight:600;">${escapeHtml(labelText)}</strong>`
        + `<span style="color:#9aa0a8;font-family:ui-monospace,Menlo,monospace;margin-left:4px;font-size:11px;">${g.items.length}</span>`
        + `</span>`;
    })
    .join("");

  // 3. Sections & Story Items (Quantara Newspaper Layout)
  const sectionsHtml = groups.map((group) => {
    const groupHeading = categoryLabel(group.label, loc);
    const countLabel = loc === "en" ? `${group.items.length} Insights` : loc === "bilingual" ? `${group.items.length} 条` : `${group.items.length} 条`;

    const itemsHtml = group.items.map((item, idx) => {
      const isLast = idx === group.items.length - 1;
      const isFirstParty = /openai|anthropic|google|deepmind|meta|microsoft|apple|nvidia|arxiv|nature|science|官方|一手/i.test(item.source);

      const sourceBadge = item.source
        ? `<span style="display:inline-block;background-color:#f3f4f6;color:#3a4048;border:1px solid #e5e7eb;font-size:11px;font-weight:600;padding:1px 6px;border-radius:3px;font-family:ui-monospace,Menlo,Consolas,monospace;vertical-align:middle;">${escapeHtml(item.source)}</span>`
        : "";

      const firstPartyBadge = isFirstParty
        ? `<span style="display:inline-block;margin-left:5px;background-color:rgba(47,107,255,0.06);color:#2f6bff;border:1px solid rgba(47,107,255,0.2);font-size:10px;font-weight:600;padding:1px 5px;border-radius:3px;vertical-align:middle;">${loc === "en" ? "First-Party" : "官方一手"}</span>`
        : "";

      let titleHtml = "";
      let summaryHtml = "";
      const originalText = loc === "en" ? "Original Source" : loc === "bilingual" ? "阅读原文 / Source" : "阅读原文";

      if (loc === "en") {
        const itemTitle = item.titleEn?.trim() || item.title;
        const itemSummary = item.summaryEn?.trim() || item.summary;
        titleHtml = item.href
          ? `<a href="${escapeHtml(item.href)}" target="_blank" style="color:#1c1e22;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;text-decoration:none;">${escapeHtml(itemTitle)}</a>`
          : `<span style="color:#1c1e22;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;">${escapeHtml(itemTitle)}</span>`;
        if (itemSummary) {
          summaryHtml = `<div style="color:#3a4048;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13.5px;line-height:1.7;margin:6px 0 8px 0;text-align:justify;">${escapeHtml(itemSummary)}</div>`;
        }
      } else if (loc === "bilingual") {
        const titleZh = item.title;
        const titleEn = item.titleEn?.trim() && item.titleEn !== item.title ? item.titleEn.trim() : null;
        titleHtml = item.href
          ? `<a href="${escapeHtml(item.href)}" target="_blank" style="color:#1c1e22;font-family:'Noto Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;text-decoration:none;">${escapeHtml(titleZh)}</a>`
          : `<span style="color:#1c1e22;font-family:'Noto Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;">${escapeHtml(titleZh)}</span>`;
        if (titleEn) {
          titleHtml += `<div style="color:#5e646e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px;font-weight:500;line-height:1.4;margin-top:2px;">${escapeHtml(titleEn)}</div>`;
        }
        if (item.summary) {
          summaryHtml += `<div style="color:#3a4048;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC',sans-serif;font-size:13.5px;line-height:1.7;margin:6px 0 6px 0;text-align:justify;">${escapeHtml(item.summary)}</div>`;
        }
        if (item.summaryEn && item.summaryEn !== item.summary) {
          summaryHtml += `<div style="color:#5e646e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12.5px;line-height:1.6;border-left:2px solid #e4e6eb;padding-left:10px;margin:4px 0 8px 0;">${escapeHtml(item.summaryEn)}</div>`;
        }
      } else {
        titleHtml = item.href
          ? `<a href="${escapeHtml(item.href)}" target="_blank" style="color:#1c1e22;font-family:'Noto Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;text-decoration:none;">${escapeHtml(item.title)}</a>`
          : `<span style="color:#1c1e22;font-family:'Noto Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15.5px;font-weight:700;line-height:1.45;">${escapeHtml(item.title)}</span>`;
        if (item.summary) {
          summaryHtml = `<div style="color:#3a4048;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC',sans-serif;font-size:13.5px;line-height:1.7;margin:6px 0 8px 0;text-align:justify;">${escapeHtml(item.summary)}</div>`;
        }
      }

      const originalLink = item.href
        ? `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;margin-top:6px;">`
          + `<a href="${escapeHtml(item.href)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">${originalText} &#8599;</a>`
          + `</div>`
        : "";

      return `<div style="padding:16px 0;${isLast ? "" : "border-bottom:1px dashed #eef0f3;"}">`
        + `<div style="margin-bottom:6px;">${sourceBadge}${firstPartyBadge}</div>`
        + `<div>${titleHtml}</div>`
        + summaryHtml
        + originalLink
        + `</div>`;
    }).join("");

    return `<div style="margin-top:32px;">`
      + `<div style="border-bottom:1px solid #1c1e22;padding-bottom:6px;margin-bottom:4px;">`
      + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">`
      + `<tr>`
      + `<td style="vertical-align:bottom;">`
      + `<span style="font-family:'Noto Serif SC','Songti SC',STSong,SimSun,Georgia,serif;font-size:14px;font-weight:700;color:#1c1e22;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(groupHeading)}</span>`
      + `<span style="font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#9aa0a8;margin-left:6px;">(${escapeHtml(countLabel)})</span>`
      + `</td>`
      + `<td style="text-align:right;vertical-align:bottom;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;color:#9aa0a8;letter-spacing:0.08em;text-transform:uppercase;">`
      + `SECTION`
      + `</td>`
      + `</tr>`
      + `</table>`
      + `</div>`
      + itemsHtml
      + `</div>`;
  }).join("");

  // 4. Header & 报眼 (BaoYan) Inset Box
  const brandTitleHtml = loc === "en"
    ? `<span style="font-family:Georgia,'Noto Serif SC',serif;font-size:24px;font-weight:800;color:#1c1e22;letter-spacing:-0.03em;">QUANTARA</span><span style="display:inline-block;margin-left:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;font-weight:700;color:#2f6bff;letter-spacing:0.12em;text-transform:uppercase;vertical-align:middle;background:rgba(47,107,255,0.06);border:1px solid rgba(47,107,255,0.2);padding:2px 7px;border-radius:4px;">DAILY BRIEF</span>`
    : loc === "bilingual"
    ? `<span style="font-family:'Noto Serif SC','Songti SC',STSong,SimSun,Georgia,serif;font-size:22px;font-weight:800;color:#1c1e22;letter-spacing:0.02em;">量子基态</span><span style="font-family:Georgia,serif;font-size:16px;font-weight:600;color:#5e646e;margin-left:4px;">· QUANTARA</span><span style="display:inline-block;margin-left:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:10.5px;font-weight:700;color:#2f6bff;letter-spacing:0.1em;text-transform:uppercase;vertical-align:middle;background:rgba(47,107,255,0.06);border:1px solid rgba(47,107,255,0.2);padding:2px 6px;border-radius:4px;">双语版 / BILINGUAL</span>`
    : `<span style="font-family:'Noto Serif SC','Songti SC',STSong,SimSun,Georgia,serif;font-size:24px;font-weight:800;color:#1c1e22;letter-spacing:0.04em;">量子基态</span><span style="display:inline-block;margin-left:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;font-weight:700;color:#2f6bff;letter-spacing:0.12em;text-transform:uppercase;vertical-align:middle;background:rgba(47,107,255,0.06);border:1px solid rgba(47,107,255,0.2);padding:2px 7px;border-radius:4px;">AI 每日晨报</span>`;

  const tagline = loc === "en"
    ? "Frontier AI Intelligence & Executive Research Brief"
    : loc === "bilingual"
    ? "全球前沿 AI 科技与深度投研情报 · Frontier AI Intelligence & Research"
    : "全球前沿 AI 科技与深度投研情报 · 决策者晨间读本";

  const baoyanBoxHtml = loc === "en"
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e4e6eb;background-color:#f7f8fb;border-radius:6px;width:78px;text-align:center;">`
      + `<tr><td style="padding:6px 4px 8px;">`
      + `<div style="font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:24px;font-weight:800;line-height:1;color:#1c1e22;letter-spacing:-0.04em;">${dp.dayStr}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:10px;font-weight:600;color:#8d6840;margin-top:3px;letter-spacing:0.06em;text-transform:uppercase;">${dp.monthEn} · ${dp.year}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:9.5px;color:#9aa0a8;margin-top:1px;text-transform:uppercase;">${dp.weekdayEn}</div>`
      + `</td></tr></table>`
    : loc === "bilingual"
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e4e6eb;background-color:#f7f8fb;border-radius:6px;width:78px;text-align:center;">`
      + `<tr><td style="padding:6px 4px 8px;">`
      + `<div style="font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:24px;font-weight:800;line-height:1;color:#1c1e22;letter-spacing:-0.04em;">${dp.dayStr}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:9.5px;font-weight:600;color:#8d6840;margin-top:3px;">${dp.monthNum}月 / ${dp.monthEn}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:9.5px;color:#9aa0a8;margin-top:1px;">${dp.weekdayZh}</div>`
      + `</td></tr></table>`
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e4e6eb;background-color:#f7f8fb;border-radius:6px;width:78px;text-align:center;">`
      + `<tr><td style="padding:6px 4px 8px;">`
      + `<div style="font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:24px;font-weight:800;line-height:1;color:#1c1e22;letter-spacing:-0.04em;">${dp.dayStr}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:10px;font-weight:600;color:#8d6840;margin-top:3px;letter-spacing:0.04em;">${dp.monthNum}月 · ${dp.year}</div>`
      + `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:9.5px;color:#9aa0a8;margin-top:1px;">${dp.weekdayZh}</div>`
      + `</td></tr></table>`;

  const eyebrowDate = loc === "en"
    ? `${dp.weekdayFullEn}, ${dp.monthFullEn} ${dp.dayNum}, ${dp.year}`
    : loc === "bilingual"
    ? `${dp.year}-${String(dp.monthNum).padStart(2, "0")}-${dp.dayStr} · ${dp.weekdayZh} / ${dp.weekdayEn}`
    : `${dp.year} 年 ${dp.monthNum} 月 ${dp.dayNum} 日 · ${dp.weekdayFullZh}`;

  const eyebrowMotto = loc === "en"
    ? "Frontier AI Intelligence & Research"
    : loc === "bilingual"
    ? "前沿 AI 科技与深度投研 · Frontier Intelligence"
    : "前沿 AI 科技与深度投研";

  const proBadgeText = loc === "en" ? "PRO EXECUTIVE" : loc === "bilingual" ? "PRO 双语内参" : "PRO 决策内参";

  // Metrics band data
  const entriesUnit = loc === "en" ? "Major Events" : loc === "bilingual" ? "件大事" : "件大事";
  const sourcesUnit = loc === "en" ? "Tracked Sources" : loc === "bilingual" ? "核心来源" : "核心来源";
  const dispatchUnit = loc === "en" ? "Daily Dispatch" : loc === "bilingual" ? "准点专递" : "准点专递";
  const readingTimeText = loc === "en"
    ? `~${Math.max(3, Math.ceil(entries * 0.8))} min read`
    : `约 ${Math.max(3, Math.ceil(entries * 0.8))} 分钟读完`;

  // Executive briefing
  const execTitle = loc === "en"
    ? "EXECUTIVE DIGEST · TODAY'S HIGHLIGHTS"
    : loc === "bilingual"
    ? "今日导读 · EXECUTIVE DIGEST"
    : "今日导读 · EXECUTIVE DIGEST";

  const execNote = loc === "en"
    ? "Synthesized by QUANTARA intelligence engine tracking 140+ official labs, arxiv preprints, and institutional research channels."
    : loc === "bilingual"
    ? "实时追踪全球 140+ 核心官方信源与学术研报渠道生成 · Auto-tracked from 140+ global frontier sources."
    : "由 QUANTARA 智能研报引擎实时追踪全球 140+ 核心官方信源、学术顶会与投研渠道生成。";

  // CTA Block
  const ctaTitle = loc === "en"
    ? "Experience the Interactive Edition on QUANTARA Web"
    : loc === "bilingual"
    ? "在 QUANTARA 网页端阅读完整交互版 (Interactive Edition)"
    : "在 QUANTARA 网页端阅读完整交互版";

  const ctaSubtext = loc === "en"
    ? "Web platform features instant AI mind-map generation, neural audio playback, bilingual side-by-side view, and historical research archives."
    : loc === "bilingual"
    ? "网页端支持思维导图生成、中英双语对照、音频朗读与全量数据下载。"
    : "网页端已上线思维导图生成、中英双语精准对照、高品质语音播报与全站历史回溯。";

  const ctaBtn = loc === "en"
    ? "Open Web Interactive Edition &rarr;"
    : loc === "bilingual"
    ? "前往网页端完整阅读 / Open on Web &rarr;"
    : "前往网页端完整阅读 &rarr;";

  // Footer & Language Switcher
  const navLinks = loc === "en"
    ? `<a href="${escapeHtml(siteUrl('/'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">Home</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/interviews'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">Interviews</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/library'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">Library</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/products'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">Reports</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/developer'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">Developer API</a>`
    : loc === "bilingual"
    ? `<a href="${escapeHtml(siteUrl('/'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">主站首页</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/interviews'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">深度访谈</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/library'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">智库文章</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/products'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">白皮书研报</a>`
    : `<a href="${escapeHtml(siteUrl('/'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">主站首页</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/interviews'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">深度访谈</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/library'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">智库文章</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/products'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">白皮书研报</a><span style="color:#d1d5db;margin:0 8px;">·</span><a href="${escapeHtml(siteUrl('/developer'))}" target="_blank" style="color:#5e646e;text-decoration:none;font-weight:500;">开发者中心</a>`;

  const languageSwitcher = loc === "en"
    ? `<div style="display:inline-block;font-size:11.5px;color:#9aa0a8;background-color:#f7f8fb;border:1px solid #e4e6eb;border-radius:20px;padding:4px 14px;">`
      + `Language:&nbsp;<strong style="color:#1c1e22;">English</strong>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchZhUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">切换为简体中文</a>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchBiUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">Bilingual Edition</a>`
      + `</div>`
    : loc === "bilingual"
    ? `<div style="display:inline-block;font-size:11.5px;color:#9aa0a8;background-color:#f7f8fb;border:1px solid #e4e6eb;border-radius:20px;padding:4px 14px;">`
      + `语言偏好 / Language:&nbsp;<strong style="color:#1c1e22;">中英双语</strong>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchZhUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">纯中文版</a>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchEnUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">English Only</a>`
      + `</div>`
    : `<div style="display:inline-block;font-size:11.5px;color:#9aa0a8;background-color:#f7f8fb;border:1px solid #e4e6eb;border-radius:20px;padding:4px 14px;">`
      + `语言偏好 / Language:&nbsp;<strong style="color:#1c1e22;">简体中文</strong>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchEnUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">Switch to English</a>`
      + `<span style="color:#d1d5db;margin:0 8px;">|</span>`
      + `<a href="${escapeHtml(switchBiUrl)}" target="_blank" style="color:#2f6bff;text-decoration:none;font-weight:500;">中英双语对照</a>`
      + `</div>`;

  const footerDisclaimer = loc === "en"
    ? `This executive brief is exclusively delivered to subscribed QUANTARA PRO members at 08:00 AM Beijing Time.<br>`
      + `If you prefer not to receive daily morning emails, you can <a href="${escapeHtml(stop)}" target="_blank" style="color:#2f6bff;text-decoration:underline;">unsubscribe here</a> at any time (stops emails only, your PRO membership remains active).`
    : loc === "bilingual"
    ? `这封邮件专供 QUANTARA PRO 订阅会员 (08:00 AM 每日准点专递)。<br>`
      + `如不希望继续收到早报推送，可随时 <a href="${escapeHtml(stop)}" target="_blank" style="color:#2f6bff;text-decoration:underline;">停止接收每日早报 / Unsubscribe</a>（退订仅停止邮件，不影响会员权益）。`
    : `这封邮件专供开启了接收的 QUANTARA PRO 订阅会员。每天北京时间早晨 8:00 发送。<br>`
      + `如不希望继续收到早报推送，可随时 <a href="${escapeHtml(stop)}" target="_blank" style="color:#2f6bff;text-decoration:underline;">停止接收每日早报</a>（退订仅停止邮件，不影响您的 PRO 会员权益）。`;

  const corporateFootprint = loc === "en"
    ? `Operating Entity: Jinan Zhangqiu Star Harbor Internet Technology (Star Harbor Tech)<br>`
      + `ICP License: <a href="https://beian.miit.gov.cn" target="_blank" style="color:#9aa0a8;text-decoration:none;">鲁ICP备2025144651号-1</a><br>`
      + `&copy; 2026 QUANTARA · All Rights Reserved.`
    : `主办单位：济南市章丘区星瀚互联网科技室（星瀚科技）<br>`
      + `工信部备案号：<a href="https://beian.miit.gov.cn" target="_blank" style="color:#9aa0a8;text-decoration:none;">鲁ICP备2025144651号-1</a><br>`
      + `&copy; 2026 QUANTARA · 量子基态 · 保留所有权利。`;

  const html = `<!DOCTYPE html>
<html lang="${loc === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(subject)}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
  </style>
  <![endif]-->
  <style type="text/css">
    @media only screen and (max-width: 620px) {
      .mobile-hide { display: none !important; }
      .email-container { padding: 20px 16px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f7f8fb;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;color:#1c1e22;">
  <div style="background-color:#f7f8fb;width:100%;padding:28px 12px 48px;">
    <!-- Centered Email Paper Container (600px) -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="max-width:600px;width:100%;margin:0 auto;background-color:#ffffff;border:1px solid #e4e6eb;border-radius:8px;box-shadow:0 1px 3px rgba(28,30,34,0.04);font-family:'Noto Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <tr>
        <td class="email-container" style="padding:28px 32px 36px;">
          
          <!-- Eyebrow Bar: Date | Motto | PRO Badge -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11.5px;color:#9aa0a8;border-bottom:1px solid #e4e6eb;padding-bottom:10px;margin-bottom:18px;">
            <tr>
              <td style="text-align:left;vertical-align:middle;">
                ${escapeHtml(eyebrowDate)}
              </td>
              <td class="mobile-hide" style="text-align:center;letter-spacing:0.12em;text-transform:uppercase;vertical-align:middle;color:#9aa0a8;">
                ${escapeHtml(eyebrowMotto)}
              </td>
              <td style="text-align:right;vertical-align:middle;">
                <span style="display:inline-block;border:1px solid #e4e6eb;background:#fcfbfa;color:#8d6840;font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;">${escapeHtml(proBadgeText)}</span>
              </td>
            </tr>
          </table>

          <!-- Nameplate & 报眼 (BaoYan) -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            <tr>
              <td style="vertical-align:middle;">
                <div style="line-height:1.2;">
                  ${brandTitleHtml}
                </div>
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC',sans-serif;font-size:12px;color:#5e646e;margin-top:6px;line-height:1.4;">
                  ${escapeHtml(tagline)}
                </div>
              </td>
              <td style="width:84px;text-align:right;vertical-align:middle;padding-left:14px;">
                ${baoyanBoxHtml}
              </td>
            </tr>
          </table>

          <!-- Metrics Band -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-top:1px solid #e4e6eb;border-bottom:1px solid #e4e6eb;margin-top:18px;">
            <tr>
              <td style="padding:10px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="vertical-align:baseline;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
                      <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700;color:#1c1e22;letter-spacing:-0.02em;">${entries}</span>
                      <span style="font-size:11.5px;color:#9aa0a8;margin-left:3px;">${escapeHtml(entriesUnit)}</span>
                      <span style="color:#e4e6eb;margin:0 10px;">|</span>
                      <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700;color:#1c1e22;letter-spacing:-0.02em;">140+</span>
                      <span style="font-size:11.5px;color:#9aa0a8;margin-left:3px;">${escapeHtml(sourcesUnit)}</span>
                      <span style="color:#e4e6eb;margin:0 10px;">|</span>
                      <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700;color:#1c1e22;letter-spacing:-0.02em;">08:00</span>
                      <span style="font-size:11.5px;color:#9aa0a8;margin-left:3px;">${escapeHtml(dispatchUnit)}</span>
                    </td>
                    <td style="text-align:right;vertical-align:baseline;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11.5px;color:#9aa0a8;">
                      ${escapeHtml(readingTimeText)}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- Editorial Lead / Highlight Box (Cream Newspaper Style) -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#fcfbfa;border:1px solid #f0ece3;border-left:3px solid #b0894f;border-radius:6px;margin-top:20px;">
            <tr>
              <td style="padding:14px 16px;">
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11.5px;font-weight:700;color:#8d6840;letter-spacing:0.06em;text-transform:uppercase;">
                  ${escapeHtml(execTitle)}
                </div>
                <div style="margin-top:8px;">
                  ${overviewPillsHtml}
                </div>
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;color:#6a6258;line-height:1.55;margin-top:8px;border-top:1px dashed #e8e2d5;padding-top:8px;">
                  ${escapeHtml(execNote)}
                </div>
              </td>
            </tr>
          </table>

          <!-- Section Groups & Item Stories -->
          ${sectionsHtml}

          <!-- Web Edition CTA Card (Refined Minimal Card) -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f7f8fb;border:1px solid #e4e6eb;border-radius:8px;margin-top:36px;">
            <tr>
              <td style="padding:22px 24px;text-align:center;">
                <div style="font-family:'Noto Serif SC','Songti SC',Georgia,serif;font-size:15px;font-weight:700;color:#1c1e22;letter-spacing:0.02em;">
                  ${escapeHtml(ctaTitle)}
                </div>
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12.5px;color:#5e646e;line-height:1.6;margin:8px auto 16px;max-width:480px;">
                  ${escapeHtml(ctaSubtext)}
                </div>
                <div>
                  <a href="${escapeHtml(page)}" target="_blank" style="display:inline-block;background-color:#1c1e22;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12.5px;font-weight:600;padding:8px 22px;border-radius:6px;text-decoration:none;letter-spacing:0.02em;">
                    ${escapeHtml(ctaBtn)}
                  </a>
                </div>
              </td>
            </tr>
          </table>

          <!-- Corporate Footer Section -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:36px;border-top:1px solid #e4e6eb;padding-top:24px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
            <tr>
              <td style="padding-bottom:16px;">
                ${languageSwitcher}
              </td>
            </tr>
            <tr>
              <td style="font-size:11.5px;color:#5e646e;padding-bottom:16px;line-height:1.8;">
                ${navLinks}
              </td>
            </tr>
            <tr>
              <td style="font-size:11px;color:#9aa0a8;line-height:1.7;padding-bottom:12px;">
                ${footerDisclaimer}
              </td>
            </tr>
            <tr>
              <td style="font-size:10.5px;color:#9aa0a8;line-height:1.7;">
                ${corporateFootprint}
              </td>
            </tr>
          </table>

        </td>
      </tr>
    </table>
    <!-- End Centered Email Container -->
  </div>
</body>
</html>`;

  return { subject, text: textParts.join("\n"), html, entries };
}

export function messageFor(
  date: string,
  letter: DailyLetter,
  email: string,
  token: string,
  locale: DailyMailLocale = "zh"
): { mail: OutboundMail; entries: number } {
  const rendered = renderDailyMail(date, letter, token, locale);
  const oneClick = siteUrl(`/api/site/daily-mail/unsubscribe?token=${encodeURIComponent(token)}`);
  return {
    entries: rendered.entries,
    mail: {
      to: email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      headers: {
        "List-Unsubscribe": `<${oneClick}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    },
  };
}

function safeDetail(error: unknown): string {
  const password = smtpSettings().password;
  let text = error instanceof Error ? error.message : String(error);
  if (password) text = text.split(password).join("***");
  return text.slice(0, 500);
}

async function recordDelivery(memberId: string, reportKey: string, email: string, status: "sent" | "failed", detail: string | null) {
  await sql`
    INSERT INTO daily_mail_deliveries (member_id, report_key, email, status, detail)
    VALUES (${memberId}, ${reportKey}, ${email}, ${status}, ${detail})
    ON CONFLICT (member_id, report_key) DO UPDATE SET
      email = EXCLUDED.email,
      status = EXCLUDED.status,
      detail = EXCLUDED.detail,
      created_at = now()
    WHERE daily_mail_deliveries.status <> 'sent'`;
}

/** Sends one Beijing morning edition. A second call does not resend a letter already marked sent. */
export async function deliverDailyMail(date: string, send: (message: OutboundMail) => Promise<void> = sendSmtp): Promise<DailyMailRun> {
  const letter = await loadDailyEdition(date);
  const probe = renderDailyMail(date, letter, "probe");
  if (probe.entries === 0) return { date, status: "empty", sent: 0, failed: 0 };
  const usingDefault = send === sendSmtp;
  if (usingDefault && !smtpSettings().enabled) return { date, status: "unconfigured", sent: 0, failed: 0 };

  const recipients = await sql<{ member_id: string; email: string; token: string; locale: string }[]>`
    SELECT s.member_id, s.email, s.token, coalesce(s.locale, 'auto') as locale
    FROM daily_mail_subscriptions s
    JOIN members m ON m.id = s.member_id
    WHERE s.status = 'active'
      AND m.tier IN ('pro_personal', 'pro_team')
      AND m.valid_until > now()
      AND NOT EXISTS (
        SELECT 1 FROM daily_mail_deliveries d
        WHERE d.member_id = s.member_id AND d.report_key = ${date} AND d.status = 'sent'
      )
    ORDER BY s.member_id`;

  let sent = 0;
  let failed = 0;
  for (const recipient of recipients) {
    let loc: DailyMailLocale = "zh";
    if (recipient.locale === "en" || recipient.locale === "zh" || recipient.locale === "bilingual") {
      loc = recipient.locale as DailyMailLocale;
    } else {
      loc = await detectMemberLocale(recipient.member_id);
    }
    const { mail } = messageFor(date, letter, recipient.email, recipient.token, loc);
    try {
      await send(mail);
      await recordDelivery(recipient.member_id, date, recipient.email, "sent", null);
      sent += 1;
    } catch (error) {
      await recordDelivery(recipient.member_id, date, recipient.email, "failed", safeDetail(error));
      failed += 1;
    }
  }
  return { date, status: "done", sent, failed };
}

/** The 08:00 Beijing edition. Earlier in the day, wait for the report window to close. */
export async function deliverDueDailyMail(now = Date.now()): Promise<DailyMailRun> {
  const hour = Number(new Date(now + 8 * 3600_000).toISOString().slice(11, 13));
  const date = beijingDate(now);
  if (hour < 8) return { date, status: "before-window", sent: 0, failed: 0 };
  return deliverDailyMail(date);
}
