import { useEffect, useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import type { Route } from "./+types/developer";
import { SITE } from "@aihot/industry/site";
import { MCP_TOOL_NAMES } from "@aihot/contracts/mcp";
import { DAAS_PLANS, type DaasApiKey, type DaasPlanTier } from "@aihot/contracts/daas";
import type { MemberProfile } from "@aihot/contracts/pro";
import { apiGet } from "../lib/api.server";
import { pageMeta, siteUrl } from "../lib/seo";
import { CodeBlock, CopyButton } from "../components/CodeBlock";
import { useLocale } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/locale";
import { useMember } from "../lib/member";
import { IconDownload } from "../components/icons";
import { AsideCard, ReadingLayout } from "../components/ui/Page";

export async function loader({ request }: Route.LoaderArgs) {
  const cookie = request.headers.get("cookie") || "";
  let keys: DaasApiKey[] = [];
  let member: MemberProfile | null = null;
  let quotaInfo: any = null;

  try {
    const res = await apiGet<{ keys: DaasApiKey[]; member: MemberProfile | null }>("/api/site/developer/keys", {
      signal: request.signal,
      headers: { cookie },
    });
    keys = res.keys || [];
    member = res.member || null;

    if (keys.length > 0) {
      quotaInfo = await apiGet<any>(`/api/site/developer/quota?key_id=${keys[0]!.id}`, {
        signal: request.signal,
        headers: { cookie },
      }).catch(() => null);
    }
  } catch {
    // If backend offline or error
  }

  return {
    keys,
    member,
    quotaInfo,
    base: siteUrl(),
  };
}

export function meta({ location }: Route.MetaArgs & { location?: { pathname: string } }) {
  const isEn = location ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn ? `Developer Platform & DaaS API — ${SITE.name}` : `开发者开放生态与商业 API (DaaS) — ${SITE.nameZh}`,
    description: isEn
      ? `High-fidelity tech intelligence data feeds and native MCP feeds for Claude Desktop, Cursor, Dify, and enterprise agents.`
      : `面向 AI 智能体 (Claude Desktop / Cursor / Dify) 与技术团队的高保真科技智库数据专线与原生 MCP Feed 服务。`,
    path: isEn ? "/en/developer" : "/developer",
  });
}

export default function DeveloperPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const { keys: initialKeys, member: initialMember, quotaInfo: initialQuota, base } = useLoaderData<typeof loader>();
  const { member: clientMember, isTeam: clientIsTeam, isPro: clientIsPro } = useMember();

  const currentMember = clientMember || initialMember;
  const isUserTeam = Boolean(clientIsTeam || currentMember?.tier === "pro_team" || initialKeys.some((k) => k.planTier === "team"));
  const isUserPro = Boolean(clientIsPro || isUserTeam || currentMember?.tier === "pro_personal" || initialKeys.some((k) => k.planTier === "developer"));

  const [keys, setKeys] = useState<DaasApiKey[]>(initialKeys);
  const [selectedKey, setSelectedKey] = useState<DaasApiKey | null>(initialKeys[0] || null);
  const [quotaInfo, setQuotaInfo] = useState<any>(initialQuota);
  const [clientTab, setClientTab] = useState<"claude" | "cursor" | "agentApi" | "scoutApi" | "dify" | "python" | "curl" | "bot">("claude");

  // Key creation state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [clientName, setClientName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);

  // Playground state
  const [playgroundTool, setPlaygroundTool] = useState<string>(MCP_TOOL_NAMES.proInsight);
  const [playgroundArgs, setPlaygroundArgs] = useState<string>(
    JSON.stringify({ format: "markdown" }, null, 2)
  );
  const [playgroundResult, setPlaygroundResult] = useState<any>(null);
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [playgroundError, setPlaygroundError] = useState<string | null>(null);

  // Auto sync client keys on mount if empty or when user state loads
  useEffect(() => {
    if (keys.length === 0 && currentMember) {
      fetch("/api/site/developer/keys", { credentials: "include" })
        .then((r) => r.json())
        .then((data) => {
          if (data?.keys && data.keys.length > 0) {
            setKeys(data.keys);
            setSelectedKey(data.keys[0]);
          }
        })
        .catch(() => {});
    }
  }, [currentMember, keys.length]);

  const effectiveTier: DaasPlanTier = selectedKey?.planTier || (isUserTeam ? "team" : isUserPro ? "developer" : "free");
  const effectivePlan = DAAS_PLANS[effectiveTier] || DAAS_PLANS.free;

  const activeRawKeyOrPlaceholder =
    newRawKey || (selectedKey ? `${selectedKey.keyPrefix}****************` : "qtr_live_your_api_key_here");
  const mcpUrl = `${base}/api/mcp`;

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setIsCreating(true);

    try {
      const res = await fetch("/api/site/developer/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          clientName,
          planTier: isUserTeam ? "team" : isUserPro ? "developer" : "free",
        }),
      });
      const data = await res.json();
      if (data.key && data.rawKey) {
        setKeys([data.key, ...keys]);
        setSelectedKey(data.key);
        setNewRawKey(data.rawKey);
        setClientName("");
        setShowCreateModal(false);
      }
    } catch (err) {
      alert("创建失败: " + String(err));
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    if (!confirm("确定要吊销此 API Key 吗？吊销后使用此 Key 的 Agent 将无法继续访问。")) return;
    try {
      const res = await fetch(`/api/site/developer/keys/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        const next = keys.filter((k) => k.id !== id);
        setKeys(next);
        if (selectedKey?.id === id) {
          setSelectedKey(next[0] || null);
        }
      }
    } catch (err) {
      alert("吊销失败: " + String(err));
    }
  };

  const handleRunPlayground = async () => {
    setPlaygroundLoading(true);
    setPlaygroundError(null);
    setPlaygroundResult(null);

    let parsedArgs = {};
    try {
      parsedArgs = JSON.parse(playgroundArgs);
    } catch {
      setPlaygroundError("参数必须是合法的 JSON 对象");
      setPlaygroundLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/site/developer/playground", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool: playgroundTool,
          args: parsedArgs,
          apiKey: newRawKey || undefined,
          keyId: selectedKey?.id,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setPlaygroundError(json.error?.message || "调用失败");
      } else {
        setPlaygroundResult(json.data);
      }
    } catch (err) {
      setPlaygroundError(String(err));
    } finally {
      setPlaygroundLoading(false);
    }
  };

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        quantara: {
          type: "http",
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${activeRawKeyOrPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        quantara: {
          url: `${mcpUrl}?api_key=${activeRawKeyOrPlaceholder}`,
        },
      },
    },
    null,
    2
  );

  const pythonSnippet = `import requests

# Quantara DaaS & MCP Feed API
MCP_URL = "${mcpUrl}"
API_KEY = "${activeRawKeyOrPlaceholder}"

response = requests.post(
    MCP_URL,
    headers={"Authorization": f"Bearer {API_KEY}"},
    json={
        "jsonrpc": "2.0",
        "method": "tools/call",
        "params": {
            "name": "aihot_get_pro_insight",
            "arguments": {"format": "markdown"}
        },
        "id": 1
    }
)

result = response.json()
print("PRO 独家内参数据:", result)
`;

  const curlSnippet = `curl -X POST "${mcpUrl}" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "aihot_get_pro_insight",
      "arguments": { "format": "markdown" }
    },
    "id": 1
  }'`;

  const agentApiCurl = `# 1. 同步研报请求 (POST /api/v1/agent/research)
curl -X POST "${base}/api/v1/agent/research" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "最近有没有很牛逼的小语音模型开源发布了？",
    "mode": "auto",
    "focusMode": "all"
  }'

# 2. SSE 流式订阅 (POST /api/v1/agent/research/stream)
curl -N -X POST "${base}/api/v1/agent/research/stream" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "对比近期端侧 SLM 与量化推理框架的最新突破",
    "mode": "deep"
  }'`;

  const agentApiPython = `import json
import requests

API_BASE = "${base}"
API_KEY = "${activeRawKeyOrPlaceholder}"

# 1. 同步执行多智能体深度调研
def run_agent_research(query: str):
    url = f"{API_BASE}/api/v1/agent/research"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "query": query,
        "mode": "auto",       # "auto" | "fast" | "deep"
        "focusMode": "all"    # "all" | "interviews" | "radar" | "products" | "reports"
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=60)
    resp.raise_for_status()
    data = resp.json()
    print("调研标题:", data["data"]["title"])
    print("结构化研报:\\n", data["data"]["markdown"])
    print(f"\\n支撑引证溯源 ({len(data['data']['citations'])} 条):")
    for c in data["data"]["citations"]:
        print(f"- [{c['sourceType'].upper()}] {c['title']} -> {c['learning']}")
    return data

# 2. SSE 流式订阅思考过程与分段研报
def stream_agent_research(query: str):
    url = f"{API_BASE}/api/v1/agent/research/stream"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    with requests.post(url, headers=headers, json={"query": query, "mode": "deep"}, stream=True) as r:
        for line in r.iter_lines(decode_unicode=True):
            if line and line.startswith("data: "):
                payload = json.loads(line[6:])
                print("[SSE Event]", payload)

if __name__ == "__main__":
    run_agent_research("最近有没有很牛逼的小语音模型开源发布了？")
`;

  const scoutApiCurl = `# 1. 跨域联合工蜂检索探针 (POST /api/v1/search/scout - 毫秒级返回结构化事实证据切片)
curl -X POST "${base}/api/v1/search/scout" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "端侧语音量化推理与轻量化部署方案",
    "keywords": ["Whisper", "GGUF", "ONNX", "端侧SLM"],
    "timeframeDays": 90,
    "limit": 10
  }'

# 2. 闭门专家访谈定向探针 (POST /api/v1/search/scout/interviews)
curl -X POST "${base}/api/v1/search/scout/interviews" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "大模型基础设施与算力优化实践",
    "limit": 5
  }'

# 3. 开源动能与算法雷达探针 (POST /api/v1/search/scout/radar)
curl -X POST "${base}/api/v1/search/scout/radar" \\
  -H "Authorization: Bearer ${activeRawKeyOrPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "whisper",
    "limit": 5
  }'`;

  const scoutApiPython = `import requests
from typing import List, Dict, Any

API_BASE = "${base}"
API_KEY = "${activeRawKeyOrPlaceholder}"

# 1. 直接调用底层工蜂联合检索 (Universal Scout Search)
def scout_knowledge_base(query: str, keywords: List[str] = None, limit: int = 10) -> List[Dict[str, Any]]:
    """返回客观事实切片，供自建 Agent、Prompt 工程或 RAG 向量管道使用"""
    url = f"{API_BASE}/api/v1/search/scout"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "query": query,
        "keywords": keywords or [],
        "limit": limit
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    return data.get("data", {}).get("evidences", [])

# 2. 封装为 LangChain / CrewAI 自定义 Tool
try:
    from langchain.tools import tool

    @tool
    def quantara_scout_tool(query: str) -> str:
        """检索量子基态顶级技术智库（CTO闭门访谈、开源算法雷达与技术演进）。返回事实切片与溯源。"""
        evidences = scout_knowledge_base(query, limit=5)
        formatted = []
        for e in evidences:
            formatted.append(f"[{e['sourceType'].upper()}] {e['title']}\\n事实见解: {e['learning']}\\n出处: {e.get('url')}")
        return "\\n\\n".join(formatted)
except ImportError:
    pass

if __name__ == "__main__":
    results = scout_knowledge_base("端侧语音量化推理", keywords=["whisper", "gguf"], limit=5)
    print(f"成功召回 {len(results)} 条底层客观证据块:")
    for r in results:
        print(f"- [{r['sourceType'].upper()}] {r['title']} -> {r['learning'][:80]}...")
`;

  const difySnippet = `# Dify 自定义工具配置 (Custom Tool OpenAPI Schema)
openapi: 3.0.0
info:
  title: Quantara DaaS Agent Tool
  version: 2.0.0
servers:
  - url: ${base}
paths:
  /api/mcp:
    post:
      summary: Quantara DaaS JSON-RPC Call
      parameters:
        - name: Authorization
          in: header
          required: true
          schema:
            type: string
            default: Bearer ${activeRawKeyOrPlaceholder}
`;

  const botSnippet = `# 飞书 / 企业微信群 定时研报播报机器人 (Quantara Scout Bot)
# 运行 Docker 容器，每日早 9 点自动推送科技精选至群 Webhook
docker run -d --name quantara-bot \\
  -e QUANTARA_API_KEY="${activeRawKeyOrPlaceholder}" \\
  -e WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/your-webhook-token" \\
  -e SCHEDULE_CRON="0 9 * * *" \\
  quantara/scout-bot:latest
`;

  return (
    <ReadingLayout
      aside={
        <div className="space-y-4">
          <AsideCard title={isEn ? "Full MCP Tools Matrix" : "全量 MCP Tools 矩阵"}>
            <div className="space-y-2 text-[12px]">
              <div className="font-semibold text-ink">{isEn ? "Public Tools (Free & Open)" : "公共基础工具 (免密体验)"}</div>
              <ul className="space-y-1 text-ink-3">
                <li>• <code className="mono text-[11px] text-ink">aihot_get_latest</code>: {isEn ? "Curated Feed" : "资讯动态"}</li>
                <li>• <code className="mono text-[11px] text-ink">aihot_search</code>: {isEn ? "Keyword Search" : "关键词搜索"}</li>
                <li>• <code className="mono text-[11px] text-ink">aihot_get_hot_topics</code>: {isEn ? "Trending Topics" : "当前热榜"}</li>
                <li>• <code className="mono text-[11px] text-ink">aihot_get_story</code>: {isEn ? "Event Timeline" : "事件时间线"}</li>
                <li>• <code className="mono text-[11px] text-ink">aihot_get_daily</code>: {isEn ? "Daily Briefing" : "日报精选"}</li>
              </ul>
              <div className="mt-3 font-semibold text-ink">{isEn ? "Commercial Tools (API Key Required)" : "商业高阶工具 (需 API Key)"}</div>
              <ul className="space-y-1 text-ink-3">
                <li>• <code className="mono text-[11px] text-ink font-semibold">aihot_get_pro_insight</code>: {isEn ? "PRO Intelligence Full Text" : "PRO内参全文"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">aihot_query_benchmark_matrix</code>: {isEn ? "Benchmark Matrix" : "压测矩阵"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">aihot_get_expert_interview</code>: {isEn ? "Executive Interview" : "闭门专访"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">aihot_search_radar_signals</code>: {isEn ? "Tech Radar Signals" : "技术雷达"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">{MCP_TOOL_NAMES.agentResearch}</code>: {isEn ? "Autonomous Knowledge Research" : "知识库智能体深度调研"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">{MCP_TOOL_NAMES.scoutSearch}</code>: {isEn ? "Universal Scout Search" : "联合工蜂检索"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">{MCP_TOOL_NAMES.scoutInterviews}</code>: {isEn ? "Interview Takeaways" : "访谈见解探针"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">{MCP_TOOL_NAMES.scoutRadar}</code>: {isEn ? "Radar Momentum" : "开源动能探针"}</li>
                <li>• <code className="mono text-[11px] text-ink font-semibold">{MCP_TOOL_NAMES.scoutArticles}</code>: {isEn ? "Articles Scout" : "前沿博文探针"}</li>
              </ul>
            </div>
          </AsideCard>

          <AsideCard title={isEn ? "Developer Support" : "开发者接入支持"}>
            <div className="space-y-2.5 text-[12.5px] text-ink-3">
              <p>{isEn ? "Need custom high-concurrency dedicated lines or enterprise data dumps?" : "需要定制高并发专线或企业离线数据导出？"}</p>
              <div className="pt-1">
                <Link
                  to={isEn ? "/en/sponsor" : "/sponsor"}
                  className="block rounded-mark border border-line bg-bg-sunk py-1.5 text-center text-[12px] font-medium text-ink hover:border-ink transition-colors"
                >
                  {isEn ? "Contact Sales & Enterprise Invoicing ↗" : "联系商务订购与对公专票 ↗"}
                </Link>
              </div>
            </div>
          </AsideCard>
        </div>
      }
    >
      {/* 头部 Hero 区域 */}
      <div className="border-b border-line pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink text-surface px-2.5 py-0.5 text-[11px] font-mono font-medium">
            {isEn ? "DaaS & MCP Platform" : "DaaS & MCP 开发者中枢"}
          </span>
          <span className="rounded-full bg-surface border border-line px-2.5 py-0.5 text-[11px] font-mono text-ink-3">
            {isEn ? "v2.1 Open Ecosystem" : "v2.1 生态开放版"}
          </span>
        </div>
        <h1 className="mt-3 text-[26px] font-bold tracking-tight text-ink sm:text-[30px]">
          {isEn ? `${SITE.name} Developer Platform & Commercial DaaS API` : `${SITE.nameZh}开发者开放平台与商业 API`}
        </h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-ink-3">
          {isEn
            ? "Inject deterministic, low-noise AI infrastructure intelligence directly into Cursor, Claude Desktop, Dify, and enterprise agents."
            : "为您的 Cursor、Claude Desktop、Dify 智能体及企业自建知识库注入确定性、高保真、低噪音的硬核 AI 基础设施前沿数据源。"}
        </p>

        {/* Base URL Quick Copy */}
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card border border-line-soft bg-bg-sunk/40 p-3 text-[12.5px]">
          <span className="font-medium text-ink-2">{isEn ? "Public Endpoint:" : "公共接入端点:"}</span>
          <code className="font-mono text-ink font-semibold">{mcpUrl}</code>
          <CopyButton text={mcpUrl} label={isEn ? "Copy MCP URL" : "复制 MCP URL"} />
          <a
            href="/openapi-v1.json"
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink"
          >
            <IconDownload size={13} />
            <span>{isEn ? "OpenAPI 3.0 Spec" : "OpenAPI 3.0 定义"}</span>
          </a>
        </div>

        {/* 实时用量与流控状态仪表盘 (Usage & Limits Dashboard) */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between text-[12px] text-ink-4">
              <span>{isEn ? "Active Plan Tier" : "生效套餐级别"}</span>
              {isUserTeam ? (
                <span className="rounded bg-ink text-surface px-1.5 py-0.5 text-[10.5px] font-medium">{isEn ? "Team" : "企业专线"}</span>
              ) : isUserPro ? (
                <span className="rounded bg-ink text-surface px-1.5 py-0.5 text-[10.5px] font-medium">{isEn ? "Pro" : "专业版"}</span>
              ) : (
                <span className="rounded bg-bg-sunk text-ink-4 px-1.5 py-0.5 text-[10.5px] font-medium">{isEn ? "Free" : "基础公测"}</span>
              )}
            </div>
            <div className="mt-2 text-[20px] font-bold text-ink">
              {isEn
                ? (effectiveTier === "developer" ? "Developer Pro" : effectiveTier === "team" ? "Team Edition" : effectiveTier === "enterprise" ? "Enterprise Dedicated" : "Community Free")
                : (DAAS_PLANS[effectiveTier]?.name || (effectiveTier === "team" ? "企业团队版" : "公测体验版"))}
            </div>
            <div className="mt-2 text-[12px] text-ink-3">
              {isUserTeam ? (
                <span>{isEn ? "Full 9 advanced MCP tools unlocked" : "已解锁全部 9 项高阶商业 MCP 接口"}</span>
              ) : isUserPro ? (
                <span>{isEn ? "Full PRO intelligence & Radar signals unlocked" : "已解锁独家架构内参与技术雷达异动"}</span>
              ) : (
                <span>
                  {isEn ? "Foundation tools · " : "基础公共工具 · "}
                  <Link to={isEn ? "/en/pro" : "/pro"} className="text-ink hover:underline font-medium">
                    {isEn ? "Upgrade Quota ↗" : "提升配额 ↗"}
                  </Link>
                </span>
              )}
            </div>
          </div>

          <div className="rounded-card border border-line bg-surface p-4">
            <div className="text-[12px] text-ink-4">{isEn ? "Rate Limit" : "并发流控限制"}</div>
            <div className="mt-2 text-[20px] font-bold font-mono text-ink">
              {selectedKey?.rateLimitPerMin || effectivePlan.rateLimitPerMin}{" "}
              <span className="text-[12.5px] font-normal text-ink-4">{isEn ? "QPM (req/min)" : "QPM (次/分)"}</span>
            </div>
            <div className="mt-2 text-[12px] text-ink-3">
              {isEn ? "Exceeding calls return HTTP 429 Retry-After" : "超出阈值自动返回 429 与 Retry-After"}
            </div>
          </div>

          <div className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between text-[12px] text-ink-4">
              <span>{isEn ? "Today's Usage" : "今日已消耗配额"}</span>
              <span className="font-mono text-[11px] text-ink-4">UTC 00:00 Reset</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-[20px] font-bold font-mono text-ink">
                {(quotaInfo?.todayCalls ?? 0).toLocaleString()}
              </span>
              <span className="text-[12.5px] font-mono text-ink-4">
                / {(selectedKey?.dailyQuota || effectivePlan.dailyQuota).toLocaleString()} {isEn ? "calls" : "次"}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunk">
              <div
                className="h-full bg-ink transition-all"
                style={{
                  width: `${Math.min(100, (((quotaInfo?.todayCalls ?? 0) / (selectedKey?.dailyQuota || effectivePlan.dailyQuota)) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 模块二：API Key 凭据管理 */}
      <section className="mt-10">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-ink">{isEn ? "API Key Credentials" : "API Key 凭据管理中心"}</h2>
            <p className="text-[13px] text-ink-3">
              {isEn ? "Keys are hashed securely with SHA-256 and only displayed once upon creation." : "密钥采用 SHA-256 哈希安全加密存储，仅在创建时完整展示一次。"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="rounded-mark bg-ink px-3 py-1.5 text-[13px] font-medium text-bg hover:opacity-90 transition-opacity"
          >
            {isEn ? "+ Create API Key" : "+ 创建新 API Key"}
          </button>
        </div>

        {/* 刚生成的明文 Key 醒目卡片 */}
        {newRawKey && (
          <div className="mt-4 rounded-card border border-ink bg-bg-sunk/60 p-4 anim-fade-in">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold text-ink">
                {isEn ? "Important: Store your new API key securely (only shown once):" : "请妥善保管您的新密钥（出于安全设计，明文仅展示一次）："}
              </span>
              <CopyButton text={newRawKey} label={isEn ? "Copy Key" : "复制密钥"} />
            </div>
            <div className="mt-2 flex items-center gap-2 rounded border border-line bg-surface p-2.5">
              <code className="min-w-0 flex-1 font-mono text-[13px] font-semibold text-ink select-all break-all">
                {newRawKey}
              </code>
            </div>
          </div>
        )}

        {/* Key 列表 */}
        <div className="mt-4 overflow-hidden rounded-card border border-line bg-surface">
          {keys.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-ink-3">
              {isEn
                ? "No API keys created yet. Click '+ Create API Key' to generate your first agent credentials."
                : "暂未创建 API Key。点击右上角按钮即可立即生成您的第一个 Agent 调用凭据。"}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-line bg-bg-sunk/60 text-ink-4">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Client Name" : "客户端名称"}</th>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Key Prefix" : "密钥前缀"}</th>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Plan Tier" : "套餐等级"}</th>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Rate / Daily Quota" : "速率 / 每日配额"}</th>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Total Calls" : "累计调用"}</th>
                    <th className="px-4 py-2.5 font-medium">{isEn ? "Status" : "状态"}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{isEn ? "Action" : "操作"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {keys.map((k) => (
                    <tr
                      key={k.id}
                      onClick={() => setSelectedKey(k)}
                      className={`cursor-pointer transition-colors ${selectedKey?.id === k.id ? "bg-bg-sunk font-medium" : "hover:bg-bg-sunk/40"}`}
                    >
                      <td className="px-4 py-3 font-medium text-ink">
                        {k.clientName}
                        {selectedKey?.id === k.id && (
                          <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[10px] font-medium text-surface">
                            {isEn ? "Selected" : "当前使用"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink-3">
                        {k.keyPrefix}...
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-surface border border-line px-2 py-0.5 text-[11px] font-medium text-ink uppercase">
                          {k.planTier}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-2">
                        {k.rateLimitPerMin} QPM / {k.dailyQuota.toLocaleString()} {isEn ? "calls" : "次"}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink-3">
                        {k.totalCalls.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[12px] font-medium ${k.status === "active" ? "text-ok" : "text-hot"}`}>
                          {k.status === "active" ? (isEn ? "Active" : "生效中") : (isEn ? "Revoked" : "已失效")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {k.status === "active" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRevokeKey(k.id);
                            }}
                            className="text-[12px] text-hot hover:underline"
                          >
                            {isEn ? "Revoke" : "吊销"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 模块三：主流客户端与生态一键集成配置 */}
      <section className="mt-10">
        <h2 className="text-[18px] font-bold text-ink">{isEn ? "One-Click Client & Agent Integration" : "主流客户端与生态 Bot 一键集成"}</h2>
        <p className="mt-1 text-[13.5px] text-ink-3">
          {isEn
            ? "Pre-configured with your active credentials. Copy to connect your IDE or agent frameworks:"
            : "已自动带入您的有效凭据，复制以下配置文件即可直接接入您的开发工具或智能体框架。"}
        </p>

        <div className="mt-4 flex flex-wrap gap-1 border-b border-line pb-2">
          {[
            { id: "claude", label: "Claude Desktop" },
            { id: "cursor", label: "Cursor / Windsurf" },
            { id: "agentApi", label: isEn ? "Agent Research API" : "多智能体研报 API" },
            { id: "scoutApi", label: isEn ? "Knowledge Scout APIs" : "底层检索探针 API" },
            { id: "bot", label: isEn ? "Scout Bot (Slack/Webhook)" : "开源播报 Bot (飞书/企微)" },
            { id: "dify", label: "Dify / FastGPT" },
            { id: "python", label: "Python SDK" },
            { id: "curl", label: "cURL / HTTP" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setClientTab(t.id as any)}
              className={`rounded-mark px-3 py-1.5 text-[13px] font-medium transition-colors ${
                clientTab === t.id
                  ? "bg-ink text-bg font-semibold"
                  : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-3">
          {clientTab === "claude" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn ? "Add to the " : "将以下内容贴入 "}
                <code className="mono">claude_desktop_config.json</code>
                {isEn ? " in " : " 的 "}
                <code className="mono">mcpServers</code>:
              </p>
              <CodeBlock code={claudeConfig} lang="json" title="claude_desktop_config.json" />
            </div>
          )}

          {clientTab === "cursor" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn ? "Add MCP Server in Cursor settings with this URL:" : "在 Cursor 设置中添加 MCP Server，或直接填入 URL："}
              </p>
              <CodeBlock code={cursorConfig} lang="json" title="Cursor MCP Settings" />
            </div>
          )}

          {clientTab === "agentApi" && (
            <div className="space-y-4">
              <div className="rounded border border-line bg-bg-sunk/40 p-3 text-[12.5px] text-ink-2 space-y-1">
                <div className="font-semibold text-ink">
                  {isEn ? "⚡ Exclusive Commercial API for PRO & Team Members" : "⚡ PRO 会员与团队版独家专属商业开放接口"}
                </div>
                <p className="text-ink-3">
                  {isEn
                    ? "Directly invoke Quantara's multi-agent knowledge research engine in external workflows, agents, or internal apps. Supports both synchronous REST JSON and real-time SSE streaming."
                    : "支持在外部智能体、内部中台或自动化流水线中直接调用量子基态垂直知识库多智能体调研引擎。提供同步 JSON 与流式 SSE 双重调用形态。"}
                </p>
              </div>

              <div>
                <p className="text-[12.5px] font-medium text-ink">
                  {isEn ? "1. cURL / Terminal Commands (REST & SSE Stream):" : "1. 命令行 cURL 调用 (同步与 SSE 流式两用)："}
                </p>
                <CodeBlock code={agentApiCurl} lang="bash" title="Agent Research API cURL" />
              </div>

              <div>
                <p className="text-[12.5px] font-medium text-ink">
                  {isEn ? "2. Python Client (Sync & Streaming):" : "2. Python 完整客户端接入代码："}
                </p>
                <CodeBlock code={agentApiPython} lang="python" title="quantara_agent_research.py" />
              </div>
            </div>
          )}

          {clientTab === "scoutApi" && (
            <div className="space-y-4">
              <div className="rounded border border-line bg-bg-sunk/40 p-3 text-[12.5px] text-ink-2 space-y-1">
                <div className="font-semibold text-ink">
                  {isEn ? "🔬 Atomic Scout Retrieval & RAG Primitives (For Custom External Agents)" : "🔬 原子工蜂检索探针与 RAG 证据原语 (专供外部自建 Agent / 企业私域知识库)"}
                </div>
                <p className="text-ink-3">
                  {isEn
                    ? "Directly query Quantara's verified vertical database (CTO interviews, algorithm radar, engineering benchmarks) at sub-second speeds. Returns objective factual evidence chunks without black-box report generation, giving you full control over prompt engineering, tool calling, and multi-hop reasoning."
                    : "直接调用量子基态底层工蜂检索探针，百毫秒级召回纯粹事实证据切片（759+篇闭门访谈、开源雷达异动、前沿架构拆解）。不替代外部思考，完美适配 LangChain / LlamaIndex / CrewAI / Dify 等自建 Agent 框架。"}
                </p>
              </div>

              <div>
                <p className="text-[12.5px] font-medium text-ink">
                  {isEn ? "1. cURL Terminal Commands (Universal, Interview & Radar Scouts):" : "1. 命令行 cURL 调用 (联合探针、访谈定向与雷达定向)："}
                </p>
                <CodeBlock code={scoutApiCurl} lang="bash" title="Knowledge Scout APIs cURL" />
              </div>

              <div>
                <p className="text-[12.5px] font-medium text-ink">
                  {isEn ? "2. Python SDK & Custom LangChain Tool Integration:" : "2. Python 客户端与 LangChain 自定义 Tool 挂载代码："}
                </p>
                <CodeBlock code={scoutApiPython} lang="python" title="quantara_scout_client.py" />
              </div>
            </div>
          )}

          {clientTab === "bot" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn
                  ? "Open-source scout bot: Automatically dispatches Quantara daily briefs to your team webhook at 9:00 AM:"
                  : "开源轻量播报机器人：每日早 9 点定时自动将 Quantara 深度研报推送到群 Webhook："}
              </p>
              <CodeBlock code={botSnippet} lang="bash" title={isEn ? "Docker Quickstart" : "Docker 极速部署"} />
            </div>
          )}

          {clientTab === "dify" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn ? "Import OpenAPI specification into Dify Custom Tools:" : "在 Dify 工具自定义中导入 OpenAPI 定义："}
              </p>
              <CodeBlock code={difySnippet} lang="yaml" title="dify-tool-spec.yaml" />
            </div>
          )}

          {clientTab === "python" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn ? "Direct MCP JSON-RPC call using Python:" : "使用 Python 直接调用 Quantara MCP JSON-RPC 接口："}
              </p>
              <CodeBlock code={pythonSnippet} lang="python" title="quantara_mcp_client.py" />
            </div>
          )}

          {clientTab === "curl" && (
            <div>
              <p className="text-[12.5px] text-ink-4">
                {isEn ? "Terminal HTTP POST execution test:" : "命令行终端发起 HTTP POST 测试："}
              </p>
              <CodeBlock code={curlSnippet} lang="bash" title="Terminal cURL" />
            </div>
          )}
        </div>
      </section>

      {/* 模块四：在线 MCP 交互式 Playground */}
      <section className="mt-10 border-t border-line pt-8">
        <h2 className="text-[18px] font-bold text-ink">{isEn ? "Interactive MCP Playground" : "在线交互式 MCP 调试器 (Playground)"}</h2>
        <p className="mt-1 text-[13.5px] text-ink-3">
          {isEn
            ? "Test all commercial and public tools directly in the browser without local configuration."
            : "无需本地配置客户端，直接在浏览器测试所有高阶商业与公共 Tools 的调用效果。"}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 左侧：选择工具与参数输入 */}
          <div className="rounded-card border border-line bg-surface p-4 space-y-3">
            <div>
              <label className="block text-[12px] font-medium text-ink-3">{isEn ? "Select Tool" : "选择测试工具"}</label>
              <select
                value={playgroundTool}
                onChange={(e) => {
                  const t = e.target.value;
                  setPlaygroundTool(t);
                  if (t === MCP_TOOL_NAMES.proInsight) {
                    setPlaygroundArgs(JSON.stringify({ format: "markdown" }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.benchmark) {
                    setPlaygroundArgs(JSON.stringify({ board: "overall", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.interview) {
                    setPlaygroundArgs(JSON.stringify({ limit: 3 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.radar) {
                    setPlaygroundArgs(JSON.stringify({ window: "7d", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.agentResearch) {
                    setPlaygroundArgs(JSON.stringify({ query: "最近有没有很牛逼的小语音模型开源发布了？", mode: "auto", focus_mode: "all" }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.scoutSearch) {
                    setPlaygroundArgs(JSON.stringify({ query: "端侧语音量化推理与轻量化部署方案", keywords: ["whisper", "gguf"], limit: 10 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.scoutInterviews) {
                    setPlaygroundArgs(JSON.stringify({ query: "大模型推理加速与高并发架构", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.scoutRadar) {
                    setPlaygroundArgs(JSON.stringify({ query: "whisper", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.scoutArticles) {
                    setPlaygroundArgs(JSON.stringify({ query: "量化推理架构演进", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.latest) {
                    setPlaygroundArgs(JSON.stringify({ window: "24h", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.hot) {
                    setPlaygroundArgs(JSON.stringify({ limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.daily) {
                    setPlaygroundArgs(JSON.stringify({ date: "" }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.trendingMomentum) {
                    setPlaygroundArgs(JSON.stringify({ since: "daily", domain: "all", mode: "momentum", limit: 5 }, null, 2));
                  } else if (t === MCP_TOOL_NAMES.geekSummary) {
                    setPlaygroundArgs(JSON.stringify({ q: "vllm", type: "all", limit: 3 }, null, 2));
                  }
                }}
                className="mt-1 w-full rounded border border-line bg-bg-sunk/30 px-2.5 py-1.5 text-[13px] text-ink"
              >
                <optgroup label={isEn ? "Scout Retrieval Primitives (Paid)" : "底层检索探针原语 (Paid Scouts)"}>
                  <option value={MCP_TOOL_NAMES.scoutSearch}>{MCP_TOOL_NAMES.scoutSearch} ({isEn ? "Universal Scout Search" : "跨域联合工蜂检索"})</option>
                  <option value={MCP_TOOL_NAMES.scoutInterviews}>{MCP_TOOL_NAMES.scoutInterviews} ({isEn ? "CTO Interview Quotes" : "专家访谈见解探针"})</option>
                  <option value={MCP_TOOL_NAMES.scoutRadar}>{MCP_TOOL_NAMES.scoutRadar} ({isEn ? "Radar Momentum Scout" : "开源算法动能探针"})</option>
                  <option value={MCP_TOOL_NAMES.scoutArticles}>{MCP_TOOL_NAMES.scoutArticles} ({isEn ? "Engineering Articles Scout" : "权威前沿博客探针"})</option>
                </optgroup>
                <optgroup label={isEn ? "Commercial Tools (Paid)" : "商业高阶工具 (Paid Tools)"}>
                  <option value={MCP_TOOL_NAMES.agentResearch}>{MCP_TOOL_NAMES.agentResearch} ({isEn ? "Agent Deep Research" : "知识库智能体深度调研"})</option>
                  <option value={MCP_TOOL_NAMES.proInsight}>{MCP_TOOL_NAMES.proInsight} ({isEn ? "PRO Intelligence" : "PRO独家内参"})</option>
                  <option value={MCP_TOOL_NAMES.benchmark}>{MCP_TOOL_NAMES.benchmark} ({isEn ? "Benchmark Matrix" : "基准评测矩阵"})</option>
                  <option value={MCP_TOOL_NAMES.interview}>{MCP_TOOL_NAMES.interview} ({isEn ? "Expert Interviews" : "闭门专访实录"})</option>
                  <option value={MCP_TOOL_NAMES.radar}>{MCP_TOOL_NAMES.radar} ({isEn ? "Tech Radar Signals" : "技术雷达异动"})</option>
                </optgroup>
                <optgroup label={isEn ? "Public Tools (Free)" : "公共基础工具 (Public Tools)"}>
                  <option value={MCP_TOOL_NAMES.latest}>{MCP_TOOL_NAMES.latest} ({isEn ? "Latest News" : "最新资讯"})</option>
                  <option value={MCP_TOOL_NAMES.hot}>{MCP_TOOL_NAMES.hot} ({isEn ? "Trending Topics" : "热点排行"})</option>
                  <option value={MCP_TOOL_NAMES.daily}>{MCP_TOOL_NAMES.daily} ({isEn ? "Daily Briefing" : "精选日报"})</option>
                  <option value={MCP_TOOL_NAMES.trendingMomentum}>{MCP_TOOL_NAMES.trendingMomentum} ({isEn ? "Trending Momentum" : "开源黑马雷达"})</option>
                  <option value={MCP_TOOL_NAMES.geekSummary}>{MCP_TOOL_NAMES.geekSummary} ({isEn ? "Geek Summary" : "极客架构导读"})</option>
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-ink-3">{isEn ? "JSON Arguments" : "输入参数 (JSON Arguments)"}</label>
              <textarea
                rows={6}
                value={playgroundArgs}
                onChange={(e) => setPlaygroundArgs(e.target.value)}
                className="mt-1 w-full rounded border border-line bg-bg-sunk/30 p-2 font-mono text-[12px] text-ink"
              />
            </div>

            <button
              type="button"
              disabled={playgroundLoading}
              onClick={handleRunPlayground}
              className="w-full rounded-mark bg-ink py-2 text-[13px] font-medium text-bg hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {playgroundLoading ? (isEn ? "Executing..." : "正在执行请求...") : (isEn ? "Run Test Request" : "发送测试请求")}
            </button>
          </div>

          {/* 右侧：响应结果渲染 */}
          <div className="rounded-card border border-line bg-surface p-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-line-soft pb-2">
              <span className="text-[12px] font-medium text-ink-3">{isEn ? "Response" : "返回结果响应 (Response)"}</span>
              {playgroundResult && (
                <span className="text-[11px] text-ok font-semibold">200 OK</span>
              )}
            </div>

            <div className="mt-2 flex-1 min-h-[160px] max-h-[300px] overflow-auto">
              {playgroundError ? (
                <div className="rounded bg-hot/10 p-3 text-[12.5px] text-hot font-medium">
                  {playgroundError}
                </div>
              ) : playgroundResult ? (
                <pre className="font-mono text-[11.5px] text-ink-2 whitespace-pre-wrap">
                  {JSON.stringify(playgroundResult, null, 2)}
                </pre>
              ) : (
                <div className="py-12 text-center text-[13px] text-ink-4">
                  {isEn
                    ? "Click 'Run Test Request' on the left to see structured output."
                    : "点击左侧「发送测试请求」按钮，查看结构化执行结果。"}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 模块五：接口调用等级与流控规格对照表 (Rate Limits & Tier Specifications) */}
      <section className="mt-12 border-t border-line pt-8">
        <div>
          <h2 className="text-[18px] font-bold text-ink">{isEn ? "Rate Limits & Tier Specifications" : "接口调用等级与流控规格对照表"}</h2>
          <p className="mt-1 text-[13px] text-ink-3">
            {isEn
              ? "Deterministic throughput controls and quota allocations per tier. All requests require Authorization Bearer token."
              : "不同服务等级对应的确定性并发吞吐上限与每日配额分配。所有 API / MCP 请求均须携带 Authorization Bearer 凭据。"}
          </p>
        </div>

        <div className="mt-4 overflow-hidden rounded-card border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line bg-bg-sunk/60 text-ink-4">
                <tr>
                  <th className="px-4 py-3 font-medium">{isEn ? "Tier" : "服务等级"}</th>
                  <th className="px-4 py-3 font-medium">{isEn ? "Rate Limit (QPM)" : "并发流控 (QPM)"}</th>
                  <th className="px-4 py-3 font-medium">{isEn ? "Daily Quota" : "每日调用配额"}</th>
                  <th className="px-4 py-3 font-medium">{isEn ? "MCP Tools Access" : "开放 MCP 工具"}</th>
                  <th className="px-4 py-3 font-medium">{isEn ? "Target Use Case" : "适用场景与订阅"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                <tr>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-ink">{isEn ? "Community Free" : "公测体验版"}</span>
                    <div className="text-[11px] font-mono text-ink-4">free</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-ink">5 QPM</td>
                  <td className="px-4 py-3.5 font-mono text-ink">50 {isEn ? "calls/day" : "次/日"}</td>
                  <td className="px-4 py-3.5 text-ink-3">
                    {isEn ? "5 public read-only tools (latest, hot, daily, signals, sources)" : "5 个公共基础只读工具 (最新资讯、热榜、日报等)"}
                  </td>
                  <td className="px-4 py-3.5 text-ink-3">
                    {isEn ? "Community preview, lightweight CLI scripts" : "开发者极客尝鲜、个人快速体验"}
                  </td>
                </tr>

                <tr>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-ink">{isEn ? "Developer Pro" : "个人专业版"}</span>
                    <div className="text-[11px] font-mono text-ink-4">developer / pro</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-ink">60 QPM</td>
                  <td className="px-4 py-3.5 font-mono text-ink">5,000 {isEn ? "calls/day" : "次/日"}</td>
                  <td className="px-4 py-3.5 text-ink-3">
                    {isEn ? "Public tools + Exclusive Architecture Briefs + Tech Radar Signals + Agent Research API" : "基础工具 + 独家内参 + 技术雷达 + 多智能体调研 API (REST/SSE/MCP)"}
                  </td>
                  <td className="px-4 py-3.5 text-ink-3">
                    <span>{isEn ? "Full-stack engineers & researchers · " : "全栈工程师与研究员日常研发 · "}</span>
                    <Link to={isEn ? "/en/pro" : "/pro"} className="text-ink hover:underline font-medium">
                      {isEn ? "View Pro Access ↗" : "查看专业版权益 ↗"}
                    </Link>
                  </td>
                </tr>

                <tr>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-ink">{isEn ? "Team Edition" : "企业团队版"}</span>
                    <div className="text-[11px] font-mono text-ink-4">team</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-ink">300 QPM</td>
                  <td className="px-4 py-3.5 font-mono text-ink">50,000 {isEn ? "calls/day" : "次/日"}</td>
                  <td className="px-4 py-3.5 text-ink-3">
                    {isEn ? "Full 10 advanced commercial MCP tools + High-Throughput Agent Research API" : "全量 10 项高阶商业 MCP Tools + 智能体研报高并发 API (含评测与专访)"}
                  </td>
                  <td className="px-4 py-3.5 text-ink-3">
                    <span>{isEn ? "R&D teams & knowledge hubs · " : "企业产研团队与投研知识库接入 · "}</span>
                    <Link to={isEn ? "/en/sponsor" : "/sponsor"} className="text-ink hover:underline font-medium">
                      {isEn ? "Team Plan ↗" : "团队订阅说明 ↗"}
                    </Link>
                  </td>
                </tr>

                <tr>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-ink">{isEn ? "Enterprise Dedicated" : "旗舰专线"}</span>
                    <div className="text-[11px] font-mono text-ink-4">enterprise</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-ink">1,000+ QPM</td>
                  <td className="px-4 py-3.5 font-mono text-ink">{isEn ? "Custom Unlimited" : "定制无上限"}</td>
                  <td className="px-4 py-3.5 text-ink-3">
                    {isEn ? "Dedicated private subdomain cluster, custom Webhook / Kafka streaming" : "专属私有子域节点 (SLA 99.9%)、定制 Webhook / Kafka 推流"}
                  </td>
                  <td className="px-4 py-3.5 text-ink-3">
                    <span>{isEn ? "Quantitative institutions & high-throughput pipelines · " : "量化机构与高吞吐企业中台 · "}</span>
                    <Link to={isEn ? "/en/sponsor" : "/sponsor"} className="text-ink hover:underline font-medium">
                      {isEn ? "Contact Enterprise ↗" : "商务专线咨询 ↗"}
                    </Link>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border-t border-line-soft bg-bg-sunk/30 px-4 py-3 text-[12px] text-ink-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              {isEn
                ? "Note: Quota counters reset daily at UTC 00:00 (CST 08:00). Requests exceeding QPM limit receive HTTP 429 with Retry-After."
                : "注：每日配额于 UTC 00:00 (北京时间 08:00) 自动清零重置。超出并发限制时网关返回 HTTP 429 Too Many Requests 及 Retry-After 头。"}
            </div>
            <div className="font-mono text-[11px]">
              Status: <span className="text-ok font-semibold">Gateway Operational</span>
            </div>
          </div>
        </div>
      </section>

      {/* 创建 Key 弹窗 */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade-in">
          <div className="w-full max-w-md rounded-card border border-line bg-surface p-6 shadow-xl">
            <h3 className="text-[16px] font-bold text-ink">{isEn ? "Create New API Key" : "创建新的 API Key"}</h3>
            <p className="mt-1 text-[13px] text-ink-3">
              {isEn ? "Generate credentials for a specific agent, IDE, or service." : "为特定 Agent、IDE 或企业服务创建专属调用凭据。"}
            </p>

            <form onSubmit={handleCreateKey} className="mt-4 space-y-4">
              {isUserTeam && (
                <div className="rounded border border-line bg-bg-sunk/60 p-2.5 text-[12px] text-ink-2">
                  <span className="font-semibold text-ink">[团队版权益自动继承]</span> 当前账号已认证为 <strong>企业团队版 (Team PRO)</strong>，新生成的凭据将自动签发为 300 QPM 团队级并发与 50,000 次每日配额。
                </div>
              )}
              <div>
                <label className="block text-[12px] font-medium text-ink-2">{isEn ? "Client Label Name" : "客户端标识名称"}</label>
                <input
                  type="text"
                  required
                  placeholder={isEn ? "e.g., Claude Desktop (MacBook), Team Knowledge Hub" : "例如：Claude Desktop (MacBook), Dify 产研知识库"}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="mt-1 w-full rounded-mark border border-line bg-bg px-3 py-1.5 text-[13px] text-ink"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-mark border border-line px-3 py-1.5 text-[13px] text-ink-3 hover:text-ink"
                >
                  {isEn ? "Cancel" : "取消"}
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="rounded-mark bg-ink px-4 py-1.5 text-[13px] font-medium text-bg hover:opacity-90 disabled:opacity-50"
                >
                  {isCreating ? (isEn ? "Creating..." : "生成中...") : (isEn ? "Create Now" : "立即创建")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ReadingLayout>
  );
}
