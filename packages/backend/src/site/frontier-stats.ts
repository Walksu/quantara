import { sql } from "../db.ts";
import { cached } from "../lib/cache.ts";

export interface FrontierArchiveMonth {
  ym: string;
  year: string;
  month: string;
  days: number;
  papers: number;
}

export interface FrontierDailyBar {
  day: string;
  papers: number;
}

export interface FrontierStats {
  totalPapers: number;
  totalIssues: number;
  sinceYear: string;
  sinceDate: string;
  latestDate: string;
  archiveMonths: FrontierArchiveMonth[];
  dailyBars: FrontierDailyBar[];
}

const frontierStatsCache = cached(() => queryFrontierStats(), { freshMs: 60_000, maxStaleMs: 5 * 60_000 });

export function invalidateFrontierCache(): void {
  frontierStatsCache.clear();
}

export function loadFrontierStats(): Promise<FrontierStats> {
  return frontierStatsCache.get();
}

async function queryFrontierStats(): Promise<FrontierStats> {
  const [[summary], months, bars] = await Promise.all([
    sql<{ total_papers: number; total_issues: number; since_date: string | null; latest_date: string | null }[]>`
      SELECT
        count(*)::int AS total_papers,
        count(DISTINCT issue_date)::int AS total_issues,
        to_char(min(issue_date), 'YYYY-MM-DD') AS since_date,
        to_char(max(issue_date), 'YYYY-MM-DD') AS latest_date
      FROM frontier_papers
      WHERE status = 'published'
    `,
    sql<{ ym: string; days: number; papers: number }[]>`
      SELECT
        to_char(issue_date, 'YYYY-MM') AS ym,
        count(DISTINCT issue_date)::int AS days,
        count(*)::int AS papers
      FROM frontier_papers
      WHERE status = 'published'
      GROUP BY 1
      ORDER BY 1 DESC
    `,
    sql<{ day: string; papers: number }[]>`
      SELECT
        to_char(issue_date, 'YYYY-MM-DD') AS day,
        count(*)::int AS papers
      FROM frontier_papers
      WHERE status = 'published'
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 40
    `,
  ]);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
  const sinceDate = summary?.since_date ?? today;
  const latestDate = summary?.latest_date ?? today;
  return {
    totalPapers: summary?.total_papers ?? 0,
    totalIssues: summary?.total_issues ?? 0,
    sinceYear: sinceDate.slice(0, 4),
    sinceDate,
    latestDate,
    archiveMonths: months.map((m) => {
      const [year = "", month = ""] = m.ym.split("-");
      return { ym: m.ym, year, month, days: m.days, papers: m.papers };
    }),
    dailyBars: [...bars].reverse(),
  };
}
