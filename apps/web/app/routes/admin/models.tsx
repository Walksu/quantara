import { SITE } from "@aihot/industry/site";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/models";
import { adminGet } from "../../lib/admin.server";
import { useAdminAction } from "../../features/admin/action";
import { bj, money, num } from "../../features/admin/format";
import { AdminPage, Badge, Button, Card, DataTable, Empty, Field, FilterChips, ReasonDialog, Select } from "../../features/admin/ui";

interface Usage {
  purpose: string;
  model: string | null;
  promptVersion: string | null;
  calls: number;
  ok: number;
  failed: number;
  unknown: number;
  p50: number | null;
  p95: number | null;
  tokensIn: number;
  tokensOut: number;
  actualCost: number | null;
  currency: string | null;
  estimate: { amount: number; currency: string } | null;
}

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  recommendedModels: string[];
  extraJson: string | null;
  docUrl: string;
}

export interface DynamicModelConfigView {
  provider: string;
  baseUrl: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  model: string;
  jsonMode: boolean;
  extraJson: string | null;
  source: "admin" | "env";
  updatedAt: string | null;
  updatedBy: string | null;
  presets: ProviderPreset[];
}

interface Models {
  days: number;
  capabilities: Array<{
    key: string;
    label: string;
    env: string;
    defaultModel: string;
    vision: boolean;
    current: { model: string; source: "admin" | "env" | "default"; resolvedModel?: string };
    usage: Usage[];
  }>;
  choices: Array<{ key: string; service: string; vision: boolean }>;
  history: Array<{ at: string; actor: string; subject: string; reason: string | null; before: { model: string; source: string } | null; after: { model: string; source: string } | null }>;
  benches: Array<{ id: string; label: string; sample_size: number; prompt_version: string | null; models: string[]; created_at: string }>;
  mainConfig?: DynamicModelConfigView;
}

export async function loader({ request }: Route.LoaderArgs) {
  const days = new URL(request.url).searchParams.get("days") ?? "7";
  return adminGet<Models>(request, `/api/admin/models?days=${encodeURIComponent(days)}`);
}

export const meta: Route.MetaFunction = () => [{ title: `模型与评测 · ${SITE.nameZh}后台` }];

const SOURCE_LABEL = { admin: "后台切换", env: "环境变量", default: "代码默认" } as const;
const secs = (ms: number | null) => (ms == null ? "—" : ms >= 10_000 ? `${Math.round(ms / 1000)} s` : `${(ms / 1000).toFixed(1)} s`);

interface TestResult {
  ok: boolean;
  latencyMs: number;
  reply?: string;
  error?: string;
}

function MainModelConfigCard({ config, run, isBusy }: { config?: DynamicModelConfigView; run: ReturnType<typeof useAdminAction>["run"]; isBusy: boolean }) {
  const presets = config?.presets ?? [];
  const [provider, setProvider] = useState<string>(config?.provider ?? "commandcode");
  const [baseUrl, setBaseUrl] = useState<string>(config?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState<string>("");
  const [model, setModel] = useState<string>(config?.model ?? "");
  const [jsonMode, setJsonMode] = useState<boolean>(config?.jsonMode ?? true);
  const [extraJson, setExtraJson] = useState<string>(config?.extraJson ?? "");
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  useEffect(() => {
    if (config) {
      setProvider(config.provider || "commandcode");
      setBaseUrl(config.baseUrl || "");
      setModel(config.model || "");
      setJsonMode(config.jsonMode !== false);
      setExtraJson(config.extraJson || "");
    }
  }, [config?.updatedAt, config?.provider, config?.model, config?.baseUrl]);

  const [testState, setTestState] = useState<{
    status: "idle" | "testing" | "success" | "error";
    message?: string;
    latencyMs?: number;
    reply?: string;
  }>({ status: "idle" });

  const activePreset = presets.find((p) => p.id === provider);
  const currentSavedPreset = presets.find((p) => p.id === config?.provider);
  const isChangedProvider = Boolean(config?.provider && provider !== config.provider);

  const handleSelectPreset = (presetId: string) => {
    setProvider(presetId);
    const preset = presets.find((p) => p.id === presetId);
    if (preset) {
      if (preset.baseUrl) setBaseUrl(preset.baseUrl);
      if (preset.defaultModel) setModel(preset.defaultModel);
      setExtraJson(preset.extraJson ?? "");
    }
  };

  const handleTestConnection = async () => {
    setTestState({ status: "testing", message: "正在向模型服务商发送连通性检测请求 (ping)..." });
    const res = await run<TestResult>(
      "POST",
      "/api/admin/models/test-connection",
      {
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() ? apiKey.trim() : undefined,
        model: model.trim(),
        extraJson: extraJson.trim() ? extraJson.trim() : null,
      },
      { label: "test-model-conn", revalidate: false }
    );

    if (res && res.ok) {
      setTestState({
        status: "success",
        message: "连通性测试通过！接口与 API Key 验证正常。",
        latencyMs: res.latencyMs,
        reply: res.reply,
      });
    } else {
      setTestState({
        status: "error",
        message: res?.error || "连接测试失败，请检查 Base URL、API Key 与模型名称。",
        latencyMs: res?.latencyMs,
      });
    }
  };

  const handleSave = async () => {
    const res = await run(
      "PUT",
      "/api/admin/models/main-config",
      {
        provider,
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() ? apiKey.trim() : undefined,
        model: model.trim(),
        jsonMode,
        extraJson: extraJson.trim() ? extraJson.trim() : null,
      },
      {
        label: "save-main-config",
        success: "全局大模型与 API Key 已保存并即时生效！无需重启服务。",
      }
    );
    if (res) {
      setApiKey(""); // 清空明文临时输入
    }
  };

  return (
    <Card
      title={
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[15px] font-semibold text-ink">🤖 全局核心大模型与 API Key 配置</span>
          <Badge tone={config?.source === "admin" ? "accent" : "muted"}>
            {config?.source === "admin" ? "数据库持久化 (热重载生效中)" : "环境变量 (.env 兜底)"}
          </Badge>
          {config?.hasApiKey ? (
            <Badge tone="ok">API Key 已配置 ({config.apiKeyMasked})</Badge>
          ) : (
            <Badge tone="bad">未配置 API Key</Badge>
          )}
        </div>
      }
      right={
        config?.updatedAt ? (
          <span className="text-[12px] text-ink-3">
            上次保存: <span className="font-mono text-ink-2">{bj(config.updatedAt)}</span>
            {config.updatedBy ? ` · ${config.updatedBy}` : ""}
          </span>
        ) : null
      }
    >
      <div className="space-y-4">
        {/* 当前全站实际生效运行模型高亮横幅 */}
        <div className="rounded-xl border border-ok/30 bg-ok-soft/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-ok" />
              </span>
              <span className="text-[13px] font-semibold text-ink">当前全站实际运行模型：</span>
              <span className="font-mono text-[14px] font-bold text-accent">{config?.model || "未配置"}</span>
              <span className="text-[12px] text-ink-3 font-medium">({currentSavedPreset?.name || config?.provider})</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-3 font-mono">
              <span>接口端点: <span className="text-ink-2">{config?.baseUrl || "未配置"}</span></span>
              <span>·</span>
              <span>密钥凭证: <span className="text-ok font-semibold">{config?.hasApiKey ? `已生效 (${config.apiKeyMasked})` : "未配置"}</span></span>
              <span>·</span>
              <span>生效存储源: <span className="text-ink-2">{config?.source === "admin" ? "数据库持久化 (热重载生效中)" : "环境变量 (.env 兜底)"}</span></span>
            </div>
          </div>
          {config?.updatedAt && (
            <span className="text-[11.5px] text-ink-4">
              最近保存生效: <span className="font-mono text-ink-2">{bj(config.updatedAt)}</span>
              {config.updatedBy ? ` · ${config.updatedBy}` : ""}
            </span>
          )}
        </div>

        {/* 顶部提示横幅 */}
        <div className="flex items-start gap-2.5 rounded-lg border border-accent/20 bg-accent-soft/30 p-3 text-[12.5px] leading-relaxed text-ink-2">
          <span className="text-[15px]">💡</span>
          <div>
            在这里可以随时在线切换 AI 模型服务商、修改 API 密钥及接口地址。
            <strong className="text-ink">保存后系统内存立即热重载</strong>，全站文章打分、智能摘要、观点提取等业务流程将
            <strong className="text-accent">零延迟、无需重启服务</strong>即可直接调用新模型。
          </div>
        </div>

        {isChangedProvider && (
          <div className="flex items-start gap-2.5 rounded-lg border border-accent/30 bg-accent-soft/30 p-3 text-[12px] text-ink-2">
            <span className="text-[14px]">ℹ️</span>
            <div>
              您当前选择了新的预设服务商【<strong className="text-ink">{activePreset?.name}</strong>】（当前已保存运行的是【<span className="text-ink-3">{currentSavedPreset?.name || config?.provider}</span>】）。
              <br />
              若该服务商使用不同于现有系统的 Key，请在下方<strong>「API 密钥」</strong>输入框填入该服务商的 API Key 后再保存。
            </div>
          </div>
        )}

        {/* 预设服务商快捷选择 */}
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-2">快捷预设服务商</label>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => {
              const active = provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition-all ${
                    active
                      ? "bg-accent text-accent-fg shadow-sm ring-1 ring-accent"
                      : "border border-line-soft bg-surface-2 text-ink-3 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* 核心配置表单 */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          {/* Base URL */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[12.5px] font-medium text-ink-2">
              API 接口地址 (Base URL)
              {activePreset?.docUrl && (
                <a
                  href={activePreset.docUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 font-normal text-accent hover:underline"
                >
                  官方文档 ↗
                </a>
              )}
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1 或兼容地址"
              className="w-full rounded-full border border-line-strong bg-surface px-3.5 py-2 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent"
            />
            <span className="mt-1 block text-[11.5px] text-ink-4">
              OpenAI 兼容接口协议，末尾通常以 <code className="rounded bg-bg-sunk px-1 py-0.5">/v1</code> 结尾
            </span>
          </div>

          {/* Model Name */}
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-ink-2">
              模型标识 (Model)
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="例如：deepseek-chat 或 Qwen/Qwen3.8-Flash"
              className="w-full rounded-full border border-line-strong bg-surface px-3.5 py-2 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent"
            />
            {activePreset && activePreset.recommendedModels.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-4">
                <span>推荐标签:</span>
                {activePreset.recommendedModels.map((mName) => (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => setModel(mName)}
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
                      model === mName
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line-soft bg-surface-2 text-ink-3 hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    {mName}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* API Key */}
          <div>
            <label className="mb-1 flex items-center justify-between text-[12.5px] font-medium text-ink-2">
              <span>API 密钥 (API Key)</span>
              {config?.hasApiKey && !isChangedProvider && (
                <span className="rounded bg-ok-soft px-2 py-0.5 text-[11px] font-medium text-ok">
                  ✓ 已生效: {config.apiKeyMasked}
                </span>
              )}
              {isChangedProvider && (
                <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                  建议填入新服务商 Key
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type={showApiKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  config?.hasApiKey
                    ? `已保存生效 (${config.apiKeyMasked})，不修改请保持留空`
                    : "请输入 API Key (例如 sk-... 或 user_...)"
                }
                className="w-full rounded-full border border-line-strong bg-surface px-3.5 py-2 pr-16 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-ink-3 hover:text-ink"
              >
                {showApiKey ? "隐藏" : "显示"}
              </button>
            </div>
            <span className="mt-1 block text-[11.5px] text-ink-4">
              {config?.hasApiKey
                ? `💡 系统已安全持久化存储当前密钥（${config.apiKeyMasked}）。若无需更换密钥，直接留空即可切换模型或地址。`
                : "保存后将加密安全脱敏存储于系统配置表中。"}
            </span>
          </div>
        </div>

        {/* 高级选项折叠 */}
        <div className="rounded-panel border border-line-soft bg-bg-sunk/30 p-3">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex w-full items-center justify-between text-left text-[12.5px] font-medium text-ink-3 hover:text-ink"
          >
            <span>高级参数设置 (JSON Mode 约束 / 请求体附加参数)</span>
            <span className="text-[11px] text-ink-4">{showAdvanced ? "▲ 收起" : "▼ 展开"}</span>
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-3 pt-3 border-t border-line-soft">
              <label className="flex items-center gap-2 cursor-pointer text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={jsonMode}
                  onChange={(e) => setJsonMode(e.target.checked)}
                  className="rounded border-line-strong text-accent focus:ring-accent"
                />
                <span>强制开启 JSON Object 响应模式 (response_format: &#123; type: "json_object" &#125;)</span>
              </label>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink-3">
                  额外请求体参数 (Extra JSON，如思考链开关等)
                </label>
                <input
                  type="text"
                  value={extraJson}
                  onChange={(e) => setExtraJson(e.target.value)}
                  placeholder='例如：{"enable_thinking":false} 或 {"thinking":{"type":"disabled"}}'
                  className="w-full rounded-full border border-line-strong bg-surface px-3 py-1.5 font-mono text-[12px] text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent"
                />
                <span className="mt-1 block text-[11px] text-ink-4">
                  如服务商支持 deepseek-reasoner 思考模型，可在需要关闭思维链输出时传入对应控制参数。
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 测试连通性结果反馈 */}
        {testState.status !== "idle" && (
          <div
            className={`rounded-lg p-3 text-[12.5px] leading-relaxed transition-all ${
              testState.status === "testing"
                ? "border border-line-strong bg-surface-2 text-ink-2"
                : testState.status === "success"
                ? "border border-ok/30 bg-ok/10 text-ok"
                : "border border-hot/30 bg-hot-soft text-hot"
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5">
                {testState.status === "testing" && (
                  <span className="size-3 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />
                )}
                {testState.message}
              </span>
              {testState.latencyMs !== undefined && (
                <span className="font-mono text-[12px]">延迟: {testState.latencyMs} ms</span>
              )}
            </div>
            {testState.reply && (
              <div className="mt-1.5 font-mono text-[11.5px] text-ink-2 bg-surface/60 rounded p-2 border border-line-soft">
                模型回复摘要: &ldquo;{testState.reply}&rdquo;
              </div>
            )}
          </div>
        )}

        {/* 底部操作按钮 */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-line-soft">
          <div className="text-[12px] text-ink-4">
            状态: {isBusy ? "处理中..." : "待命"}
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              size="md"
              tone="secondary"
              disabled={!baseUrl || !model || isBusy || testState.status === "testing"}
              busy={testState.status === "testing"}
              onClick={handleTestConnection}
            >
              ⚡ 测试连通性 (Ping)
            </Button>
            <Button
              size="md"
              tone="primary"
              disabled={!baseUrl || !model || isBusy}
              busy={isBusy}
              onClick={handleSave}
            >
              💾 保存并立即生效
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function ModelsAdmin({ loaderData: m }: Route.ComponentProps) {
  const { run, pending, busy } = useAdminAction();
  const [target, setTarget] = useState<Models["capabilities"][number] | null>(null);
  const [choice, setChoice] = useState<string>("");
  const labelOf = (key: string) => m.capabilities.find((c) => `capability:${c.key}` === key)?.label ?? key;

  return (
    <AdminPage
      title="模型与评测"
      subtitle="每项能力当前用哪个模型、来自哪里（后台切换 > 环境变量 > 代码默认），以及近期的成功率、耗时与费用。切换只影响之后的新任务，已有结果不重算；换精选模型前先看 SelectBench 同批对比。"
      actions={<FilterChips param="days" options={[{ value: "1", label: "24 小时" }, { value: "", label: "7 天" }, { value: "30", label: "30 天" }]} />}
    >
      <div className="grid gap-6">
        {/* 全局大模型与 API Key 顶置配置模块 */}
        <MainModelConfigCard key={`${m.mainConfig?.source}-${m.mainConfig?.updatedAt}`} config={m.mainConfig} run={run} isBusy={busy} />

        <div className="grid gap-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-ink">分项能力模型路由与调用统计</h3>
            <span className="text-[12px] text-ink-3">共 {m.capabilities.length} 项专项能力</span>
          </div>
        {m.capabilities.map((c) => {
          const total = c.usage.reduce((a, u) => a + u.calls, 0);
          return (
            <Card
              key={c.key}
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{c.label}</span>
                  {c.current.model === "default" ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[12px]">
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[11px] font-medium text-accent">全局主模型</span>
                      <span className="font-bold text-ink">{m.mainConfig?.model || c.current.resolvedModel || "default"}</span>
                      <span className="text-[11px] text-ink-4 font-sans">
                        ({m.mainConfig?.presets.find((p) => p.id === m.mainConfig?.provider)?.name ?? m.mainConfig?.provider})
                      </span>
                    </span>
                  ) : (
                    <span className="font-mono text-[12px] font-normal text-ink-3">{c.current.model}</span>
                  )}
                  <Badge tone={c.current.source === "admin" ? "accent" : "muted"}>{SOURCE_LABEL[c.current.source]}</Badge>
                </span>
              }
              right={
                <Button
                  size="sm"
                  onClick={() => {
                    setTarget(c);
                    setChoice(c.current.model);
                  }}
                >
                  切换
                </Button>
              }
              pad={false}
            >
              {c.usage.length ? (
                <DataTable
                  dense
                  rows={c.usage}
                  rowKey={(u) => `${u.purpose}|${u.model}|${u.promptVersion}`}
                  columns={[
                    { key: "m", label: "模型", render: (u) => <span className="whitespace-nowrap font-mono text-[12px]">{u.model}</span> },
                    { key: "v", label: "提示版本", render: (u) => <span className="whitespace-nowrap font-mono text-[11.5px] text-ink-3">{u.promptVersion ?? "—"}</span> },
                    { key: "p", label: "用途", render: (u) => <span className="whitespace-nowrap font-mono text-[11.5px] text-ink-3">{u.purpose}</span> },
                    { key: "c", label: "调用", align: "right", render: (u) => num(u.calls) },
                    {
                      key: "ok",
                      label: "成功率",
                      align: "right",
                      render: (u) => {
                        const rate = u.calls ? u.ok / u.calls : 0;
                        return <span className={rate < 0.95 ? "text-hot" : ""} title={`失败 ${u.failed} · 结果未知 ${u.unknown}`}>{`${Math.round(rate * 1000) / 10}%`}</span>;
                      },
                    },
                    { key: "l", label: "耗时 p50 / p95", align: "right", render: (u) => <span className="whitespace-nowrap">{`${secs(u.p50)} / ${secs(u.p95)}`}</span> },
                    { key: "t", label: "输入 / 输出 token", align: "right", render: (u) => <span className="whitespace-nowrap">{`${num(u.tokensIn)} / ${num(u.tokensOut)}`}</span> },
                    {
                      key: "$",
                      label: "费用",
                      align: "right",
                      render: (u) =>
                        u.actualCost !== null ? (
                          `${money(u.actualCost)}${u.currency && u.currency !== "CNY" ? ` ${u.currency}` : ""}`
                        ) : u.estimate ? (
                          <span title="按用量 × 单价推算">≈ {money(u.estimate.amount)}{u.estimate.currency !== "CNY" ? ` ${u.estimate.currency}` : ""}</span>
                        ) : (
                          <span className="whitespace-nowrap text-ink-4" title="服务商没有返回费用，按 token 数和你的模型单价自己估算">未定价</span>
                        ),
                    },
                  ]}
                />
              ) : (
                <Empty>{m.days} 天内没有调用{total === 0 && c.vision ? "（只在有图片时使用）" : ""}</Empty>
              )}
            </Card>
          );
        })}
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="切换记录" pad={false}>
          {m.history.length ? (
            <DataTable
              dense
              rows={m.history}
              rowKey={(h) => `${h.at}|${h.subject}`}
              columns={[
                { key: "at", label: "时间", render: (h) => <span className="num whitespace-nowrap">{bj(h.at)}</span> },
                { key: "c", label: "能力", render: (h) => labelOf(h.subject) },
                { key: "m", label: "变化", render: (h) => <span className="font-mono text-[12px]">{h.before?.model ?? "—"} → {h.after?.model ?? "—"}</span> },
                { key: "r", label: "原因", render: (h) => <span className="text-ink-3">{h.reason}</span> },
                { key: "a", label: "操作人", render: (h) => h.actor },
              ]}
            />
          ) : (
            <Empty>还没有在后台切换过模型</Empty>
          )}
        </Card>
        <Card title="同批样本对比（SelectBench）" right={<Link to="/admin/selectbench" className="text-accent">全部运行</Link>} pad={false}>
          {m.benches.length ? (
            <DataTable
              dense
              rows={m.benches}
              rowKey={(b) => b.id}
              columns={[
                { key: "l", label: "运行", render: (b) => <Link to={`/admin/selectbench/${b.id}`} className="text-ink hover:text-accent">{b.label}</Link> },
                { key: "m", label: "模型", render: (b) => <span className="font-mono text-[11.5px] text-ink-3">{b.models.join("、")}</span> },
                { key: "n", label: "样本", align: "right", render: (b) => num(b.sample_size) },
                { key: "at", label: "时间", render: (b) => <span className="num whitespace-nowrap">{bj(b.created_at)}</span> },
              ]}
            />
          ) : (
            <Empty>还没有导入对比运行</Empty>
          )}
        </Card>
      </div>

      <ReasonDialog
        open={!!target}
        title={`切换模型：${target?.label ?? ""}`}
        description="只影响之后的新任务。选“恢复默认”会回到环境变量或代码默认。"
        confirmLabel="切换"
        busy={pending === "switch"}
        onClose={() => setTarget(null)}
        onSubmit={async (reason) =>
          (await run("POST", `/api/admin/models/${target!.key}`, { model: choice === "__default" ? null : choice, reason }, { label: "switch", success: "已切换，下一次调用生效" })) !== null
        }
      >
        <Field label="模型">
          <Select value={choice} onChange={(e) => setChoice(e.target.value)}>
            {m.choices
              .filter((x) => x.vision === !!target?.vision)
              .map((x) => (
                <option key={x.key} value={x.key}>
                  {x.key}（{x.service}）
                </option>
              ))}
            <option value="__default">恢复默认（{target?.env} 或 {target?.defaultModel}）</option>
          </Select>
        </Field>
      </ReasonDialog>
    </AdminPage>
  );
}
