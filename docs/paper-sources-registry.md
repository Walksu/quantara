# Quantara 论文分类（`category: "paper"`）全量高质量信息源清单

> **文档定位**：为 Quantara 全部动态页（`/all?category=paper`）及首页精选（`/?category=paper`）提供**全量、高精品度、抗水文**的上游论文信息源总表。  
> **覆盖范围**：精品人工/社区精选源、一线实验室一手发布、以及计算机领域 **AI / 人工智能、Agent / 智能体、具身智能 / 机器人与控制、多模态与跨领域支撑** 全部 **CCF-A / CCF-B / 中科院一区 / IEEE & ACM Transactions / Nature & Science** 顶会与顶刊。  
> **核心原则**：不直接裸接原始 arXiv 全量流，而是以**“精品精选 + 顶会金字塔尖（Oral/Spotlight/Award）+ 顶刊 + 一手实验室”**构建高信噪比池子。

---

## 一、精选聚合与社区把关源（高信号日更 / 周更）

这一层负责解决**“最新、最热、有代码、有社区验证”**，作为每日动态的主力来源。

| 名称 | 网址 / 入口 | 核心筛选机制 | 接入方式 / 接口 | 推荐策略 |
| :--- | :--- | :--- | :--- | :--- |
| **DAIR.AI Papers of the Week** | `https://academy.dair.ai/papers` | Elvis Saravia 团队每周人工精挑 ~10 篇硬核论文（LLM/Agent/推理为主） | GitHub 仓库 `dair-ai/AI-Papers-of-the-Week`（结构化 Markdown） | **全量收录 + 高权重** |
| **Papers with Code** | `https://paperswithcode.co/` | 强制要求**开源代码实现**与 **SOTA 基准榜单**，天然过滤不可复现水文 | 站内 API / 页面抓取 + GitHub Star 增速校验 | **高权重收录** |
| **Hugging Face Daily Papers** | `https://huggingface.co/papers` | 全球一线 ML 研究者每日真实投票（Upvotes），与开源权重/Spaces 强绑定 | 官方公开 JSON API：`https://huggingface.co/api/daily_papers` | **每日拉取前排高票论文** |
| **alphaXiv** | `https://www.alphaxiv.org` | arXiv 论文的同行逐行讨论与批注热度（学术版 GitHub Discussions） | 官方 MCP / API：`https://api.alphaxiv.org/mcp/v1` | **按讨论热度与 Trending 收录** |
| **AlphaSignal** | `https://alphasignal.ai` | 基于 GitHub Star 爆发速度、X 讨论与引用增速的数据驱动筛选 | 周报/日更页面及邮件摘要解析 | **用于捕获突发高热突破** |
| **Papers.cool（Cool Papers）** | `https://papers.cool` | AI 辅助按领域预筛每日 arXiv，附带结构化摘要与 Q&A | 开源代码参考 `bojone/papers.cool` / 页面解析 | **作为中文语境与细粒度领域补充** |

---

## 二、一线实验室一手发布源（First-Party Frontier Labs）

决定行业范式的核心工作往往先发在实验室官网或 Technical Report，几乎**零水文**，可与 Quantara 现有的 `firstParty`（一手）频道联动。

| 机构 / 实验室 | 入口地址 | 重点覆盖 |
| :--- | :--- | :--- |
| **Google DeepMind** | `https://deepmind.google/research/publications/` | 基础模型、强化学习、具身智能、AI for Science |
| **OpenAI Research** | `https://openai.com/research/` | 推理模型、Scaling Law、多模态、Agent 与安全对齐 |
| **Anthropic Research** | `https://www.anthropic.com/research` | 机制可解释性、Agent 工作流、宪法 AI 与安全评估 |
| **Meta FAIR (Fundamental AI Research)** | `https://ai.meta.com/research/publications/` | 开源大模型（Llama）、视觉基础模型、具身与世界模型 |
| **Qwen / DeepSeek / 智谱等开源前沿团队** | 各团队官方 GitHub / Hugging Face / 技术报告博客 | 开源基座模型、MoE、推理与代码/Agent 技术报告 |
| **Microsoft Research / NVIDIA Research** | 各自官方 Research Publications / Blog RSS | 系统优化、多智能体框架、物理仿真与具身基础模型（如 Isaac/GR00T） |

---

## 三、AI / 人工智能与机器学习基础：顶会与顶刊全表

### 1. 顶级会议（CCF-A / CCF-B 核心 + 理论与基础）

| 缩写 | 全称 | 级别 / 定位 | 重点覆盖 | 抓取与防刷屏策略 |
| :--- | :--- | :--- | :--- | :--- |
| **NeurIPS** | Conference on Neural Information Processing Systems | **CCF-A** | 深度学习、大模型、RL、Agent、对齐与理论 | **OpenReview API v2**，只取 `Oral` / `Spotlight` / `Best Paper` |
| **ICLR** | International Conference on Learning Representations | **CCF-A** | 表示学习、LLM 架构、推理、Agent 工作流 | **OpenReview API v2**，只取 `Oral` / `Spotlight` |
| **ICML** | International Conference on Machine Learning | **CCF-A** | 算法理论、优化、强化学习、基础模型训练 | **OpenReview API v2**，只取 `Oral` / `Spotlight` |
| **AAAI** | AAAI Conference on Artificial Intelligence | **CCF-A** | 综合人工智能、规划、知识表示、多智能体 | 仅取 `Best Paper` / `Oral` / 精选 Track |
| **IJCAI** | International Joint Conference on Artificial Intelligence | **CCF-A / B**（经典综合 AI 顶会） | 综合 AI、博弈、搜索、规划、多智能体 | 仅取获奖与精选子集 |
| **COLT** | Conference on Learning Theory | **CCF-B**（理论顶会） | 统计学习理论、泛化边界、在线学习 | 可全量收录（体量小、纯硬核理论） |
| **UAI** | Conference on Uncertainty in Artificial Intelligence | **CCF-B** | 概率图模型、贝叶斯推理、因果推断、决策理论 | 按专题或高热度子集收录 |
| **AISTATS** | International Conference on Artificial Intelligence and Statistics | **CCF-C / 统计 ML 核心** | 机器学习与统计学交叉理论、推断与优化 | 按高关注/Spotlight 子集收录 |
| **KR** | Principles of Knowledge Representation and Reasoning | **CCF-B** | 知识表示、形式化逻辑、神经符号推理（Neuro-Symbolic） | 按专题或全量收录（体量适中） |
| **PPSN** | Parallel Problem Solving from Nature | **CCF-B** | 进化计算、群体智能、启发式搜索 | 按代表性突破筛选 |
| **KDD** | ACM SIGKDD Conference on Knowledge Discovery and Data Mining | **CCF-A**（数据挖掘头号顶会） | 图神经网络、大规模推荐、数据驱动 AI 与 RAG | 仅取 `Best Paper` / Research Track 精选 |

### 2. 顶级期刊（CCF-A / CCF-B / 中科院一区 / Nature 子刊）

| 缩写 / 刊名 | 全称 | 级别 / 分区 | 重点覆盖与接入方式 |
| :--- | :--- | :--- | :--- |
| **Nature Machine Intelligence** | Nature 子刊（机器智能） | **中科院 1 区 Top** | 重大跨学科与范式级 AI 突破；Nature RSS / OpenAlex（**全量收录**） |
| **TPAMI** | IEEE Transactions on Pattern Analysis and Machine Intelligence | **CCF-A / 中科院 1 区** | 视觉与模式识别、ML 头号顶刊；IEEE Xplore / OpenAlex |
| **JMLR** | Journal of Machine Learning Research | **CCF-A** | 机器学习理论与方法顶级开源期刊；官网 RSS / OpenAlex（**全量收录**） |
| **AIJ** | Artificial Intelligence | **CCF-A** | 人工智能领域最老牌综合权威期刊；ScienceDirect RSS / OpenAlex |
| **JAIR** | Journal of Artificial Intelligence Research | **CCF-B / 开源权威顶刊** | 综合 AI 长篇系统性研究、Agent 架构与规划；官网 RSS（**全量收录**） |
| **TMLR** | Transactions on Machine Learning Research | OpenReview 新锐高水准开源刊 | 强调节约、实验严谨与可复现性；OpenReview API v2（过滤 `Featured` / `Cert`） |
| **IEEE T-NNLS** | IEEE Transactions on Neural Networks and Learning Systems | **CCF-B / 中科院 1 区** | 神经网络、深度学习架构与学习系统；IEEE Xplore / OpenAlex |
| **IEEE T-CYB** | IEEE Transactions on Cybernetics | **CCF-B / 中科院 1 区** | 控制论、计算智能、强化学习、智能系统；IEEE Xplore / OpenAlex |
| **IEEE T-EVC** | IEEE Transactions on Evolutionary Computation | **CCF-B / 中科院 1 区** | 进化计算、神经进化、多目标优化绝对顶刊；IEEE Xplore / OpenAlex |
| **IEEE T-KDE** | IEEE Transactions on Knowledge and Data Engineering | **CCF-A / 数据挖掘顶刊** | 知识图谱、图学习、数据工程与知识推理；IEEE Xplore / OpenAlex |
| **IEEE T-AC (Affective)** | IEEE Transactions on Affective Computing | **CCF-B / 中科院 1 区** | 情感计算、多模态交互理解；IEEE Xplore / OpenAlex |
| **Information Fusion** | Information Fusion (Elsevier) | **中科院 1 区 Top** | 多源异构信息融合、多模态决策与安全融合；ScienceDirect / OpenAlex |
| **Neural Networks** | Neural Networks (Elsevier / INNS) | **CCF-B / 中科院 1 区** | 人工神经网络、连接主义理论与深度学习基础；ScienceDirect / OpenAlex |
| **Pattern Recognition** | Pattern Recognition (Elsevier) | **CCF-B / 中科院 1 区** | 模式识别、计算机视觉与机器学习应用；ScienceDirect / OpenAlex |
| **Machine Learning (MLJ)** | Machine Learning (Springer) | **CCF-B** | 经典机器学习理论与算法期刊；Springer / OpenAlex |
| **ACM TIST** | ACM Transactions on Intelligent Systems and Technology | **CCF-C / 智能系统核心刊** | AI 算法、智能系统架构与落地应用；ACM DL / OpenAlex |
| **Evolutionary Computation** | Evolutionary Computation (MIT Press) | **CCF-B** | 演化计算与搜索优化权威期刊；MIT Press / OpenAlex |
| **DKE** | Data & Knowledge Engineering | **CCF-B** | 数据与知识工程、语义推理；ScienceDirect / OpenAlex |

---

## 四、Agent / 智能体与大模型推理：顶会与顶刊全表

Agent 是典型交叉领域，包含**“经典多智能体与规划”、“LLM 语言推理智能体”、“垂直场景工程智能体”**三条主线。

### 1. Agent / 多智能体 / 规划 / 强化学习专属会刊

| 缩写 | 全称 | 级别 / 定位 | 重点覆盖 |
| :--- | :--- | :--- | :--- |
| **AAMAS** | International Conference on Autonomous Agents and Multiagent Systems | **CCF-B（Agent 专属头号旗舰顶会）** | 多智能体协作、MARL、博弈、人机交互（HAI）、LLM 多智能体社会模拟 |
| **JAAMAS** | Journal of Autonomous Agents and Multi-Agent Systems | **CCF-B（Agent 专属顶刊）** | 与 AAMAS 对应的长篇严谨研究（**全量收录**） |
| **ICAPS** | International Conference on Automated Planning and Scheduling | **CCF-B（规划与调度头号顶会）** | 符号规划、PDDL、多智能体路径规划（MAPF）、LLM Planner |
| **RLC** | Reinforcement Learning Conference | **强化学习专属旗舰顶会** | 序贯决策、MDP、多智能体 RL、策略优化 |
| **RLJ** | Reinforcement Learning Journal | **强化学习专属期刊** | 与 RLC 绑定的同行评审档案期刊（**全量收录**） |
| **EC** | ACM Conference on Economics and Computation | **CCF-A / B（计算经济学顶会）** | 多智能体博弈、激励相容、拍卖与群体协作机制设计 |

### 2. LLM Agent & 语言推理主阵地（NLP / 语音多模态顶会顶刊）

| 缩写 | 全称 | 级别 / 定位 | 重点覆盖 |
| :--- | :--- | :--- | :--- |
| **COLM** | Conference on Language Modeling | **大模型专属顶级新锐会议** | Tool-Use、Agent 推理、长上下文、对齐与评测（OpenReview API v2） |
| **ACL** | Annual Meeting of the Association for Computational Linguistics | **CCF-A（NLP 头号顶会）** | Tool-Use、Planning、Memory、Multi-Agent 对话与推理（ACL Anthology） |
| **EMNLP** | Empirical Methods in Natural Language Processing | **CCF-B（NLP 实证顶会）** | Agent 系统框架、Agent Benchmark 与实证评测（ACL Anthology） |
| **NAACL** | North American Chapter of the ACL | **CCF-B** | 对话与推理智能体、指令遵循（ACL Anthology） |
| **EACL / COLING** | European ACL / Int'l Conf. on Computational Linguistics | **CCF-B / 国际核心 NLP 会议** | 多语言、对话与工具调用智能体（ACL Anthology） |
| **TACL** | Transactions of the Association for Computational Linguistics | **CCF-B / ACL 官方顶刊** | 审稿极严的 NLP 与语言智能体长文（**全量收录**） |
| **Computational Linguistics** | Computational Linguistics (MIT Press) | **CCF-B** | 计算语言学老牌权威期刊 |
| **ICASSP / INTERSPEECH** | IEEE ICASSP / ISCA INTERSPEECH | **CCF-B / 语音信号头号顶会** | 语音对话 Agent（Voice Agent）、实时端到端多模态语音交互 |

### 3. 垂直场景 Agent（Coding / Web / RAG / GUI 交互）

| 方向 | 顶级会议 | 顶级期刊 | 对应典型 Agent 研究 |
| :--- | :--- | :--- | :--- |
| **Coding / 软件工程 Agent** | **ICSE**、**FSE**、**ASE**、**ISSTA**（软件工程 CCF-A/B） | **TOSEM**、**TSE**（CCF-A） | Repo 级自动编程（SWE-agent 类）、自动修 Bug、测试生成与 DevOps Agent |
| **Web & Search / RAG Agent** | **WWW (TheWebConf)**、**SIGIR**（CCF-A）、**WSDM**、**CIKM**（CCF-B） | **ACM TOIS**（CCF-A） | 浏览器自动化 Agent、API 调用、Deep Research / 多步检索增强（RAG）智能体 |
| **GUI / Computer-Use & 人机协同** | **CHI**、**UIST**（人机交互 CCF-A） | **ACM TOCHI**（CCF-A）、**IJHCS**（CCF-B） | 桌面/移动端 GUI Agent、人类监督、可解释性与可信协同（HAI） |

### 4. 多智能体（Multi-Agent Systems, MAS）及其全部子领域

多智能体领域横跨分布式 AI、博弈论、形式化逻辑、群体智能、多机器人协同与社会仿真，下表按**子领域**完整列出所有核心会议与期刊：

| 子领域 | 顶级会议 / 权威论坛 | 顶级 / 核心期刊 | 核心研究主题 |
| :--- | :--- | :--- | :--- |
| **MAS 综合与区域主力** | **AAMAS**（全球旗舰）、**PRIMA**（亚太旗舰，Principles and Practice of MAS）、**EUMAS**（欧洲主力，European Conf. on MAS） | **JAAMAS**（旗舰顶刊）、**IEEE T-SMC: Systems**（中科院 1 区，系统控制论与多智能体架构） | 多智能体协作、通信协议、任务分配、Agent 编程（AOP）与系统架构 |
| **多智能体强化学习（MARL）** | **NeurIPS**、**ICML**、**ICLR**（核心算法源头）、**RLC**、**AAMAS** | **RLJ**、**JMLR**、**IEEE T-NNLS**、**IEEE T-CYB** | Dec-POMDP、信用分配（Credit Assignment）、Mean-Field RL、GNN 可扩展 MARL |
| **算法博弈论、拍卖与计算社会选择** | **EC**（ACM Economics & Computation，CCF-A/B）、**WINE**（Web and Internet Economics）、**SAGT**（Symposium on Algorithmic Game Theory）、**COMSOC**（Computational Social Choice） | **ACM TEAC**（Trans. Economics & Computation）、**GEB**（Games and Economic Behavior，博弈论顶级期刊） | 机制设计、激励相容、投票聚合、公平分配与战略均衡 |
| **认知逻辑与多智能体形式化基础** | **TARK**（Theoretical Aspects of Rationality and Knowledge）、**KR** | **AIJ**、**JAAMAS** | 认知逻辑（Epistemic Logic）、BDI 信念-愿望-意图模型、多智能体协议形式化验证 |
| **群体智能（Swarm）与多机器人协同** | **ANTS**（Int'l Conf. on Swarm Intelligence，群体智能旗舰）、**GECCO**（Swarm Intelligence Track）、**DARS**（Distributed Autonomous Robotic Systems）、**MRS**（Multi-Robot & Multi-Agent Systems） | **Swarm Intelligence**（Springer）、**IEEE TRO**、**IEEE T-SMC: Systems**、**IEEE T-IV**（智能车队协同） | 去中心化集群协同、无人机/无人车编队、蚁群/粒子群优化、集群鲁棒控制 |
| **智能体社会仿真（ABM / LLM 社会模拟）** | **AAMAS**、**ACL / EMNLP / ICLR / NeurIPS**（LLM Multi-Agent 辩论、角色扮演与社会演化专题） | **JASSS**（Journal of Artificial Societies and Social Simulation，ABM 领域头号开源顶刊） | 基于 Agent 的社会/经济/组织仿真、LLM 多智能体涌现行为 |

---

## 五、具身智能 / 机器人、控制与视觉感知：顶会与顶刊全表

具身智能是 **“机器人控制与学习 + 自动控制理论 + 3D/多模态视觉 + 世界模型与仿真”** 的深度交叉。

### 1. 机器人 & 具身智能专属顶会

| 缩写 | 全称 | 级别 / 定位 | 重点覆盖 & 抓取策略 |
| :--- | :--- | :--- | :--- |
| **CoRL** | Conference on Robot Learning | **具身智能 & 机器人学习核心顶会** | VLA 大模型、模仿学习、Sim2Real、灵巧操作；**全量或重点抓取**（OpenReview / MLR） |
| **RSS** | Robotics: Science and Systems | **机器人界最硬核单轨科学顶会** | 运动规划、控制、感知与机器人学习；发文少，**全量收录** |
| **ICRA** | IEEE International Conference on Robotics and Automation | **机器人领域规模最大旗舰顶会** | 硬件、控制、SLAM、操作、具身系统；抓 **Best Paper / Finalist / 具身专题** |
| **IROS** | IEEE/RSJ International Conference on Intelligent Robots and Systems | **机器人双旗舰顶会之一** | 智能系统集成、导航、人机协作；按获奖/高热/具身关键词筛选 |
| **L4DC** | Learning for Dynamics and Control | **学习与控制交叉旗舰会议** | 动力学系统学习、安全控制、强化学习控制（PMLR，**全量收录**） |
| **WAFR** | Workshop on the Algorithmic Foundations of Robotics | **机器人算法理论顶级双年研讨会** | 运动规划、操作理论、几何与控制数学基础（**全量收录**） |
| **ISRR** | International Symposium on Robotics Research | **邀请制机器人最高学术论坛之一** | 长期性、里程碑式机器人基础研究（**全量收录**） |
| **HRI** | ACM/IEEE International Conference on Human-Robot Interaction | **人机/人-机器人交互头号顶会** | 具身机器人与人类协作、社交机器人与安全对齐 |
| **CASE / Humanoids** | IEEE CASE / IEEE-RAS Humanoids | 自动化工程旗舰 / 人形机器人专项顶会 | 工业自动化系统 / 双足与人形机器人控制 |

### 2. 机器人、具身智能与控制顶刊

| 缩写 / 刊名 | 全称 | 级别 / 分区 | 定位与覆盖方向 |
| :--- | :--- | :--- | :--- |
| **Science Robotics** | Science 子刊（机器人学） | **中科院 1 区 Top（领域影响因子最高）** | 人形机器人、具身大模型、仿生与重大系统突破（**全量收录**） |
| **IEEE TRO** | IEEE Transactions on Robotics | **中科院 1 区 Top（IEEE 机器人头号汇刊）** | 严谨控制理论、VLA 融合控制、SLAM 与操作（**全量收录**） |
| **IJRR** | The International Journal of Robotics Research | **机器人三大顶刊之一（最老牌权威）** | 理论深度与长篇系统性验证（**全量收录**） |
| **IEEE/ASME T-MECH** | IEEE/ASME Transactions on Mechatronics | **中科院 1 区 Top** | 机电一体化、灵巧手本体、驱动与控制融合 |
| **IEEE T-ASE** | IEEE Transactions on Automation Science and Engineering | **自动化科学顶刊（1/2 区 Top）** | 工业自动化、物流与复杂机器人集成系统 |
| **IEEE RA-L** | IEEE Robotics and Automation Letters | 审稿快、与 ICRA/IROS 联动 | 高频前沿具身工作（VLA、Sim2Real，建议按热度/主题筛选） |
| **Soft Robotics (SoRo)** | Soft Robotics | **中科院 1 区 Top（机器人学）** | 软体机器人、柔性抓取与仿生驱动 |
| **IEEE TAC** | IEEE Transactions on Automatic Control | **中科院 1 区 Top（控制理论头号顶刊）** | 稳定性证明、鲁棒控制、最优控制理论 |
| **Automatica** | Automatica (Elsevier) | **中科院 1 区 Top（控制双璧之一）** | 自动控制理论、系统辨识与多智能体协同控制 |
| **JFR** | Journal of Field Robotics | 野外/特种机器人权威期刊 | 真实复杂非结构化环境下的机器人部署 |
| **Autonomous Robots** | Autonomous Robots (Springer) | 自主机器人经典权威期刊 | 自主导航、规划与学习 |

### 3. 计算机视觉、图形学与 3D 空间智能（VLM / World Model / 仿真基础）

| 缩写 / 刊名 | 全称 | 级别 / 定位 | 重点覆盖 & 抓取策略 |
| :--- | :--- | :--- | :--- |
| **CVPR** | IEEE/CVF Conference on Computer Vision and Pattern Recognition | **CCF-A** | 视觉大模型、3D/4D 重建、世界模型、具身感知；只取 `Oral / Highlight / Award` |
| **ICCV** | IEEE/CVF International Conference on Computer Vision | **CCF-A**（双年） | 同上（CVF Open Access） |
| **ECCV** | European Conference on Computer Vision | **CCF-B**（视觉三大顶会，双年） | 同上（ECVA / Springer） |
| **SIGGRAPH / SIGGRAPH Asia** | ACM SIGGRAPH | **CCF-A（图形学与仿真头号顶会）** | 物理仿真、神经渲染（3DGS/NeRF）、数字人与可微物理引擎（具身仿真核心底座） |
| **3DV / WACV / BMVC / ACCV** | Int'l Conf. on 3D Vision 等 | 3D 视觉专项 / 视觉核心会议 | 3D 点云、空间重建与多视角几何（按高引/具身专题筛选） |
| **IJCV** | International Journal of Computer Vision | **CCF-A** | 计算机视觉理论与系统长文顶刊 |
| **IEEE TIP** | IEEE Transactions on Image Processing | **CCF-A** | 图像处理与底层视觉顶刊 |
| **IEEE T-MM / T-CSVT** | IEEE Trans. Multimedia / Circuits & Systems for Video Tech. | **CCF-B / 中科院 1 区** | 跨模态融合（VLM）、视频理解与时空表征 |
| **CVIU** | Computer Vision and Image Understanding | **CCF-B** | 计算机视觉与图像理解经典期刊 |

---

## 六、综合顶刊与国内高影响力期刊（补充）

| 刊名 | 定位 | 说明 |
| :--- | :--- | :--- |
| **Nature / Science / PNAS** | 全球顶刊母刊 | 只抓 AI、Agent、具身智能、AI for Science 相关论文（极高含金量） |
| **National Science Review (NSR)** | 综合国产顶刊（中科院 1 区） | 偶有重磅大模型与具身前沿综述/突破 |
| **SCIENCE CHINA Information Sciences (SCIS)** | 中国科学：信息科学（CCF-A） | 国内计算机与 AI 顶级综合期刊 |

---

## 七、统一元数据与接入基础设施（工程实现底座）

在实现 Quantara 的自动化抓取管线时，可通过以下标准接口统一拉取与去重：

1. **OpenReview API v2**（`https://api2.openreview.net`）
   - 覆盖：`NeurIPS`、`ICLR`、`ICML`、`CoRL`、`COLM`、`TMLR`、`RLC` 等；原生带 `Decision`（Oral/Spotlight/Poster）与评分。
2. **OpenAlex API**（`https://api.openalex.org`）& **DBLP API**（`https://dblp.org`）& **Crossref**
   - 覆盖上述几乎所有 IEEE / ACM / Springer / Elsevier / Nature / Science 顶刊与会议录。
3. **ACL Anthology**（`https://aclanthology.org`）& **CVF Open Access**（`https://openaccess.thecvf.com`）& **PMLR**（`https://proceedings.mlr.press`）
   - 分别全量覆盖 NLP 体系、CV 体系以及 ICML/AISTATS/COLT/CoRL/L4DC 等机器学习会议录。
4. **Semantic Scholar Graph API**（`https://api.semanticscholar.org/graph/v1`）
   - 用于补全缺失摘要、获取 `influentialCitationCount`（高影响力引用数），实现跨源对齐与“老论文高引回捞”。

---

## 八、建议落地时的“三层抗水文漏斗”（防刷屏原则）

1. **Tier 1（小而精 → 全量放行）**：`DAIR.AI`、`Nature Machine Intelligence`、`Science Robotics`、`RSS`、`TACL`、`JMLR`、`IJRR`、`TRO`、`JAAMAS`、`JAIR`、`L4DC`、`WAFR`、一线实验室一手报告、以及大型顶会的 `Best Paper / Oral`。
2. **Tier 2（交叉验证放行）**：大型顶会 `Spotlight / Highlight`，以及同时命中 ≥ 2 个信号源（例如：`HF Daily Papers` 高票 + `Papers with Code` 有开源代码 + `alphaXiv` 有高热度讨论）。
3. **Tier 3（主题过滤放行）**：在 `ICSE/FSE`、`WWW/SIGIR`、`CHI/UIST`、`CVPR/ICCV/ECCV/SIGGRAPH`、`ICRA/IROS`、`TPAMI/T-CYB/T-KDE` 中，通过大模型语义分类 + 主题白名单（Agent / Embodied / VLA / World Model / Tool Use / Multi-Agent 等）筛选后再入库。
