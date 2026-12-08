# Quantara 原生 Agent 双核驱动规格书：全网雷达与访谈智库
> **版本**：v1.0.0 · 架构蓝图  
> **目标**：彻底颠覆被动搬运模式，以原生 Agent 驱动 **【主动选题雷达】** 与 **【长程访谈深度穿透】**，构建具备极高商业壁垒的自动化科技智库。  
> **状态**：定稿待实施（遵循“先文档后编码”最佳工程规范）

---

## 一、 战略转向背景与核心使命

### 1.1 痛点诊断：为什么“边缘短文核查”不是好方案？
在初期技术探索中，Agent 被设想为“对 60~75 分且篇幅过短的新闻进行事实核查”。但经过深度推演，该定位存在明显局限：
1. **产品感知边缘化**：用户消费科技内参是为了获取**高浓度增量认知**，而非看平台在边缘短讯上打补丁。
2. **算力价值错配**：Agent 的核心优势在于**自主规划、长程检索、复杂多步推理与深度综合成稿**，用来做简单的“真伪二分类”属于严重的算力浪费。
3. **被动“守株待兔”**：依然依赖常规 RSS/社交流的被动喂养，无法建立真正领先全行业的信息差与独家选题。

### 1.2 战略升级：双核 Agent 体系（Dual-Engine Agent Architecture）
Quantara 将正式把此前原生移植并验证完毕的 Node 24 原生 Agent 内核（ReAct 循环、DuckDuckGo 全网搜索、Jina 深度提取、Postgres 本地记忆比对）部署至两大战略主战场：

```
                    ┌────────────────────────────────────────────────────────┐
                    │               Quantara 原生 Agent 双核体系              │
                    └───────────────────────────┬────────────────────────────┘
                                                │
                 ┌──────────────────────────────┴──────────────────────────────┐
                 ▼                                                             ▼
    【核 A：全网雷达·主动选题猎手】                               【核 B：访谈智库·长程对话穿透】
    (Autonomous Topic Hunter)                               (Interview Intelligence Deconstructor)
    • 主动嗅探 GitHub/Hacker News 异动                      • 2 小时英文长访谈外科手术式拆解
    • 识别尚未被媒体报道的底层代码/论文微光                   • 嘉宾人肉背景穿透与技术底蕴画像
    • 自主多轮追溯、源码研判、排查炒作                      • 硬核技术断言全网交叉事实核验
    • 自动化生成《重大技术变量调查通报》                      • 生成带时间轴与代码库直达的交互式专栏
                 │                                                             │
                 └──────────────────────────────┬──────────────────────────────┘
                                                ▼
                                   【自驱知识飞轮 (The Flywheel)】
                                   访谈泄露暗线 ➔ 自动派发雷达特工全网排查
                                   雷达发现爆款 ➔ 自动推送为主理人专访选题
```

---

## 二、 核心架构一：【全网雷达】主动选题猎手规格

### 2.1 监听嗅探触角矩阵（Sensor Network）
猎手特工不依赖传统科技媒体二次报道，而是周期性巡航科技产业的“第一线生产现场”：
1. **GitHub Trending 与实时 Star 激增雷达**：
   - 监听当日/当周 Star 增速异常的开源代码库；
   - 过滤刷星、前端脚手架与泛娱乐项目，聚焦核心基础设施（如推理引擎、显存优化内核、多模态编排、具身智能驱动）。
2. **Hacker News 与前沿社区讨论热度**：
   - 监听高评比（High Comment-to-Point Ratio）技术争议帖；
   - 重点捕获核心架构师、基础模型研发者针对新发论文或技术缺陷的激烈交锋。
3. **Hugging Face / ArXiv 日常异动**：
   - 跟踪非商业大厂团队发布的冷门高分评测模型（打破常规主流排行者）。

### 2.2 四阶段自主调查状态机（Radar State Machine）

```mermaid
stateDiagram-v2
    [*] --> SignalScout: 定时巡航触发 (Cron 每日 2~3 次)
    SignalScout --> CandidateFilter: 捕获异常信号 (如 GitHub 异动库)
    CandidateFilter --> [*]: 过滤常规工具/商业通稿
    CandidateFilter --> DeepInvestigate: 准入判定 (具备技术突破潜力)
    
    state DeepInvestigate {
        [*] --> CodeAnalysis: web_fetch 抓取 README 与核心源码
        CodeAnalysis --> CommunityCheck: web_search 检索推特/社区爆发源头
        CommunityCheck --> MemoryLookup: db_lookup 比对 Quantara 90天知识库查重
        MemoryLookup --> [*]
    }
    
    DeepInvestigate --> DossierSynthesis: 综合多方证据链
    DossierSynthesis --> Published: 自动生成并入库《重大技术变量调查通报》
    Published --> [*]
```

### 2.3 核心工具调用逻辑与 Prompt 契约
- **特工角色**：`RadarScoutAgent`（资深科技情报分析官与高级开源架构师）。
- **工具调用链**：
  1. `web_fetch`：提取目标代码库的 README、`requirements.txt` / `package.json`，分析其依赖架构；
  2. `web_search`：搜索核心作者姓名、推特原帖：“Why is [Project] trending?”；
  3. `db_lookup`：执行向量与关键词搜索，查明过去 90 天内该技术路线的演进历史。
- **输出成果产物结构（Dossier Schema）**：
  ```typescript
  export interface TopicInvestigationDossier {
    topicId: string;
    headlineZh: string;               // 破局点标题 (如: "突破 KV-Cache 显存墙：某团队开源混合显存调度内核")
    signalSource: {                   // 信号源
      type: "github" | "hackernews" | "arxiv";
      url: string;
      originalMetrics: string;        // 如: "6小时狂增 1,200 Stars"
    };
    breakthroughCore: string;          // 核心技术创新点剖析 (300~500字)
    whyNow: string;                   // 为什么在今天爆发 (如被某大佬推特转发，或解决了特定显卡痛点)
    benchmarkClaims: string | null;   // 真实跑分与硬件测试指标
    industryImpact: string;           // 对行业上下游的潜在冲击与技术选型建议
    relatedRepositories: string[];    // 核心源码仓库与依赖
    investigationConfidence: number;  // 置信度 (0~1)
  }
  ```

---

## 三、 核心架构二：【访谈智库】长程对话深度穿透规格

### 3.1 业务重塑：从“简单摘要”到“专家级立体研报”
传统大模型摘要在处理 2 小时长访谈时有致命缺陷：丢失真实细节、忽略语境、无法验证嘉宾口嗨。
Agent 介入后，将对整期长录音转录文本实施 **三层外科手术式解构**：

```
[原始长文本 / 播客转录稿 (20,000 ~ 40,000 字)]
                     │
                     ▼
  ┌──────────────────────────────────────────────────┐
  │  第一层：受访人技术底蕴画像 (Lineage Grounding)  │
  └──────────────────┬───────────────────────────────┘
                     │ 自动调用 web_search 检索学者背景、前司经历、投资机构
                     ▼
  ┌──────────────────────────────────────────────────┐
  │  第二层：硬核断言事实交叉核验 (Claim Fact-Check)  │
  └──────────────────┬───────────────────────────────┘
                     │ 提取争议性论点 ➔ 抓取论文/代码库 ➔ 标注【主理人穿透批注】
                     ▼
  ┌──────────────────────────────────────────────────┐
  │  第三层：交互式研报与时间轴构建 (Annotated Dossier)│
  └──────────────────────────────────────────────────┘
                     │ 生成：3大底层认知、冷门论文直达、代码库链接、商业决策推演
                     ▼
            [入库展示为 PRO 独家专栏]
```

### 3.2 三层穿透技术规范细节

#### 第一层：嘉宾人肉背景穿透（Lineage Grounding）
- **操作流程**：
  - Agent 从文本中提取受访人姓名及所属组织；
  - 自主检索维基百科、Google Scholar、GitHub Profile、Crunchbase；
- **产出成果**：
  - 自动在访谈顶部生成“30 秒速览受访人技术分量”卡片：
    - *“受访人张某：前 DeepMind AlphaGo 核心算法组成员，后创办 XXX 专注于稀疏注意力机制，公司获 Sequoia 领投 $30M。”*

#### 第二层：争议论点事实交叉核验（Claim Fact-Check & Benchmarking）
- **操作流程**：
  - Agent 遍历转录文本，识别具有**排他性、极端对比或重大性能宣称**的断言；
  - *案例*：嘉宾称：“我们在 70B 模型上实现了零损耗的 FP4 量化，业内尚属首例。”
  - Agent 自主触发 DuckDuckGo 与 Jina Reader 搜索近 3 个月顶会论文与开源评测；
- **产出成果**：
  - 在网页右侧或正文嵌入 **【💡 主理人 Agent 穿透批注】**：
    - *“核验说明：该团队确实在 GitHub 发布了对应分支，但在多轮长上下文推理中显存带宽利用率仍有待验证。建议技术选型保持观察。”*

#### 第三层：时间轴与知识实体直达（Knowledge Graph Anchoring）
- **操作流程**：
  - 自动抓取受访人随口提到的冷门技术名词（如 FlashDecoding++、Chunked-Prefill）、未标明出处的学术论文代号；
  - Agent 将其解析为标准化 ArXiv 链接与 GitHub 源码仓库；
- **产出成果**：
  - 用户在阅读访谈图文时，每一个技术点均带有可点击的官方直达气泡。

---

## 四、 双核联动机制：自动化情报自驱飞轮（The Synergy Flywheel）

全网雷达与访谈智库不是孤立运行的，两者在底层形成一个自我迭代的生产飞轮：

```mermaid
flowchart LR
    A["长访谈深度穿透"] -->|"嘉宾随口透露未公开项目/新论文"| B["生成线索 (Lead Trigger)"]
    B --> C["全网雷达猎手 Agent"]
    C -->|"自主抓取源码/排查讨论"| D["产出《重大技术变量通报》"]
    D -->|"积累高潜项目/领军科学家"| E["Quantara 核心智库库"]
    E -->|"推荐为下一期专访人选"| A
```

1. **暗线嗅探闭环**：
   顶级创始人在播客中往往会无意识透露前沿线索（例如：“我们最近关注到某大学开源的微内核”）。访谈 Agent 提炼出这个 Signal 后，**直接给雷达 Agent 派发工单**，雷达特工随即接管并全网深挖，在主流媒体反应过来前完成首发报道。
2. **选题反哺闭环**：
   雷达特工连续多日监测到某个开源架构频频异动，系统自动将该项目的核心作者列为“访谈专栏待邀约名单”，反哺内容团队。

---

## 五、 数据结构演进设计（Database Schema Extensions）

为支撑上述双核能力，数据库将进行轻量化优雅扩展（新增两张专精表）：

```sql
-- 1. 全网雷达调查记录表 (radar_investigations)
CREATE TABLE IF NOT EXISTS radar_investigations (
  id TEXT PRIMARY KEY,
  signal_type TEXT NOT NULL,                   -- 'github_trending' | 'hn_hot' | 'arxiv_breakthrough'
  signal_source_url TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scouting',    -- 'scouting' | 'investigating' | 'published' | 'dropped'
  dossier_json JSONB,                          -- 完整研报结构体
  agent_traces JSONB,                          -- ReAct 多轮推演全过程轨迹
  published_article_id TEXT REFERENCES articles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. 访谈深度解构批注表 (interview_annotations)
CREATE TABLE IF NOT EXISTS interview_annotations (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  timestamp_seconds INT,                       -- 对话发生时间点 (秒)
  claim_text TEXT NOT NULL,                    -- 嘉宾原始争议/重大断言
  verification_status TEXT NOT NULL,           -- 'verified' | 'disputed' | 'unsupported' | 'noted'
  curator_note TEXT NOT NULL,                  -- Agent 撰写的深度穿透批注与行业对照
  reference_links JSONB,                       -- 论文与源码直达链接 Array<{ title, url }>
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 六、 资源配额与成本安全阀（Production Guardrails）

| 维度 | 控制策略 | 设计目的 |
| :--- | :--- | :--- |
| **雷达巡航频次** | 每 8 小时触发一次（每日 3 次），每次最多挑选 Top 3 异动线索立项 | 杜绝垃圾选题，避免 Token 滥用 |
| **单任务 ReAct 轮数** | 严格限制 `<= 5 轮`（搜索最多 3 次，网页抓取最多 2 次） | 防死循环，单次调查耗时控制在 30 秒以内 |
| **访谈穿透并发** | 访谈属于低频大任务，单任务最大并发固定为 `1`，限制在 Worker 夜间空闲时段运行 | 保护外网代理稳定性与主机内存 |
| **Prompt 隔离沙箱** | 抓取外部 GitHub README / 评论内容严格附带 `[External Content]` 安全隔离头 | 彻底防范 Prompt 越狱与指令劫持 |

---

---

## 七、 实施推进与落地交付记录（All Phases Completed）

系统遵循最严谨的生产工程规范全量落地并交付：

1. **数据库迁移就绪 (Migrations Complete)**：
   - `0054_agent_radar.sql`：建立 `radar_investigations` 核心调查表；
   - `0055_radar_library_integration.sql`：支持方式 B 深度研报直接沉淀至普通草稿文库（`articles`，标记 `is_radar_sourced`）；
   - `0056_agent_interview_intelligence.sql`：扩展 `interviews.guest_lineage_json`，建立 `interview_annotations` 批注表与 `radar_leads` 暗线工单表。

2. **特工角色与 ReAct 引擎 (Persona & Engine Complete)**：
   - `packages/backend/src/agent/personas/radar-hunter.ts`：全网雷达选题猎手特工（5 阶段深度研报）；
   - `packages/backend/src/agent/personas/interview-deconstructor.ts`：访谈智库首席穿透特工（三层外科手术式立体解构与容错解析）；
   - `packages/backend/src/agent/interviews/runner.ts`：批注待审落库、人工审批流转与雷达暗线派发引擎。

3. **双核联动自驱飞轮 (Synergy Flywheel Complete)**：
   - 访谈解构捕获的重大技术暗线自动生成 `radar_leads` 待办工单；
   - 管理后台支持一键【派发至雷达猎手】，自动转换为 `CandidateSignal` 启动雷达猎手完成深度调查成稿；
   - 研报自动以待审草稿存入文库，实现“长访谈暗线 ➔ 雷达自动深挖 ➔ 深度独家研报”的全自动自驱闭环。

4. **人机协同与前后台视觉交付 (UI/UX & Human-in-the-Loop Complete)**：
   - **严格视觉规范**：100% 肃清 `🚀`、`🔥` 等低俗震惊体与花哨 emoji，保持沉稳专业科技智库质感；
   - **前台详情页**：呈现【受访专家技术谱系卡】与【主理人穿透批注 Rail】（时间戳标签、原文引述、核验徽章、直达依据）；
   - **管理后台**：支持一键启动特工解构、谱系微调、批注一键审批/驳回、雷达暗线派发；
   - **全仓质量验证**：全仓 TypeScript 类型检查 0 错误；端到端集成测试（`agent-interview.test.ts`、`agent-radar.test.ts`、`agent-fact-check.test.ts`）100% 绿灯通过。
