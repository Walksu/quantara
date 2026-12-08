# Quantara 研发规范：daily.dev 全量信源审计、接入清单与 AI/MCP 智能体基础设施蓝图

> **文档标识**：`SPEC-2026-SOURCE-MCP-01`  
> **制定时间**：2026-11-09  
> **适用范围**：Quantara（量子基态）信源矩阵、爬虫采集内核、知识库及后续 MCP Server / Agent Skills 研发  
> **状态**：第一阶段信源已全量入库生产环境；第二阶段 MCP 基础设施已完成架构规范设计  

---

## 一、 背景与战略定位 (Strategic Vision)

### 1. 范式革命：从“人类阅读资讯”到“AI 智能体上下文感知外脑”
在传统 Web 时代，资讯产品的终点是“服务人类肉眼”：开发者每天在新标签页（New Tab）中被动刷新闻，容易注意力涣散且存在遗忘断层。  
而在大模型与 Agent 时代，**编程智能体（Cursor、Claude Code、Codex、Windsurf）正在取代人类成为第一线的信息消费主体**：
- 智能体在编写代码、调用库、排查报错（Just-In-Time）时，急需外部高保真、实时、无幻觉的“事实基底（Ground Truth Data Layer）”；
- 优秀的技术内容产品不仅是人类的日报站，更是**AI 编程智能体的底层感知神经（Context Augmentation Substrate）**。

### 2. Quantara 的差异化壁垒
相比海外聚合平台（如 daily.dev）普遍存在的“浅层外链、泛前端内容杂乱、长篇英文需 Agent 二次消化”的问题，Quantara 拥有独特优势：
- **深硬核定位**：专注于大模型、具身智能、系统级高性能架构、数据库内核与开源黑马；
- **原生结构化架构导读**：每条收录内容均经过两轮大模型评分，已预先提炼出 20~40 字的 **`[架构导读]`** 与 **`突破痛点`**，Agent 调取时极省上下文窗口；
- **反垄断黑马动能雷达**：结合 Trendshift 等反作弊动能加权算法，能第一时间捕捉到刚开源几天的技术黑马。

---

## 二、 全网 1,463 个信源逆向挖掘与健康度审计 (Sources Audit)

通过逆向解析 daily.dev 站点的底层 Sitemaps 索引与 Next.js SSG 路由拓扑，系统性探测并解构了其全量资产底账：

```
=== daily.dev 底层资产挖掘统计 ===
1. 核心认证发布源 (Verified Sources)    : 1,463 个
2. 垂直技术小队源 (Community Squads)    : 967 个
3. 开发者工具库 (Tools Catalog)         : 738 个
4. 专业技术标签体系 (Taxonomy Tags)     : 1,055 个
```

### 1. 更新活跃度分布（近 40% 僵尸源警示）
```
- 2026 年（高频活跃）   : 531 个  (约 36.3%)
- 2025 年（低频维护）   : 90 个   (约 6.1%)
- 2024 年（近半年未更） : 263 个  (约 18.0%)
- 2023 年及以前（停更） : 579 个  (约 39.6%)
```
**工程避坑准则**：拒绝全量无脑爬取。若不加筛选全盘导入，系统将面临近 40% 的死链与 404 异常，消耗宝贵的爬虫网络资源与内存。

### 2. 负向过滤准则（Negative Filter List）
- **泛前端样式与初阶入门教程**：CSS 居中技巧、基础 React Hook 教学、Vue 初学指南；
- **陈旧建站系统与特定插件**：WordPress 插件模版、Joomla 维护等；
- **初学者刷题与面试八股文**：LeetCode 基础刷题日记等低信息密度水文；
- **断更个人自媒体**：2023 年前断更的长尾个人主页。

---

## 三、 Quantara 生产环境已接入的 27 个黄金核心信源 (Golden Ingested Sources)

经过连通性校验与 XML 协议探活，精选出的 27 个全球顶尖高价值源已**全量写入 `industry/sources.json` 并同步至生产环境数据库**：

### 1. AI 核心与大模型前沿 (AI Core & Frontier Research)
| 源标识 (ID) | 来源名称 | 官方 Feed 地址 | Tier | 核心价值 |
|---|---|---|---|---|
| `rss-vllm-blog` | vLLM Blog | `https://vllm.ai/blog/rss.xml` | T1 | 全球第一的高并发 LLM 投机采样与推理加速框架 |
| `rss-ollama` | Ollama Blog | `https://ollama.com/blog/rss.xml` | T1 | 本地大模型部署、端侧轻量运行与蒸馏标杆 |
| `rss-simon-willison` | Simon Willison AI | `https://simonwillison.net/atom/everything/` | T1 | 开源模型架构、Prompt 注入与 Agent 工程权威专栏 |
| `rss-aipapersacademy` | AI Papers Academy | `https://aipapersacademy.com/feed/` | T1 | 顶会 AI 前沿论文架构拆解与图解精读 |
| `rss-pinecone` | Pinecone Blog | `https://www.pinecone.io/blog/rss.xml` | T1 | 向量数据库内核、长上下文 RAG 架构实践 |
| `rss-roboflow` | Roboflow Blog | `https://roboflow.com/blog/rss` | T1 | 计算机视觉多模态数据集、具身智能空间感知 |

### 2. 硅谷顶级大厂工程博客 (Big Tech Engineering & Distributed Systems)
| 源标识 (ID) | 来源名称 | 官方 Feed 地址 | Tier | 核心价值 |
|---|---|---|---|---|
| `rss-cloudflare-blog` | Cloudflare Engineering | `https://blog.cloudflare.com/rss/` | T1 | 边缘计算、Rust 内核重构、Workers AI、DDoS 攻防 |
| `rss-netflix-techblog` | Netflix TechBlog | `https://netflixtechblog.com/feed` | T1 | 微服务高可用、大规模分布式调度、推荐架构先驱 |
| `rss-github-blog` | GitHub Blog | `https://github.blog/feed/` | T1 | Copilot 架构演进、工具链生态、海量代码索引系统 |
| `rss-sentry-blog` | Sentry Engineering | `https://blog.sentry.io/feed.xml` | T1_5 | 高吞吐 APM 性能探针、运行时异常捕获架构 |
| `rss-datadog-blog` | Datadog Blog | `https://www.datadoghq.com/blog/index.xml` | T1_5 | 云原生微服务追踪、分布式可观测性系统实践 |
| `rss-google-opensource`| Google Open Source | `https://opensource.googleblog.com/feeds/posts/default?alt=rss` | T1 | 谷歌官方基础软件与开源前沿动态 |

### 3. 数据库内核与高性能基础设施 (Database Kernels & Systems)
| 源标识 (ID) | 来源名称 | 官方 Feed 地址 | Tier | 核心价值 |
|---|---|---|---|---|
| `rss-cmu-db` | CMU Database Group | `https://db.cs.cmu.edu/feed/` | T1 | 卡内基梅隆大学 Andy Pavlo 实验室，数据库内核圣殿 |
| `rss-clickhouse-blog` | ClickHouse Blog | `https://clickhouse.com/rss.xml` | T1 | 列式存储内核优化、实时向量分析与压缩算法 |
| `rss-tigerbeetle` | TigerBeetle Blog | `https://tigerbeetle.com/blog/atom.xml` | T1 | 纯 Zig 编写的高可靠金融状态机数据库，性能压榨典范 |
| `rss-duckdb-blog` | DuckDB Blog | `https://duckdb.org/feed.xml` | T1 | 嵌入式分析型数据库与现代轻量湖仓技术 |
| `rss-planet-postgresql`| Planet PostgreSQL | `https://planet.postgresql.org/rss20.xml` | T1 | PostgreSQL 全球内核开发者生态最新优化长文 |
| `rss-rust-lang` | Rust Official Blog | `https://blog.rust-lang.org/feed.xml` | T1 | Rust 语言编译器升级、内存安全与底层系统并发 |
| `rss-go-blog` | The Go Blog | `https://go.dev/blog/feed.atom` | T1 | Go 官方并发模型演进、GC 优化与运行时设计 |

### 4. 泰斗级极客专栏、严肃社区与硬核媒体 (Geeks, Media & Frontier)
| 源标识 (ID) | 来源名称 | 官方 Feed 地址 | Tier | 核心价值 |
|---|---|---|---|---|
| `rss-antirez` | Antirez (Redis Creator) | `http://antirez.com/rss` | T1 | Redis 缔造者个人博客，系统工程与架构设计精髓 |
| `rss-julia-evans` | Julia Evans | `https://jvns.ca/atom.xml` | T1_5 | Linux 内核调试、网络协议栈与底层排障神作专栏 |
| `rss-dan-abramov` | Overreacted (Dan Abramov)| `https://overreacted.io/rss.xml` | T1_5 | React 核心作者深度思考与架构哲学 |
| `rss-martin-fowler` | Martin Fowler | `https://martinfowler.com/feed.atom` | T1 | 软件架构、微服务模式与重构大师专栏 |
| `rss-lobsters` | Lobste.rs | `https://lobste.rs/rss` | T1_5 | 全球极客邀请制严肃纯文本论坛，拒绝公关营销水文 |
| `rss-arstechnica` | Ars Technica | `https://feeds.arstechnica.com/arstechnica/index` | T1_5 | 半导体制造、芯片架构、超级计算机深度分析 |
| `rss-the-changelog` | The Changelog | `https://changelog.com/feed` | T1_5 | 全球顶级开源软件版本与维护者深度访谈 |
| `rss-krebsonsecurity` | Krebs on Security | `https://krebsonsecurity.com/feed/` | T1_5 | 全球顶级网络安全攻防、供应链攻击深度调查 |

### 5. AI 商业化与监管底牌信源 (AI Commercialization & Regulatory Filings)
| 源标识 (ID) | 来源名称 | 官方 Feed / 访问地址 | Tier | 核心价值 |
|---|---|---|---|---|
| `rss-sec-anthropic` | SEC EDGAR: Anthropic | `https://www.sec.gov/cgi-bin/browse-edgar?...CIK=0002130357...output=atom` | T1 | 真实审计账本、S-1 招股书、特拉华公共利益公司 (PBC) 与长期利益信托 (LTBT) 治理架构 |
| `rss-sec-nvidia` | SEC EDGAR: NVIDIA | `https://www.sec.gov/cgi-bin/browse-edgar?...CIK=0001045810...output=atom` | T1 | 全球算力风向标、数据中心真实营收分布、AI 芯片供需与出口合规动态 |
| `web-is-ai-profitable` | Is AI Profitable | `https://isaiprofitable.com/` | T2 | 全行业万亿级 CapEx vs 商业收入盈亏剪刀差、淘金者 vs 卖铲人宏观指标大盘 |

---

## 四、 AI 与 MCP 智能体基础设施深度蓝图 (Agent / MCP Spec)

### 1. daily.dev 的 MCP 实现解构
- **传输层**：采用 Streamable HTTP (SSE) 协议托管于 `https://api.daily.dev/mcp`；
- **认证体系**：基于 OAuth 浏览器一键授权，对无浏览器环境支持 `Authorization: Bearer dda_...`；
- **Agent 专属工具集**：
  - `getSearchPosts`：关键词检索社区点赞排名最高的技术长文；
  - `getFeedsForyou`：根据技术标签返回专属信息流；
  - `getRecommendKeyword`：针对技术关键词推荐上下文，专门为 LLM Prompt 注入设计；
- **Agent Self-Improvement 机制**：智能体扫描代码仓依赖配置文件（如 `package.json`），自动通过 MCP 订阅对应技术的最新发布与踩坑指南。

### 2. Quantara 原生 MCP Server 架构规划 (Quantara Native MCP Blueprint)

```mermaid
flowchart TD
    subgraph Clients ["智能体接入端 (Agent Ecosystem)"]
        C1["Cursor IDE"]
        C2["Claude Code / Claude Desktop"]
        C3["Codex / Antigravity / Windsurf"]
    end

    subgraph Gateway ["Quantara MCP 网关 (Streamable SSE)"]
        GW["https://api.quantara.news/mcp"]
        AUTH["Bearer Token / OAuth 鉴权"]
        RATE["滑动窗口限频 & 防重放防护"]
    end

    subgraph Tools ["Quantara 原生 MCP 工具矩阵 (Tools Matrix)"]
        T1["quantara_geek_summary<br/>(直接返回结构化架构导读 & 突破痛点)"]
        T2["quantara_trending_momentum<br/>(反垄断动能黑马库查询)"]
        T3["quantara_search_knowledge<br/>(双轮评分过滤的高信噪比工程检索)"]
        T4["quantara_get_topic_digest<br/>(特定技术栈 24 小时最新突破简报)"]
    end

    subgraph Database ["Quantara 生产数据库 (PostgreSQL 17)"]
        DB1[("articles (已打分精选文章)")]
        DB2[("github_trending_repos (反作弊黑马榜)")]
    end

    Clients -->|Streamable HTTP / JSON-RPC| GW
    GW --> AUTH --> RATE
    RATE --> Tools
    Tools --> Database
```

### 3. 工具规范定义 (Tool Definition Draft)

#### 工具 1：`quantara_geek_summary`
- **功能描述**：输入技术关键词、库名称或架构问题，返回 Quantara 已经过双轮打分与 LLM 提炼的极简中文架构导读与突破痛点。
- **输入参数**：
  ```json
  {
    "query": "vLLM 投机采样",
    "limit": 3
  }
  ```
- **输出格式**：
  ```json
  {
    "results": [
      {
        "title": "vLLM 0.6+ 投机采样与多 GPU 批处理优化解析",
        "geekSummary": "基于 Draft Model 的异步验证流，显存占用降低 35%，吞吐提升 2.1 倍。",
        "painPoint": "解决大模型显存墙导致的并发瓶颈，减少低延迟场景的等待时间。",
        "url": "https://xinghehuimeng.com.cn/...",
        "attentionScore": 92
      }
    ]
  }
  ```

#### 工具 2：`quantara_trending_momentum`
- **功能描述**：专为开发者在做技术选型时，挖掘近 48 小时在全网真实爆发、被主流极客社区（HN、Reddit、X）推爆的开源黑马项目，自动排除老牌垄断库与买星水军。
- **输入参数**：
  ```json
  {
    "category": "ai",
    "mode": "momentum",
    "earlyStageOnly": true
  }
  ```
- **输出格式**：
  ```json
  {
    "repos": [
      {
        "fullName": "author/repo",
        "repoAge": "创立于 5 天前",
        "todayStars": 863,
        "socialProof": ["[HN]", "[Reddit]"],
        "summaryZh": "Rust编写的轻量端侧推演引擎，单机冷启动仅 12ms。",
        "painPoint": "消除大型框架复杂的 Python 依赖地狱与巨额显存常驻开销。"
      }
    ]
  }
  ```

---

## 五、 后续开发路线与对照检查清单 (Implementation Checklist)

- [x] **Phase 1: 黄金信源库整合与生产验证（已完成）**
  - [x] 探测 1,463 个信源，梳理全谱系分类；
  - [x] 验证 27 个具备极高技术深度的核心 Feed；
  - [x] 写入 `industry/sources.json`，两端 MD5 校验 100% 一致；
  - [x] 生产数据库同步入库，首轮抓取文章成功写入 `articles` 队列。
- [x] **Phase 2: Quantara Native MCP 服务端实施（已完成上线）**
  - [x] 在 `apps/api/` 原生 `/api/mcp` 端点扩展挂载；
  - [x] 落地 `quantara_geek_summary`（零废话极客架构导读与突破痛点提炼）与 `quantara_trending_momentum`（反垄断开源动能与社区微标黑马雷达）；
  - [x] 接入 DaaS 免费公测体验版（Free Tier）免密放行与商业 Key 审计监控；
  - [x] 同步更新 Agent 接入指南（`/agent`）与开发者控制台调试 Playground（`/developer`）；
  - [x] 生产服务器同步部署并完成 JSON-RPC tools/list 及 tools/call 端到端实测验证。
- [x] **Phase 3: aihot.news 全量动态逆向与 37 个顶尖 AI 信源扩容（已完成）**
  - [x] 逆向 `https://aihot.news/` 底层架构（Single Fetch devalue 协议与 38 个全分类主题 API）；
  - [x] 聚合 176 个活跃信源及 47 个核心 X 账号，执行全量差分去重比对；
  - [x] 甄选并补全缺失的 37 个黄金核心信源（涵盖评测基准 AA Index、CoT 先驱 Jason Wei、Claude Code 发版、goose、OpenHands、PromptArmor 安全等）；
  - [x] 100% 通过 `assertSupportedConfig` 架构断言，修复非法 `headers` 键；
  - [x] 双端入库 `quantara/industry/sources.json`（扩充至 492 个）与 `AIHOT-main/industry/sources.json`（扩充至 58 个）。
- [ ] **Phase 4: Agent Skills 与客户端生态对接（长期规划）**
  - [ ] 编写标准 `SKILL.md` 发布至 Antigravity / Claude Code 技能市场；
  - [ ] 支持面向个人/团队的 API Token 统一管理看板。

---

## 六、 aihot.news 动态逆向与 37 个顶尖 AI 信源扩容审计

### 1. 采集链路与逆向审计拓扑
针对 `https://aihot.news/` 展开深度技术逆向：
1. **Single Fetch devalue 逆向**：解析 `https://aihot.news/about` 中的动态信源采样流，提取公开精选池；
2. **主题分类与聚合 API 遍历**：遍历其全站 38 个专业分类路由（`/api/site/topics/:slug`），深度抓取最新发布项、来源机构及 X 账号；
3. **真实原链与 Feed 探活**：调用 `/api/site/items/:id` 获取条目真实落地页与 canonical 原始域名，完成 RSS/Atom 规范探活；
4. **差分比对基线**：与 Quantara 现有 455 个信源进行哈希与模糊关键词比对，精准剔除已有项（如 Modal、Tomer Tunguz、Philipp Schmid 个人博客等），聚焦真正具备高信噪比与战略互补性的高价值缺失信源。

### 2. 本次新增接入的 37 个顶尖信源分类清单

#### （1）评测基准、顶尖智库与学术突破 (Benchmarks & Think Tanks)
- **`web-artificial-analysis` (Artificial Analysis)**：全球公认大模型延迟、吞吐速度、价格与质量综合评测黄金基准（AA Index）。
- **`rss-epoch-ai` (Epoch AI: Gradient Updates)**：全球前沿 AI 缩放定律、算力治理与前沿模型风险预测智库。
- **`rss-stanford-hai` (Stanford HAI)**：斯坦福大学以人为本人工智能研究院官方前沿与政策动态。
- **`rss-mit-news-ai` (MIT News: Artificial Intelligence)**：麻省理工学院前沿 AI 算法突破与科学计算应用。
- **`rss-chinatalk` (ChinaTalk)**：Jordan Schneider 领衔的中美高科技、AI 芯片出口管制与地缘科技战略深度分析。

#### （2）模型基础设施、推理加速与前沿架构 (Infra, Inference & Frameworks)
- **`rss-baseten-blog` (Baseten Engineering Blog)**：高性能推理服务、vLLM/TensorRT-LLM 优化与开源模型部署工程博客。
- **`rss-ibm-research-ai` (IBM Research: AI)**：Kubernetes 原生分布式推理系统（llm-d 1.0）等生产级架构。
- **`rss-cartesia-blog` (Cartesia Research)**：超低延迟端到端语音、字节级层级网络与 H-Net 架构研究。
- **`rss-pfn-tech` (Preferred Networks)**：日本顶级 AI 研发团队专有模型与高性能算子优化博客。
- **`rss-liquid-ai-blog` (Liquid AI)**：液体神经网络（LNN）与微型端侧高效决策模型。

#### （3）自主编程智能体、Harness 与前沿工具链 (Coding Agents & Workflows)
- **`rss-claude-code-releases` (Claude Code: GitHub Releases)**：Anthropic 官方编码智能体发版动态与更新日志。
- **`rss-goose-blog` (goose Blog)**：Block 开源自主编程智能体、Coding Harness 跨模型评测与成本优化报告。
- **`rss-openhands-blog` (OpenHands Blog)**：全球开源软件工程智能体 OpenHands 研发与模型后训练实践。
- **`rss-cognition-blog` (Cognition Devin Blog)**：全球首个自主 AI 软件工程师 Devin 官方团队技术分享与实用安全指南。
- **`rss-comfy-blog` (ComfyUI Blog)**：Comfy 官方生成式 AI 架构、单卡实时视频生成工作流实战。
- **`rss-linear-now` (Linear: Now)**：硅谷顶尖工程产品设计团队关于工具演进与团队运作的一线手记。
- **`rss-lovable-blog` (Lovable Blog)**：AI 全栈应用生成平台与代码安全自动扫描机制。
- **`rss-promptarmor` (PromptArmor: Threat Intelligence)**：专攻 WebMCP 安全、AI Gateway 越权与 Prompt 注入的威胁情报库。

#### （4）官方产品变更日志与前沿大模型 (Official Changelogs & Foundation Models)
- **`web-gemini-api-changelog` (Gemini API: 更新日志)**：Google 官方 Gemini API、Computer Use、Live API 与 Antigravity 工具链发版记录。
- **`web-moonshot-kimi-blog` (Moonshot AI: Kimi 官方博客)**：月之暗面 Kimi 大模型长文本演进与开放权重更新。
- **`web-openrouter-announcements` (OpenRouter: Announcements)**：前沿多模型聚合路由、Agent SDK 与常驻智能体构建方案。
- **`rss-platformer` (Platformer)**：Casey Newton 领衔的硅谷核心科技内幕、大厂 AI 商业化困境与生态博弈。

#### （5）全球顶尖科学家、核心极客与领袖人物 (X Search Feeds)
- **`x-jasonwei` (Jason Wei / @_jasonwei)**：思维链（CoT）开创者、OpenAI 核心推理与后训练研究员。
- **`x-percyliang` (Percy Liang / @percyliang)**：斯坦福大学 CRFM 主任、HELM 大模型评测标准发起人。
- **`x-pieterabbeel` (Pieter Abbeel / @pabbeel)**：UC Berkeley 强化学习与机器人学习先驱、Covariant 联创。
- **`x-awnihannun` (Awni Hannun / @awnihannun)**：Apple MLX 框架作者、端侧机器学习与模型高效推理专家。
- **`x-pliny-the-liberator` (Pliny the Liberator / @elder_plinius)**：全球知名 AI 红队攻防与 Prompt 越狱安全研究员。
- **`x-santiago` (Santiago / @svpino)**：知名机器学习与 Agent 架构实战教学导师。
- **`x-swyx` (swyx / @swyx)**：Latent Space 播客主理人、AI Engineer 开发者大会发起人。
- **`x-natfriedman` (Nat Friedman / @natfriedman)**：前 GitHub CEO、AI Grant 发起人、Andromeda 算力集群投资人。
- **`x-guillermo-rauch` (Guillermo Rauch / @rauchg)**：Vercel CEO、Next.js 与 Vercel AI SDK 架构推动者。
- **`x-addyosmani` (Addy Osmani / @addyosmani)**：Google Chrome 工程副总裁、前端系统与 Agent 协作探索者。
- **`x-alexeheath` (Alex Heath / @alexeheath)**：The Verge 资深副主编、Command Line 专栏主理人，一线 AI 独家深度报道。
- **`x-adocomplete` (Ado Kukic / @adocomplete)**：Anthropic 资深开发者布道师，Claude Code 与提示词工程一线实践者。
- **`x-khazix0918` (数字生命卡兹克 / @khazix0918)**：国内知名生成式 AI 实战极客、视频模型探索先锋。
- **`x-aiwarts` (卡尔的AI沃茨 / @aiwarts)**：图像与多模态模型深度实测、高级提示词工程先锋。
- **`x-mistralai` (Mistral AI / @mistralai)**：欧洲开源 AI 旗舰团队官方动态与开放权重发布。

### 3. 数据与合规性指标
- **总信源库容量**：`quantara/industry/sources.json` 扩充至 **492 个**（比对前为 455 个，净增 37 个）；
- **AIHOT 示范信源**：`AIHOT-main/industry/sources.json` 同步扩充至 **58 个**；
- **配置合法性校验**：100% 通过 `packages/backend/src/sources/config-keys.ts` 架构断言，无多余非法字段，保证采集内核零崩溃。
