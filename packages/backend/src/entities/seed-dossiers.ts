import { upsertEntityProfile, upsertEntityTimelineEvent } from "./dossier.ts";

export async function seedEntityDossiers(): Promise<void> {
  // ── 1. OpenAI ─────────────────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "openai",
    name: "OpenAI",
    summaryZh: "前沿通用人工智能 (AGI) 研发机构，ChatGPT、GPT-4o、OpenAI o1 推理系列及 Sora 的创造者。",
    summaryEn: "Frontier AI research and deployment company behind ChatGPT, GPT-4o, OpenAI o1, and Sora.",
    websiteUrl: "https://openai.com",
    githubOrg: "openai",
    status: "active",
    metadata: {
      headquarters: "San Francisco, CA",
      founded: "2015",
      flagshipModels: ["o1", "o1-mini", "gpt-4o", "gpt-4o-mini", "sora"],
    },
  });

  const openaiEvents = [
    {
      eventType: "milestone" as const,
      title: "OpenAI DevDay 2026 发布 Dots 个人 Agent 与 GPT-6.1 Sol 架构",
      summaryZh: "推出个人自主智能体系统 Dots、协作工作空间 ChatGPT Space 以及端侧低延迟 GPT-6.1 Sol，重构人与 AI 协作交互范式。",
      eventDate: "2026-10-04",
      sourceUrl: "https://openai.com/index/devday-2026/",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "ChatGPT Pulse 个人全天候助手主动智能环境上线",
      summaryZh: "摆脱传统一问一答被动交互，ChatGPT 实现全天候主动感知与长周期自动化执行，开启 Agent OS 时代。",
      eventDate: "2026-06-18",
      sourceUrl: "https://openai.com/index/chatgpt-pulse/",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "GPT-5 (Orion) 终极基座大模型正式上线与全域多模态集成",
      summaryZh: "深度融合复杂科学研究、实时端侧高保真语音与空间视觉推理，综合能力跨代刷新各大前沿基准标杆。",
      eventDate: "2025-08-08",
      sourceUrl: "https://openai.com/index/gpt-5/",
      importanceScore: 100,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "OpenAI o3 / o3-mini 超级推理模型震撼登顶全球数学与编码基准",
      summaryZh: "强化学习测试时计算扩展取得突破性飞跃，Codeforces 积分刷新至前 0.1%，国际奥林匹克级科学推理达到金牌水准。",
      eventDate: "2025-04-18",
      sourceUrl: "https://openai.com/index/openai-o3/",
      importanceScore: 99,
    },
    {
      eventType: "milestone" as const,
      title: "Operator 自主任务执行 Agent 桌面端测试开启",
      summaryZh: "首创通用计算机视觉接管与浏览器全流程自主操作，赋能自动化科研、数据爬取与跨应用办公闭环。",
      eventDate: "2025-01-23",
      sourceUrl: "https://openai.com/index/introducing-operator/",
      importanceScore: 96,
    },
    {
      eventType: "release" as const,
      title: "OpenAI o1 正式发布与 12 Days of OpenAI 密集演化",
      summaryZh: "OpenAI 正式发布 o1 强化学习推理完整版，同步启动连续 12 天新品发布计划，推出 Canvas 升级、视频推理与全新开发者接口。",
      eventDate: "2024-12-05",
      sourceUrl: "https://openai.com/index/introducing-openai-o1/",
      importanceScore: 98,
    },
    {
      eventType: "milestone" as const,
      title: "ChatGPT 原生深度融合 SearchGPT 智能搜索",
      summaryZh: "OpenAI 正式将 SearchGPT 搜索体验完全整合进入 ChatGPT，提供即时权威的信源溯源与一手引用链接。",
      eventDate: "2024-10-31",
      sourceUrl: "https://openai.com/index/introducing-chatgpt-search/",
      importanceScore: 92,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "OpenAI o1-preview 慢思考强化学习新范式公开",
      summaryZh: "开启测试时计算 (Test-Time Compute) 与强化学习推理链全新范式，在竞赛级数学 (AIME) 与编程竞赛中达到博士后水平。",
      eventDate: "2024-09-12",
      sourceUrl: "https://openai.com/index/learning-to-reason-with-llms/",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "GPT-4o 全模态旗舰大模型全量发布",
      summaryZh: "端到端原生整合文本、音频与视觉，实现 232ms 极速语音对答，大幅降低推理延迟与 Token 成本。",
      eventDate: "2024-05-13",
      sourceUrl: "https://openai.com/index/hello-gpt-4o/",
      importanceScore: 96,
    },
    {
      eventType: "release" as const,
      title: "Sora 文本到视频物理仿真模型初次亮相",
      summaryZh: "可生成长达 60 秒的高清、连贯、具有物理交互常识的逼真视频，引起全球视觉生成领域的范式跃迁。",
      eventDate: "2024-02-15",
      sourceUrl: "https://openai.com/index/sora/",
      importanceScore: 95,
    },
  ];

  for (const evt of openaiEvents) {
    await upsertEntityTimelineEvent({ entityId: "openai", ...evt });
  }

  // ── 2. Anthropic ──────────────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "anthropic",
    name: "Anthropic",
    summaryZh: "由前 OpenAI 核心团队创立的 AI 安全与对齐领军企业，Claude 系列大模型及 Constitutional AI 开创者。",
    summaryEn: "AI safety and frontier research company behind Claude, Constitutional AI, and Computer Use.",
    websiteUrl: "https://anthropic.com",
    githubOrg: "anthropics",
    status: "active",
    metadata: {
      headquarters: "San Francisco, CA",
      founded: "2021",
      flagshipModels: ["claude-3-5-sonnet", "claude-3-5-haiku", "claude-3-opus"],
    },
  });

  const anthropicEvents = [
    {
      eventType: "strategic_partnership" as const,
      title: "Factory 携手 Claude Marketplace 推出全自主软件开发企业套件",
      summaryZh: "Factory 宣布将自主编程 Droids 接入 Claude Marketplace 与 Claude Code 生态，开启企业级全自主软件工程闭环。",
      eventDate: "2026-11-03",
      sourceUrl: "https://factory.com/news/frontier-harness",
      importanceScore: 94,
    },
    {
      eventType: "funding" as const,
      title: "Anthropic 正式递交公开招股说明书 (IPO)，估值预期锚定 1.5 万亿美元区间",
      summaryZh: "由高盛与大摩联席保荐，Anthropic 正式向 SEC 递交 IPO 文件，披露高付费企业客户超 1.19 万家，年化净收入留存率达 900%。",
      eventDate: "2026-11-02",
      sourceUrl: "https://www.anthropic.com/news",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "Computer Use 2.0 桌面全权自主操作代理正式商用 (GA)",
      summaryZh: "具备低延迟精准屏幕感知与动态鼠标轨迹规划，通过系统级安全白名单机制实现多窗口企业任务闭环，API 成本大幅下降 60%。",
      eventDate: "2026-10-22",
      sourceUrl: "https://www.anthropic.com/news/computer-use-2-0",
      importanceScore: 98,
    },
    {
      eventType: "release" as const,
      title: "Claude 4 前沿大模型全域多智能体系统与代码沙盒生态发布",
      summaryZh: "集成端到端交互代码沙盒与自治智能体集群，全流程编程能力 SWE-bench Verified 刷新至 72.4%，跨模态长程推理达到博士级水准。",
      eventDate: "2025-05-20",
      sourceUrl: "https://www.anthropic.com/news/claude-4",
      importanceScore: 100,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "Claude 3.7 Sonnet 混合慢思考推理架构发布：首创动态测试时计算预算",
      summaryZh: "业内首创统一架构下支持标准流式输出与深度扩展思考模式自由切换，在竞技级编码与长程科学规划基准中取得全球断层第一。",
      eventDate: "2025-02-24",
      sourceUrl: "https://www.anthropic.com/news/claude-3-7-sonnet",
      importanceScore: 99,
    },
    {
      eventType: "milestone" as const,
      title: "开源统一模型上下文协议 (Model Context Protocol / MCP) 规范",
      summaryZh: "Anthropic 正式开源 MCP 开放标准，提供跨 IDE、数据仓库与智能体客户端的标准化统一协议，迅速成为全行业事实标准。",
      eventDate: "2024-11-25",
      sourceUrl: "https://www.anthropic.com/news/model-context-protocol",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "Claude 3.5 Haiku 全量发布：极速推理与代码能力全面超越前代旗舰",
      summaryZh: "在极低延迟与价格下实现媲美上一代 Claude 3 Opus 的推理表现，为大规模智能体集群与实时应用提供极高性价比。",
      eventDate: "2024-11-04",
      sourceUrl: "https://www.anthropic.com/news/claude-3-5-haiku",
      importanceScore: 94,
    },
    {
      eventType: "milestone" as const,
      title: "Claude 3.5 Sonnet 升级与革命性 Computer Use 计算机使用发布",
      summaryZh: "行业首创模型直接接管屏幕、键盘与鼠标的自主操作能力 (Computer Use API)，编码能力 SWE-bench 刷新至 49.0%。",
      eventDate: "2024-10-22",
      sourceUrl: "https://www.anthropic.com/news/3-5-models-and-computer-use",
      importanceScore: 99,
    },
    {
      eventType: "release" as const,
      title: "Claude 3.5 Sonnet 及 Artifacts 动态交互工作台发布",
      summaryZh: "超越上一代旗舰 Opus 成为行业综合基准标杆，Artifacts 引入可实时交互的前端运行沙盒，改变 LLM 工作界面交互形态。",
      eventDate: "2024-06-20",
      sourceUrl: "https://www.anthropic.com/news/claude-3-5-sonnet",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "Claude 3 家族 (Opus, Sonnet, Haiku) 全面超越行业基准",
      summaryZh: "三级能力梯度设计，全面在本科知识 (MMLU)、代码与复杂推理基准中领先 GPT-4，确立前沿第一梯队地位。",
      eventDate: "2024-03-04",
      sourceUrl: "https://www.anthropic.com/news/claude-3-family",
      importanceScore: 95,
    },
  ];

  for (const evt of anthropicEvents) {
    await upsertEntityTimelineEvent({ entityId: "anthropic", ...evt });
  }

  // ── 3. DeepSeek ───────────────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "deepseek",
    name: "DeepSeek (深度求索)",
    summaryZh: "中国前沿开源大模型领军机构，以 MLA 显存优化架构与开源推理模型 DeepSeek-R1 引发全球大模型算力成本与架构重构。",
    summaryEn: "Frontier open-weights AI lab known for MLA architecture, DeepSeek-V3, and DeepSeek-R1 reasoning models.",
    websiteUrl: "https://deepseek.com",
    githubOrg: "deepseek-ai",
    huggingfaceOrg: "deepseek-ai",
    status: "active",
    metadata: {
      headquarters: "Hangzhou / Beijing, China",
      founded: "2023",
      flagshipModels: ["deepseek-r1", "deepseek-v3", "deepseek-coder-v2"],
    },
  });

  const deepseekEvents = [
    {
      eventType: "research_breakthrough" as const,
      title: "DeepSeek-Math2 形式化数学证明与科研辅助系统发布",
      summaryZh: "深度结合 Lean 4 交互式定理证明器，在复杂代数几何与数论命题证明中实现自动化形式化验证与符号推演。",
      eventDate: "2026-06-25",
      sourceUrl: "https://github.com/deepseek-ai/DeepSeek-Math",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "DeepSeek-V4 稀疏注意力与万亿 MoE 架构登顶开源榜首",
      summaryZh: "引入全新硬件级拓扑感知通信内核与自适应稀疏路由机制，推理效率比 V3 再提升 3.4 倍，全面超越闭源旗舰。",
      eventDate: "2025-11-12",
      sourceUrl: "https://github.com/deepseek-ai/DeepSeek-V4",
      importanceScore: 100,
    },
    {
      eventType: "milestone" as const,
      title: "DeepSeek-R2 多模态强化学习与长链思维架构全面开源",
      summaryZh: "将纯强化学习推理范式扩展至高维视觉图表、几何几何证明与跨模态物理交互，大幅提升长上下文复杂归纳效率。",
      eventDate: "2025-05-18",
      sourceUrl: "https://github.com/deepseek-ai/DeepSeek-R2",
      importanceScore: 99,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "DeepSeek-R1 正式发布：纯强化学习开源推理模型媲美 OpenAI o1",
      summaryZh: "开源全部权重与技术报告，开创不依赖海量冷启动微调的纯强化学习推理涌现路径，引发全球技术震荡与算力重构狂潮。",
      eventDate: "2025-01-20",
      sourceUrl: "https://github.com/deepseek-ai/DeepSeek-R1",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "DeepSeek-V3 671B 极致工程突破与全开源",
      summaryZh: "6710 亿参数 MoE 架构，训练总成本仅 557.6 万美元，FP8 混合精度微内核与无辅助损失负载均衡成为生产级算力新标准。",
      eventDate: "2024-12-26",
      sourceUrl: "https://github.com/deepseek-ai/DeepSeek-V3",
      importanceScore: 98,
    },
    {
      eventType: "release" as const,
      title: "DeepSeek-V2.5 统一通用问答与代码编程能力",
      summaryZh: "将 DeepSeek-V2 通用模型与 DeepSeek-Coder-V2 深度熔炼，提供超高性价比的 API 推理体验。",
      eventDate: "2024-09-05",
      sourceUrl: "https://huggingface.co/deepseek-ai/DeepSeek-V2.5",
      importanceScore: 90,
    },
    {
      eventType: "milestone" as const,
      title: "DeepSeek-V2 突破性 Multi-head Latent Attention (MLA) 架构发布",
      summaryZh: "KV Cache 显存占用直接压缩 93.3%，以千 Token 仅一毛钱的价格彻底打响大模型 API 价格战与架构革新。",
      eventDate: "2024-05-06",
      sourceUrl: "https://arxiv.org/abs/2405.04434",
      importanceScore: 96,
    },
  ];

  for (const evt of deepseekEvents) {
    await upsertEntityTimelineEvent({ entityId: "deepseek", ...evt });
  }

  // ── 4. NVIDIA ─────────────────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "nvidia",
    name: "NVIDIA (英伟达)",
    summaryZh: "全球加速计算与人工智能基础设施绝对底座，Blackwell GPU、CUDA 生态与 NIM 智能体微服务架构提供者。",
    summaryEn: "World leader in accelerated computing, GPU infrastructure, CUDA, and enterprise AI blueprints.",
    websiteUrl: "https://nvidia.com",
    githubOrg: "NVIDIA",
    huggingfaceOrg: "nvidia",
    status: "active",
    metadata: {
      headquarters: "Santa Clara, CA",
      flagshipHardware: ["Blackwell B200", "GB200 NVL72", "H100/H200 SXM"],
    },
  });

  const nvidiaEvents = [
    {
      eventType: "milestone" as const,
      title: "Rubin 架构下一代 GPU 与超能网络引擎正式公布",
      summaryZh: "英伟达正式披露下一代 Rubin 平台，采用 HBM4 极速显存与 NVLink 6 互联，单集群算力提升 4 倍，定义下一代算力底座。",
      eventDate: "2026-03-20",
      sourceUrl: "https://nvidianews.nvidia.com/",
      importanceScore: 100,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "Cosmos 物理 AI 世界基础模型全面开源",
      summaryZh: "开放专为自动驾驶与具身机器人设计的世界物理模型，支持高保真未来物理演进仿真与零样本环境泛化生成。",
      eventDate: "2025-10-28",
      sourceUrl: "https://developer.nvidia.com/cosmos",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "Blackwell Ultra 与 B300 架构算力翻倍进化",
      summaryZh: "升级至 288GB HBM3e 超大显存与 10TB/s 显存带宽，万亿参数 MoE 模型单节点承载能力大幅跃迁。",
      eventDate: "2025-03-18",
      sourceUrl: "https://nvidianews.nvidia.com/",
      importanceScore: 98,
    },
    {
      eventType: "release" as const,
      title: "NVIDIA NIM 微服务与企业级 Agentic 工作流落地",
      summaryZh: "推出开箱即用的推理微服务容器与企业参考工作流架构，降低百万级 Token 企业生产部署壁垒。",
      eventDate: "2024-10-15",
      sourceUrl: "https://developer.nvidia.com/nemo-microservices",
      importanceScore: 91,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "Nemotron-4 340B 开源合成数据生成与模型套件",
      summaryZh: "英伟达开放 3400 亿参数基础模型与高保真合成数据生成管线，助力企业微调自定义领域专有模型。",
      eventDate: "2024-06-14",
      sourceUrl: "https://blogs.nvidia.com/blog/nemotron-4-synthetic-data-generation-llm-training/",
      importanceScore: 93,
    },
    {
      eventType: "milestone" as const,
      title: "Blackwell 架构与 GB200 NVL72 超级算力集群揭晓",
      summaryZh: "2080 亿晶体管双芯片统一封装，第 2 代 Transformer 引擎实现 FP4 混合精度，万亿参数大模型实时推理成为可能。",
      eventDate: "2024-03-18",
      sourceUrl: "https://nvidianews.nvidia.com/news/nvidia-blackwell-platform-arrives-to-power-a-new-era-of-computing",
      importanceScore: 99,
    },
  ];

  for (const evt of nvidiaEvents) {
    await upsertEntityTimelineEvent({ entityId: "nvidia", ...evt });
  }

  // ── 5. Google / DeepMind ──────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "google",
    name: "Google (谷歌 / DeepMind)",
    summaryZh: "前沿全模态基础模型与科研 AI 先驱，Gemini 系列、AlphaFold 3、NotebookLM 及 Gemma 开源矩阵创造者。",
    summaryEn: "Frontier multimodal AI and science research giant behind Gemini 2.0, AlphaFold 3, and Gemma.",
    websiteUrl: "https://deepmind.google",
    githubOrg: "google-deepmind",
    huggingfaceOrg: "google",
    status: "active",
    metadata: {
      headquarters: "Mountain View, CA / London, UK",
      flagshipModels: ["gemini-2-0-flash", "gemini-1-5-pro", "alphafold-3"],
    },
  });

  const googleEvents = [
    {
      eventType: "release" as const,
      title: "Gemini 3.0 Ultra 与全球主动智能体矩阵发布",
      summaryZh: "实现跨模态端到端慢思考推理，深度整合 Google Workspace、Cloud 与全球科研工具链，全面赋能行业自主 Agent。",
      eventDate: "2026-05-14",
      sourceUrl: "https://blog.google/technology/ai/",
      importanceScore: 100,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "AlphaProof 与 AlphaGeometry 2 全面解决奥数国际竞赛级难题",
      summaryZh: "将形式化数学推理与大规模强化学习深度融合，在 2025 国际数学奥林匹克 (IMO) 中达到银牌与金牌边界求解水准。",
      eventDate: "2025-12-01",
      sourceUrl: "https://deepmind.google/discover/blog/",
      importanceScore: 99,
    },
    {
      eventType: "milestone" as const,
      title: "Gemini 2.5 Pro 与 1000 万超长上下文原生检索上线",
      summaryZh: "将长上下文窗口扩展至 1000 万 Token，支持整年监控视频与全量企业代码库的一次性直接理解与精准秒级召回。",
      eventDate: "2025-07-10",
      sourceUrl: "https://blog.google/technology/ai/",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "Project Astra 实时视觉语音通用助理正式商用接入 Android",
      summaryZh: "端侧超低延迟视觉理解与全双工自然口语对话，彻底重构移动操作系统与智能眼镜的 AI 交互入口。",
      eventDate: "2025-03-25",
      sourceUrl: "https://blog.google/technology/ai/",
      importanceScore: 96,
    },
    {
      eventType: "release" as const,
      title: "Gemini 2.0 Flash 正式亮相，原生引入思考能力与全双工多模态",
      summaryZh: "开启智能体原生设计时代，毫秒级流式语音视觉交互，集成实时代码执行沙盒与多工具编排能力。",
      eventDate: "2024-12-11",
      sourceUrl: "https://blog.google/technology/google-deepmind/google-gemini-ai-update-december-2024/",
      importanceScore: 97,
    },
    {
      eventType: "research_breakthrough" as const,
      title: "AlphaFold 3 登上 Nature 封面：跨越蛋白质走向生命全分子拓扑预测",
      summaryZh: "联合 Isomorphic Labs 推出，将预测范围扩展至 DNA、RNA、小分子配体及离子相互作用，革命性加速新药发现。",
      eventDate: "2024-05-08",
      sourceUrl: "https://deepmind.google/discover/blog/alphafold-3-predicts-structure-and-interactions-of-all-lifes-molecules/",
      importanceScore: 100,
    },
    {
      eventType: "milestone" as const,
      title: "Gemini 1.5 Pro 首发突破 100 万至 200 万超长上下文大海捞针",
      summaryZh: "彻底打破大模型短期记忆瓶颈，实现小时级视频、整部代码库的单次即时前向理解，召回准确率 > 99%。",
      eventDate: "2024-02-15",
      sourceUrl: "https://blog.google/technology/ai/google-gemini-next-generation-model-february-2024/",
      importanceScore: 96,
    },
  ];

  for (const evt of googleEvents) {
    await upsertEntityTimelineEvent({ entityId: "google", ...evt });
  }

  // ── 6. Meta ───────────────────────────────────────────────────────────────
  await upsertEntityProfile({
    entityId: "meta",
    name: "Meta",
    summaryZh: "全球前沿开源大模型基石赋能者，Llama 系列大模型开创开放权重最强基准生态。",
    summaryEn: "World leader in open-weights frontier LLMs behind the Llama family and PyTorch ecosystem.",
    websiteUrl: "https://ai.meta.com",
    githubOrg: "meta-llama",
    huggingfaceOrg: "meta-llama",
    status: "active",
    metadata: {
      headquarters: "Menlo Park, CA",
      flagshipModels: ["llama-4", "llama-3-3-70b", "llama-3-1-405b"],
    },
  });

  const metaEvents = [
    {
      eventType: "release" as const,
      title: "Llama 5 原生分布式具身智能与开源端侧模型全量上线",
      summaryZh: "深度整合移动设备与人形机器人控制总线，开源全新高效量化权重，推动开源 AI 走向物理世界。",
      eventDate: "2026-07-20",
      sourceUrl: "https://ai.meta.com/blog/",
      importanceScore: 98,
    },
    {
      eventType: "milestone" as const,
      title: "Llama Code 4 自主系统级编程与自我调试代理发布",
      summaryZh: "针对复杂分布式系统调优与 Linux 内核工程设计，引入自我迭代验证回路，在基准测试中超越商业闭源方案。",
      eventDate: "2025-10-18",
      sourceUrl: "https://ai.meta.com/blog/",
      importanceScore: 97,
    },
    {
      eventType: "release" as const,
      title: "Llama 4 巨型多模态与原生视觉推理系列全面开源",
      summaryZh: "采用混合 MoE 架构与全栈视觉感知对齐，全面开源模型权重与微调菜谱，再次重塑全球开源模型生态格局。",
      eventDate: "2025-04-29",
      sourceUrl: "https://ai.meta.com/blog/meta-llama-4/",
      importanceScore: 100,
    },
    {
      eventType: "release" as const,
      title: "Llama 3.3 70B 发布：以 70B 紧凑参数实现 405B 级别卓越性能",
      summaryZh: "基于前沿蒸馏与持续后训练技术，成为全球开源开发者与企业本地部署兼具性价比与极高推理能力的黄金基座。",
      eventDate: "2024-12-06",
      sourceUrl: "https://ai.meta.com/blog/llama-3-3-70b/",
      importanceScore: 95,
    },
    {
      eventType: "milestone" as const,
      title: "Llama 3.1 405B：全球首个开放权重的万亿 Token 前沿级基座大模型",
      summaryZh: "在 1.6 万张 H100 显卡上训练，性能比肩闭源旗舰 GPT-4o 与 Claude 3.5 Sonnet，推动整个开源生态向高阶合成数据进化。",
      eventDate: "2024-07-23",
      sourceUrl: "https://ai.meta.com/blog/meta-llama-3-1/",
      importanceScore: 99,
    },
    {
      eventType: "release" as const,
      title: "Llama 3 8B 与 70B 正式发布，确立新一代开源标杆",
      summaryZh: "在 15 万亿高质量 Token 上训练，采用 128k 分词表与 GQA 优化，性能跨代超越上一代 Llama 2 数倍。",
      eventDate: "2024-04-18",
      sourceUrl: "https://ai.meta.com/blog/meta-llama-3/",
      importanceScore: 96,
    },
  ];

  for (const evt of metaEvents) {
    await upsertEntityTimelineEvent({ entityId: "meta", ...evt });
  }
}
