# Quantara 前台生态开放平台与商业化 API 架构规范与实施蓝图

> **文档状态**：PROD-SPEC-V1.0  
> **面向对象**：外部开发者、商业付费客户、第三方 Agent 生态、Quantara 产研团队  
> **核心目标**：将 Quantara 独有的科技智库、PRO 架构内参、MCTS 深度推演、芯片与大模型 Benchmark 以及长篇电子书资产转化为标准化、高可用、可变现的 **DaaS (Data as a Service) 与原生 MCP 开放生态**。

---

## 目录
1. [系统愿景与生态定位](#1-系统愿景与生态定位)
2. [双轨网络与权限拓扑架构](#2-双轨网络与权限拓扑架构)
3. [商业化分层收费模型与套餐矩阵](#3-商业化分层收费模型与套餐矩阵)
4. [前台信息架构与用户动线设计](#4-前台信息架构与用户动线设计)
5. [前台开发者门户功能模块详述](#5-前台开发者门户功能模块详述)
6. [前台开放数据 API 与 MCP 协议规范](#6-前台开放数据-api-与-mcp-协议规范)
7. [生态插件与开源 Bot 分发矩阵](#7-生态插件与开源-bot-分发矩阵)
8. [安全性、防刷滥用与数字水印](#8-安全性防刷滥用与数字水印)
9. [端到端工程实施步骤与任务拆解](#9-端到端工程实施步骤与任务拆解)

---

## 1. 系统愿景与生态定位

### 1.1 行业痛点与市场机遇
当前主流大语言模型（如 Claude 3.5 Sonnet、GPT-4o、DeepSeek-V3 等）与自主智能体（如 Cursor、Windsurf、Dify、Coze）具备极强的代码生成与推理能力，但普遍面临两大瓶颈：
1. **知识滞后与幻觉问题**：通用知识库对前沿芯片制程演进、开源微内核突破、独家技术访谈缺乏高信噪比实时更新；
2. **非结构化网页噪音污染**：普通爬虫获取的 HTML 存在大量广告、样板文字与反爬对抗，大模型上下文清洗成本高昂。

### 1.2 Quantara 的核心竞争壁垒
Quantara 平台沉淀的是**原生高质量清洗资产**：
- **深度研报**：附带严格 LaTeX 数学推演公式、架构拓扑图、MCTS 科技决策树；
- **PRO 独家内参**：面向高端架构师与 CTO 的硬核商业洞察；
- **全网技术雷达**：毫秒级捕获 GitHub Trending、ArXiv 论文异动与漏洞情报；
- **数字资产与电子书**：成卷成册的标准 EPUB/PDF 智库资产。

通过在前台打造**工业级开发者开放平台（Developer & DaaS Hub）**，外部团队与个人不仅能将 Quantara 作为个人 Agent 的“外挂硬核大脑”，Quantara 更能借此开辟**高客单价 API 订阅收入**，并实现外部机器人的品牌反哺。

---

## 2. 双轨网络与权限拓扑架构

系统实行**严格分离的双轨运行机制**，确保外部前台生态绝对无法渗透或影响后台特权控制层：

```mermaid
flowchart TD
    subgraph External["前台开放生态 (Public Ecosystem)"]
        ClientA["Claude Desktop / Cursor"]
        ClientB["Dify / FastGPT 产研知识库"]
        ClientC["开源飞书 / 微信播报 Bot"]
        ClientD["量化基金 / 投研脚本 (Python/Node)"]
    end

    subgraph Gateway["网关安全隔离层 (Security & Metering)"]
        direction TB
        PublicGW["前台商业数据网关 (/api/mcp & /api/v1/*)"]
        AdminGW["后台特工控制中枢 (/api/control/v1/*)"]
        RateLimiter["滑动窗口限流器 (RateLimiter)"]
        QuotaEngine["每日配额扣减与计量 (QuotaEngine)"]
        AuthGuard["Bearer Token 校验 (DaasApiKey vs ControlApiKey)"]
    end

    subgraph Storage["数据底座 (Persistence & Vault)"]
        DB[(PostgreSQL 核心库)]
        Cache[(Redis / 内存滑动窗口缓存)]
        AuditLog[(DaasAuditLog & ControlAuditLog)]
    end

    ClientA -->|只读消费| PublicGW
    ClientB -->|只读消费| PublicGW
    ClientC -->|只读消费| PublicGW
    ClientD -->|只读消费| PublicGW

    PublicGW --> AuthGuard
    AuthGuard --> RateLimiter
    RateLimiter --> QuotaEngine
    QuotaEngine --> DB
    QuotaEngine --> AuditLog

    AdminGW -.->|最高特权写/发布/删除| DB
```

### 关键架构原则：
1. **只读消费原则（Read-Only Constraint）**：前台生态发放的 API Key（前缀 `qtr_live_`）仅拥有只读权限，绝不允许调用任何管理、发布、删除类接口；
2. **多租户流控与配额（Multi-Tenant Quotas）**：每个 API Key 绑定特定的套餐等级、QPM（每分钟请求数）与每日调用额度上限；
3. **环境隔离与平滑升级**：用户登录后即可在前台直接升级套餐，后端无缝热更新内存配额桶，无需重启服务。

---

## 3. 商业化分层收费模型与套餐矩阵

基于已有契约 `@aihot/contracts/daas`，平台设立四级商业化阶梯：

| 维度指标 | 公测体验版 (Free) | 个人专业版 (Developer) | 企业团队版 (Team) | 旗舰专线 (Enterprise) |
| :--- | :--- | :--- | :--- | :--- |
| **定价策略** | **¥0 永久免费** | **¥99 / 月 (¥999 / 年)** | **¥4,999 / 年** | **¥19,999 / 年起** |
| **目标客群** | 极客个人、高校学生、开源折腾党 | 独立开发者、技术博主、Cursor重度用户 | 企业产研团队、AI知识库、量化投研 | 科技大厂、垂直大模型训练方、智库 |
| **流控上限 (QPM)**| 5 QPM | 60 QPM | 300 QPM 并发 | 1,000+ QPM 独享节点 |
| **每日调用额度** | 50 次 / 天 | **5,000 次 / 天** | **50,000 次 / 天** | **500,000+ 次 / 天** |
| **工具开放范围** | 5 项公共基础工具 (最新/热榜/日报) | + **PRO 独家内参** + **技术雷达** | + **评测矩阵** + **闭门专访全量** | 全量离线 Feed + Webhook 定制 |
| **商业权益** | 社区论坛支持 | 工单支持、PRO 身份徽章 | 企业增值税专票、专属技术群 | 1对1 资深架构师支持、SLA 99.9% |
| **购买方式** | 注册登录即送 | 在线扫码支付 / PRO 会员权益赠送 | 在线购买 / 销售对公转账 | 商务定制合同签约 |

---

## 4. 前台信息架构与用户动线设计

### 4.1 导航定位与入口
- **桌面端顶部主导航**：在“商业合作”旁或“更多”下拉菜单最前列，展示 **`开放平台 / API`** 专属高亮按钮（带科技风 `API` 胶囊徽标）；
- **前台专属路由**：`https://quantara.ai/developer`；
- **双语支持**：中文 `/developer` 与英文镜像 `/en/developer` 保持统一的开发者体验。

### 4.2 核心用户动线（User Flow）
```mermaid
flowchart LR
    A["前台访问 /developer"] --> B{"是否已登录？"}
    B -->|未登录| C["浏览定价、文档与 Playground 试用"]
    B -->|已登录| D["查看当前凭据、今日已用配额进度条"]
    C -->|点击立即开通| E["登录/微信一键绑定"]
    E --> D
    D --> F["创建/复制 API Key"]
    D --> G["一键复制 Cursor/Claude/Dify 配置"]
    D --> H["在线测试台 (Playground) 实时运行"]
    D -->|配额用尽/解锁高阶内参| I["点击【升级至团队版】"]
    I --> J["在线支付或申请对公发票"]
```

---

## 5. 前台开发者门户功能模块详述

前台 `/developer` 页面分为六大沉浸式功能模块：

### 模块一：Hero 愿景与套餐订购卡片
- 动态展示当前用户的会员状态（非会员 / PRO 会员 / 商业 API 用户）；
- 四大套餐卡片对比展示，包含价格、QPM、每日配额、包含工具勾选清单；
- 提供一键【立即订购 / 升级】按钮。

### 模块二：API 凭据管理中心 (Key Vault)
- **多 Key 隔离管理**：允许用户为不同的应用创建独立的 Key（如 `Cursor-Home`、`Dify-Prod`）；
- **明文复制机制**：生成时安全弹出明文令牌（`qtr_live_...`），关闭后自动打码遮蔽（仅保留前缀）；
- **实时状态切换**：支持一键临时禁用或永久吊销特定 Key。

### 模块三：实时用量与额度仪表盘 (Live Metering)
- **今日用量进度条**：直观展示已调用次数、剩余次数与消耗百分比；
- **流控状态指示**：当前套餐额定 QPM 与实时调用健康度；
- **调用趋势日历**：统计最近 7 天的调用总量与错误率分布。

### 模块四：主流 Agent 客户端一键配置生成器
- **Claude Desktop**：一键生成 `claude_desktop_config.json`；
- **Cursor / Windsurf**：一键生成 MCP 接入 URL；
- **Dify / FastGPT**：一键导出 OpenAPI 3.0 / Swagger yaml 规格定义文件；
- **Python SDK**：开箱即用的 requests 脚本片段；
- **cURL**：终端单行命令。

### 模块五：在线 MCP 交互式调试台 (Live Playground)
- 允许外部用户直接在网页上选择工具（如 `aihot_get_pro_insight`、`aihot_search`）；
- 编辑请求参数（JSON Arguments）；
- 点击【🚀 发送测试请求】，直观查看实时响应 JSON、执行耗时与状态码。

### 模块六：生态应用与开源 Bot 导航
- 推荐 Quantara 官方开源的飞书/企微定时播报机器人；
- 推荐 Cursor Rules 配置模板。

---

## 6. 前台开放数据 API 与 MCP 协议规范

前台主要提供两大协议形态：

### 6.1 原生 MCP (Model Context Protocol)
- **服务地址**：`POST https://quantara.ai/api/mcp`
- **鉴权 Header**：`Authorization: Bearer qtr_live_...`
- **核心开放工具清单**：
  1. `aihot_get_latest`：拉取全网最新 24 小时硬核科技资讯（支持按分类与来源过滤）；
  2. `aihot_search`：语义向量混合检索 Quantara 智库全库；
  3. `aihot_get_hot`：获取前沿科技实时热榜与上升异动；
  4. `aihot_get_daily`：获取当日 AI 科技精选日报全文；
  5. `aihot_get_pro_insight`（**付费商业工具**）：获取 PRO 独家架构内参深度分析全文；
  6. `aihot_get_radar`（**付费商业工具**）：获取全网高价值技术雷达候选异动清单；
  7. `aihot_get_benchmark`（**付费商业工具**）：获取主流大模型推理时延、显存吞吐与评测矩阵。

### 6.2 现代化 RESTful OpenAPI
除 JSON-RPC 格式外，提供标准 HTTP RESTful 路由：
- `GET /api/v1/feed/latest`
- `GET /api/v1/feed/daily/:date`
- `GET /api/v1/pro/issues`
- `GET /api/v1/radar/signals`
- 挂载 OpenAPI 3.0 规范端点：`GET /openapi-v1.json`。

---

## 7. 生态插件与开源 Bot 分发矩阵

为了让 Quantara 成为行业级数据底座，实施以下三大生态扩展策略：

### 7.1 开源全功能企业群播报机器人（Quantara Scout Bot）
- **形态**：轻量级 Node.js / Python 容器镜像（支持 1-Click Docker 部署）；
- **功能**：每日早 9 点自动通过 Webhook 将 Quantara 精选日报推送至用户的飞书、钉钉、企业微信群或 Telegram 频道；
- **变现抓手**：免费版播报前 3 条资讯，附带“开通 Quantara PRO 密钥解锁全文深度推演与公式”链接，形成自驱飞轮。

### 7.2 Cursor & Windsurf 专属 Agent 规则包
- 提供官方 `.cursorrules`：
  ```markdown
  当你编写大模型推理优化、分布式通信或 CUDA 算子代码时：
  请自动调用 @quantara MCP 工具查询最新的内存墙推演算法与 Benchmark 显存对比。
  ```

### 7.3 Dify / FastGPT 官方插件市场上架
- 官方发布规范标准的 `dify-tool-manifest.yaml`，任何使用 Dify 搭建企业内部 AI 知识库的团队，只需输入自己的 API Key，即可将 Quantara 智库无缝接入其 RAG 检索管线。

---

## 8. 安全性、防刷滥用与数字水印

### 8.1 频次流控与熔断（Rate Limiting）
- 采用基于 Redis / 内存哈希表的滑动窗口算法，Key 超出 QPM 立即返回 HTTP 429 与 `Retry-After: 60`；
- 单 IP 并发突刺限制：同一 IP 超过 100 QPS 触发临时封禁。

### 8.2 每日配额扣减与零点重置（Daily Quota Reset）
- 每次有效工具调用，异步递增 `daas_usage_daily` 统计；
- 配额用尽时拒绝请求并友好提示 `Quota exceeded. Please upgrade your plan at /developer`。

### 8.3 高价值资产零宽隐形数字水印（Zero-Width Steganography）
- PRO 独家内参与付费研报返回的 Markdown 正文中，隐形注入含有当前 API Key ID 与时间戳的 Unicode 零宽字符；
- 一旦发生第三方黑产恶意批量爬取并二次盗卖，平台可通过取证工具秒级追溯泄露源头并永久封禁账号。

---

## 9. 端到端工程实施步骤与任务拆解

| 实施阶段 | 核心任务清单 | 涉及文件 / 模块 | 验收标准 |
| :--- | :--- | :--- | :--- |
| **阶段 1：前台导航与视觉门户升级** | 1. 在前台导航与更多下拉菜单中添加高亮 `开放平台 / API` 入口；<br>2. 升级 `apps/web/app/routes/developer.tsx`，融入四层商业套餐矩阵与现代美学。 | `apps/web/app/components/shell/nav.ts`<br>`apps/web/app/routes/developer.tsx` | 导航可见且高亮，前台页面视觉与商业文案震撼呈现 |
| **阶段 2：开发者控制台交互完善** | 1. 完善 Key 管理交互（创建、命名、复制明文、吊销）；<br>2. 接入实时配额进度条与用量统计；<br>3. 强化 Playground 在线测试台。 | `apps/web/app/routes/developer.tsx`<br>`apps/api/src/routes/site-developer.ts` | 用户可流畅生成 Key、查看用量、实时调试 MCP 工具 |
| **阶段 3：商业化订阅与升级链路联动** | 1. 套餐卡片上的【立即订阅 / 升级】按钮接入微信支付 / 商业赞助链路；<br>2. 会员权益与 Developer 套餐配额自动绑定。 | `apps/web/app/routes/sponsor.tsx`<br>`apps/api/src/routes/pay.ts` | 支付成功或输入授权码后，API 自动扩容至付费规格 |
| **阶段 4：生态模板与一键配置导出** | 1. 导出 Dify 插件标准 yaml 配置文件；<br>2. 预置开源飞书播报 Bot 的快速集成指南。 | `apps/web/app/routes/developer.tsx` | 外部用户一键复制即可接入 Claude、Cursor 与 Dify |
| **阶段 5：全仓测试与代码质量验证** | 1. 全仓 TypeScript 类型检查 (`npm run typecheck`)；<br>2. DaaS API 自动化单元测试覆盖。 | `tests/daas-api.test.ts` | 跨 6 个 workspace 0 编译错误，自动化测试 100% 通过 |
