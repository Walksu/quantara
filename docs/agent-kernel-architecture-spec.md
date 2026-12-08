# Quantara 原生 Agent 内核架构与萃取设计规范 (Native Agent Kernel Specification)

> **文档状态**：规划定稿 · 待实施（Architectural Blueprint · Ready for Future Implementation）  
> **核心战略**：**拒绝拼凑外挂，纯血原生吸纳（Native Ingestion）** —— 萃取开源优秀 Agent（DeepSeek `dsh` 与 `nanobot`）的内核精髓，直接以原生 TypeScript 重构融入 Quantara 代码库，使 Quantara 原生具备自主智能体（Agentic）决策与调研能力。  
> **运行原则**：**双速混合引擎（Dual-Core Hybrid Engine）** —— 90% 流量维持超轻量流水线 + 10% 关键争议与商业资产由原生 Agent 深入求证。

---

## 目录
1. [战略定位：为什么拒绝“外部拼凑”与“进程外挂”](#一战略定位为什么拒绝外部拼凑与进程外挂)
2. [总体架构：Quantara 原生双速引擎拓扑](#二总体架构quantara-原生双速引擎拓扑)
3. [开源资产萃取与映射矩阵 (dsh & nanobot)](#三开源资产萃取与映射矩阵-dsh--nanobot)
4. [Quantara 内置 Agent 模块目录与文件拓扑](#四quantara-内置-agent-模块目录与文件拓扑)
5. [核心调度引擎实现设计 (TypeScript Native ReAct)](#五核心调度引擎实现设计-typescript-native-react)
6. [原生工具箱规范 (Web 搜索、网页正文提取与库内检索)](#六原生工具箱规范-web-搜索网页正文提取与库内检索)
7. [专精业务特工契约 (Fact-Checker & Synthesizer)](#七专精业务特工契约-fact-checker--synthesizer)
8. [成本熔断、队列隔离与数据库设计](#八成本熔断队列隔离与数据库设计)
9. [落地实施路线图 (Roadmap)](#九落地实施路线图-roadmap)

---

## 一、战略定位：为什么拒绝“外部拼凑”与“进程外挂”

在考察了开源优秀智能体项目（DeepSeek 官方的 `dsh` 与港大开源的 `nanobot`）后，系统排除了传统的“开独立端口 / 跑 Python 子进程”的伴生外挂方案：

| 维度 | 传统外挂方案 (Sidecar / Subprocess) | **Quantara 纯血原生吸纳方案 (Native Ingestion)** |
| :--- | :--- | :--- |
| **架构形态** | Quantara 宿主 + 外部独立的 Python/其他进程 | **100% 运行于 Quantara 自身 Node.js 进程内存中** |
| **端口与网络** | 必须开放本地 8000/其他端口或维持 IPC 管道 | **零外部端口、零 IPC 开销，纯内存函数级调用** |
| **环境依赖** | 必须安装并维护两套运行环境（Node 24 + Python 3.11+ pip） | **单一技术栈（纯 TypeScript / Node 24），零额外运维负担** |
| **配置一致性** | 容易出现两套 `.env`、两套 API Key 和模型状态不同步 | **共享单一 `.env` 与 Quantara 现有动态模型切换后台** |
| **代码演进** | 受制于外部上游框架的破坏性更新与冗余包依赖 | **完全自主可控，只保留核心逻辑，代码纯净、无任何外部框架包袱** |

> **核心结论**：不把外部项目当成独立服务去跑，而是将它们经过实战检验的 **“状态机循环、工具调度机制、搜索引擎重排算法、网页去噪规则”** 提取并转化为 Quantara 原生的 TypeScript 模块。

---

## 二、总体架构：Quantara 原生双速引擎拓扑

系统绝不进行盲目的“全量 Agent 化”（那会导致 Token 账单失控与 10 倍延时），而是严格实行**双速混合引擎**：

```mermaid
flowchart TD
    Raw[海量信源定时抓取 每日数千篇] --> FastLane[工兵流水线 Fast Lane 纯TS确定性状态机]
    
    subgraph FastLane [工业级高吞吐确定性流水线 (90% 流量)]
        P1[正则与关键词预筛选 Prefilter] --> P2[单次轻量打分 Base Score]
        P2 --> P3[结构特征提取]
        P3 --> P4[快速中文摘要 Summarize]
    end
    
    P2 -- "确定入选 (>=76分) 或 明确无关 (<50分)" --> DirectPub[直接入库发布 / 归档]
    
    P2 -- "触发升级准入: 临界高潜争议 / 证据缺失重大短讯" --> EscalationGate{准入升级阀门}
    
    EscalationGate -- "放行 (<= 10% 流量)" --> NativeAgentCore[Quantara 原生内置 Agent 内核]
    
    subgraph NativeAgentCore [Quantara 原生内置 Agent 模块 (packages/backend/src/agent)]
        direction TB
        Loop[原生 ReAct 步进引擎 (源自 dsh 精简内核)] --> Scheduler[工具调度与流式解析器]
        
        Scheduler <--> Tools[原生工具箱 (源自 nanobot 工具思想)]
        subgraph Tools
            T1[全网搜索 tool_web_search]
            T2[深度正文抓取 tool_page_fetcher]
            T3[库内历史交叉检索 tool_history_lookup]
        end
        
        Scheduler --> TraceRecord[思考轨迹与证据链记录]
    end
    
    NativeAgentCore --> Verdict[输出事实核查研判 / 深度研报推敲]
    Verdict --> Database[(PostgreSQL agent_tasks / agent_traces)]
    Database --> FrontendBadge[前台打上 '深度求证完成' 专属徽章与证据源]
```

---

## 三、开源资产萃取与映射矩阵 (dsh & nanobot)

我们从 `dsh` 和 `nanobot` 中分别萃取它们最擅长的部分，取长补短：

```
┌─────────────────────────────────────────────────┐
│     DeepSeek Harness (dsh)                      │
│     [纯 TypeScript 编写，工业级架构]              │
│     • agent-loop: 步进生命周期与轮次状态机         │──── 萃取 ───┐
│     • tool-calls: 并发调度流水线与参数解析         │            │
│     • system-prompt: 分段式动态提示词装配          │            │
└─────────────────────────────────────────────────┘            │
                                                               ▼
┌─────────────────────────────────────────────────┐   ┌───────────────────────────────┐
│     nanobot (HKUDS)                             │   │   Quantara 原生 Agent 模块    │
│     [实战工具集与提示词工程]                      │   │   (packages/backend/src/agent)│
│     • tools/search.py: 搜索降级/结果清洗算法      │───▶│   • 纯 TypeScript 实现         │
│     • tools/web.py: 深度正文抽取与 HTML 降噪     │   │   • 零 Python 依赖            │
│     • runner.py: 严苛的事实核查防幻觉 Prompt      │   │   • 深度贴合现有业务流         │
└─────────────────────────────────────────────────┘   └───────────────────────────────┘
```

### 1. 从 DeepSeek `dsh` 中萃取的内核机制：
- **`dsh/packages/core/agent-loop/src/agent.ts`**：
  - 萃取其步进循环引擎，将复杂的生命周期精简为极简的 `StepMachine`（Thought $\rightarrow$ Tool Call $\rightarrow$ Observation $\rightarrow$ Reflection）；
- **`dsh/packages/core/agent-loop/src/tool-calls.ts`**：
  - 萃取其模型工具调用解析与异常截获逻辑，保证即使模型吐出畸形 JSON 或工具超时，循环也能优雅捕获并告知模型修正。

### 2. 从 `nanobot` 中萃取的工具与业务算法：
- **`nanobot/agent/tools/search.py`**：
  - 萃取其搜索引擎降级策略（支持 Tavily / SearXNG / Google / Bing），以及将多页搜索结果进行去重、广告过滤与文本片段重排的算法；
- **`nanobot/agent/tools/web.py`**：
  - 萃取其网页抓取后的正文纯化规则，结合 Quantara 已有的 `@types/turndown` 和 `sanitize-html`，将抓取的 HTML 净化为干净的 Markdown；
- **`nanobot/agent/runner.py`**：
  - 萃取其“避免过度联想、强制核对时间线与引用源”的高约束 System Prompt 契约。

---

## 四、Quantara 内置 Agent 模块目录与文件拓扑

所有代码原生坐落在 Quantara 的 `packages/backend/src/agent/` 中，与现有 backend 服务完全同根同源：

```
quantara/packages/backend/src/agent/
├── index.ts                      # 模块统一对外导出入口
│
├── kernel/                       # 【内核调度层 · 源自 dsh 精简】
│   ├── types.ts                  # Agent 任务、步进、工具调用类型定义
│   ├── loop.ts                   # 核心 ReAct 步进状态机 (Step Machine)
│   ├── scheduler.ts              # 工具执行分发器与超时熔断器
│   └── context.ts                # 上下文组装、Token 计数与滑动窗口
│
├── tools/                        # 【工具实现层 · 源自 nanobot 逻辑】
│   ├── registry.ts               # 工具定义契约与 Schema 校验 (Zod)
│   ├── search.ts                 # 全网多引擎搜索工具 (Tavily/SearXNG/Google)
│   ├── fetch.ts                  # 深度网页抓取与 Markdown 清洗工具
│   └── history.ts                # Quantara 本地库历史文章与实体交叉检索工具
│
├── personas/                     # 【专精特工角色 · 业务落地层】
│   ├── fact-checker.ts           # 调查特工：针对短讯与重大传闻的多方求证
│   └── synthesizer.ts            # 智库主编特工：针对 PRO 内参和研报的深度推敲
│
└── storage/                      # 【数据沉淀与回溯】
    └── traces.ts                 # 写入 PostgreSQL agent_tasks / agent_traces
```

---

## 五、核心调度引擎实现设计 (TypeScript Native ReAct)

在 `packages/backend/src/agent/kernel/loop.ts` 中，使用最纯净的 TypeScript 实现无锁、可控的步进循环：

```typescript
export interface AgentRunOptions {
  taskId: string;
  maxSteps?: number;           // 默认最多 4 轮迭代（刚性熔断）
  tokenCap?: number;           // 默认最多 25,000 tokens
  timeoutMs?: number;          // 默认单任务最多 45,000 ms
}

export async function runAgentLoop<TResult>(
  personaPrompt: string,
  taskGoal: string,
  tools: AgentTool[],
  options: AgentRunOptions
): Promise<AgentExecutionResult<TResult>> {
  const context: Message[] = [
    { role: "system", content: personaPrompt },
    { role: "user", content: taskGoal }
  ];

  let currentStep = 0;
  const maxSteps = options.maxSteps ?? 4;
  const traces: StepTrace[] = [];

  while (currentStep < maxSteps) {
    currentStep++;

    // 1. 调用 Quantara 现有模型抽象层 (OpenAI/DeepSeek/GLM)
    const response = await callDynamicLlm({
      messages: context,
      tools: tools.map(t => t.definition),
      temperature: 0.2, // 调查求证使用低温以保证严谨
    });

    // 2. 检查模型是否完成了最终研判 (无工具调用，直接输出结论)
    if (!response.toolCalls || response.toolCalls.length === 0) {
      return {
        success: true,
        iterations: currentStep,
        finalOutput: parseFinalVerdict<TResult>(response.content),
        traces
      };
    }

    // 3. 执行工具调用 (源自 dsh 的容错流水线调度)
    for (const call of response.toolCalls) {
      const tool = tools.find(t => t.name === call.function.name);
      const output = tool
        ? await executeWithTimeout(tool, call.function.arguments, 10000)
        : { error: `Tool ${call.function.name} not found` };

      // 4. 将工具返回作为 Observation 压入上下文，供下一步反思
      context.push({ role: "assistant", tool_calls: [call] });
      context.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
      traces.push({ step: currentStep, tool: call.function.name, input: call.function.arguments, output });
    }
  }

  // 超过最大步数仍未结束，强制触发基于现有证据的 Fallback 研判
  return fallbackVerdictFromTraces(traces);
}
```

---

## 六、原生工具箱规范 (Web 搜索、网页正文提取与库内检索)

### 1. 全网搜索工具 (`tools/search.ts`)
- **吸收 `nanobot` 逻辑**：
  - 支持多引擎切换（优先使用专为 LLM 设计的 Tavily / SearXNG，兼顾 SerpAPI）；
  - 自动将搜索结果格式化为极简证据结构：`{ title, url, snippet, publishedDate }`；
  - 自动过滤垃圾营销站点（如内容农场、SEO 垃圾站）。

### 2. 网页深度解析工具 (`tools/fetch.ts`)
- **吸收 `nanobot` 逻辑**：
  - 当通过搜索发现关键证据链接（如官方博客、GitHub PR、外媒深度独家）时，抓取完整正文；
  - 使用 `@types/turndown` + `sanitize-html` 去除脚本、样式与无用标签，保留标题、段落与代码块；
  - 文本截断与关键段抽取（单个网页正文限制在 3,000 字以内，避免撑爆上下文）。

### 3. 本地库内历史交叉检索 (`tools/history.ts`)
- **Quantara 独有优势**：
  - 直接调用现有 PostgreSQL 检索本站过去收录的相关文章；
  - 检查该公司或项目此前是否有过类似动态，防止将炒冷饭或旧闻误判为新突破。

---

## 七、专精业务特工契约 (Fact-Checker & Synthesizer)

### 1. 调查特工 (Fact-Checker Agent)
- **专职场景**：针对“字数小于 500 字，但信源高等级（T1 / 社交媒体突发）且分数在 60~75 分临界线”的重大短讯。
- **目标契约**：
  1. 识别核心实体与动作声明（如“团队离职”、“被收购”、“核心架构重构”）；
  2. 检索外媒与当事人公开渠道；
  3. 给出真实度评级（`Confirmed` 权威确认 / `Plausible` 证据充分 / `Unverified` 仍存疑 / `Debunked` 已辟谣）；
  4. 产出一段 150 字的“背景与核心求证结论”，随文章一同存入前台展示。

### 2. 智库主编特工 (Synthesizer Agent)
- **专职场景**：针对 PRO 商业周刊、高管智囊团议题和年度白皮书编写。
- **目标契约**：
  1. 读取本周 85 分以上核心动态与优质访谈实录；
  2. 启动批判反思：从“商业落地壁垒”、“技术炒作水分”两个维度进行反驳；
  3. 产出麦肯锡级别的深度行业洞察与行动建议。

### 3. 闲时存疑复核特工 (Idle Epistemic Verifier) 与零代码篡改安全红线

- **专职场景**：针对初审时因“全网信息孤证、官方尚未公开回应、第二方证据不足”而被暂时标记为 `UNVERIFIED`（仍存疑 / 待定）的短讯与重大声明。
- **执行时机**：利用 Worker 闲时定时队列（每日业务低谷期 `01:30`, `05:30`, `13:30` Asia/Shanghai 自动唤醒），避免在高峰期抢占常规资讯采集与前台流量。
- **工具授权**：特许该特工调用系统内建的网络爬虫与网页提取器（`web_fetch`、`web_search`、`db_lookup`），深入追踪目标媒体最新进展、官方博客澄清或 GitHub 提交动态，尝试将“存疑待定”消除并晋升为 `CONFIRMED`（权威确证）或 `DEBUNKED`（已被辟谣）。
- **绝对安全红线与防篡改硬护栏 (Zero-Code-Mutation Guardrails)**：
  1. **【核心代码绝对禁触】**：严禁赋予该 Agent 任何修改代码（如 `.ts`、`.js`、`.sql`、`.json`、`package.json`）、修改配置文件或触碰宿主机文件系统的工具或权限。
  2. **【纯只读白名单断言 (`assertAgentReadOnlySafety`)】**：内核强制对注入特工的工具箱进行静态与运行时白名单校验，工具集严格限制在只读爬虫与检索工具；任何包含写文件、Shell 执行或 Git 提交的工具调用将直接触发 `SECURITY_VIOLATION` 异常并立即熔断任务。
  3. **【审计与状态受控回写】**：特工执行产物仅被受控地回写为数据库业务状态元数据（`fact_check_status`、`fact_check_summary`、`evidence_sources`）与审计轨迹日志（`agent_traces`），核心系统逻辑与工程代码 100% 保持只读不可变。

---

## 八、成本熔断、队列隔离与数据库设计

### 1. 四重刚性防炸熔断
1. **准入门槛刚性卡死**：日均数千篇抓取中，严格限制 $\le 5\%$（50~100 篇）能触发 Agent；
2. **步数硬顶**：单次任务严卡 $\le 4$ 轮循环；
3. **单任务 Token 预算**：输入+输出累计上限 25,000 tokens；
4. **超时熔断**：单任务 45 秒超时强制终止，退回 Fast Lane 初评。

### 2. 队列与并发隔离
- 在现有 `pg-boss` 中新开专用队列 `agent.deep_research`；
- 配置 `localConcurrency: 2`，保证 Agent 任务在后台平稳消费，绝对不争抢前台文章极速入库的常规线程。

### 3. 数据库持久化扩展表 (`agent_tasks` & `agent_traces`)
```sql
CREATE TABLE IF NOT EXISTS agent_tasks (
  id BIGSERIAL PRIMARY KEY,
  article_id VARCHAR(64) REFERENCES articles(id) ON DELETE CASCADE,
  purpose VARCHAR(64) NOT NULL,            -- 'fact_check' | 'pro_synthesis'
  status VARCHAR(32) NOT NULL DEFAULT 'running',
  iterations INT NOT NULL DEFAULT 0,
  total_tokens INT NOT NULL DEFAULT 0,
  final_verdict JSONB,                     -- 最终证据链与核查结论
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS agent_traces (
  id BIGSERIAL PRIMARY KEY,
  task_id BIGINT NOT NULL REFERENCES agent_tasks(id) ON DELETE CASCADE,
  step_index INT NOT NULL,
  thought TEXT,                            -- 思考过程
  tool_name VARCHAR(64),                   -- 调用的工具
  tool_input JSONB,
  tool_output JSONB,
  latency_ms INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_traces_task ON agent_traces(task_id, step_index);
```

---

## 九、落地实施路线图 (Roadmap)

当未来正式启动该方案时，严格按以下三阶段渐进推进：

| 阶段 | 交付目标 | 核心工作 | 交付标志 |
| :--- | :--- | :--- | :--- |
| **阶段一：原生内核与搜索工具落地** | 极简单特工闭环 | • 在 `packages/backend/src/agent` 实现 ReAct 步进内核<br>• 实现 `tool_web_search` 与 `tool_page_fetcher` 原生 TS 工具 | 跑通单条测试短讯的全网求证 |
| **阶段二：流水线准入与前台透出** | 事实核查特工全面接管短讯 | • 配置 `shouldEscalateToAgent` 准入阀门<br>• 将证据链沉淀入库，前台增加专属核查徽章与证据源卡片 | 争议短讯误杀率降低 70% |
| **阶段三：PRO 商业资产智能汇编** | 智库主编特工赋能高阶变现 | • 接入 PRO 周刊与白皮书汇编流程<br>• 引入批判反思与多方推演 | PRO 会员内参具备顶尖研报深度 |

---

> **结语**：本规范确立了“吸纳内核精神、纯 TypeScript 原生自研”的顶级工程路线。后续启动实施时，无需引入任何 Python 进程或外部框架，直接依照本规范目录分步编写代码即可。
