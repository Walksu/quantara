import { SITE, withSubject } from "@aihot/industry/site";
import { Link, data, useLoaderData } from "react-router";
import type { Route } from "./+types/leaderboard";
import type { LbBoardResponse } from "@aihot/contracts/leaderboard";
import { loadOr404 } from "../lib/api.server";
import { breadcrumbLd, pageMeta, siteUrl, titled } from "../lib/seo";
import { BoardTable } from "../features/leaderboard/BoardTable";
import { Podium } from "../features/leaderboard/Podium";
import { IconInfo } from "../components/icons";
import { modelHref, shortStamp } from "../features/leaderboard/format";
import { useEntrance } from "../lib/hydration";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/locale";
import { LEADERBOARD_BOARD_LABELS_EN } from "../features/leaderboard/BoardTabs";

const CATEGORY_KEYS = new Set(["coding", "reasoning", "knowledge", "professional"]);

const BOARD_DESCRIPTIONS_EN: Record<string, string> = {
  overall: "Aggregated authentic benchmarks across diverse capabilities to surface the strongest frontier models.",
  coding: "Real-world repository bug fixing, code generation, and complex SWE benchmarks.",
  reasoning: "Complex reasoning, mathematical olympiad problems, and multi-step deduction.",
  knowledge: "Factual knowledge, domain QA, and comprehensive academic evaluations.",
  work: "Instruction following, document analysis, professional workflows, and office tasks.",
};

export async function loader({ params, request }: Route.LoaderArgs) {
  const key = params.key ?? "overall";
  if (params.key !== undefined && !CATEGORY_KEYS.has(params.key)) throw data({ message: "not_found" }, { status: 404 });
  return loadOr404<LbBoardResponse>(`/api/site/leaderboard/boards/${key}`, { signal: request.signal });
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } } = {} as any) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  if (!loaderData) return [{ title: titled(isEn ? "Page Not Found" : "页面不存在") }];
  const { board, entries } = loaderData;
  const path = board.key === "overall"
    ? (isEn ? "/en/leaderboard" : "/leaderboard")
    : (isEn ? `/en/leaderboard/category/${board.key}` : `/leaderboard/category/${board.key}`);
  const title = isEn
    ? (board.key === "overall" ? "Overall AI Model Consensus Leaderboard" : `${LEADERBOARD_BOARD_LABELS_EN[board.key] || board.name} Leaderboard`)
    : board.title;
  const desc = isEn
    ? (board.key === "overall" ? `Aggregated public model evaluations and consensus scores, test coverage, and API pricing for ${SITE.nameEn}.` : (BOARD_DESCRIPTIONS_EN[board.key] || board.description))
    : (board.key === "overall" ? `汇总多家公开模型评测榜单，给出${SITE.nameZh}共识分、评测完整度、上线日期与 API 参考价格。` : board.description);

  return pageMeta({
    title,
    rawTitle: true,
    description: desc,
    path,
    image: "/og/pages/leaderboard.png",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: isEn
          ? (board.key === "overall" ? `${SITE.nameEn} Frontier Model Consensus Board` : `${SITE.nameEn} ${board.name} Model Board`)
          : (board.key === "overall" ? `${SITE.nameZh}大模型综合榜` : `${SITE.nameZh}${board.name}模型榜`),
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        numberOfItems: entries.length,
        itemListElement: entries.map((e) => ({ "@type": "ListItem", position: e.rank, name: e.model.name, url: `${siteUrl()}${modelHref(e.model.slug, isEn ? "en" : "zh")}` })),
      },
      breadcrumbLd(
        board.key === "overall"
          ? [{ name: isEn ? "Leaderboard" : "模型榜", path: isEn ? "/en/leaderboard" : "/leaderboard" }]
          : [
              { name: isEn ? "Leaderboard" : "模型榜", path: isEn ? "/en/leaderboard" : "/leaderboard" },
              { name: isEn ? `${LEADERBOARD_BOARD_LABELS_EN[board.key] || board.name} Board` : `${board.name}榜`, path },
            ],
      ),
    ],
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=600" };
}

export default function LeaderboardPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const { board, entries, run } = useLoaderData<typeof loader>();
  const entrance = useEntrance();

  const boardDesc = isEn ? (BOARD_DESCRIPTIONS_EN[board.key] || board.description) : board.description;
  const boardTitle = board.key === "overall"
    ? (isEn ? "Overall Leaderboard" : "综合榜")
    : (isEn ? `${LEADERBOARD_BOARD_LABELS_EN[board.key] || board.name} Leaderboard` : `${board.name}榜`);

  return (
    <div key={board.key} className={entrance ? "animate-fade-up" : undefined}>
      <div className="mt-3 flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-[13.5px] text-ink-2">{boardDesc}</p>
        <p className="num text-[12px] text-ink-4">
          {board.sourceCount} {isEn ? "benchmarks" : "项评测"}<span className="mx-2">·</span>
          {board.operatorCount} {isEn ? "institutions" : "家机构"}<span className="mx-2">·</span>
          {isEn ? `Updated ${shortStamp(run.generatedAt)}` : `${shortStamp(run.generatedAt)} 更新`}
        </p>
      </div>

      <Podium entries={entries} board={board.key} />

      <section className="card mt-3 overflow-hidden" aria-labelledby="lb-board-title">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-[22px]">
          <h2 id="lb-board-title" className="text-[16px] font-bold text-ink">
            {boardTitle}
            <span className="mono ml-2 text-[11px] font-normal tracking-wide text-ink-4">TOP {entries.length}</span>
          </h2>
          <span className="text-right text-[12px] text-ink-4">
            {isEn ? "Ranked by consensus evidence across public evaluations" : "按多项公开评测的共同证据排名"}
          </span>
        </div>
        <BoardTable entries={entries} board={board.key} />
        <div className="border-t border-line px-4 py-3 text-[12px] leading-relaxed text-ink-4 lg:px-[22px]">
          <p>{isEn ? "Each leaderboard displays up to 30 models." : "每个榜单最多展示 30 个模型"}</p>
          <p>{isEn ? "Consensus score is not an accuracy percentage; identical scores are ranked by joint evidence." : "共识指数不是正确率；同分仍按共同证据确定的名次展示。"}</p>
        </div>
      </section>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <IconInfo size={16} className="text-accent" />
            {isEn ? "How to Read This Board" : "如何看这张榜"}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
            {isEn
              ? "Pricing does not affect ranking, missing tests are not penalized as zero, and the consensus index reflects comparative evidence rather than raw accuracy."
              : `${board.howToRead}价格不参与排名，缺测不记零分，指数不是正确率。`}
          </p>
          <Link
            to={isEn ? "/en/leaderboard/rules" : "/leaderboard/rules"}
            className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:text-accent-ink"
          >
            {isEn ? "Learn about our methodology →" : "了解计算方法 →"}
          </Link>
        </section>
        <section className="card p-5">
          <h2 className="text-[14px] font-semibold text-ink">{isEn ? "About Pricing" : "关于价格"}</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
            {isEn
              ? "API prices are sourced from official provider websites, displayed per 1M tokens. Cache price refers to cache-hit input tokens; storage, writes, and base subscriptions are billed separately."
              : `API 价格来自厂商官网，按每百万 Token 展示。${run.fx ? `美元报价按 ${run.fx.asOf} 汇率折算成人民币。` : ""}缓存价格指命中后的输入价格，缓存写入、存储及订阅费用另计。`}
          </p>
        </section>
      </div>
    </div>
  );
}
