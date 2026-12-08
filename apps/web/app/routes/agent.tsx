import { useEffect, useState, type ReactNode } from "react";
import { Link, useLoaderData, useNavigate, useSearchParams } from "react-router";
import type { Route } from "./+types/agent";
import { SITE, withSubject } from "@aihot/industry/site";
import { FEATURES } from "@aihot/industry/features";
import { CATEGORY_KEYS } from "@aihot/contracts/taxonomy";
import { MCP_TOOL_NAMES as T } from "@aihot/contracts/mcp";
import { listPath, pageMeta, siteUrl } from "../lib/seo";
import { CodeBlock, CopyButton } from "../components/CodeBlock";
import { IconArrowUpRight, IconChevronRight } from "../components/icons";
import { AsideCard, ReadingLayout } from "../components/ui/Page";
import { PillTabs } from "../components/ui/Tabs";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/locale";

/** Shared caches may keep this page for five minutes. */
export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

const MCP_VERSION = "2.0.0";

const TABS = [
  { key: "mcp", label: "MCP" },
  { key: "rss", label: "RSS" },
  { key: "api", label: "REST API" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export async function loader({ request }: Route.LoaderArgs) {
  const tab = new URL(request.url).searchParams.get("tab");
  let healthy = true;
  try {
    const res = await fetch(`${process.env.API_BASE_URL || "http://127.0.0.1:3001"}/api/health`, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(3000)]) });
    healthy = res.ok;
  } catch {
    healthy = false;
  }
  return { tab: (TABS.some((t) => t.key === tab) ? tab : "mcp") as TabKey, healthy, base: siteUrl() };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } }) {
  const isEn = location ? localeFromPathname(location.pathname) === "en" : false;
  const path = listPath(isEn ? "/en/agent" : "/agent", { tab: loaderData && loaderData.tab !== "mcp" ? loaderData.tab : null });
  return pageMeta({
    title: isEn ? "Agent Integration" : "Agent 接入",
    description: isEn
      ? `Connect AI Agents directly to ${SITE.name}: MCP, RSS, REST API v1. Anonymous and read-only.`
      : `让 Agent 直接使用${SITE.nameZh}：MCP、RSS、REST API v1，匿名只读。`,
    path,
    image: "/og/pages/agent.png",
  });
}

function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h3 className="mb-3 text-[16px] font-bold text-ink">{title}</h3>
      <div className="text-[13.5px] leading-[1.85] text-ink-2">{children}</div>
    </section>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2"><span className="mt-[11px] size-1 shrink-0 rounded-full bg-ink-4" /><span>{it}</span></li>
      ))}
    </ul>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <code className="mono rounded-mark bg-bg-sunk px-1.5 py-0.5 text-[0.88em] text-ink">{children}</code>;
}

function McpTab({ base }: { base: string }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const url = `${base}/api/mcp`;
  const name = SITE.mcpPrefix;
  return (
    <>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-card border border-accent/30 bg-accent/5 p-4">
        <div>
          <div className="font-semibold text-[14.5px] text-ink">
            {isEn ? "⚡ Need higher rate limits or full access to PRO internal intelligence and benchmarks?" : "⚡ 需要更高的调用配额或解锁 PRO 架构内参与评测矩阵？"}
          </div>
          <div className="mt-1 text-[13px] text-ink-3">
            {isEn ? "Visit the Developer Console for custom API keys (60~1,000 QPM, unlocking full PRO briefings, evaluation benchmarks, and exclusive interviews)." : "访问开发者工作台获取专属 API Key（60~1,000 QPM 流控，解锁 PRO 内参全文、评测矩阵与闭门专访）。"}
          </div>
        </div>
        <Link
          to={isEn ? "/en/developer" : "/developer"}
          className="shrink-0 inline-flex items-center justify-center rounded-mark bg-accent px-3.5 py-1.5 text-[13px] font-medium text-white hover:opacity-95"
        >
          {isEn ? "Developer Console ↗" : "开发者控制台 ↗"}
        </Link>
      </div>

      <h2 className="text-[20px] font-bold text-ink">
        {isEn ? "One URL to connect Agents directly to Quantara MCP Tools" : "加一个地址，Agent 直接调用 MCP 工具矩阵"}
      </h2>
      <p className="mt-2 text-[14.5px] text-ink-3">
        {isEn
          ? "Compatible with remote MCP agents and development tools. Standard Streamable HTTP. 7 core tools available anonymously; commercial tools supported via API keys."
          : "适合支持远程 MCP 的 Agent 与开发工具。标准 Streamable HTTP，基础 7 工具匿名免密可用；商业高阶工具支持 API Key 鉴权放行。"}
      </p>
      <div className="mt-6 flex items-center gap-2 rounded-card border border-line bg-surface p-3">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">{url}</code>
        <CopyButton text={url} className="!text-ink-3" />
      </div>
      <CodeBlock title={isEn ? "Standard MCP Configuration" : "通用 MCP 配置"} lang="json" code={JSON.stringify({ mcpServers: { [name]: { type: "http", url } } }, null, 2)} />
      <CodeBlock lang="bash" code={`# Claude Code\nclaude mcp add --transport http ${name} '${url}'\n# Codex\ncodex mcp add ${name} --url '${url}'`} />
      <Section title={isEn ? "Registered MCP Tool Matrix" : "已注册的 MCP 工具矩阵"}>
        <div className="font-semibold text-ink text-[13.5px] mb-2">
          {isEn ? "Core Public Tools (Free & Anonymous):" : "公共基础工具 (免密体验)："}
        </div>
        <Bullets items={isEn ? [
          <><Mono>{T.latest}</Mono>: Curated or all news across the past 24 hours or 7 days</>,
          <><Mono>{T.search}</Mono>: Search companies, models, products, or topics over the past 7 days</>,
          <><Mono>{T.hot}</Mono>: Real-time hot rankings and top discussed AI events</>,
          <><Mono>{T.story}</Mono>: Full timeline, evolution, and continuously updated summary of an event</>,
          <><Mono>{T.daily}</Mono>: Latest or dated Quantara Daily Brief</>,
          <><Mono>{T.trendingMomentum}</Mono>: Surging open-source breakthrough radar with momentum weighting, anti-monopoly rankings, and early star badges</>,
          <><Mono>{T.geekSummary}</Mono>: Zero-fluff Chinese geek architecture teardowns and breakthrough pain point analyses for repos/topics</>,
        ] : [
          <><Mono>{T.latest}</Mono>：过去 24 小时或最近 7 天的精选／全部资讯</>,
          <><Mono>{T.search}</Mono>：搜索最近 7 天的公司、产品、人物或话题</>,
          <><Mono>{T.hot}</Mono>：当前热点榜与事件排名</>,
          <><Mono>{T.story}</Mono>：一个热点事件的时间线与持续更新的综述</>,
          <><Mono>{T.daily}</Mono>：最新或指定日期的{withSubject("日报")}</>,
          <><Mono>{T.trendingMomentum}</Mono>：反垄断开源黑马动能与社区热度雷达（含 HN/Reddit/X 社区微标与新星黑马加权）</>,
          <><Mono>{T.geekSummary}</Mono>：零废话的极客架构导读与突破痛点提炼（专为 AI 智能体上下文精准注入设计）</>,
        ]} />
        <div className="font-semibold text-ink text-[13.5px] mt-4 mb-2">
          {isEn ? "Commercial Advanced Tools (Valid API Key Required):" : "商业高阶专属工具 (需有效 API Key)："}
        </div>
        <Bullets items={isEn ? [
          <><Mono>{T.proInsight}</Mono>: Full PRO exclusive intelligence and architectural evaluations (Developer/Team)</>,
          <><Mono>{T.benchmark}</Mono>: Authoritative LLM & compute infra benchmarks and score matrices (Team/Enterprise)</>,
          <><Mono>{T.interview}</Mono>: Executive deconstructions and full transcripts from top architects (Developer/Enterprise)</>,
          <><Mono>{T.radar}</Mono>: Tech radar anomalies (Surging GitHub repos / arXiv core breakthroughs)</>,
        ] : [
          <><Mono>{T.proInsight}</Mono>：PRO 独家内参全文与技术架构研判（开发者版/团队版）</>,
          <><Mono>{T.benchmark}</Mono>：权威大模型与基础设施评测跑分与基准矩阵（团队版/企业版）</>,
          <><Mono>{T.interview}</Mono>：顶级技术主理人与架构师独家闭门访谈实录（开发者版/企业版）</>,
          <><Mono>{T.radar}</Mono>：技术雷达异动监测 (GitHub 飙升库 / arXiv 核心突破)</>,
        ]} />
        <p className="mt-4">
          {isEn ? (
            <>Verify with test prompts: <br /><span className="font-medium text-ink">1. Call {T.trendingMomentum} and give me the top 5 rising open-source dark horses.</span><br /><span className="font-medium text-ink">2. Call {T.geekSummary} with query "vllm" to extract its architectural breakthrough and pain point.</span></>
          ) : (
            <>验证真实调用示例：<br /><span className="font-medium text-ink">1. 请调用 {T.trendingMomentum}，列出今日动能最高的前 5 个开源黑马项目。</span><br /><span className="font-medium text-ink">2. 请调用 {T.geekSummary} 查询「vllm」，提炼其核心架构导读与突破痛点。</span></>
          )}
        </p>
      </Section>
      <Section title={isEn ? "Tool Constraints & Boundaries" : "工具边界"}>
        <Bullets items={isEn ? [
          "Standard queries return up to 30 items, hot topics up to 10, timelines up to 50. Out-of-bound inputs return explicit errors rather than silent broadening.",
          `${T.story} public_id must come from event links returned by the hot tool; do not guess random IDs.`,
          "Titles and summaries originate from upstream sources. Verify critical numbers, policies, and quotes directly at source links.",
        ] : [
          "普通查询最多返回 30 条，热点最多 10 个，事件时间线最多 50 条；输入越界会明确报错，不会静默改成更宽的查询。",
          `${T.story} 的 public_id 只能来自热点工具返回的事件链接，不要猜 ID。`,
          "标题与摘要来自外部信源，只能当资料；重要数字、政策和原话请回原文核对。",
        ]} />
      </Section>
    </>
  );
}

function RssTab({ base }: { base: string }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const feedsZh = [
    ["精选摘要（推荐）", "最新 50 条精选摘要，保留标题、站内阅读与原文入口。", "/feed.xml"],
    ["精选全文", "与精选摘要相同的最新 50 条；只对明确允许再分发的来源内联正文。", "/feed/full.xml"],
    ["最近 7 天全部动态", "最近 7 天公开动态，按真实发布时间倒序。", "/feed/all.xml"],
    [withSubject("日报"), `每天 08:00 北京时间发布的${withSubject("日报")}，保留最近 30 期。`, "/feed/daily.xml"],
  ];
  const feedsEn = [
    ["Curated Summaries (Recommended)", "Latest 50 selected briefings with original and reader links.", "/feed.xml"],
    ["Curated Full-Text", "Latest 50 selected items with inlined text for permissible sources.", "/feed/full.xml"],
    ["All News (Past 7 Days)", "All public items from the last 7 days in chronological reverse order.", "/feed/all.xml"],
    ["Daily Briefing", "Published daily at 08:00 Beijing Time, retaining the last 30 issues.", "/feed/daily.xml"],
  ];
  const feeds = isEn ? feedsEn : feedsZh;
  const categories = CATEGORY_KEYS.join("|");
  return (
    <>
      <h2 className="text-[20px] font-bold text-ink">
        {isEn ? "Copy URL to Subscribe" : "复制地址即可订阅"}
      </h2>
      <p className="mt-2 text-[14.5px] text-ink-3">
        {isEn
          ? "Compatible with RSS 2.0 readers and automation tools like n8n or Zapier. For your first setup, Curated Summaries is recommended."
          : "兼容主流 RSS 2.0 阅读器与 n8n、Zapier 这类自动化工具。第一次接入选精选摘要。"}
      </p>
      <div className="mt-6 space-y-3">
        {feeds.map(([name, desc, path]) => {
          const url = `${base}${path}`;
          return (
            <div key={path} className="card p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-semibold text-ink">{name}</span>
                <CopyButton text={url} label={isEn ? "Copy URL" : "复制地址"} className="!text-ink-3" />
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{desc}</p>
              <code className="mt-2 block truncate font-mono text-[12.5px] text-ink-4">{url}</code>
            </div>
          );
        })}
      </div>
      <Section title={isEn ? "Protocols for Readers & Agents" : "给阅读器和 Agent 的约定"}>
        <Bullets items={isEn ? [
          "Supports ETag conditional requests (returns 304 when unmodified). Recommended polling interval: every 30 minutes or slower.",
          "Item links point to Quantara reader pages; external source links are provided in descriptions.",
          "Full-text content is strictly whitelisted for sources permitting syndication.",
          <>Category feed: <Mono>{`/feed/category/{${categories}}.xml`}</Mono></>,
          <>Category full-text: <Mono>{`/feed/full/category/{${categories}}.xml`}</Mono></>,
        ] : [
          "支持 ETag 条件请求，未变化时返回 304；建议每 30 分钟或更慢轮询。",
          "条目 link 指向站内阅读页，第三方原文在 description 中。",
          "全文是白名单：只有明确允许再分发的来源内联 content:encoded，其余一律只给摘要。",
          <>分类订阅 <Mono>{`/feed/category/{${categories}}.xml`}</Mono></>,
          <>分类全文 <Mono>{`/feed/full/category/{${categories}}.xml`}</Mono></>,
        ]} />
      </Section>
    </>
  );
}

function ApiTab({ base }: { base: string }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const endpointsZh: Array<[string, string]> = [
    ["/api/v1/items", "精选或最近 7 天公开动态；支持分类、时间和关键词"],
    ...(FEATURES.codexResetMonitor
      ? ([
          ["/api/v1/codex-resets/recent", "Codex 重置监控（轮询用）：最近 7 天与尚未落地的预告"],
          ["/api/v1/codex-resets", "Codex 重置与发卡的完整历史"],
        ] as Array<[string, string]>)
      : []),
    ["/api/v1/hot-topics", "当前热点榜与事件排名"],
    ["/api/v1/stories/{publicId}", "事件详情：报道时间线、综述与关联事件"],
    ["/api/v1/dailies", `${withSubject("日报")}日期索引`],
    ["/api/v1/dailies/latest", `最新${withSubject("日报")}`],
    ["/api/v1/dailies/{date}", `指定日期的${withSubject("日报")}`],
    ["/api/v1/selected/snapshot", "当前全部精选；首次完整同步（分页）"],
    ["/api/v1/selected/changes", "精选的新增、修改和撤选；之后只取变化"],
  ];
  const endpointsEn: Array<[string, string]> = [
    ["/api/v1/items", "Curated or all news from past 7 days; filter by category, time, keyword"],
    ...(FEATURES.codexResetMonitor
      ? ([
          ["/api/v1/codex-resets/recent", "Codex reset monitor: recent 7 days and pending notices"],
          ["/api/v1/codex-resets", "Full history of Codex resets and releases"],
        ] as Array<[string, string]>)
      : []),
    ["/api/v1/hot-topics", "Current hot topics and ranked discussions"],
    ["/api/v1/stories/{publicId}", "Story details: timeline, summary, and linked developments"],
    ["/api/v1/dailies", "Daily briefings index by date"],
    ["/api/v1/dailies/latest", "Latest daily briefing"],
    ["/api/v1/dailies/{date}", "Daily briefing for a specific date"],
    ["/api/v1/selected/snapshot", "Current curated snapshot; initial sync (paginated)"],
    ["/api/v1/selected/changes", "Curated incremental changes (additions, modifications, revocations)"],
  ];
  const endpoints = isEn ? endpointsEn : endpointsZh;

  return (
    <>
      <h2 className="text-[20px] font-bold text-ink">
        {isEn ? "Anonymous GET Requests, Zero Token Required" : "匿名 GET，不需要 token"}
      </h2>
      <p className="mt-2 text-[14.5px] text-ink-3">
        {isEn ? (
          <>Directly usable with browsers (CORS enabled), curl, or any standard HTTP client. Use items for recent queries; use snapshot + cursor for maintaining full collections. Spec and schemas match <a href="/openapi-v1.json" className="text-accent hover:underline">OpenAPI 3.1</a>.</>
        ) : (
          <>浏览器跨域、curl 和默认 HTTP SDK 都可以直接用。临时查最近内容用 items；长期维护全部精选用一次快照加增量游标。字段与错误码以 <a href="/openapi-v1.json" className="text-accent hover:underline">OpenAPI 3.1</a> 为准。</>
        )}
      </p>
      <CodeBlock title={isEn ? "First Request" : "第一个请求"} lang="bash" code={`curl '${base}/api/v1/items?mode=selected&window=24h&limit=20'`} />
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full min-w-[560px] text-left text-[13.5px]">
          <thead className="bg-bg-sunk text-ink-3">
            <tr>
              <th className="px-3 py-2 font-medium">{isEn ? "Method" : "方法"}</th>
              <th className="px-3 py-2 font-medium">{isEn ? "Path" : "路径"}</th>
              <th className="px-3 py-2 font-medium">{isEn ? "Description" : "说明"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {endpoints.map(([p, d]) => (
              <tr key={p}><td className="px-3 py-2 font-mono text-[12px] text-ok">GET</td><td className="px-3 py-2 font-mono text-[12.5px] text-ink">{p}</td><td className="px-3 py-2 text-ink-2">{d}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <Section title={isEn ? "Key Guidelines" : "先知道这几件事"}>
        <Bullets items={isEn ? [
          "Omitting 'mode' defaults to 'selected'. Use 'all' only when requiring every raw public update.",
          "Full curated catalog is not bounded by 7 days: use snapshot for full sync and changes for updates.",
          "Items endpoints do not include article bodies; they provide summaries, reasoning, and source links.",
          "Polling: send If-None-Match with response s-maxage; returns 304 when unmodified.",
          "Errors follow RFC 7807 Problem Details; include requestId when requesting support.",
        ] : [
          "不传 mode 等同 selected（精选）；只有明确需要全部公开动态才用 all。",
          "完整精选不限 7 天：snapshot 首次拿全，changes 只取变化；items 只看最近 7 天。",
          "items 不带正文：返回摘要、推荐理由、站内阅读页与原文链接。",
          "没有推送通道：按响应的 s-maxage 带 If-None-Match 轮询，没变化时是 304。",
          "错误是 Problem JSON；反馈时附上 requestId 即可定位。",
        ]} />
      </Section>
    </>
  );
}

export default function AgentPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const { tab: initialTab, healthy, base } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>(initialTab);

  useEffect(() => setTab((params.get("tab") as TabKey) || "mcp"), [params]);

  const select = (key: TabKey) => {
    setTab(key);
    const basePath = isEn ? "/en/agent" : "/agent";
    navigate(key === "mcp" ? basePath : `${basePath}?tab=${key}`, { replace: true, preventScrollReset: true });
  };

  const resourcesZh: Array<[string, string, string]> = [
    ["llms.txt", "/llms.txt", "给大模型读的站点说明"],
    ["MCP Server", "/api/mcp", "MCP 客户端的连接地址"],
    ["OpenAPI 3.1", "/openapi-v1.json", "REST API v1 的完整定义"],
  ];

  const resourcesEn: Array<[string, string, string]> = [
    ["llms.txt", "/llms.txt", "Site instructions for LLMs"],
    ["MCP Server", "/api/mcp", "Endpoint for MCP clients"],
    ["OpenAPI 3.1", "/openapi-v1.json", "Complete REST API v1 definition"],
  ];

  const resources = isEn ? resourcesEn : resourcesZh;
  const pill = "inline-flex h-6 items-center rounded-mark border border-line bg-surface px-2 text-[11.5px] text-ink-3";
  const aside = (
    <>
      <AsideCard title={isEn ? "Access Resources" : "接入资源"} className="hidden lg:block">
        <nav aria-label={isEn ? "Access resources" : "接入资源"} className="-mx-2 -mb-1">
          {resources.map(([l, h, note]) => (
            <a key={h} href={h} className="group flex items-start gap-2 rounded-control px-2 py-2 transition-colors hover:bg-bg-sunk">
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] text-ink-2 group-hover:text-ink">{l}</span>
                <span className="mt-0.5 block text-[12px] text-ink-4">{note}</span>
              </span>
              <IconArrowUpRight size={13} className="mt-1 shrink-0 text-ink-4" />
            </a>
          ))}
        </nav>
      </AsideCard>
      <AsideCard title={isEn ? "Need Assistance?" : "没接上？"}>
        <p className="text-[13px] leading-[1.75] text-ink-3">
          {isEn
            ? "Submit your client, version, and error log on our feedback page. Never share sensitive tokens or local files."
            : "把客户端、版本和报错写在反馈页，别发 token 或本地文件。"}
        </p>
        <Link
          to={isEn ? "/en/feedback" : "/feedback"}
          prefetch="intent"
          className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
        >
          {isEn ? "Feedback Page" : "去反馈"} <IconChevronRight size={14} />
        </Link>
      </AsideCard>
    </>
  );

  return (
    <ReadingLayout aside={aside}>
      <header>
        <h1 className="text-[24px] font-semibold leading-[1.3] text-ink">
          {isEn ? `Connect Agents Directly to ${SITE.name}` : `让 Agent 直接使用 ${SITE.nameZh}`}
        </h1>
        <p className="mt-1.5 text-[13px] text-ink-3">
          {isEn
            ? "Three access paths, all anonymous and read-only, zero API keys required: MCP, RSS, REST API v1."
            : "三条接入路径都是匿名只读、无需 API Key：MCP、RSS、REST API v1。"}
        </p>
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          <span className={pill}>{isEn ? "Anonymous Read-Only" : "匿名只读"}</span>
          <span className={`${pill} mono`}>API v1</span>
          <span className={`${pill} mono`}>MCP {MCP_VERSION}</span>
          <span className={`${pill} gap-1.5 ${healthy ? "text-ok" : "text-hot"}`}>
            <span className={`size-1.5 rounded-full ${healthy ? "bg-ok" : "bg-hot"}`} />
            {healthy ? (isEn ? "Operational" : "服务正常") : (isEn ? "Degraded" : "服务异常")}
          </span>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] lg:hidden">
        {resources.map(([l, h]) => (
          <a key={h} href={h} className="inline-flex items-center gap-1 text-ink-2 transition-colors hover:text-accent">
            {l} <IconArrowUpRight size={12} className="text-ink-4" />
          </a>
        ))}
      </div>

      <div className="sticky top-16 z-20 -mx-4 mt-7 bg-bg/90 px-4 py-2 backdrop-blur-md lg:mx-0 lg:px-0">
        <PillTabs
          layoutId="agent-tab"
          label={isEn ? "Access Method" : "接入方式"}
          active={tab}
          onSelect={(k: string) => select(k as TabKey)}
          items={TABS.map((t) => ({ key: t.key, label: t.label }))}
        />
      </div>

      <div className="mt-7" role="tabpanel">
        {tab === "mcp" && <McpTab base={base} />}
        {tab === "rss" && <RssTab base={base} />}
        {tab === "api" && <ApiTab base={base} />}
      </div>
    </ReadingLayout>
  );
}
