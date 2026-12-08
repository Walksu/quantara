import { sql } from "../db.ts";
import { audit } from "./auth.ts";

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  recommendedModels: string[];
  extraJson: string | null;
  docUrl: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "commandcode",
    name: "Command Code (GOAT 套餐)",
    baseUrl: "https://api.commandcode.ai/provider/v1",
    defaultModel: "Qwen/Qwen3.8-Flash",
    recommendedModels: ["Qwen/Qwen3.8-Flash", "deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1"],
    extraJson: '{"enable_thinking":false}',
    docUrl: "https://commandcode.ai",
  },
  {
    id: "opencode_go",
    name: "OpenCode (Go 套餐)",
    baseUrl: "https://opencode.ai/zen/go/v1",
    defaultModel: "qwen3.8-flash",
    recommendedModels: [
      "qwen3.8-flash",
      "deepseek-flash",
      "deepseek-v4-flash",
      "glm-5.3-flash",
      "kimi-k3",
      "minimax-m3",
      "gpt-5.6-luna",
      "grok-4.5",
    ],
    extraJson: '{"enable_thinking":false}',
    docUrl: "https://opencode.ai/auth",
  },
  {
    id: "opencode_zen",
    name: "OpenCode (Zen 按量)",
    baseUrl: "https://opencode.ai/zen/v1",
    defaultModel: "qwen3.8-flash",
    recommendedModels: ["qwen3.8-flash", "deepseek-flash", "glm-5.3-flash", "kimi-k3"],
    extraJson: null,
    docUrl: "https://opencode.ai",
  },
  {
    id: "deepseek",
    name: "DeepSeek (深度求索官方)",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    recommendedModels: ["deepseek-chat", "deepseek-reasoner"],
    extraJson: '{"thinking":{"type":"disabled"}}',
    docUrl: "https://platform.deepseek.com",
  },
  {
    id: "dashscope",
    name: "阿里云百炼 (通义千问兼容模式)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen3.8-flash",
    recommendedModels: ["qwen3.8-flash", "qwen-plus", "qwen-turbo", "qwen-max"],
    extraJson: '{"enable_thinking":false}',
    docUrl: "https://bailian.console.aliyun.com",
  },
  {
    id: "zhipu",
    name: "智谱清言 (GLM 开放平台)",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
    recommendedModels: ["glm-4-flash", "glm-4-plus", "glm-4-air"],
    extraJson: null,
    docUrl: "https://open.bigmodel.cn",
  },
  {
    id: "openai",
    name: "OpenAI (官方 / 国际直连)",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    recommendedModels: ["gpt-4o-mini", "gpt-4o"],
    extraJson: null,
    docUrl: "https://platform.openai.com",
  },
  {
    id: "custom",
    name: "自定义 / 第三方中转 / 本地部署 (OneAPI/vLLM/Ollama)",
    baseUrl: "",
    defaultModel: "",
    recommendedModels: [],
    extraJson: null,
    docUrl: "",
  },
];

export interface StoredModelConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  jsonMode: boolean;
  extraJson?: string | null;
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

let inMemoryConfig: StoredModelConfig | null = null;
let lastSyncAt = 0;

function maskApiKey(key: string): string {
  if (!key) return "";
  if (key.length <= 10) return "••••••••";
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

/**
 * Applies the given model configuration directly into process.env so all LLM callers
 * (MODELS.default, chatJson, clip, summarizer, etc.) immediately use the new settings.
 */
function applyToProcessEnv(cfg: StoredModelConfig): void {
  if (cfg.baseUrl) process.env.LLM_BASE_URL = cfg.baseUrl;
  if (cfg.apiKey) process.env.LLM_API_KEY = cfg.apiKey;
  if (cfg.model) process.env.LLM_MODEL = cfg.model;
  process.env.LLM_JSON_MODE = String(cfg.jsonMode !== false);
  if (cfg.extraJson !== undefined) {
    process.env.LLM_EXTRA_JSON = cfg.extraJson || "";
  }
}

/**
 * Ensures the in-memory process.env is synced with the latest database settings.
 * Throttled to at most once every 5 seconds per process, ensuring zero noticeable overhead.
 */
export async function syncDynamicModelConfig(force = false): Promise<StoredModelConfig | null> {
  const now = Date.now();
  if (!force && now - lastSyncAt < 5_000 && inMemoryConfig !== null) {
    return inMemoryConfig;
  }
  try {
    const [row] = await sql<{ key: string; value: StoredModelConfig; updated_by: string | null; updated_at: Date }[]>`
      SELECT key, value, updated_by, updated_at FROM settings WHERE key = 'models.main_config'
    `;
    if (row?.value?.baseUrl && row?.value?.apiKey) {
      inMemoryConfig = row.value;
      applyToProcessEnv(row.value);
    }
    lastSyncAt = now;
    return inMemoryConfig;
  } catch (err) {
    console.error("[model-config] Failed to sync from DB:", err);
    return inMemoryConfig;
  }
}

/**
 * Initializes model config from the database on boot, if one was previously saved.
 */
export async function initDynamicModelConfig(): Promise<void> {
  await syncDynamicModelConfig(true);
}

/**
 * Retrieves the current active model configuration.
 */
export async function getDynamicModelConfig(): Promise<DynamicModelConfigView> {
  const [row] = await sql<{ key: string; value: StoredModelConfig; updated_by: string | null; updated_at: Date }[]>`
    SELECT key, value, updated_by, updated_at FROM settings WHERE key = 'models.main_config'
  `;

  if (row?.value) {
    const val = row.value;
    inMemoryConfig = val;
    applyToProcessEnv(val);
    lastSyncAt = Date.now();
    return {
      provider: val.provider || "custom",
      baseUrl: val.baseUrl || "",
      apiKeyMasked: maskApiKey(val.apiKey),
      hasApiKey: !!val.apiKey,
      model: val.model || "",
      jsonMode: val.jsonMode !== false,
      extraJson: val.extraJson || null,
      source: "admin",
      updatedAt: row.updated_at.toISOString(),
      updatedBy: row.updated_by,
      presets: PROVIDER_PRESETS,
    };
  }

  // Fallback to environment variables
  const envBaseUrl = process.env.LLM_BASE_URL || "";
  const envApiKey = process.env.LLM_API_KEY || "";
  const envModel = process.env.LLM_MODEL || "";
  const envJsonMode = process.env.LLM_JSON_MODE !== "false";
  const envExtraJson = process.env.LLM_EXTRA_JSON || null;

  // Infer provider from baseUrl
  const matched = PROVIDER_PRESETS.find(
    (p) => p.baseUrl && envBaseUrl.toLowerCase().startsWith(p.baseUrl.toLowerCase())
  );

  return {
    provider: matched?.id || "custom",
    baseUrl: envBaseUrl,
    apiKeyMasked: maskApiKey(envApiKey),
    hasApiKey: !!envApiKey,
    model: envModel,
    jsonMode: envJsonMode,
    extraJson: envExtraJson,
    source: "env",
    updatedAt: null,
    updatedBy: null,
    presets: PROVIDER_PRESETS,
  };
}

/**
 * Saves a new dynamic model configuration from the admin panel.
 */
export async function setDynamicModelConfig(
  input: {
    provider?: string;
    baseUrl: string;
    apiKey?: string;
    model: string;
    jsonMode?: boolean;
    extraJson?: string | null;
  },
  actor: string
): Promise<DynamicModelConfigView> {
  const trimmedBaseUrl = input.baseUrl.trim().replace(/\/+$/, "");
  const trimmedModel = input.model.trim();

  if (!trimmedBaseUrl) throw new Error("API 接口地址 (baseUrl) 不能为空");
  if (!trimmedModel) throw new Error("模型名称 (model) 不能为空");

  // Determine API Key: if empty or masked placeholder, retain the existing key
  let apiKey = input.apiKey?.trim();
  if (!apiKey || apiKey.includes("••••")) {
    // Read existing key from inMemoryConfig, DB, or process.env
    const [existing] = await sql<{ value: StoredModelConfig }[]>`
      SELECT value FROM settings WHERE key = 'models.main_config'
    `;
    apiKey = existing?.value?.apiKey || inMemoryConfig?.apiKey || process.env.LLM_API_KEY || "";
  }

  if (!apiKey) {
    throw new Error("API Key 秘钥不能为空");
  }

  const newConfig: StoredModelConfig = {
    provider: input.provider || "custom",
    baseUrl: trimmedBaseUrl,
    apiKey,
    model: trimmedModel,
    jsonMode: input.jsonMode !== false,
    extraJson: input.extraJson?.trim() || null,
  };

  const [row] = await sql<{ key: string; value: StoredModelConfig; updated_by: string | null; updated_at: Date }[]>`
    INSERT INTO settings (key, value, updated_by, updated_at)
    VALUES ('models.main_config', ${sql.json(newConfig as never)}, ${actor}, now())
    ON CONFLICT (key)
    DO UPDATE SET value = ${sql.json(newConfig as never)}, updated_by = ${actor}, updated_at = now()
    RETURNING key, value, updated_by, updated_at
  `;

  inMemoryConfig = newConfig;
  applyToProcessEnv(newConfig);
  lastSyncAt = Date.now();

  await audit(
    actor,
    "models.config_update",
    `provider:${newConfig.provider}`,
    `管理员修改全局模型配置为: ${newConfig.provider} (${newConfig.model})`,
    null,
    {
      provider: newConfig.provider,
      baseUrl: newConfig.baseUrl,
      model: newConfig.model,
      jsonMode: newConfig.jsonMode,
    }
  );

  return {
    provider: newConfig.provider,
    baseUrl: newConfig.baseUrl,
    apiKeyMasked: maskApiKey(newConfig.apiKey),
    hasApiKey: true,
    model: newConfig.model,
    jsonMode: newConfig.jsonMode,
    extraJson: newConfig.extraJson || null,
    source: "admin",
    updatedAt: row.updated_at.toISOString(),
    updatedBy: row.updated_by,
    presets: PROVIDER_PRESETS,
  };
}

/**
 * Tests the connection to the specified model provider using a live lightweight ping.
 */
export async function testModelConnection(opts: {
  baseUrl: string;
  apiKey?: string;
  model: string;
  extraJson?: string | null;
}): Promise<{ ok: boolean; latencyMs?: number; reply?: string; error?: string }> {
  const baseUrl = opts.baseUrl.trim().replace(/\/+$/, "");
  const model = opts.model.trim();

  let apiKey = opts.apiKey?.trim();
  if (!apiKey || apiKey.includes("••••")) {
    const [existing] = await sql<{ value: StoredModelConfig }[]>`
      SELECT value FROM settings WHERE key = 'models.main_config'
    `;
    apiKey = existing?.value?.apiKey || inMemoryConfig?.apiKey || process.env.LLM_API_KEY || "";
  }

  if (!baseUrl) return { ok: false, error: "API 接口地址为空" };
  if (!model) return { ok: false, error: "模型名称为空" };
  if (!apiKey) return { ok: false, error: "API Key 为空" };

  let extraBody: Record<string, unknown> = {};
  if (opts.extraJson) {
    try {
      extraBody = JSON.parse(opts.extraJson);
    } catch {
      return { ok: false, error: "附加参数 (extraJson) 必须为合法 JSON 格式" };
    }
  }

  const started = Date.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "请只回复 OK" }],
        max_tokens: 20,
        temperature: 0.1,
        ...extraBody,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const latencyMs = Date.now() - started;
    const text = await res.text();

    if (!res.ok) {
      return {
        ok: false,
        error: `HTTP ${res.status}: ${text.slice(0, 300)}`,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: `模型服务返回了非 JSON 格式: ${text.slice(0, 200)}` };
    }

    const reply = parsed.choices?.[0]?.message?.content?.trim() || "OK";
    return { ok: true, latencyMs, reply };
  } catch (err: any) {
    return {
      ok: false,
      error: err.name === "TimeoutError" ? "请求超时 (超过 15 秒未响应)" : String(err.message || err),
    };
  }
}
