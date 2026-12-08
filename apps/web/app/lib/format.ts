import { beijingDate, beijingTime, beijingWeekday } from "@aihot/contracts/time";

export { beijingDate, beijingTime, beijingWeekday };

/** "今天" / "昨天" / "9月3日" (or "Today" / "Yesterday" / "Sep 3" in English). `today` is a Beijing YYYY-MM-DD. */
export function shortWhen(iso: string, today: string, locale: "zh" | "en" = "zh"): string {
  const day = beijingDate(iso);
  const isEn = locale === "en";
  if (day === today) return isEn ? "Today" : "今天";
  const diff = Math.round((Date.parse(`${today}T00:00:00+08:00`) - Date.parse(`${day}T00:00:00+08:00`)) / 86400000);
  if (diff === 1) return isEn ? "Yesterday" : "昨天";
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  if (isEn) {
    const mon = MONTH_NAMES_SHORT[m - 1] ?? String(m);
    return y !== Number(today.slice(0, 4)) ? `${mon} ${d}, ${y}` : `${mon} ${d}`;
  }
  if (y !== Number(today.slice(0, 4))) return `${y}年${m}月${d}日`;
  return `${m}月${d}日`;
}

export function dayLabel(date: string, today: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const base = `${m}月${d}日`;
  if (date === today) return `今天 · ${base}`;
  const diff = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  if (diff === 1) return `昨天 · ${base}`;
  if (y !== Number(today.slice(0, 4))) return `${y}年${base}`;
  return base;
}

export function relativeTime(iso: string, now = Date.now(), locale: "zh" | "en" = "zh"): string {
  const t = Date.parse(iso);
  const s = Math.max(0, Math.round((now - t) / 1000));
  const isEn = locale === "en";
  if (s < 60) return isEn ? "just now" : "刚刚";
  const m = Math.round(s / 60);
  if (m < 60) return isEn ? `${m}m ago` : `${m} 分钟前`;
  const h = Math.round(m / 60);
  if (h < 24) return isEn ? `${h}h ago` : `${h} 小时前`;
  const d = Math.round(h / 24);
  if (d < 30) return isEn ? `${d}d ago` : `${d} 天前`;
  return beijingDate(iso);
}

export function fullDateTime(iso: string): string {
  return `${beijingDate(iso)} ${beijingTime(iso)}`;
}

const MONTH_NAMES_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "9月24日 10:51" (Beijing), for lists that span days. */
export function monthDayTime(iso: string, locale: "zh" | "en" = "zh"): string {
  const [, m, d] = beijingDate(iso).split("-").map(Number) as [number, number, number];
  if (locale === "en") {
    return `${MONTH_NAMES_SHORT[m - 1]} ${d}, ${beijingTime(iso)}`;
  }
  return `${m}月${d}日 ${beijingTime(iso)}`;
}

/** "X：Ethan Mollick (@emollick)" → "Ethan Mollick"; other sources keep their name. */
export function shortSourceName(name: string): string {
  const m = /^X[:：]\s*(.+?)\s*\(@[^)]+\)\s*$/.exec(name);
  if (m) return m[1]!.replace(/（.*?）/g, "").trim();
  return name.replace(/（RSS）|（网页）|（API）/g, "").trim();
}

export function sourceInitial(name: string): string {
  const s = shortSourceName(name).replace(/^[^\p{L}\p{N}]+/u, "");
  return (s[0] ?? "A").toUpperCase();
}
