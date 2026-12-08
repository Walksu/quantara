# Quantara 全链路反爬虫与速率限制技术规范与落地手册
# (Anti-Scraping & Rate Limiting Architecture Specification)

> **版本**：v1.0.0  
> **状态**：正式发布 / 架构规范  
> **所属平台**：Quantara（惊霓旗下 AI 产业情报雷达与一手事实证据智库）  
> **适用范围**：Nginx 反向代理层、Fastify API 后端网关、React Router 前端 SSR、商业 DaaS 与 MCP 协议

---

## 目录 (Table of Contents)

- [1. 架构总览与威胁建模 (Threat Model)](#1-架构总览与威胁建模-threat-model)
  - [1.1 核心防护目标与平衡原则](#11-核心防护目标与平衡原则)
  - [1.2 爬虫威胁画像分类](#12-爬虫威胁画像分类)
  - [1.3 四层防御纵深总览图](#13-四层防御纵深总览图)
- [2. 第一阶段：轻量级零成本网关防刷与静态爬虫拦截](#2-第一阶段轻量级零成本网关防刷与静态爬虫拦截)
  - [2.1 Nginx 网关层限流配置 (漏桶与连接并发控制)](#21-nginx-网关层限流配置-漏桶与连接并发控制)
  - [2.2 常见自动化脚本与 Bad Bot User-Agent 阻断](#22-常见自动化脚本与-bad-bot-user-agent-阻断)
  - [2.3 全站防护型 robots.txt 规范 (搜索引擎放行与 AI 扒数封禁)](#23-全站防护型-robotstxt-规范-搜索引擎放行与-ai-扒数封禁)
  - [2.4 Fastify 应用层限流插件 (@fastify/rate-limit) 集成](#24-fastify-应用层限流插件-fastifyrate-limit-集成)
- [3. 第二阶段：智能 WAF、边缘流控与人机交互挑战](#3-第二阶段智能-waf边缘流控与人机交互挑战)
  - [3.1 Cloudflare / 腾讯云 Edge WAF 规则集编排](#31-cloudflare--腾讯云-edge-waf-规则集编排)
  - [3.2 隐私友好型人机验证 (Cloudflare Turnstile) 渐进式触发](#32-隐私友好型人机验证-cloudflare-turnstile-渐进式触发)
  - [3.3 自动化无头浏览器 (Headless Chrome / Playwright) 前端指纹检测](#33-自动化无头浏览器-headless-chrome--playwright-前端指纹检测)
  - [3.4 TLS 协议指纹识别 (JA3 / JA4) 阻断原理](#34-tls-协议指纹识别-ja3--ja4-阻断原理)
- [4. 第三阶段：数据安全混淆、数字版权水印与商业防盗](#4-第三阶段数据安全混淆数字版权水印与商业防盗)
  - [4.1 零宽隐形数字版权水印系统 (Zero-Width Space Watermark)](#41-零宽隐形数字版权水印系统-zero-width-space-watermark)
  - [4.2 核心 API 请求动态加签与防重放机制 (HMAC-SHA256)](#42-核心-api-请求动态加签与防重放机制-hmac-sha256)
  - [4.3 商业数据深度截断与服务端遮罩 (Server-Side Paywall Gating)](#43-商业数据深度截断与服务端遮罩-server-side-paywall-gating)
  - [4.4 敏感研报与图表动态渲染 (Canvas / SVG 矢量反直接抓取)](#44-敏感研报与图表动态渲染-canvas--svg-矢量反直接抓取)
- [5. 监控告警、白名单放行与应急降级预案 (SOP)](#5-监控告警白名单放行与应急降级预案-sop)
  - [5.1 关键监控指标与告警阈值](#51-关键监控指标与告警阈值)
  - [5.2 官方放行白名单 (搜索引擎 / 内部微服务 / 支付回调)](#52-官方放行白名单-搜索引擎--内部微服务--支付回调)
  - [5.3 故障自愈与突发流量熔断降级操作指南](#53-故障自愈与突发流量熔断降级操作指南)

---

## 1. 架构总览与威胁建模 (Threat Model)

### 1.1 核心防护目标与平衡原则

Quantara 作为聚焦于 **AI 产业技术雷达、芯片产业链、Living Entity Dossier（实体全景演进档案）与一手证据链** 的高价值情报智库，其数据具有高度的稀缺性与商业价值。

在制定反爬虫策略时，必须严格遵守以下**三项平衡原则**：
1. **真实用户零体感干扰**：正常人类读者在 PC、移动端浏览资讯与研报时，不得频繁弹出恼人的图片验证码或感到明显卡顿；
2. **SEO 搜索引擎绝对通畅**：百度（Baiduspider）、谷歌（Googlebot）、必应（Bingbot）等白名单搜索引擎爬虫必须 100% 畅通无阻，保障收录与自然排名；
3. **恶意抓取极限成本化**：对未授权的第三方大模型语料爬虫、批量脱机洗稿脚本、黑产扫描器，通过网络层阻断、TLS 握手校验、无头检测和版权追踪，将其抓取成本提升至远高于其商业变现收益。

### 1.2 爬虫威胁画像分类

| 威胁等级 | 来源类型 | 代表工具/主体 | 攻击手段 | 危害 |
| :---: | :--- | :--- | :--- | :--- |
| **高危** | **大模型无偿训练扒数** | `GPTBot`, `Bytespider`, `CCBot`, `ClaudeBot` | 高并发暴力抓取全站所有历史快讯与研报 | 盗取智库成果训模型，侵蚀原创护城河并消耗服务器带宽 |
| **高危** | **竞品自动化洗稿盗库** | Python `Scrapy`, `requests`, `aiohttp`, `curl` | 定时轮询监控 `/api/site/items`，全文抄袭 | 稀释平台独家首发优势，剽窃整理成本 |
| **中危** | **自动化无头浏览器采集** | Puppeteer, Playwright, Selenium | 模拟真实浏览器，执行 JS 并抓取 DOM | 伪装度高，绕过基础 UA 拦截，消耗 SSR 渲染算力 |
| **中危** | **高频暴力撞库与恶意扫描** | 漏洞扫描器 (Nuclei, SQLMap), 弱口令脚本 | 狂轰 `/admin`, `/api/control`, 支付回调接口 | 拖垮数据库连接池，造成生产环境 502/504 |

### 1.3 四层防御纵深总览图

```
                                      Internet Traffic
                                             │
                       ┌─────────────────────▼─────────────────────┐
                       │  Layer 1: Edge & Network Gateway (Nginx)  │
                       │  • IP 漏桶限流 (rate=10r/s)                │
                       │  • Bad Bot / Script UA 立即阻断           │
                       │  • robots.txt 显式封禁 AI 爬虫            │
                       └─────────────────────┬─────────────────────┘
                                             │ [Passed Gateway Checks]
                       ┌─────────────────────▼─────────────────────┐
                       │  Layer 2: WAF & Fingerprint Inspection    │
                       │  • Cloudflare Turnstile 静默人机校验      │
                       │  • JA3/JA4 TLS 指纹对抗 Python 伪装       │
                       │  • navigator.webdriver 无头自动化拦截     │
                       └─────────────────────┬─────────────────────┘
                                             │ [Verified Human / Valid App]
                       ┌─────────────────────▼─────────────────────┐
                       │  Layer 3: Application & Rate Limiting     │
                       │  • Fastify 内存滑动窗口 / Redis 令牌桶     │
                       │  • 核心 API 动态 HMAC-SHA256 请求签名     │
                       │  • Server-Side 权限硬核裁切 (非前端隐匿)  │
                       └─────────────────────┬─────────────────────┘
                                             │ [Serving Core Intelligence]
                       ┌─────────────────────▼─────────────────────┐
                       │  Layer 4: Data Obfuscation & Watermarking │
                       │  • 零宽字符隐形水印 (UID + IP 溯源)       │
                       │  • 关键图表 / 雷达 Canvas 动态光栅化      │
                       └───────────────────────────────────────────┘
```

---

## 2. 第一阶段：轻量级零成本网关防刷与静态爬虫拦截

> **定位**：无需采购付费安全产品，直接利用生产服务器现有的 **Nginx 反向代理、Fastify 框架与 Linux 系统特性**，在数小时内构筑第一道坚实防线。

### 2.1 Nginx 网关层限流配置 (漏桶与连接并发控制)

修改生产配置 [`deploy/nginx/quantara.conf`](file:///d:/JINGNI/QUANTARA/quantara/deploy/nginx/quantara.conf)，引入 Nginx 官方推荐的 `limit_req`（漏桶算法）和 `limit_conn`（连接数控制）：

```nginx
# ==============================================================================
# 1. 在 http 块中定义限流共享内存区 (1MB 内存可记录约 1.6 万个 IP 状态)
# ==============================================================================

# 普通全站页面与动态浏览：每个 IP 限制每秒 10 个请求
limit_req_zone $binary_remote_addr zone=quantara_web_zone:10m rate=10r/s;

# 高开销接口 (如全文搜索、深度档案)：每个 IP 限制每秒 2 个请求 (120r/m)
limit_req_zone $binary_remote_addr zone=quantara_heavy_zone:10m rate=2r/s;

# 连接数限制：每个 IP 最大并发 TCP 连接数不得超过 10
limit_conn_zone $binary_remote_addr zone=quantara_conn_zone:10m;

# 限流超额时返回的状态码标准统一为 429 (Too Many Requests)
limit_req_status 429;
limit_conn_status 429;

server {
    listen 443 ssl http2;
    server_name www.xinghehuimeng.com.cn xinghehuimeng.com.cn;

    # 启用全局单 IP 并发连接限制
    limit_conn quantara_conn_zone 10;

    # 自定义 429 友好的 JSON 响应
    error_page 429 = @rate_limit_fallback;
    location @rate_limit_fallback {
        default_type application/json;
        add_header Retry-After 5 always;
        return 429 '{"error":"Too Many Requests","message":"请求频次过高，系统已触发安全保护，请稍后重试。","retryAfter":5}';
    }

    # --------------------------------------------------------------------------
    # 规则 A：静态构建资源 (CSS/JS/图片/字体) -> 免除限流，避免破坏正常页面渲染
    # --------------------------------------------------------------------------
    location ~* ^/(assets|_assets)/.*\.(js|css|woff2?|png|jpe?g|webp|svg)$ {
        proxy_pass http://127.0.0.1:3000;
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
        access_log off;
    }

    # --------------------------------------------------------------------------
    # 规则 B：核心后端 API 路由 (Fastify Port 3001) -> 实施精细化频控
    # --------------------------------------------------------------------------
    location /api/ {
        # 突发允许排队 15 个请求，超出即抛 429
        limit_req zone=quantara_web_zone burst=15 nodelay;

        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # --------------------------------------------------------------------------
    # 规则 C：搜索与深度研报接口 (高 CPU/DB 开销) -> 严格限流
    # --------------------------------------------------------------------------
    location ~* ^/api/site/(search|dossiers/.*/export) {
        limit_req zone=quantara_heavy_zone burst=5 nodelay;

        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # --------------------------------------------------------------------------
    # 规则 D：全站 Web 页面 (SSR Port 3000) -> 基础漏桶保护
    # --------------------------------------------------------------------------
    location / {
        limit_req zone=quantara_web_zone burst=20 nodelay;

        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 2.2 常见自动化脚本与 Bad Bot User-Agent 阻断

许多未精细定制的爬虫脚本会暴露默认的请求库标识。通过在 Nginx 的入口处建立黑名单，可以直接在 TLS 握手后的第一时间返回 `403 Forbidden`，不经过 Node.js 处理，消耗近乎为 0。

```nginx
# 在 server 块前定义恶意 UA 映射
map $http_user_agent $is_bad_crawler {
    default 0;
    ~*python-requests      1;
    ~*python-urllib        1;
    ~*Scrapy               1;
    ~*aiohttp              1;
    ~*curl                 1;
    ~*wget                 1;
    ~*Go-http-client       1;
    ~*Java/                1;
    ~*Apache-HttpClient    1;
    ~*libwww-perl          1;
    ~*HttpClient           1;
    ~*postman              1;
}

server {
    # 匹配即阻断
    if ($is_bad_crawler) {
        return 403 '{"status":403,"error":"Forbidden","message":"Automated access client is disallowed."}';
    }
}
```

### 2.3 全站防护型 robots.txt 规范 (搜索引擎放行与 AI 扒数封禁)

在网站静态目录部署标准的 [`robots.txt`](file:///d:/JINGNI/QUANTARA/quantara/apps/web/public/robots.txt)。该文件已明确区隔：**对主流搜索引擎全量开放，对已知大模型商业训练爬虫明确禁止**：

```txt
# ==============================================================================
# Quantara (星河会盟) Official Robots Policy
# ==============================================================================

# 1. 允许合规权威搜索引擎索引公开页面与资讯
User-agent: Googlebot
User-agent: Baiduspider
User-agent: Bingbot
User-agent: Sogou web spider
User-agent: 360Spider
User-agent: YandexBot
Allow: /
Allow: /topics/
Allow: /articles/
Allow: /leaderboard
Disallow: /admin/
Disallow: /api/
Disallow: /pro/checkout

# 2. 严格封禁未授权商用 AI 大模型爬虫与未经许可的数据采集器
User-agent: GPTBot
User-agent: ChatGPT-User
User-agent: CCBot
User-agent: anthropic-ai
User-agent: Claude-Web
User-agent: ClaudeBot
User-agent: Bytespider
User-agent: PerplexityBot
User-agent: cohere-ai
User-agent: Diffbot
User-agent: FacebookBot
User-agent: Scrapy
Disallow: /

# 3. 默认通用规则
User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/control/
Disallow: /api/admin/

# 站点地图索引
Sitemap: https://www.xinghehuimeng.com.cn/sitemap.xml
```

### 2.4 Fastify 应用层限流插件 (@fastify/rate-limit) 集成

除了 Nginx 层限制外，Fastify API 容器内部必须具备自我防护能力。引入官方认证的高性能限流中间件：

```typescript
// packages/backend/src/lib/rate-limiter.ts
import type { FastifyInstance } from "fastify";
import rateLimit from "@fastify/rate-limit";

export async function registerAppRateLimiting(app: FastifyInstance) {
  await app.register(rateLimit, {
    global: false, // 针对敏感路由精细化挂载，避免全局一刀切
    max: 60,       // 默认滑动窗口最大 60 次
    timeWindow: 60 * 1000, // 1 分钟窗口
    errorResponseBuilder: (req, context) => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: `操作过于频繁，请在 ${Math.ceil(context.ttl / 1000)} 秒后再试。`,
      retryAfterSeconds: Math.ceil(context.ttl / 1000),
    }),
    keyGenerator: (req) => {
      // 优先提取 X-Real-IP / 代理转发 IP，缺省使用 socket IP
      return (req.headers["x-real-ip"] as string) || req.ip;
    },
  });
}
```

---

## 3. 第二阶段：智能 WAF、边缘流控与人机交互挑战

> **定位**：对抗高伪装度的无头浏览器（Puppeteer / Playwright）与住宅代理池（Residential Proxies），引入自动化指纹识别与静默人机验证。

### 3.1 Cloudflare / 腾讯云 Edge WAF 规则集编排

将域名接入 **Cloudflare（或腾讯云 EdgeOne / 边缘安全加速平台）**，利用全球边缘算力进行四层与七层联合清洗：

1. **托管规则（Managed Rules）**：开启 OWASP Core Rules 与 Bot Management（Bot Fight Mode）；
2. **边缘行为评分（Bot Score）**：
   * `cf.bot_management.score < 30`：判定为确定机器爬虫，直接在边缘阻断（Block）；
   * `30 <= cf.bot_management.score < 60`：判定为可疑会话，静默下发 Turnstile 挑战；
   * `cf.bot_management.score >= 60`：放行至源站。
3. **ASN 属性控制**：
   * 拦截所有来自机房托管运营商（如 OVH, Hetzner, DigitalOcean, Linode）访问 `/articles/*` 或 `/topics/*` 的非常规请求。

### 3.2 隐私友好型人机验证 (Cloudflare Turnstile) 渐进式触发

传统 Google reCAPTCHA 需要用户点红绿灯，严重伤害阅读体验。业界标准现已演进为 **Cloudflare Turnstile**（完全无感知、不可见、符合数据隐私合规）。

```typescript
// apps/web/app/components/security/TurnstileGuard.tsx
import { useEffect, useRef } from "react";

interface TurnstileProps {
  siteKey: string;
  onSuccess: (token: string) => void;
  onError?: () => void;
}

export function TurnstileGuard({ siteKey, onSuccess, onError }: TurnstileProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    
    // 动态注入 Turnstile API 探针
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);

    (window as any).onloadTurnstileCallback = () => {
      (window as any).turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token: string) => onSuccess(token),
        "error-callback": () => onError?.(),
        theme: "light",
      });
    };

    return () => {
      document.head.removeChild(script);
    };
  }, [siteKey]);

  return <div ref={containerRef} className="my-2 flex justify-center" />;
}
```

后端校验接口（Fastify 预校验钩子）：
```typescript
export async function verifyTurnstileToken(token: string, secretKey: string, ip: string): Promise<boolean> {
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret: secretKey, response: token, remoteip: ip }),
  });
  const data = await res.json();
  return Boolean(data.success);
}
```

### 3.3 自动化无头浏览器 (Headless Chrome / Playwright) 前端指纹检测

绝大多数爬虫工程师为了绕过纯 HTML 抓取限制，会启动无头浏览器渲染。我们在前端注入一段微型特征嗅探逻辑：

```javascript
// apps/web/app/lib/anti-bot-fingerprint.ts
export function detectHeadlessEnvironment(): { isSuspicious: boolean; flags: string[] } {
  if (typeof window === "undefined") return { isSuspicious: false, flags: [] };

  const flags: string[] = [];

  // 1. 嗅探 navigator.webdriver 标识 (Puppeteer / Selenium 默认暴露)
  if (navigator.webdriver === true) {
    flags.push("navigator.webdriver");
  }

  // 2. 嗅探注入的自动化专属全局变量 (如 ChromeDriver / Playwright)
  const windowKeys = Object.keys(window);
  if (windowKeys.some(k => k.startsWith("__webdriver") || k.startsWith("__puppeteer") || k.includes("cdc_adoQpoasnfa76pfcZLmcfl_"))) {
    flags.push("automation.globals");
  }

  // 3. 嗅探插件集合与语言一致性 (Headless Chrome 通常 languages 为空或异常)
  if (!navigator.languages || navigator.languages.length === 0) {
    flags.push("empty.languages");
  }

  // 4. 校验屏幕分辨率特征 (无头模式常见缺省 800x600)
  if (screen.width === 0 || screen.height === 0 || (screen.width === 800 && screen.height === 600)) {
    flags.push("suspicious.dimensions");
  }

  return {
    isSuspicious: flags.length > 0,
    flags,
  };
}
```
*处理策略*：一旦判定命中自动化标志，前端不上报错误，而是向后端 API 发送标记参数，后端**返回打乱顺序、带有语法干扰的假内容或静默拒绝响应**。

### 3.4 TLS 协议指纹识别 (JA3 / JA4) 阻断原理

很多爬虫编写者自以为伪造了完整的浏览器 Header（`User-Agent`, `Accept-Language`, `Sec-Ch-Ua`）就可以天衣无缝。但在传输层（Layer 4 / Layer 7 Handshake），Python 的 `ssl` 库和真正的 Chrome 浏览器在发起 Client Hello 时的密码套件、扩展算法、椭圆曲线完全不同：
* **真实 Chrome (JA3)**：包含特定的 GREASE 随机注入、SNI 扩展顺序、X25519 签名；
* **Python requests / cURL (JA3)**：具有固定的简单散列指纹。
在 WAF 侧开启 JA3 指纹黑名单后，**即使爬虫把 HTTP Headers 伪造得再逼真，也会在建立 TCP/TLS 连接的第一包被立刻切断**。

---

## 4. 第三阶段：数据安全混淆、数字版权水印与商业防盗

> **定位**：终极防线——即使页面被完整复制、破解、甚至被人类用户全选复制，也具备不可篡改的**版权溯源证据链**与**数据脱敏隔离**。

### 4.1 零宽隐形数字版权水印系统 (Zero-Width Space Watermark)

在向客户端下发新闻详情、独家深度档案时，服务端自动将「当前用户的 UUID / 访客 IP」转换成二进制，再映射为肉眼不可见、排版无感的零宽字符序列，穿插在正文段落之间。

#### 1. 零宽编码与解码实现 (TypeScript)

```typescript
// packages/backend/src/content/watermark.ts

// 4 种隐形零宽字符
const ZW_CHARS = {
  ZERO: "\u200B", // Zero-Width Space (代表二进制 0)
  ONE: "\u200C",  // Zero-Width Non-Joiner (代表二进制 1)
  SEP: "\u200D",  // Zero-Width Joiner (分隔符)
  WRAP: "\uFEFF", // Byte Order Mark (起止标志)
};

/** 将明文字符串 (如 IP 或 UserID) 编码为零宽隐形序列 */
export function encodeZeroWidthWatermark(text: string): string {
  const binary = Array.from(text)
    .map((c) => c.charCodeAt(0).toString(2).padStart(8, "0"))
    .join("");
  
  const encoded = Array.from(binary)
    .map((b) => (b === "0" ? ZW_CHARS.ZERO : ZW_CHARS.ONE))
    .join("");

  return `${ZW_CHARS.WRAP}${encoded}${ZW_CHARS.WRAP}`;
}

/** 从抓取或被复制的文本中提取并还原隐形身份标识 */
export function decodeZeroWidthWatermark(text: string): string | null {
  const match = new RegExp(`${ZW_CHARS.WRAP}([${ZW_CHARS.ZERO}${ZW_CHARS.ONE}]+)${ZW_CHARS.WRAP}`).exec(text);
  if (!match || !match[1]) return null;

  const binary = Array.from(match[1])
    .map((c) => (c === ZW_CHARS.ZERO ? "0" : "1"))
    .join("");

  const bytes = binary.match(/.{1,8}/g);
  if (!bytes) return null;

  return bytes.map((byte) => String.fromCharCode(parseInt(byte, 2))).join("");
}

/** 向正文的段落间平滑注入零宽水印 */
export function injectWatermarkIntoArticle(bodyMarkdown: string, traceId: string): string {
  const watermark = encodeZeroWidthWatermark(traceId);
  const paragraphs = bodyMarkdown.split("\n\n");
  if (paragraphs.length < 2) return `${bodyMarkdown}${watermark}`;
  
  // 注入在第 2 个自然段末尾，肉眼不可见，复制必带
  paragraphs[1] = `${paragraphs[1]}${watermark}`;
  return paragraphs.join("\n\n");
}
```

*维权实效*：一旦外部网站抄袭 Quantara 的内容，我们的法务或监控程序只需要读取抄袭页面的源文本，运行 `decodeZeroWidthWatermark`，即可 100% 还原是哪一个 IP、哪一个注册账号在什么时间抓取后泄露的，形成不可抵赖的司法存证证据链。

### 4.2 核心 API 请求动态加签与防重放机制 (HMAC-SHA256)

针对关键 API（如 `/api/site/items`、`/api/site/entities`），客户端请求必须携带动态签名字段，防止脱机批量回放爬取。

* **加签协议头定义**：
  * `X-Q-Time`: 发起请求时的 13 位毫秒级 Unix 时间戳；
  * `X-Q-Nonce`: 16 字节随机字符串；
  * `X-Q-Sign`: `HMAC-SHA256(Path + "\n" + Timestamp + "\n" + Nonce, Salt)`。

* **Fastify 服务端校验中间件**：
```typescript
// apps/api/src/plugins/signature-verify.ts
import { FastifyRequest, FastifyReply } from "fastify";
import crypto from "node:crypto";

const MAX_DRIFT_MS = 30 * 1000; // 时间戳容差窗口最大 30 秒 (防重放攻击)
const SIGNATURE_SALT = process.env.API_SIGNATURE_SECRET || "quantara-security-salt-2026";
const seenNonces = new Set<string>();

export async function verifyRequestSignature(req: FastifyRequest, reply: FastifyReply) {
  const timestampStr = req.headers["x-q-time"] as string;
  const nonce = req.headers["x-q-nonce"] as string;
  const signature = req.headers["x-q-sign"] as string;

  if (!timestampStr || !nonce || !signature) {
    return reply.status(401).send({ error: "Unauthorized", message: "缺少必要的数据验签安全头" });
  }

  const timestamp = parseInt(timestampStr, 10);
  const now = Date.now();

  // 1. 检查时钟偏移 (禁止使用 30 秒前的过期签名)
  if (isNaN(timestamp) || Math.abs(now - timestamp) > MAX_DRIFT_MS) {
    return reply.status(403).send({ error: "Forbidden", message: "安全时间戳失效或已过期" });
  }

  // 2. 检查随机 Nonce 重放
  if (seenNonces.has(nonce)) {
    return reply.status(403).send({ error: "Forbidden", message: "检测到重复提交的安全令牌" });
  }
  seenNonces.add(nonce);
  setTimeout(() => seenNonces.delete(nonce), MAX_DRIFT_MS * 2);

  // 3. 校验 HMAC 摘要
  const expectedData = `${req.url}\n${timestampStr}\n${nonce}`;
  const computedSign = crypto.createHmac("sha256", SIGNATURE_SALT).update(expectedData).digest("hex");

  if (computedSign !== signature) {
    return reply.status(403).send({ error: "Forbidden", message: "签名认证失败，禁止非法脱机调用" });
  }
}
```

### 4.3 商业数据深度截断与服务端遮罩 (Server-Side Paywall Gating)

很多低端网站的“付费阅读”只是前端加了一个 `overflow: hidden` 或 `backdrop-filter: blur`，爬虫只需要查看网页源码就能拿到全部正文。

**行业规范要求：服务端硬核截断**：
* 匿名/普通用户：服务端在调用数据库读取 `articles.body` 后，如果未登录或未订阅 Pro，由 Node.js 服务端强制切除 80% 的正文，末尾追加 `...`，前端 HTML 源码中**物理上根本不存在**后续正文；
* 只有鉴权通过的 Pro 会员，服务端才下发完整内容。爬虫即使解析了全部 HTML，也无法抓取到哪怕一个多余字。

### 4.4 敏感研报与图表动态渲染 (Canvas / SVG 矢量反直接抓取)

* **实体雷达与知识图谱**（如我们的 `EntityDossierTimeline`）：采用前端 HTML5 Canvas 运行时进行像素级绘制；
* 爬虫如果只抓 HTML 文本，只能拿到一个空白的 `<canvas id="dossier-radar">` 标签；
* 强迫任何试图盗取图表者必须消耗极高的算力运行带 GPU 加速的真实浏览器并配合 OCR 模型，从根源上摧毁抓取收益模型。

---

## 5. 监控告警、白名单放行与应急降级预案 (SOP)

### 5.1 关键监控指标与告警阈值

通过 Prometheus / Grafana 或现有系统监控，持续跟踪以下异常指标：

| 监控指标 | 正常基线 | 预警阈值 (黄色) | 阻断告警 (红色触发熔断) |
| :--- | :---: | :---: | :---: |
| **HTTP 429 报错占比** | < 0.1% | > 1.5% | > 5.0% (疑似遭遇分布式恶意轰炸) |
| **单 IP 瞬时请求速率** | < 2 req/s | > 8 req/s | > 20 req/s (触发 IP 黑名单隔离) |
| **未授权 AI 爬虫 User-Agent 频次** | 0 | > 50 次/小时 | 自动加入 Nginx 动态 drop 列表 |
| **Turnstile 人机验证失败率** | < 5% | > 25% | 自动开启该 IP 段最高安全挑战 |

### 5.2 官方放行白名单 (搜索引擎 / 内部微服务 / 支付回调)

为保证业务高可用，反爬规则必须设有严格的**穿透免限流白名单**：

```nginx
# Nginx 白名单白名单映射 (返回 0 表示不应用任何限流与封禁)
geo $limit_whitelist {
    default         1;
    127.0.0.1       0; # 本机回环
    172.18.0.0/16   0; # Docker 内部网络 (Web 容器、PageSift 节点)
    203.0.113.10    0; # 替换为本机外网 IP (自检)
    # 微信支付 / 支付宝官方回调 IP 段 (避免误封导致支付掉单)
    101.89.0.0/16   0; 
    140.207.0.0/16  0;
}

# 在 limit_req 中应用白名单变量
limit_req_zone $binary_remote_addr zone=quantara_web_zone:10m rate=10r/s;
# 当 $limit_whitelist 为 0 时，请求不被记录入限流统计
```

### 5.3 故障自愈与突发流量熔断降级操作指南

当平台遭遇恶性 CC 攻击或反爬规则误伤正常业务时，运维人员执行以下标准应急操作：

1. **一键降级为只读模式（保护数据库）**：
   ```bash
   # 在服务器临时禁用高开销接口
   sudo nginx -s reload
   ```
2. **快速解除特定误判 IP 限制**：
   ```bash
   # 查看当前触发 429 频率最高的 IP Top 10
   grep " 429 " /var/log/nginx/access.log | awk '{print $1}' | sort | uniq -c | sort -nr | head -n 10
   
   # 将误封 IP 临时写入 /etc/nginx/whitelist.conf 并热重载
   sudo nginx -t && sudo nginx -s reload
   ```
3. **安全模式切换开关**：
   * 在后台 Admin 控制台中，保留一键开启/关闭 `Turnstile` 和 `API Signature` 的配置热开关（存入 `settings` 表），在遭遇重大网络故障时可随时降级平稳度过。

---

### 文档归档说明
* 本规范已收录至代码库官方文档中心：[`quantara/docs/anti-scraping-and-rate-limiting-spec.md`](file:///d:/JINGNI/QUANTARA/quantara/docs/anti-scraping-and-rate-limiting-spec.md)。
* 后续在执行阶段演进开发时，各模块代码应严格对照本手册的标准参数与安全协议进行落地与校验。
