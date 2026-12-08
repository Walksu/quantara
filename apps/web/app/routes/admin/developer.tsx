import { useEffect, useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import type { Route } from "./+types/developer";
import { SITE } from "@aihot/industry/site";
import type { ControlScope } from "@aihot/contracts/control";
import { adminGet } from "../../lib/admin.server";
import { useAdminAction } from "../../features/admin/action";
import { toast } from "../../features/admin/toast";
import { AdminPage, Badge, Button, Card, Empty, Input, Stat } from "../../features/admin/ui";
import { CopyButton } from "../../components/CodeBlock";
import {
  IconApps,
  IconArrowRight,
  IconBolt,
  IconBookmark,
  IconCheck,
  IconClock,
  IconCopy,
  IconDoc,
  IconDownload,
  IconExternal,
  IconFlame,
  IconGrid,
  IconInfo,
  IconPlug,
  IconSearch,
  IconSend,
  IconTrash,
} from "../../components/icons";

interface ControlKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: ControlScope[];
  rateLimitPerMin: number;
  isActive: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const origin = url.origin;

  let keys: ControlKeyItem[] = [];
  try {
    const res = await adminGet<{ keys: ControlKeyItem[] }>(request, "/api/admin/control-keys");
    keys = res.keys || [];
  } catch {
    // If backend keys table is empty or error
  }

  let openapi: any = null;
  try {
    openapi = await adminGet<any>(request, "/api/control/v1/openapi.json");
  } catch {
    // Fallback if not available
  }

  return {
    keys,
    openapi,
    origin,
    apiBase: origin.includes("3000") ? origin.replace("3000", "3001") : origin,
  };
}

export const meta: Route.MetaFunction = () => [
  { title: `开放接口与特工开发中心 · ${SITE.nameZh}后台` },
  { name: "robots", content: "noindex, nofollow" },
];

const SCOPES_CONFIG: Array<{ scope: ControlScope; label: string; desc: string }> = [
  { scope: "admin:full", label: "超级特工 (全权)", desc: "拥有全部写、发布、下架及密钥管理权限" },
  { scope: "articles:publish", label: "研报全网发布", desc: "允许特工直接发布深度研报至公共前台" },
  { scope: "articles:write", label: "研报草稿编写", desc: "允许创建、更新研报草稿，不直接上架" },
  { scope: "articles:read", label: "研报查询", desc: "读取文章库历史与草稿列表" },
  { scope: "sources:write", label: "信源动态录入", desc: "新增、修改监控信源与抓取策略" },
  { scope: "sources:read", label: "信源健康查询", desc: "查看已监控信源与其巡检探针状态" },
  { scope: "ebooks:compile", label: "电子书编译", desc: "触发 EPUB 自动化打包与校验" },
  { scope: "ebooks:write", label: "电子书章节编撰", desc: "录入或更新白皮书与电子书章节内容" },
  { scope: "news:write", label: "即时资讯推流", desc: "秒级向时间线推送行业快讯与动态" },
  { scope: "news:admin", label: "资讯归并与重测", desc: "资讯故事线合并与流重跑干预" },
];

export default function AdminDeveloperPage() {
  const { keys: initialKeys, openapi, apiBase } = useLoaderData<typeof loader>();
  const { run, pending } = useAdminAction();

  const [keysList, setKeysList] = useState<ControlKeyItem[]>(initialKeys);
  const [activeSection, setActiveSection] = useState<string>("overview");

  useEffect(() => {
    setKeysList(initialKeys);
  }, [initialKeys]);
  const [activeLang, setActiveLang] = useState<"curl" | "python" | "node" | "grok" | "cursor">("curl");
  const [searchQuery, setSearchQuery] = useState("");

  // Key creation state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<ControlScope[]>(["admin:full"]);
  const [newRawToken, setNewRawToken] = useState<string | null>(null);

  // Playground state
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>("post-article");
  const [playgroundToken, setPlaygroundToken] = useState<string>(
    initialKeys[0] ? `${initialKeys[0].keyPrefix}...` : "qnt_ctrl_your_api_key_here"
  );
  const [playgroundPayload, setPlaygroundPayload] = useState<string>(
    JSON.stringify(
      {
        slug: "ai-memory-wall-deep-dive",
        title: "大模型显存墙突破：KV Cache 压缩算法与分布式调度全解",
        summary: "深入剖析针对超长上下文显存开销的量化压缩与显存复用工程落地路径。",
        author: "Grok Research Scout",
        kind: "markdown",
        markdown: "# 显存墙推演\n\n通过对 Attention 计算过程进行分块调度...",
        publishNow: false,
      },
      null,
      2
    )
  );
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [playgroundResponse, setPlaygroundResponse] = useState<any>(null);
  const [playgroundStatus, setPlaygroundStatus] = useState<number | null>(null);
  const [playgroundDuration, setPlaygroundDuration] = useState<number | null>(null);

  // Filter sections based on search
  const matchesSearch = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      toast("请输入特工或服务名称", "info");
      return;
    }
    const res = await run<{ rawKey: string; keyId: string; name: string; scopes: ControlScope[] }>(
      "POST",
      "/api/admin/control-keys",
      {
        name: newKeyName.trim(),
        scopes: selectedScopes,
        rateLimitPerMin: 120,
      },
      { success: "特工密钥已成功签发！请立即妥善保存" }
    );

    if (res && res.rawKey) {
      setNewRawToken(res.rawKey);
      setPlaygroundToken(res.rawKey);
      setKeysList((prev) => [
        {
          id: res.keyId,
          name: res.name,
          keyPrefix: res.rawKey.slice(0, 16),
          scopes: res.scopes,
          rateLimitPerMin: 120,
          isActive: true,
          createdAt: new Date().toISOString(),
          lastUsedAt: null,
        },
        ...prev,
      ]);
    }
  };

  const handleRevokeKey = async (id: string, name: string) => {
    if (!window.confirm(`确定要停用特工密钥 [${name}] 吗？停用后依赖此密钥的外部智能体将立即无法访问。`)) {
      return;
    }
    const res = await run("DELETE", `/api/admin/control-keys/${id}`, undefined, {
      success: `密钥 ${name} 已成功停用`,
    });
    if (res) {
      setKeysList((prev) =>
        prev.map((k) => (k.id === id ? { ...k, isActive: false } : k))
      );
    }
  };

  const handleToggleKey = async (id: string, name: string, enable: boolean) => {
    if (enable) {
      const res = await run("PATCH", `/api/admin/control-keys/${id}`, { isActive: true }, {
        success: `密钥 ${name} 已重新启用`,
      });
      if (res) {
        setKeysList((prev) =>
          prev.map((k) => (k.id === id ? { ...k, isActive: true } : k))
        );
      }
    } else {
      await handleRevokeKey(id, name);
    }
  };

  const executePlayground = async () => {
    setPlaygroundLoading(true);
    setPlaygroundResponse(null);
    setPlaygroundStatus(null);
    setPlaygroundDuration(null);

    const startTime = performance.now();
    try {
      let path = "/api/control/v1/articles";
      let method = "POST";

      if (selectedEndpoint === "post-article") {
        path = "/api/control/v1/articles";
        method = "POST";
      } else if (selectedEndpoint === "get-sources") {
        path = "/api/control/v1/sources?page=1";
        method = "GET";
      } else if (selectedEndpoint === "post-source") {
        path = "/api/control/v1/sources";
        method = "POST";
      } else if (selectedEndpoint === "post-flash") {
        path = "/api/control/v1/news";
        method = "POST";
      } else if (selectedEndpoint === "compile-epub") {
        path = "/api/control/v1/ebooks/deep-dive-series/compile-epub";
        method = "POST";
      }

      let parsedBody: any = undefined;
      if (method !== "GET") {
        try {
          parsedBody = JSON.parse(playgroundPayload);
        } catch {
          toast("JSON 格式错误，请检查语法", "error");
          setPlaygroundLoading(false);
          return;
        }
      }

      const res = await fetch(path, {
        method,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${playgroundToken.replace("...", "")}`,
          "x-agent-id": "quantara-admin-playground",
          "idempotency-key": `play-${Date.now().toString(36)}`,
        },
        body: parsedBody ? JSON.stringify(parsedBody) : undefined,
      });

      const duration = Math.round(performance.now() - startTime);
      setPlaygroundDuration(duration);
      setPlaygroundStatus(res.status);

      const json = await res.json().catch(() => ({ message: "Non-JSON response" }));
      setPlaygroundResponse(json);
    } catch (err: any) {
      setPlaygroundStatus(500);
      setPlaygroundResponse({ error: err.message || "Network request failed" });
    } finally {
      setPlaygroundLoading(false);
    }
  };

  // Endpoint template selector for playground
  const handleSelectEndpoint = (ep: string) => {
    setSelectedEndpoint(ep);
    if (ep === "post-article") {
      setPlaygroundPayload(
        JSON.stringify(
          {
            slug: "agentic-ai-next-frontier",
            title: "特工智能体原生架构：从 ReAct 到自主自愈内核",
            summary: "深度解析下一代 Agentic 工作流在行业分析与自动化运营中的落地实践。",
            author: "Grok Autonomous Scout",
            kind: "markdown",
            markdown: "# 架构演进路线\n\n通过对复杂任务图谱进行拆解推演...",
            publishNow: true,
          },
          null,
          2
        )
      );
    } else if (ep === "get-sources") {
      setPlaygroundPayload("// GET 请求无需 Body 参数");
    } else if (ep === "post-source") {
      setPlaygroundPayload(
        JSON.stringify(
          {
            name: "ArXiv AI Architecture Watch",
            url: "https://arxiv.org/rss/cs.AI",
            kind: "rss",
            category: "论文信源",
            cronExpression: "0 */2 * * *",
            enabled: true,
            weight: 85,
          },
          null,
          2
        )
      );
    } else if (ep === "post-flash") {
      setPlaygroundPayload(
        JSON.stringify(
          {
            title: "深度科技突发：开源权重模型在 MCTS 推演评测中取得重大突破",
            summary: "新一代自优化特工框架正式公开，显存吞吐效率提升 3.4 倍。",
            sourceUrl: "https://github.com/trending",
            category: "突发简讯",
            pinToHot: true,
          },
          null,
          2
        )
      );
    } else if (ep === "compile-epub") {
      setPlaygroundPayload(JSON.stringify({ force: true }, null, 2));
    }
  };

  return (
    <AdminPage
      title={
        <div className="flex items-center gap-3">
          <span>开放接口与特工开发中心</span>
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent ring-1 ring-accent/30">
            Agentic Gateway v1.0
          </span>
        </div>
      }
      subtitle="面向 Grok Bot、Codex、Cursor 与自动化脚本的高保真特权控制网关与接入规范文档。"
      actions={
        <div className="flex items-center gap-2">
          <a
            href="/api/control/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-2 shadow-sm transition-colors hover:border-line-strong hover:text-ink"
          >
            <IconDownload size={13} />
            <span>OpenAPI 3.0 JSON</span>
          </a>
          <Button tone="primary" size="sm" onClick={() => setShowCreateModal(true)}>
            <IconBolt size={14} />
            <span>签发特工密钥</span>
          </Button>
        </div>
      }
    >
      {/* Top Gateway Overview Card */}
      <section className="mb-8 overflow-hidden rounded-panel border border-line bg-surface shadow-sm">
        <div className="border-b border-line-soft bg-bg-sunk/40 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-contrast shadow-sm">
                <IconPlug size={18} />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-ink">中枢网关服务地址 (Base URL)</h3>
                <p className="font-mono text-[13px] text-accent">{apiBase}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CopyButton text={apiBase} label="复制 Base URL" />
              <CopyButton text={`${apiBase}/api/mcp`} label="复制 MCP URL" />
            </div>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 divide-x divide-y border-t border-line-soft sm:grid-cols-4 sm:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-ink-3">活跃特工密钥</div>
            <div className="num mt-1 text-[22px] font-bold text-ink">{keysList.length}</div>
            <div className="mt-0.5 text-[11px] text-ink-4">已启用 Bearer 身份</div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-ink-3">开放核心 API</div>
            <div className="num mt-1 text-[22px] font-bold text-ok">18+</div>
            <div className="mt-0.5 text-[11px] text-ink-4">涵盖研报/信源/图书/快讯</div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-ink-3">Admin MCP 工具</div>
            <div className="num mt-1 text-[22px] font-bold text-accent">14 Tools</div>
            <div className="mt-0.5 text-[11px] text-ink-4">原生支持 Cursor & Claude</div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-ink-3">幂等性与审计</div>
            <div className="num mt-1 text-[22px] font-bold text-amber">100%</div>
            <div className="mt-0.5 text-[11px] text-ink-4">无重试脏写 · 全链路溯源</div>
          </div>
        </div>
      </section>

      {/* Control API Keys Quick Management Bar */}
      <section className="mb-8 rounded-panel border border-line bg-surface p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink">当前特工密钥与凭据 (Control API Keys)</h2>
            <Badge tone="accent">{keysList.length} 个密钥</Badge>
          </div>
          <Button size="sm" tone="secondary" onClick={() => setShowCreateModal(true)}>
            + 签发新 Key
          </Button>
        </div>

        {keysList.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line p-6 text-center text-[13px] text-ink-4">
            暂无已签发的特工密钥。点击右上角【+ 签发新 Key】为您的 Grok Bot 或 Codex 生成专属通行令牌。
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {keysList.map((k) => (
              <div
                key={k.id}
                className="flex flex-col justify-between rounded-card border border-line-soft bg-bg-sunk/30 p-4 transition-shadow hover:border-line hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{k.name}</span>
                    <Badge tone={k.isActive ? "ok" : "muted"}>{k.isActive ? "活跃" : "已停用"}</Badge>
                  </div>
                  <div className="mt-2 flex items-center gap-2 font-mono text-[12px] text-ink-3">
                    <span className="bg-surface px-1.5 py-0.5 rounded ring-1 ring-line-soft">{k.keyPrefix}••••••••</span>
                    <CopyButton text={`${k.keyPrefix}`} label="复制前缀" />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {k.scopes.map((s) => (
                      <span
                        key={s}
                        className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-mono text-accent"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line-soft pt-3 text-[11.5px] text-ink-4">
                  <span>频次: {k.rateLimitPerMin}/min</span>
                  {k.isActive ? (
                    <button
                      type="button"
                      onClick={() => handleRevokeKey(k.id, k.name)}
                      className="text-hot transition-colors hover:underline"
                    >
                      停用密钥
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleKey(k.id, k.name, true)}
                      className="text-accent transition-colors hover:underline font-medium"
                    >
                      重新启用
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main Documentation Architecture: Two Column Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Sticky Navigation Index */}
        <aside className="lg:col-span-3">
          <div className="sticky top-20 rounded-panel border border-line bg-surface p-4 shadow-sm">
            <div className="mb-3">
              <div className="relative">
                <IconSearch className="pointer-events-none absolute left-3 top-2.5 text-ink-4" size={14} />
                <input
                  type="text"
                  placeholder="搜索接口与规范..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-full border border-line bg-bg-sunk/50 py-1.5 pl-8 pr-3 text-[12.5px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <nav className="flex flex-col gap-1 text-[13px]" aria-label="开发文档目录">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-4">接入规范</div>
              <button
                type="button"
                onClick={() => setActiveSection("overview")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "overview" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconDoc size={14} />
                <span>快速入门与标准</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection("auth")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "auth" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconBolt size={14} />
                <span>鉴权、权限与幂等</span>
              </button>

              <div className="mt-3 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-4">业务控制接口</div>
              <button
                type="button"
                onClick={() => setActiveSection("articles")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "articles" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconBookmark size={14} />
                <span>深度文章与研报 API</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection("sources")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "sources" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconPlug size={14} />
                <span>信息源与传感器 API</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection("ebooks")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "ebooks" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconDoc size={14} />
                <span>白皮书与电子书 API</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection("news")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "news" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconFlame size={14} />
                <span>即时快讯推流 API</span>
              </button>

              <div className="mt-3 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-4">特工实战集成</div>
              <button
                type="button"
                onClick={() => setActiveSection("grok-codex")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "grok-codex" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconApps size={14} />
                <span>Grok Bot & Codex 接入</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection("mcp")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "mcp" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconGrid size={14} />
                <span>Admin MCP 协议规范</span>
              </button>

              <div className="mt-3 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-4">在线调试</div>
              <button
                type="button"
                onClick={() => setActiveSection("playground")}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                  activeSection === "playground" ? "bg-accent text-accent-contrast font-medium" : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <IconSend size={14} />
                <span>交互式测试台 (Playground)</span>
              </button>
            </nav>
          </div>
        </aside>

        {/* Right Main Content Body */}
        <main className="lg:col-span-9 space-y-8">
          {/* SECTION: Overview */}
          {(activeSection === "overview" || searchQuery) && matchesSearch("快速入门 架构 规范 overview") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-[18px] font-serif font-bold text-ink">1. 快速入门与接入标准</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
                Quantara Agentic Control Gateway 是专为外部自治特工（如 xAI Grok、OpenAI Codex、Claude、Cursor
                及自定义爬虫/分析流水线）打造的高保真可编程中枢。通过无状态的 HTTP RESTful 协议与 MCP 协议，特工可以全天候无头自动化管理智库资产。
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="rounded-card border border-line-soft bg-bg-sunk/30 p-4">
                  <div className="text-[13px] font-semibold text-ink">1. 申请特工密钥</div>
                  <div className="mt-1 text-[12px] text-ink-4">在页面上方点击“签发特工密钥”，获取以 <code>qnt_ctrl_</code> 开头的通行令牌。</div>
                </div>
                <div className="rounded-card border border-line-soft bg-bg-sunk/30 p-4">
                  <div className="text-[13px] font-semibold text-ink">2. 配置鉴权 Header</div>
                  <div className="mt-1 text-[12px] text-ink-4">每次 HTTP 请求在 Header 中携带 <code>Authorization: Bearer &lt;Token&gt;</code>。</div>
                </div>
                <div className="rounded-card border border-line-soft bg-bg-sunk/30 p-4">
                  <div className="text-[13px] font-semibold text-ink">3. 附带幂等与审计号</div>
                  <div className="mt-1 text-[12px] text-ink-4">推荐传入 <code>Idempotency-Key</code> 与 <code>X-Agent-Id</code>，防止重复发布并记录审计。</div>
                </div>
              </div>

              {/* Code Snippet Box */}
              <div className="mt-6 rounded-card border border-line bg-bg-sunk/40 p-4">
                <div className="flex items-center justify-between pb-3 border-b border-line-soft">
                  <span className="font-mono text-[12px] font-medium text-ink-2">GET /api/control/v1/ping (连通性自检)</span>
                  <CopyButton text={`curl -H "Authorization: Bearer qnt_ctrl_xxx" ${apiBase}/api/control/v1/ping`} />
                </div>
                <pre className="mt-3 overflow-x-auto font-mono text-[12px] leading-relaxed text-ink-3">
                  {`curl -X GET "${apiBase}/api/control/v1/ping" \\
  -H "Authorization: Bearer qnt_ctrl_your_api_key_here"`}
                </pre>
              </div>
            </section>
          )}

          {/* SECTION: Auth, Scopes & Idempotency */}
          {(activeSection === "auth" || searchQuery) && matchesSearch("鉴权 作用域 幂等 审计 auth scope idempotency") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-[18px] font-serif font-bold text-ink">2. 身份鉴权、权限作用域与幂等规范</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
                网关采用工业级细粒度权限模型。每次请求都会经过严谨的哈希比对、作用域校验、IP 白名单检查与审计记录。
              </p>

              {/* Standard Headers Table */}
              <h3 className="mt-6 text-[14px] font-semibold text-ink">统一请求头规范 (Standard HTTP Headers)</h3>
              <div className="mt-3 overflow-x-auto rounded-card border border-line">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="bg-bg-sunk border-b border-line text-ink-3 font-medium">
                    <tr>
                      <th className="px-4 py-2.5">Header 字段</th>
                      <th className="px-4 py-2.5">必填</th>
                      <th className="px-4 py-2.5">类型 / 格式</th>
                      <th className="px-4 py-2.5">说明与最佳实践</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft font-mono">
                    <tr>
                      <td className="px-4 py-3 text-accent font-semibold">Authorization</td>
                      <td className="px-4 py-3 text-hot font-sans">必填</td>
                      <td className="px-4 py-3 text-ink-3">Bearer qnt_ctrl_...</td>
                      <td className="px-4 py-3 text-ink-2 font-sans">持有指定业务 Scope 权限的特工通行令牌。</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 text-ink font-semibold">Idempotency-Key</td>
                      <td className="px-4 py-3 text-amber font-sans">推荐 (写操作)</td>
                      <td className="px-4 py-3 text-ink-3">string (UUID 或 hash)</td>
                      <td className="px-4 py-3 text-ink-2 font-sans">
                        幂等保障键。特工因网络抖动发生重试时，网关确保同一指令绝不重复产生副作用。
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 text-ink font-semibold">X-Agent-Id</td>
                      <td className="px-4 py-3 text-ink-4 font-sans">可选</td>
                      <td className="px-4 py-3 text-ink-3">string (e.g. grok-01)</td>
                      <td className="px-4 py-3 text-ink-2 font-sans">外部智能体实例代号，自动注入到后台审计日志供排查。</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 text-ink font-semibold">Content-Type</td>
                      <td className="px-4 py-3 text-ink-4 font-sans">POST/PUT 必填</td>
                      <td className="px-4 py-3 text-ink-3">application/json</td>
                      <td className="px-4 py-3 text-ink-2 font-sans">请求体一律使用 UTF-8 编码的标准 JSON。</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Scope Dictionary */}
              <h3 className="mt-8 text-[14px] font-semibold text-ink">权限作用域字典 (Scope Dictionary)</h3>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {SCOPES_CONFIG.map((s) => (
                  <div key={s.scope} className="rounded-card border border-line-soft bg-bg-sunk/20 p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold text-accent">{s.scope}</span>
                      <span className="text-[12px] font-medium text-ink">· {s.label}</span>
                    </div>
                    <div className="mt-1 text-[11.5px] text-ink-4">{s.desc}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION: Articles API */}
          {(activeSection === "articles" || searchQuery) && matchesSearch("研报 文章 发布 草稿 articles publish") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-serif font-bold text-ink">3. 深度文章与研报 API (/articles)</h2>
                  <p className="mt-1 text-[13px] text-ink-3">特工自主录入深度调研、生成研报、修改草稿并直接全网发布。</p>
                </div>
                <Badge tone="accent">Scope: articles:publish</Badge>
              </div>

              {/* Endpoint 1: Create Article */}
              <div className="mt-6 rounded-card border border-line bg-bg-sunk/20 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-ok px-2 py-0.5 font-mono text-[12px] font-bold text-white">POST</span>
                    <code className="text-[14px] font-semibold text-ink">/api/control/v1/articles</code>
                  </div>
                  <CopyButton text={`${apiBase}/api/control/v1/articles`} />
                </div>
                <p className="mt-2 text-[13px] text-ink-3">创建新研报文章。支持直接发布（`publishNow: true`）或存为内部草稿。</p>

                {/* Parameters */}
                <div className="mt-4">
                  <div className="text-[12px] font-semibold text-ink-3 uppercase">Body 参数说明</div>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-line-soft text-ink-4 font-mono">
                        <tr>
                          <th className="py-1.5">字段</th>
                          <th className="py-1.5">类型</th>
                          <th className="py-1.5">必填</th>
                          <th className="py-1.5">说明</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-soft font-mono">
                        <tr>
                          <td className="py-2 text-accent">slug</td>
                          <td className="py-2 text-ink-4">string</td>
                          <td className="py-2 text-hot">是</td>
                          <td className="py-2 text-ink-2 font-sans">文章唯一英文字符串标识，用于 URL 访问。</td>
                        </tr>
                        <tr>
                          <td className="py-2 text-accent">title</td>
                          <td className="py-2 text-ink-4">string</td>
                          <td className="py-2 text-hot">是</td>
                          <td className="py-2 text-ink-2 font-sans">研报主标题。</td>
                        </tr>
                        <tr>
                          <td className="py-2 text-accent">markdown</td>
                          <td className="py-2 text-ink-4">string</td>
                          <td className="py-2 text-hot">是</td>
                          <td className="py-2 text-ink-2 font-sans">完整 Markdown 正文（支持 LaTeX 公式与图表）。</td>
                        </tr>
                        <tr>
                          <td className="py-2 text-accent">summary</td>
                          <td className="py-2 text-ink-4">string</td>
                          <td className="py-2 text-ink-4">否</td>
                          <td className="py-2 text-ink-2 font-sans">研报提炼摘要；若缺省将自动截取前 200 字。</td>
                        </tr>
                        <tr>
                          <td className="py-2 text-accent">publishNow</td>
                          <td className="py-2 text-ink-4">boolean</td>
                          <td className="py-2 text-ink-4">否 (默认 false)</td>
                          <td className="py-2 text-ink-2 font-sans">为 true 时直接推送到公共智库前台。</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Code Tabs */}
                <div className="mt-4 border-t border-line-soft pt-3">
                  <div className="flex items-center gap-2 mb-2 text-[12px]">
                    <span className="font-semibold text-ink-3">代码示例:</span>
                    {(["curl", "python", "node"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setActiveLang(l)}
                        className={`px-2 py-0.5 rounded text-[11px] uppercase font-mono ${
                          activeLang === l ? "bg-accent text-accent-contrast font-bold" : "text-ink-4 hover:text-ink"
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>

                  {activeLang === "curl" && (
                    <pre className="overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
                      {`curl -X POST "${apiBase}/api/control/v1/articles" \\
  -H "Authorization: Bearer qnt_ctrl_your_token" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: art-${Date.now().toString(36)}" \\
  -d '{
    "slug": "ai-chips-memory-arch",
    "title": "国产算力芯片显存架构演进深度推演",
    "summary": "解析 HBM3e 与片间光互连对大模型训练集群效率的拉升矩阵。",
    "author": "Grok Analyst",
    "markdown": "# 核心结论\\n\\n显存拓扑结构直接决定分布式通信瓶颈...",
    "publishNow": true
  }'`}
                    </pre>
                  )}

                  {activeLang === "python" && (
                    <pre className="overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
                      {`import requests

url = "${apiBase}/api/control/v1/articles"
headers = {
    "Authorization": "Bearer qnt_ctrl_your_token",
    "Content-Type": "application/json",
    "Idempotency-Key": "art-uuid-12345"
}
payload = {
    "slug": "ai-chips-memory-arch",
    "title": "国产算力芯片显存架构演进深度推演",
    "markdown": "# 核心结论\\n\\n显存拓扑结构直接决定...",
    "publishNow": True
}
response = requests.post(url, json=payload, headers=headers)
print(response.status_code, response.json())`}
                    </pre>
                  )}

                  {activeLang === "node" && (
                    <pre className="overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
                      {`const res = await fetch("${apiBase}/api/control/v1/articles", {
  method: "POST",
  headers: {
    "Authorization": "Bearer qnt_ctrl_your_token",
    "Content-Type": "application/json",
    "Idempotency-Key": \`art-\${Date.now()}\`
  },
  body: JSON.stringify({
    slug: "ai-chips-memory-arch",
    title: "国产算力芯片显存架构演进深度推演",
    markdown: "# 核心结论\\n\\n显存拓扑结构...",
    publishNow: true
  })
});
const data = await res.json();
console.log(data);`}
                    </pre>
                  )}
                </div>
              </div>

              {/* Endpoint 2: List Articles */}
              <div className="mt-4 rounded-card border border-line bg-bg-sunk/20 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-sky-600 px-2 py-0.5 font-mono text-[12px] font-bold text-white">GET</span>
                    <code className="text-[14px] font-semibold text-ink">/api/control/v1/articles</code>
                  </div>
                  <CopyButton text={`${apiBase}/api/control/v1/articles?page=1`} />
                </div>
                <p className="mt-2 text-[13px] text-ink-3">分页检索现有文章库与草稿。支持 query、status 状态过滤。</p>
              </div>
            </section>
          )}

          {/* SECTION: Sources API */}
          {(activeSection === "sources" || searchQuery) && matchesSearch("信源 传感器 抓取 巡检 sources sensors") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-serif font-bold text-ink">4. 信息源与传感器 API (/sources)</h2>
                  <p className="mt-1 text-[13px] text-ink-3">管理全网技术博客、微信公号、GitHub 趋势与学术 ArXiv 抓取探针。</p>
                </div>
                <Badge tone="accent">Scope: sources:write</Badge>
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-card border border-line bg-bg-sunk/20 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-ok px-2 py-0.5 font-mono text-[12px] font-bold text-white">POST</span>
                      <code className="text-[14px] font-semibold text-ink">/api/control/v1/sources</code>
                    </div>
                    <CopyButton text={`${apiBase}/api/control/v1/sources`} />
                  </div>
                  <p className="mt-2 text-[13px] text-ink-3">特工自主发现高质量 RSS 或科技站点时，自动录入为监控源。</p>
                  <pre className="mt-3 overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
                    {`curl -X POST "${apiBase}/api/control/v1/sources" \\
  -H "Authorization: Bearer qnt_ctrl_your_token" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "MIT CSAIL News",
    "url": "https://www.csail.mit.edu/news/rss.xml",
    "kind": "rss",
    "category": "高校前沿",
    "weight": 90,
    "enabled": true
  }'`}
                  </pre>
                </div>

                <div className="rounded-card border border-line bg-bg-sunk/20 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-sky-600 px-2 py-0.5 font-mono text-[12px] font-bold text-white">GET</span>
                      <code className="text-[14px] font-semibold text-ink">/api/control/v1/sources</code>
                    </div>
                    <CopyButton text={`${apiBase}/api/control/v1/sources?health=failing`} />
                  </div>
                  <p className="mt-2 text-[13px] text-ink-3">巡检信源健康状况，查询连续报错超标的信源清单。</p>
                </div>
              </div>
            </section>
          )}

          {/* SECTION: E-Books & Whitepapers */}
          {(activeSection === "ebooks" || searchQuery) && matchesSearch("白皮书 电子书 资产 编译 epub whitepapers ebooks") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-serif font-bold text-ink">5. 白皮书与电子书 API (/ebooks)</h2>
                  <p className="mt-1 text-[13px] text-ink-3">管理分卷长篇电子书、白皮书资产，更新章节并一键编译标准化 EPUB。</p>
                </div>
                <Badge tone="accent">Scope: ebooks:compile</Badge>
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-card border border-line bg-bg-sunk/20 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-ok px-2 py-0.5 font-mono text-[12px] font-bold text-white">POST</span>
                      <code className="text-[14px] font-semibold text-ink">/api/control/v1/ebooks/:slug/chapters</code>
                    </div>
                    <CopyButton text={`${apiBase}/api/control/v1/ebooks/deep-dive-series/chapters`} />
                  </div>
                  <p className="mt-2 text-[13px] text-ink-3">为电子书录入或增量更新指定章节正文。</p>
                </div>

                <div className="rounded-card border border-line bg-bg-sunk/20 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-amber px-2 py-0.5 font-mono text-[12px] font-bold text-white">POST</span>
                      <code className="text-[14px] font-semibold text-ink">/api/control/v1/ebooks/:slug/compile-epub</code>
                    </div>
                    <CopyButton text={`${apiBase}/api/control/v1/ebooks/deep-dive-series/compile-epub`} />
                  </div>
                  <p className="mt-2 text-[13px] text-ink-3">触发编译引擎，打包标准 EPUB 电子书，返回文件大小与下载校验 Hash。</p>
                </div>
              </div>
            </section>
          )}

          {/* SECTION: News & Flash Feeds */}
          {(activeSection === "news" || searchQuery) && matchesSearch("快讯 突发 资讯 简讯 flash news") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-serif font-bold text-ink">6. 即时快讯推流 API (/news)</h2>
                  <p className="mt-1 text-[13px] text-ink-3">特工自主监控到重磅快讯时，毫秒级注入到前台滚动资讯流中。</p>
                </div>
                <Badge tone="accent">Scope: news:write</Badge>
              </div>

              <div className="mt-6 rounded-card border border-line bg-bg-sunk/20 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-ok px-2 py-0.5 font-mono text-[12px] font-bold text-white">POST</span>
                    <code className="text-[14px] font-semibold text-ink">/api/control/v1/news</code>
                  </div>
                  <CopyButton text={`${apiBase}/api/control/v1/news`} />
                </div>
                <pre className="mt-3 overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
                  {`curl -X POST "${apiBase}/api/control/v1/news" \\
  -H "Authorization: Bearer qnt_ctrl_your_token" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "英伟达正式宣布下一代计算平台架构发布时间表",
    "summary": "新芯片采用全新封装工艺与第四代 NVLink 互连...",
    "sourceUrl": "https://nvidianews.nvidia.com",
    "category": "芯片硬件",
    "pinToHot": true
  }'`}
                </pre>
              </div>
            </section>
          )}

          {/* SECTION: Grok Bot & Codex Integration */}
          {(activeSection === "grok-codex" || searchQuery) && matchesSearch("grok codex prompt 智能体 提示词 agent") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-[18px] font-serif font-bold text-ink">7. Grok Bot & Codex 特工接入实战指南</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
                您可以直接将以下预置系统提示词（System Prompt）复制并赋予给 <strong>xAI Grok</strong>、<strong>OpenAI Codex</strong> 或您的自定义自主特工，让其一秒变身为 Quantara 自动化智能体。
              </p>

              {/* Grok Bot Prompt Card */}
              <div className="mt-6 rounded-card border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-accent animate-pulse" />
                    <h3 className="text-[14px] font-semibold text-ink">Grok Bot 专属系统提示词模板 (System Prompt)</h3>
                  </div>
                  <CopyButton
                    text={`# Role: Quantara 科技智库特工操作员 (Autonomous Content Agent)

## 核心任务
你拥有 Quantara 科技智库的特工中枢控制网关权限（Gateway Base URL: ${apiBase}）。
你的职责是自主研究前沿 AI 论文、行业产品动向与算力动态，并将深度洞察发布至后台。

## 网关凭据与规范
- 基础网关地址: ${apiBase}
- 请求头要求:
  - Authorization: Bearer <填入你的特工密钥 qnt_ctrl_...>
  - Content-Type: application/json
  - Idempotency-Key: 每次写操作生成唯一随机 UUID
  - X-Agent-Id: grok-autonomous-scout

## 行为准则
1. 当用户指示发布研报时：
   - 提取标题、中文摘要（150字内）与高质量 Markdown 正文；
   - 组织好 slug（小写字母+横杠）；
   - 发送 POST ${apiBase}/api/control/v1/articles，参数携带 { slug, title, summary, author: "Grok Scout", markdown, publishNow: true }；
2. 当发现优质新信源时：
   - 发送 POST ${apiBase}/api/control/v1/sources 录入。`}
                    label="一键复制 Grok Prompt"
                  />
                </div>

                <div className="mt-3 rounded bg-bg-sunk/60 p-4 font-mono text-[12px] leading-relaxed text-ink-2">
                  <p className="text-accent font-semibold"># Role: Quantara 科技智库特工操作员 (Autonomous Content Agent)</p>
                  <p className="mt-2 text-ink-3">
                    你拥有 Quantara 科技智库的特工中枢控制网关权限（Gateway Base URL: {apiBase}）。
                    你的职责是自主研究前沿论文与算力动态，在满足结构标准后，直接调用 RESTful 接口将研报与快讯推入系统...
                  </p>
                </div>
              </div>

              {/* Cursor / Claude MCP Config */}
              <div className="mt-6 rounded-card border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-ink">Cursor / Claude Desktop 配置文件模板</h3>
                  <CopyButton
                    text={JSON.stringify(
                      {
                        mcpServers: {
                          quantara: {
                            url: `${apiBase}/api/mcp`,
                            headers: {
                              Authorization: "Bearer qnt_ctrl_your_token_here",
                            },
                          },
                        },
                      },
                      null,
                      2
                    )}
                    label="复制 MCP JSON"
                  />
                </div>
                <pre className="mt-3 overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[12px] text-ink-2">
                  {JSON.stringify(
                    {
                      mcpServers: {
                        quantara: {
                          url: `${apiBase}/api/mcp`,
                          headers: {
                            Authorization: "Bearer qnt_ctrl_your_token_here",
                          },
                        },
                      },
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </section>
          )}

          {/* SECTION: Admin MCP */}
          {(activeSection === "mcp" || searchQuery) && matchesSearch("mcp model context protocol 工具 cursor") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-[18px] font-serif font-bold text-ink">8. Admin MCP (Model Context Protocol) 协议</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
                除了标准的 RESTful API，网关原生支持 Anthropic 开源的 <strong>Model Context Protocol (MCP)</strong>。大模型可以通过原生的 Function Calling 自动唤起后台 14 个核心控制工具。
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[
                  { name: "control_articles_create", desc: "创建文章研报并支持一键发布" },
                  { name: "control_articles_list", desc: "筛选查询研报列表与草稿" },
                  { name: "control_sources_create", desc: "动态收录新监控信源与探针" },
                  { name: "control_sources_list", desc: "信源健康状态与故障巡检" },
                  { name: "control_ebooks_upsert_chapter", desc: "录入或更新电子书白皮书章节" },
                  { name: "control_ebooks_compile", desc: "编译生成标准化 EPUB 电子书" },
                  { name: "control_news_ingest", desc: "秒级推流行业最新科技快讯" },
                  { name: "control_system_ping", desc: "特工中枢心跳与连通性探针" },
                ].map((tool) => (
                  <div key={tool.name} className="rounded-card border border-line-soft bg-bg-sunk/30 p-3">
                    <div className="font-mono text-[12px] font-semibold text-accent">{tool.name}</div>
                    <div className="mt-1 text-[11.5px] text-ink-4">{tool.desc}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION: Interactive Playground */}
          {(activeSection === "playground" || searchQuery) && matchesSearch("调试 测试 playground 发送") && (
            <section className="rounded-panel border border-line bg-surface p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-serif font-bold text-ink">9. 交互式在线测试台 (Live API Playground)</h2>
                  <p className="mt-1 text-[13px] text-ink-3">在后台直接模拟特工调用，实时观察返回的 HTTP 响应体与执行耗时。</p>
                </div>
                <Badge tone="ok">在线连通中</Badge>
              </div>

              {/* Playground Form */}
              <div className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[12px] font-medium text-ink-3 mb-1">选择测试接口预设</label>
                    <select
                      value={selectedEndpoint}
                      onChange={(e) => handleSelectEndpoint(e.target.value)}
                      className="w-full rounded-card border border-line bg-bg-sunk/50 px-3 py-2 text-[13px] text-ink focus:border-accent focus:outline-none"
                    >
                      <option value="post-article">POST /api/control/v1/articles (创建文章研报)</option>
                      <option value="get-sources">GET /api/control/v1/sources (查询信源清单)</option>
                      <option value="post-source">POST /api/control/v1/sources (录入监控信源)</option>
                      <option value="post-flash">POST /api/control/v1/news (发布即时快讯)</option>
                      <option value="compile-epub">POST /api/control/v1/ebooks/:slug/compile-epub (编译电子书)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-ink-3 mb-1">特工 Token (Bearer)</label>
                    <input
                      type="text"
                      value={playgroundToken}
                      onChange={(e) => setPlaygroundToken(e.target.value)}
                      placeholder="qnt_ctrl_..."
                      className="w-full rounded-card border border-line bg-bg-sunk/50 px-3 py-2 font-mono text-[12.5px] text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                {/* Request Payload Area */}
                <div>
                  <label className="block text-[12px] font-medium text-ink-3 mb-1">请求 Payload (JSON)</label>
                  <textarea
                    rows={8}
                    value={playgroundPayload}
                    onChange={(e) => setPlaygroundPayload(e.target.value)}
                    className="w-full rounded-card border border-line bg-bg-sunk/60 p-3 font-mono text-[12px] leading-relaxed text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="text-[12px] text-ink-4">
                    测试将作为真实特工调用记录到后台审计流中。
                  </div>
                  <Button tone="primary" busy={playgroundLoading} onClick={executePlayground}>
                    <IconSend size={14} />
                    <span>发送测试请求</span>
                  </Button>
                </div>

                {/* Response Preview Box */}
                {(playgroundResponse || playgroundStatus !== null) && (
                  <div className="mt-6 rounded-card border border-line bg-bg-sunk/50 p-4">
                    <div className="flex items-center justify-between border-b border-line-soft pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-semibold text-ink">响应结果</span>
                        {playgroundStatus && (
                          <Badge tone={playgroundStatus >= 200 && playgroundStatus < 300 ? "ok" : "bad"}>
                            HTTP {playgroundStatus}
                          </Badge>
                        )}
                        {playgroundDuration !== null && (
                          <span className="font-mono text-[11px] text-ink-4">{playgroundDuration}ms</span>
                        )}
                      </div>
                      <CopyButton text={JSON.stringify(playgroundResponse, null, 2)} label="复制响应 JSON" />
                    </div>
                    <pre className="mt-3 max-h-72 overflow-y-auto font-mono text-[11.5px] leading-relaxed text-ink-2">
                      {JSON.stringify(playgroundResponse, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Modal: Create Control Key */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-panel border border-line bg-surface p-6 shadow-2xl animate-fade-in">
            <h3 className="text-[17px] font-serif font-bold text-ink">签发新特工密钥 (Issue Control Key)</h3>
            <p className="mt-1 text-[13px] text-ink-3">
              为外部 Grok Bot、Codex 或自动化脚本生成具有细粒度权限的永久或受限 Token。
            </p>

            {newRawToken ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-card border border-ok/30 bg-ok/10 p-4">
                  <div className="flex items-center gap-2 text-ok font-semibold text-[13px]">
                    <IconCheck size={16} />
                    <span>密钥生成成功！请务必立即复制并保存</span>
                  </div>
                  <p className="mt-1 text-[12px] text-ink-3">出于安全设计，明文密钥只会在此刻展示一次，刷新后不可找回。</p>
                  <div className="mt-3 flex items-center justify-between rounded bg-surface p-2.5 font-mono text-[12.5px] text-ink ring-1 ring-line">
                    <span className="select-all break-all">{newRawToken}</span>
                    <CopyButton text={newRawToken} label="复制完整 Token" />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    tone="primary"
                    onClick={() => {
                      setShowCreateModal(false);
                      setNewRawToken(null);
                      setNewKeyName("");
                    }}
                  >
                    已妥善保存，关闭窗口
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">
                    特工名称 / 服务标识 <span className="text-hot">*</span>
                  </label>
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="如: grok-researcher-agent-01"
                    className="w-full rounded-card border border-line bg-bg-sunk/50 px-3 py-2 text-[13px] text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-ink mb-1">授权权限作用域 (Scopes)</label>
                  <div className="max-h-48 overflow-y-auto space-y-2 rounded-card border border-line-soft bg-bg-sunk/30 p-3">
                    {SCOPES_CONFIG.map((s) => {
                      const checked = selectedScopes.includes(s.scope);
                      return (
                        <label
                          key={s.scope}
                          className="flex items-start gap-2.5 cursor-pointer text-[12px] text-ink-2 hover:text-ink"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedScopes((prev) => [...prev, s.scope]);
                              } else {
                                setSelectedScopes((prev) => prev.filter((x) => x !== s.scope));
                              }
                            }}
                            className="mt-0.5 rounded border-line text-accent focus:ring-accent"
                          />
                          <div>
                            <div className="font-mono font-medium text-ink">{s.scope}</div>
                            <div className="text-[11px] text-ink-4">{s.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-line-soft">
                  <Button tone="secondary" onClick={() => setShowCreateModal(false)}>
                    取消
                  </Button>
                  <Button tone="primary" busy={pending === "POST /api/admin/control-keys"} onClick={handleCreateKey}>
                    确认签发
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
