// Public method statement for the leaderboard (method v15, docs/leaderboard.md).
// The copy states how rankings are actually computed; it changes only together with the method.
import { SITE, withSubject } from "@aihot/industry/site";
import { Link, useLoaderData } from "react-router";
import type { LbRunInfo } from "@aihot/contracts/leaderboard";
import { loadOr404 } from "../lib/api.server";
import { breadcrumbLd, pageMeta } from "../lib/seo";
import { pct } from "../features/leaderboard/format";
import { fullDateTime } from "../lib/format";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { IconArrowLeft, IconChevronRight } from "../components/icons";
import { AsideCard, ReadingLayout } from "../components/ui/Page";

interface RulesData {
  run: LbRunInfo;
  budgets: Array<{ key: string; name: string; weight: number; sources: string[] }>;
  anchors: string[];
}

export async function loader({ request }: { request: Request }) {
  return loadOr404<RulesData>("/api/site/leaderboard/rules", { signal: request.signal });
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn ? "Consensus Index Methodology" : "共识指数计算方法",
    description: isEn
      ? `Learn how ${SITE.name} verifies public benchmark results, aggregates co-evaluation outcomes, handles missing evidence, and computes rankings with a 0-100 Consensus Index.`
      : `查看${SITE.nameZh}模型榜如何核验公开成绩、比较共同参评结果、处理缺失证据，并确定排名和 0—100 共识指数。`,
    path: isEn ? "/en/leaderboard/rules" : "/leaderboard/rules",
    image: "/og/pages/leaderboard.png",
    jsonLd: breadcrumbLd([
      { name: isEn ? "Leaderboard" : "模型榜", path: isEn ? "/en/leaderboard" : "/leaderboard" },
      { name: isEn ? "Methodology" : "排名怎么算", path: isEn ? "/en/leaderboard/rules" : "/leaderboard/rules" },
    ]),
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600" };
}

const STEPS_ZH = [
  {
    n: "01",
    title: "先确认，是同一个模型",
    body: "统一各家榜单的名称和版本。同一模型的不同推理档位只选一个代表配置，选择规则预先确定，不挑最高分。匿名测试代号和混用其他模型完成任务的成绩排除；已正式公开的 Preview 版本可以参加。",
  },
  {
    n: "02",
    title: "让真正测过的模型相互比较",
    body: "只比较同一评测中的真实成绩。双方都有公开误差时，误差范围内的微小差异更接近平局，不当成确定胜负。没有测到，就没有这一场比较。",
  },
  {
    n: "03",
    title: "先定票权，再汇总共同意见",
    body: "每项评测使用预先确定的预算。综合榜至少要求三家评测机构、三个证据家族与三个专项覆盖；同一来源重复抓取或展示切片，不会凭空增加票权。",
  },
  {
    n: "04",
    title: "寻找冲突最少的完整排名",
    body: "不同评测的意见可能冲突。我们选择违背共同证据净票权最少的一条顺序，再单独计算展示指数。缺测不补零分，也不猜测未公开的成绩。",
  },
];

const STEPS_EN = [
  {
    n: "01",
    title: "Verify Model Identity",
    body: "Normalize names and version releases across disparate benchmarks. Different inference configurations select one representative tier under strictly predefined rules without cherry-picking peak numbers. Anonymous test handles and hybrid ensembles are excluded; official public previews are eligible.",
  },
  {
    n: "02",
    title: "Direct Pairwise Comparison",
    body: "Only compare authentic outcomes within the exact same benchmark. When margins of error are published, differences within the confidence window are treated as ties rather than definitive wins. No co-evaluation means no pairwise comparison.",
  },
  {
    n: "03",
    title: "Pre-allocated Weight Budgets",
    body: "Each benchmark uses a strictly predefined weight allocation. The comprehensive board requires at least three independent evaluation organizations, three evidence families, and three distinct capabilities; repeated scraping does not inflate vote weights.",
  },
  {
    n: "04",
    title: "Minimal Conflict Global Ranking",
    body: "Benchmarks frequently disagree. We resolve the global model sequence that minimizes the net weighted conflict against all verified pairwise evidence, then compute the display index. Missing evaluations are never penalized with zero.",
  },
];

const FAQ_ZH = [
  {
    q: "为什么有的模型证据较少，也能上榜？",
    a: "评测数量与能力是两件事。综合榜至少需要三家机构与跨能力证据。多数分类要求两家机构，知识采用同一机构的两项评测并明确说明。缺测不记零分，但仍可能造成偏差。",
  },
  {
    q: "“证据敏感”是什么意思？",
    a: "删去一项评测或一家机构、将单项权重上下调整 20%、或改变误差处理后，名次范围达到三名或以上、某些情景失去参评资格，或有对照未完成，就会提示证据敏感。详情页的情景范围不是 95% 置信区间，不包含未知成绩。",
  },
  {
    q: "前面的模型一定在两两比较中获胜吗？",
    a: "不一定。A 可能胜 B，B 胜 C，C 又胜 A。完整榜单要权衡这些冲突；非相邻名次可能与单独比较不同。数学最优表示按当前规则的总冲突最少，不表示已证明所有真实工作中的能力顺序。",
  },
  {
    q: "为什么排名可能和我的体验不同？",
    a: "榜单汇集公开评测，反映这些证据支持的综合能力。实际体验还受产品版本、推理档位、工具环境和长任务稳定性影响。我们会用新评测检验旧排名；分数接近时，不应把一两名之差理解成明显强弱。",
  },
  {
    q: "新模型什么时候会出现？",
    a: `${SITE.nameZh}每天检查四次上游结果。只有评测方实际发布了新模型的成绩，才能用于排名；网页刷新、价格更新或我们的抓取时间，都不算重新评测。`,
  },
  {
    q: "某家榜单暂时打不开，会怎样？",
    a: "仍有效的来源快照可继续使用。相同评测版本内，临时漏行最多沿用最近七天已核验的记录；仍在公开榜中保留的有效成绩，不因数值长期不变被删除。官方撤回、更正、换版会相应失效或替换，不保留历史最高分。整轮计算失败时保留上一轮有效榜及原时间。",
  },
  {
    q: "综合指数会和专项评测重复计分吗？",
    a: "我们根据公开的题库与方法说明检查重叠，并限制相关来源的总份额；无法确认的相关性仍是局限。当前 AA 指数占 30%；Arena 整体文本与创作专项共享原有 10% 真人偏好份额，各占 5%。两项有重叠投票，因此仍算同一个证据家族，不假装是两家独立评测。",
  },
  {
    q: "价格或速度会影响排名吗？",
    a: "都不会。价格只供你了解 API 的使用成本，统一按每百万 Token 展示，并保留厂商官方来源。它不代表订阅费用。",
  },
];

const FAQ_EN = [
  {
    q: "Why can a model with fewer benchmark records still rank?",
    a: "Evaluation volume and innate capability are separate dimensions. The overall board requires at least three independent organizations and cross-capability evidence. Missing tests are not penalized with zero, though sparse coverage can introduce variance.",
  },
  {
    q: "What does 'Evidence Sensitive' indicate?",
    a: "If dropping a single benchmark or organization, adjusting weights by ±20%, or modifying error tolerance shifts a model's rank by 3+ positions, it is flagged as Evidence Sensitive. The perturbation range is not a 95% confidence interval and excludes unmeasured tests.",
  },
  {
    q: "Does a higher-ranked model always win every head-to-head comparison?",
    a: "Not necessarily. Intransitive cycles (A beats B, B beats C, C beats A) occur frequently. The global ranking minimizes aggregate weighted violations across all pairs, meaning non-adjacent ranks may differ from direct pairwise matchups.",
  },
  {
    q: "Why might rankings differ from my hands-on subjective experience?",
    a: "Our index synthesizes public benchmarks reflecting reproducible evaluations. Real-world experience is further influenced by system prompts, sampling temperatures, toolchains, and long-horizon stability. When scores are close, 1-2 rank margins do not denote decisive dominance.",
  },
  {
    q: "When do newly released models appear?",
    a: `${SITE.name} checks upstream benchmarks 4 times daily. Models enter rankings once authoritative evaluation bodies publish empirical results; page refreshes or pricing updates do not count as new evaluations.`,
  },
  {
    q: "What happens if an upstream benchmark temporarily goes offline?",
    a: "Verified snapshots remain valid. Transient missing rows carry forward verified records for up to 7 days. Official retractions or major version resets supersede historical data immediately.",
  },
  {
    q: "Do general indices duplicate specialized benchmark scores?",
    a: "We audit public question datasets and methodology notes to cap overlapping sources. Currently, Artificial Analysis carries 30%, while LMSYS Arena text and creative share the 10% human preference allocation (5% each) as a single evidence family.",
  },
  {
    q: "Do token prices or latency affect rankings?",
    a: "Neither impacts ranking positions. Pricing is provided purely for commercial API cost budgeting per 1M tokens with direct provider sourcing, distinct from consumer subscription fees.",
  },
];

const SECTIONS_ZH = [
  ["#rules-steps", "四步得出排名"],
  ["#rules-budgets", "证据怎么分配"],
  ["#rules-faq", "常见问题"],
  ["#rules-details", "计算细节"],
] as const;

const SECTIONS_EN = [
  ["#rules-steps", "4-Step Ranking"],
  ["#rules-budgets", "Evidence Budgets"],
  ["#rules-faq", "FAQ"],
  ["#rules-details", "Technical Details"],
] as const;

/** One question or detail block: a hairline row that opens in place. */
function Disclosure({ summary, children, defaultOpen = false }: { summary: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="disclosure group border-b border-line" open={defaultOpen}>
      <summary className="flex items-center justify-between gap-3 py-4 text-[14px] font-semibold text-ink transition-colors hover:text-accent">
        {summary}
        <span className="shrink-0 text-[18px] font-normal leading-none text-ink-4 transition-transform duration-200 group-open:rotate-45" aria-hidden="true">
          +
        </span>
      </summary>
      <div className="max-w-[64em] pb-5 text-[13px] leading-[1.8] text-ink-3">{children}</div>
    </details>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <span className="mono text-[11px] font-semibold tracking-[0.14em] text-accent">{children}</span>;
}

export default function LeaderboardRulesPage() {
  const { run, budgets, anchors } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const isEn = locale === "en";

  const steps = isEn ? STEPS_EN : STEPS_ZH;
  const faq = isEn ? FAQ_EN : FAQ_ZH;
  const sections = isEn ? SECTIONS_EN : SECTIONS_ZH;

  const aside = (
    <>
      <AsideCard title={isEn ? "Table of Contents" : "本页内容"} className="hidden lg:block">
        <nav aria-label={isEn ? "Table of Contents" : "本页内容"} className="-mx-2 -mb-1">
          {sections.map(([href, label]) => (
            <a key={href} href={href} className="block rounded-control px-2 py-2 text-[13.5px] text-ink-2 transition-colors hover:bg-bg-sunk hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
      </AsideCard>
      <AsideCard title={isEn ? "Methodology" : "当前方法"}>
        <dl className="space-y-2 text-[12.5px]">
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-ink-4">{isEn ? "Version" : "方法版本"}</dt>
            <dd className="mono min-w-0 text-ink-2">{run.methodologyVersion}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-ink-4">{isEn ? "Computed" : "本轮计算"}</dt>
            <dd className="mono min-w-0 text-ink-2">{fullDateTime(run.generatedAt)}</dd>
          </div>
        </dl>
      </AsideCard>
      <AsideCard title={isEn ? "Explore More" : "继续看"}>
        <nav aria-label={isEn ? "Explore More" : "继续看"} className="-mx-2 -mb-1">
          {[
            [isEn ? "/en/leaderboard" : "/leaderboard", isEn ? "Leaderboard" : "模型榜"],
            [isEn ? "/en/leaderboard/sources" : "/leaderboard/sources", isEn ? "All Evaluation Sources" : "每一份评测证据"],
          ].map(([to, label]) => (
            <Link key={to} to={to!} prefetch="intent" className="flex items-center justify-between rounded-control px-2 py-2 text-[13.5px] text-ink-2 transition-colors hover:bg-bg-sunk hover:text-ink">
              {label}
              <IconChevronRight size={14} className="text-ink-4" />
            </Link>
          ))}
        </nav>
      </AsideCard>
    </>
  );
  return (
    <ReadingLayout aside={aside}>
      <Link to={isEn ? "/en/leaderboard" : "/leaderboard"} className="inline-flex items-center gap-1.5 py-2 text-[13px] text-ink-3 transition-colors hover:text-accent">
        <IconArrowLeft size={14} /> {isEn ? "Back to Leaderboard" : "返回模型榜"}
      </Link>

      <header className="pt-3">
        <h1 className="text-[24px] font-semibold leading-[1.3] text-ink">
          {isEn ? "How Rankings Are Computed" : "排名怎么算"}
        </h1>
        <p className="mt-1.5 text-[13px] text-ink-3">
          {isEn
            ? "Synthesizing multiple public evaluations to understand the empirical evidence and methodology behind the rankings."
            : "综合多家公开评测，了解排名背后的证据与方法。"}
        </p>
      </header>

      <section className="mt-6 grid items-center gap-5 rounded-panel border border-line-soft bg-bg-sunk px-6 py-7 dark:bg-bg-muted/40 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:px-10 md:py-9 lg:grid-cols-1 xl:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <p className="mono text-[44px] font-medium leading-none tracking-[-0.04em] text-accent md:text-center md:text-[52px]">0—100</p>
        <div>
          <h2 className="text-[17px] font-bold text-ink">
            {isEn ? "Shared evidence, unambiguous order." : "共同的证据，清楚的顺序。"}
          </h2>
          <p className="mt-2.5 text-[13px] leading-[1.8] text-ink-3">
            {isEn
              ? "Synthesizing multiple public evaluations to minimize conflict against known results. Both overall and category boards showcase the top 30 models."
              : "综合多家公开评测，在完整排名中尽量减少与已知成绩的冲突。综合榜和四类榜单都最多展示前 30 名。"}
          </p>
          <p className="mt-1.5 text-[13px] leading-[1.8] text-ink-3">
            {isEn
              ? "The Consensus Index maps net support margins onto a 0-100 scale for intuitive cross-comparison. Near-identical support models can share index points while overall rank is determined by full pairwise evidence."
              : "共识指数把支持原排名的证据差异换算为 0—100，方便比较，不是正确率或能力差距的百分比。支持接近时可以同分，名次仍由完整证据决定。"}
          </p>
        </div>
      </section>

      <ol id="rules-steps" className="mt-8 grid scroll-mt-6 gap-x-10 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {steps.map((s) => (
          <li key={s.n} className="border-b border-line py-5">
            <span className="mono text-[11px] text-ink-4">{s.n}</span>
            <h2 className="mt-2 text-[15px] font-bold text-ink">{s.title}</h2>
            <p className="mt-1.5 text-[13px] leading-[1.8] text-ink-3">{s.body}</p>
          </li>
        ))}
      </ol>

      <section id="rules-budgets" className="mt-12 scroll-mt-6">
        <Eyebrow>A BALANCED VIEW</Eyebrow>
        <h2 className="mt-2 text-[20px] font-bold text-ink">
          {isEn
            ? "Synthetic benchmarks, human blind tests, and domain evaluations evaluated together."
            : "综合测试、真人盲选、专项评测，一起看。"}
        </h2>
        <p className="mt-1.5 max-w-[64em] text-[13px] leading-[1.8] text-ink-3">
          {isEn
            ? "Comprehensive benchmarks account for 30%, human preferences 10%, and specialized domain evaluations 60%. New evaluations are checked for overlap before weight allocation; unallocated weights are not redistributed."
            : "综合评测占 30%，真人盲选占 10%，各项专项评测合计占 60%。新增评测先核对公开说明中的重叠关系，再从对应份额中分配；缺失份额不转给其他评测。"}
        </p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-label={isEn ? "Evidence Budget Allocation" : "证据预算分配"}>
          {budgets.map((b) => (
            <li key={b.key} className="card flex flex-col p-4 lg:p-5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-[13.5px] font-semibold text-ink">{b.name}</span>
                <span className="mono text-[20px] font-medium text-ink">{pct(b.weight, 0)}</span>
              </span>
              <span className="mt-2.5 text-[11.5px] leading-[1.7] text-ink-4">{b.sources.join(" · ") || "—"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-[64em] text-[12.5px] leading-[1.8] text-ink-3">
          {isEn
            ? "Coding, reasoning, knowledge, and agent workflows are evaluated independently with dedicated sub-indices. Multimodal and cross-lingual evidence remains in the general board. The consensus index is not an arithmetic average."
            : "编程、推理、知识、专业办公分别寻找真实评测，分类分独立计算。视觉理解与多语言证据继续保留在综合榜；调整分类名称不会增加同一份成绩的投票权。综合分不等于分类分的算术平均。分类通常至少有两项有效评测、五个可比较型号才展示。"}
        </p>
      </section>

      <section id="rules-faq" className="mt-12 scroll-mt-6">
        <h2 className="text-[20px] font-bold text-ink">
          {isEn ? "Frequently Asked Questions" : "你可能还想知道"}
        </h2>
        <div className="mt-3 border-t border-line">
          {faq.map((f) => (
            <Disclosure key={f.q} summary={f.q}>
              {f.a}
            </Disclosure>
          ))}
        </div>
      </section>

      <section id="rules-details" className="mt-10 scroll-mt-6 border-t border-line">
        <Disclosure summary={isEn ? "Technical Formulation & Current Release" : "查看计算细节与当前版本"}>
          <div className="space-y-3">
            <p>
              {isEn ? "Methodology Version: " : "方法版本："}
              <code className="mono rounded-mark bg-bg-sunk px-1.5 py-0.5 text-[12px] text-ink-2">{run.methodologyVersion}</code>.
              {isEn
                ? " Solves weighted incomplete Kemeny ranking. For every pair of co-evaluated models, net support M is aggregated; the objective is to minimize sum of violated net supports. Integer programming uses HiGHS solver."
                : " 采用加权不完整 Kemeny 排序。每对共同参评模型汇总净支持 M；目标是最小化所有被排反的净支持之和。整数优化返回最优状态和目标上下界，只有完整通过验证的结果才用于正式发布。"}
            </p>
            <p>
              {isEn
                ? "Anchors: "
                : "固定参照型号："}
              <span className="mono text-[12px] text-ink-2">{anchors.join(isEn ? ", " : "、")}</span>.
              {isEn
                ? " Anchors define the relative scale for sigmoid mapping and do not prescribe absolute rank positions."
                : " 参照组用于指数尺度，不指定任何厂商应排第几；不同分类的指数不直接比较。"}
            </p>
          </div>
        </Disclosure>
      </section>

      <Link to={isEn ? "/en/leaderboard/sources" : "/leaderboard/sources"} className="mt-8 inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:text-accent-ink">
        {isEn ? "View All Benchmark Sources →" : "查看每一份评测证据 →"}
      </Link>
    </ReadingLayout>
  );
}
