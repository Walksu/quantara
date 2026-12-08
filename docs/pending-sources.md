# 待接入信源清单

> 来源：Chrome 书签 `万寰 / 万寰控股 / 信息`。2026-09-29 时是 48 条；2026-10-03 重读为 49 条（多了 #49 claude.dev）。
> 创建：2026-09-29 ｜ 更新：2026-10-27（接入 Ben's Bites、Wisereads 及金融价值投资专区信源）
> 状态：已接入的见第五节；其余仍未配置。

---

## 更新记录

### 2026-10-27 (具身智能/机器人/SLAM/硬件前沿系列信源接入)

根据具身智能（Embodied AI）、机器人动力学、激光雷达 SLAM、ROS 与开源硬件开发生态需求，接入 9 个高价值垂直信源：

| 信源 ID | 信源名称 | 类型 | 地址 / 订阅源 | 核心定位与特色 |
|---|---|---|---|---|
| `yt-ilialarchenko` | Ilia Larchenko (机器人与VLA大模型实战) | YouTube Channel | `https://www.youtube.com/@ilialarchenko` (Channel ID: `UC7wfx5BG_Ad6pxD56b8IVIg`) | Kaggle 特级大师、机器人与 Vision-Language-Action (VLA) 端到端大模型实战与强化学习 |
| `yt-hiwonder` | Hiwonder 幻尔科技 (开源机器人与ROS机械臂) | YouTube Channel | `https://www.youtube.com/@hiwonder294` (Channel ID: `UCsQ9JmAk1Mjiz5AvQHUEYdg`) | 幻尔科技开源机器人、ROS 机械臂、双足/六足仿生与 Jetson/树莓派具身开发套件 |
| `web-agibot-products` | 智元机器人 AgiBot (远征/精灵系列产品与前沿动态) | Web List | `https://www.agibot.com.cn/products/G2` | 稚晖君联合创立的智元机器人，精灵 G2 / 远征 A2 具身智能人形机器人产品发布与量产动态 |
| `web-unitree-robotics` | 宇树科技 Unitree (人形/四足机器人与具身运动控制) | Web List | `https://www.unitree.com/cn/news` | 宇树 H1 / G1 人形机器人、Go2 四足机器人、高动态双足行走与高爆发力电机控制 |
| `web-robbyant-limx` | 逐际动力 LimX Dynamics (双足/轮足机器人与全地形具身动力学) | Web List | `https://www.robbyant.com/` | 逐际动力双足机器人 P.1、轮足机器人 W1 与全尺寸人形 CL-1 核心技术与全地形实测 |
| `rss-openlastore` | OPEN LA (硬件与前沿生活方式集合店) | RSS (Atom) | `https://openlastore.com/collections/all.atom` | 洛杉矶前沿潮流硬件、生活方式与创新设计产品 Feed |
| `rss-hku-mars-fast-lio` | HKU MARS Lab · FAST-LIO (港大火星实验室激光惯性SLAM) | RSS (Atom) | `https://github.com/hku-mars/fast_lio/commits.atom` | 香港大学火星实验室高效鲁棒激光惯性里程计（LiDAR-Inertial Odometry）开源算法核心迭代 |
| `web-bilibili-kele-shoutiao` | 我是可乐薯条炸鸡 (B站具身SLAM与嵌入式开发) | Web List | `https://space.bilibili.com/642027019` | 具身智能定位导航、SLAM 算法实战、ROS 底层驱动与嵌入式软硬件调试视频。**配置 `feed_rules: { "exclude_from_all": true, "exclude_from_timeline": true }`，严格禁止进入全部动态** |
| `web-csdn-kele-shoutiao` | 我是可乐薯条炸鸡 (CSDN算法与嵌入式开发) | Web List | `https://blog.csdn.net/qq_45767476?type=blog` | 5G通信仿真、数据结构底层实现、嵌入式驱动与机器人算法开发博客。**配置 `feed_rules: { "exclude_from_all": true, "exclude_from_timeline": true }`，严格禁止进入全部动态** |

### 2026-10-27 (Hacker News 矩阵式信源与 Reddit 官方 API 高价值 Subreddit 接入)

1. **Hacker News (HN) 矩阵式细分信源 (方案 A：hnrss.org 规则级 RSS)**
   - 全球顶级黑客与极客社区，基于 `hnrss.org` 规则级 RSS 实现秒级聚合与得分门槛过滤：
   - `rss-hn-frontpage-top`：首页 100+ 分精选 (`https://hnrss.org/frontpage?points=100`)，分级 T1，全部动态可见。
   - `rss-hn-show`：Show HN 30+ 分新项目/AI应用展示 (`https://hnrss.org/show?points=30`)，分级 T1，全部动态可见。
   - `rss-hn-ask`：Ask HN 30+ 分技术深度与行业决策问答 (`https://hnrss.org/ask?points=30`)，分级 T2，全部动态可见。
   - `rss-hn-finance`：金融/量化/市场 50+ 分讨论 (`https://hnrss.org/newest?q=finance+OR+trading+OR+market+OR+stocks&points=50`)，分级 T2，配置 `feed_rules: { "allowed_categories": ["finance"] }` 专区隔离（不在全部动态显示，仅在金融专区展示）。

2. **Reddit 高价值 Subreddit 矩阵 (方案 1：官方 OAuth 2.0 Client Credentials)**
   - 彻底解决云厂商机房 IP 遭 Cloudflare 阻断问题，通过官方脚本应用凭证获取 Bearer Token 稳定抓取，并实现置顶帖过滤、被删帖过滤与点赞分数阈值过滤：
   - 新增信源类型 `reddit_sub`，数据库迁移 `0076_reddit_source_kind.sql`。
   - `reddit-localllama`：r/LocalLLaMA 开源大模型、本地部署、权重与推理优化，得分 30+，分级 T1，全部动态可见。
   - `reddit-machinelearning`：r/MachineLearning 机器学习学术论文、前沿架构与深度研究，得分 30+，分级 T1，全部动态可见。
   - `reddit-singularity`：r/singularity AGI 演进、技术奇点追踪与前沿实验室技术爆炸，得分 50+，分级 T1，全部动态可见。
   - `reddit-artificial`：r/artificial 人工智能前沿全景、行业趋势与重大政策，得分 30+，分级 T1，全部动态可见。
   - `reddit-openai`：r/OpenAI OpenAI 前沿模型、API 演进与 ChatGPT 生产力实践，得分 40+，分级 T1，全部动态可见。
   - `reddit-claudeai`：r/ClaudeAI Anthropic Claude、Artifacts 交互与智能体开发实践，得分 30+，分级 T1，全部动态可见。
   - `reddit-stablediffusion`：r/StableDiffusion 开源多模态、Flux、ComfyUI 与图像视频生成，得分 40+，分级 T1，全部动态可见。
   - `reddit-ai-agents`：r/AI_Agents 自主智能体架构、Tool Use 与多智能体协同，得分 20+，分级 T1，全部动态可见。
   - `reddit-llmdevs`：r/LLMDevs 大模型应用落地、RAG 架构、推理加速与工程实践，得分 20+，分级 T1，全部动态可见。
   - `reddit-langchain`：r/LangChain LLM 编排框架、LangGraph 与企业级知识库架构，得分 20+，分级 T1，全部动态可见。
   - `reddit-deeplearning`：r/deeplearning 深度学习底层网络架构、PyTorch 优化与训练实战，得分 25+，分级 T1，全部动态可见。
   - `reddit-computervision`：r/computervision 计算机视觉前沿、视觉 Transformer 与感知模型，得分 20+，分级 T2，全部动态可见。
   - `reddit-promptengineering`：r/PromptEngineering 提示词工程、系统 Prompt 与 LLM 行为控制，得分 20+，分级 T2，全部动态可见。
   - `reddit-chatgptcoding`：r/ChatGPTCoding AI 辅助编程、智能 IDE（Cursor/Copilot）与代码生成，得分 25+，分级 T2，全部动态可见。
   - `reddit-autogpt`：r/AutoGPT 自主智能体工作流、长期记忆与自主任务执行，得分 15+，分级 T1，全部动态可见。
   - `reddit-crewai`：r/crewai 多智能体协同（Multi-Agent）、角色扮演与任务委派编排，得分 15+，分级 T1，全部动态可见。
   - `reddit-robotics`：r/robotics 具身智能官方大本营（400k+），聚焦 VLA 大模型、人形机器人与 Sim2Real 物理环境泛化，得分 30+，分级 T1，全部动态可见。
   - `reddit-humanoids`：r/Humanoids 人形具身智能、双足自适应行走、高自由度灵巧手与物理交互，得分 20+，分级 T1，全部动态可见。
   - `reddit-ros`：r/ROS 机器人开发框架、Gazebo/Isaac Sim 物理仿真与导航控制，得分 15+，分级 T2，全部动态可见。
   - `reddit-reinforcementlearning`：r/reinforcementlearning 世界模型理论底层（Dreamer/MuZero/JEPA）与多智能体强化学习（MARL），得分 20+，分级 T1，全部动态可见。
   - `reddit-selfdrivingcars`：r/SelfDrivingCars 自动驾驶端到端世界模型（Wayve GAIA-1、特斯拉 FSD、Waymo 仿真器），得分 30+，分级 T1，全部动态可见。
   - `reddit-valueinvesting`：r/ValueInvesting 价值投资与深度商业分析，得分 25+，分级 T1，配置 `feed_rules: { "allowed_categories": ["finance"] }` 专区隔离。
   - `reddit-wallstreetbets`：r/wallstreetbets 华尔街赌场/美股散户期权与极端情绪风向标，得分 100+，分级 T2，配置 `feed_rules: { "allowed_categories": ["finance"] }` 专区隔离。

### 2026-10-27 (AI / 认知前沿高质量 Newsletter 接入)

新增接入科技与认知前沿高质量 Newsletter 信源（全站全部动态及对应主题分类展示）：

- `rss-bensbites`：https://www.bensbites.com/ （RSS: `https://www.bensbites.com/feed`）。硅谷极具影响力的 AI 每日速递，追踪最新 AI 产品、大模型演进、开源项目与开发工具。分级 T1，抓取间隔 180 分钟，全站全部动态及 AI 产品/大模型分类可见。
- `rss-readwise-wisereads`：https://wise.readwise.io/ （RSS: `https://wise.readwise.io/feed`）。Readwise 官方精选周刊，汇聚全球高赞深度长文、思维模型、商业认知与数字生产力。分级 T1，抓取间隔 360 分钟，全站全部动态及观点/行业分类可见。

### 2026-10-26 (第二轮：长期价值投资大师与深度买方研报信源)

严格遵循专区路由隔离规则：配置 `feed_rules: { "allowed_categories": ["finance"] }`，**不在全部动态展示，仅在金融专区展示**。

| 信源 ID | 信源名称 | 类型 | 地址 / 订阅源 | 核心定位与特色 |
|---|---|---|---|---|
| `rss-howard-marks` | 橡树资本备忘录 (霍华德·马克斯全集) | RSS | `https://rss.art19.com/the-memo-by-howard-marks` | 霍华德·马克斯周期与第二层次思维 |
| `rss-compounding-quality` | Compounding Quality | RSS | `https://www.compoundingquality.net/feed` | 高 ROIC 卓越复利公司与宽护城河研报 |
| `rss-farnam-street` | Farnam Street (查理·芒格心智模型) | RSS | `https://fs.blog/feed/` | 心智模型格栅与终身决策哲学 |
| `web-base-hit-investing` | Base Hit Investing | Web List | `https://basehitinvesting.com/` | Saber Capital John Huber 资本再配置与复利机器 |
| `web-fundsmith` | Fundsmith (特里·史密斯长线企业) | Web List | `https://www.fundsmith.co.uk/funds/fundsmith-equity-fund/documents` | 英国巴菲特长线持仓与历年股东信 |
| `web-dataroma` | Dataroma (超级价值投资者持仓) | Web List | `https://www.dataroma.com/m/home.php` | 全球 70+ 位顶流大师 13F 真实持仓变动 |
| `web-vic` | Value Investors Club | Web List | `https://valueinvestorsclub.com/ideas` | 乔尔·格林布拉特创办的高门槛买方 Thesis |
| `web-microcapclub` | MicroCapClub | Web List | `https://microcapclub.com/blog/` | 小微盘高成长、宽护城河长线潜力挖掘 |
| `web-smart-investors` | 聪明投资者 | Web List | `https://www.cmtzz.cn/` | 陈光明、邱国鹭、李录等国内价投门徒访谈 |
| `web-duanyongping` | 大道无形我有型 (段永平雪球问答) | Web List | `https://xueqiu.com/u/1247347556` | 段永平商业逻辑、企业护城河与本分投资思考 |
| `web-laotang` | 老唐的投资笔记 (唐朝深度财报分析) | Web List | `https://xueqiu.com/u/8290096439` | 《手把手教你读财报》，拆解企业真实自由现金流 |

### 2026-10-26 (第一轮：金融、股票圈子与量化宏观信源)

为满足金融科技与二级市场深度资讯需求，接入主流金融投研圈、量化、宏观与游资调研信源，并全部配置 `feed_rules: { "allowed_categories": ["finance"] }` 专区隔离：

| 信源 ID | 名称 | 类型 | 核心定位与特色 |
|---|---|---|---|
| `rss-goldman-sachs-exchanges` | Goldman Sachs (高盛研究) | RSS | 华尔街顶级投行宏观与行业深度研报 |
| `rss-marketwatch-top` | MarketWatch (华尔街头条) | RSS | 华尔街股市与宏观要闻焦点 |
| `rss-marketwatch-pulse` | MarketWatch MarketPulse | RSS | 美股交易时段即时盘中脉搏与突发异动 |
| `json-wscn-live` | 华尔街见闻 7x24 全球快讯 | JSON List | 全球央行与宏观事件秒级中英快讯 |
| `rss-prnewswire-finance` | 美通社 PR Newswire | RSS | 全球上市公司官方一手财报与投融资通报 |
| `rss-sec-gov` | 美国证监会 SEC Press Releases | RSS | 美股官方监管、财务处罚与披露指引 |
| `rss-sina-finance` | 新浪财经 (滚动焦点) | RSS | 国内宏观政策与A股实时大盘风向 |
| `rss-sina-hkstock` | 新浪港股 (实时资本动态) | RSS | 港股核心科技股与南向资金走向 |
| `rss-sina-usstock` | 新浪美股 (环球市场焦点) | RSS | 中概股与美股热点交易异动 |
| `rss-benzinga-news` | Benzinga | RSS | 美股散户盘前催化剂、异动交易与财报预览 |
| `rss-zerohedge` | ZeroHedge | RSS | 华尔街逆向流动性拆解与宏观对冲观点 |
| `rss-doomberg` | Doomberg | RSS | 能源、大宗商品与供应链地缘宏观分析 |
| `rss-thebearcave` | The Bear Cave | RSS | 优质空头财务舞弊调查与公司治理审查 |
| `rss-themacrocompass` | The Macro Compass | RSS | Alfonso Peccatiello 全球流动性资产配置 |
| `rss-citrini-research` | Citrini Research | RSS | 买方宏观主题、产业周期与战术对冲 |
| `rss-arxiv-qfin` | arXiv Quantitative Finance | RSS | 全球顶尖量化金融与统计套利预印本 |
| `rss-twosigma` | Two Sigma Insights | RSS | 顶级千亿美元量化对冲基金投研视角 |
| `web-jiuyan` | 韭研公社 | Web List | 机构与题材挖掘、行业调研与热点逻辑 |
| `web-taoguba` | 淘股吧 | Web List | 游资打板情绪周期与连板龙头龙虎榜复盘 |
| `web-jisilu` | 集思录 | Web List | 可转债、封闭基金、低风险套利与折溢价 |
| `web-gelonghui` | 格隆汇 | Web List | 港美A三地联动、大行研报与海外华人投研 |
| `web-caixin` | 财新网 | Web List | 深度调查、宏观货币政策与官方金融监管 |
| `web-latepost` | 晚点 LatePost | Web List | 头部科技公司商业组织与战略资本深度调查 |
| `web-yuanchuan` | 远川研究所 | Web List | 硬科技产业叙事与宏观制造演变分析 |

### 2026-10-24

`web-xingjian-bai`：https://xingjianbai.com/ （用户给的是带 `#top` 的主页）。站点没有 RSS。按首页 `#news-list` 的新闻列表采集，每条用正文里的第一个链接，标题用整句新闻。分级 T2，一手个人主页，首次导入最多 8 条并按历史归档。全文开关关闭。论文列表和页内其它栏目不收。

### 2026-10-04

从 aihot.news 的关于页、全部动态、精选和热点事件页，记下这个站自己在抓的上游信源。同日把下载的《aihot.news 信息源全量清单》手工并进第九节：能确定是同一条的，只补主页、出现位置和接入状态；不能确定的两行都留。没有写入 `industry/sources.json`，没有 seed。

同日把核对过订阅的 aihot 上游信源和带账号的 X 写入 `industry/sources.json` 并 seed。公众号、没有地址的，以及订阅对不上栏目的，没有写空配置。全文开关保持关闭。

### 2026-10-03

已写入 `industry/sources.json`，并 `seed` 后各抓过一次。首次导入按历史归档，不进「今天」。全文开关保持关闭。

| 书签 | 信源 id | 接法 |
|---|---|---|
| #49 claude.dev Blog | `rss-claude-dev` | RSS `https://claude.dev/rss.xml`，T1_5，主体 Anthropic。`claude.dev` 已加入 `industry/taxonomy.ts` 的发布域名 |
| #10 Claude 博客 | `web-claude-blog` | 网页列表 `https://claude.com/blog`，T1。没有 RSS |
| #32 a16z | `web-a16z-ai` | 网页列表 `https://a16z.com/ai/`，T2。只收书面文章，排除 `/podcast/`、`/podcasts/`、`/newsletter/` |
| —（不在书签里） | `web-anthropic-news` | 网页列表 `https://www.anthropic.com/news`，T1。只收 `/news/` 文章列表 |

页面顶部的产品推荐（Claude Opus 5.5、Sonnet 5.5 等）不在 `/news/` 下，没有并进 `web-anthropic-news`。

### 2026-09-29 第二轮

- **Hacker News 已接入**（`rss-hacker-news-ai`）。改用 `hnrss.org`，
  因为官方 API 域名 `hackernews.firebaseio.com` 遭 **SNI 阻断**（TCP 通、TLS 被重置）。
- **MIT Tech Review 已在示范源中**，不需要额外接入。
  本文档早先标记为"疏漏"，**该判断有误**——它一直以 `rss-mit-tech-review-ai` 存在于
  `industry/sources.json`，只是直连不通，看起来像没接入。
- 新增 `EGRESS_PROXY_URL` 配置，解决大部分抓取失败。

### 重要：抓取失败的主因是网络阻断，不是配置错误

一次性诊断结果（按域名统计，**零重叠**）：

| | 数量 | 说明 |
|---|---|---|
| 抓取成功 | 16 | DNS 解析正确，TLS 正常 |
| 抓取失败 | 15 | DNS 被污染或 TLS 握手被重置 |

**判据**：没有任何一个域名同时出现在成功和失败两侧。若为随机抖动，
同一域名应当时好时坏；零重叠说明是**按域名稳定阻断**。

失败域名的 DNS 解析结果暴露了污染：

```
huggingface.co        → 173.252.88.67      ← Facebook 的 IP
mistral.ai            → 199.193.116.105    ← 可疑
importai.substack.com → 108.160.165.141    ← Dropbox 的 IP
```

对照成功的域名（解析均正确）：`openai.com` → Cloudflare、
`www.theverge.com` → Fastly、`techcrunch.com` → WordPress.com。

**注意失败的包含 AIHOT 自带的示范源**（`arstechnica`、`github.blog`、
`research.google`、`blogs.nvidia`、`mistral.ai`、`huggingface.co`），
所以这不是接入新源引入的问题。

### 解决方式：EGRESS_PROXY_URL

在 `.env` 中设置（本机 Clash）：

```bash
EGRESS_PROXY_URL=http://127.0.0.1:7897
```

代理只用于抓信源、图片和模型榜数据，**不用于调用模型接口**（见 `http-fetch.ts` 的
`EgressRoute` 设计）。启用后健康源从 16 增至 20。

**仍不通的**：`www.technologyreview.com`（代理 6 次重试全失败），
其余失败项多为偶发，会按 `next_fetch_at` 自动重试。

---

## 背景

2026-10-03 重读书签夹为 **49** 条。其中 **22** 条已有对应信源（含 #4、#5 由 Hugging Face Daily Papers 覆盖），**2** 条明确不接，**25** 条仍未接入。对照表在第五节，数量在第七节。

每条都标注了**实测结果**和**建议接入方式**。实测数据来自 2026-09-29 的网络探测，
包含 HTTP 状态码与 feed 发现结果。

**注意**：本机出网存在间歇性 TLS 失败，探测结果中标注 `ConnectError` 的多为网络抖动，
不代表该源不可用，接入时应重新验证。

---

## 一、web_list 类型（HTML 页面，需写抓取规则）

`web_list` 是 AIHOT 支持的信源类型之一，配置键见
`packages/backend/src/sources/config-keys.ts`：

```
url, baseUrl, parseMode, adapter, cacheToleranceSeconds, linksStartLine,
preserveUrlFragment, itemSelector, linkSelector, titleSelector,
publishedAtSelector, publishedAtRegex, publishedAtUtcOffset
```

### 优先级 1：值得接入

| # | 名称 | 网址 | 实测 | 说明 |
|---|---|---|---|---|
| 1 | 趋势 \| Zread | `https://zread.ai/trending` | HTML 200 | 开发者趋势榜，内容质量高 |
| 2 | RepoStreet | `https://repostreet.semiherdogan.net/` | HTML 200 | GitHub 趋势仓库 |
| 7 | ai-research-radar | `https://github.com/mlnjsh/ai-research-radar` | HTML 200 | 建议走 GitHub API 而非抓页面 |
| 8 | Daily-HuggingFace-AI-Papers | `https://github.com/AtharvaDomale/Daily-HuggingFace-AI-Papers` | HTML 200 | 同上，建议 GitHub API |

### 优先级 2：需要先找 feed

| # | 名称 | 网址 | 实测 | 说明 |
|---|---|---|---|---|
| 21 | Towards AI | `https://towardsai.com/` | HTML 200 | 公司首页。文章在 Medium：`https://pub.towardsai.net/feed`。2026-10-03 复看后仍未接入 |

### 已接入 / 已解决（不再待办）

| # | 名称 | 状态 |
|---|---|---|
| 10 | Claude 博客 | ✅ **已接入** `web-claude-blog` |
| 12 | Hacker News | ✅ **已接入** `rss-hacker-news-ai` → `https://hnrss.org/newest?q=AI&points=50` |
| 27 | MIT Tech Review AI | ✅ **本来就在示范源中**（`rss-mit-tech-review-ai`），非疏漏 |
| 32 | a16z | ✅ **已接入** `web-a16z-ai`（只收书面文章） |
| 49 | claude.dev Blog | ✅ **已接入** `rss-claude-dev` |

### 优先级 3：价值有限或需评估

| # | 名称 | 网址 | 实测 | 说明 |
|---|---|---|---|---|
| 3 | TrustMRR | `https://trustmrr.com/` | HTML 200 | SaaS 买卖平台，**与 AI 资讯无关** |
| 9 | AIPapers.ai | `https://aipapers.ai/` | 403 | 反爬，需浏览器 UA 或代理 |
| 13 | X榜单 | `http://xbangdan.com/` | 502 | 服务不稳定 |
| 14 | 今日热榜 | `https://tophub.today/` | HTML 200 | 聚合站（二手源） |
| 15 | NewsNow | `https://newsnow.busiyi.world/` | HTML 200 | 聚合站（二手源） |
| 16 | SoPilot | `https://sopilot.net/zh` | HTML 200 | 社媒营销工具 |
| 17 | SoPilot 热帖 | `https://sopilot.net/zh/hot-tweets` | HTML 200 | 社媒营销工具 |
| 24 | freeCodeCamp | `https://www.freecodecamp.org/` | HTML 200 | **与 AI 资讯无关** |
| 35 | Substack | `https://substack.com/` | ConnectError | 平台首页，无内容流 |

### 已被替代（无需接入）

| # | 名称 | 网址 | 说明 |
|---|---|---|---|
| 4 | Daily Papers HF | `huggingface.co/papers/date/...` | **已用 API 替代**（`json-hf-daily-papers`） |
| 5 | Trending Papers HF | `huggingface.co/papers/trending` | **已用 API 替代**（同上） |
| 6 | arXiv | `arxiv.org` | **用户要求不接入** |

### 单篇文章（不适合当持续信源）

| # | 名称 | 网址 |
|---|---|---|
| 34 | Introducing Ember-1（Fireworks） | `https://fireworks.ai/blog/ember-1` |
| 41 | GPT-6 Sol and Luna（Artificial Analysis） | `https://artificialanalysis.ai/articles/gpt-6-sol-and-luna-push-the-cost-efficiency-frontier` |
| 42 | OpenAI agents hacked Hugging Face | `https://swarmtraces.org/` |
| 44 | SoL-Pi 论文解读 | `https://shibing624.github.io/ai-paper-analysis/...` |

#41、#42 在 2026-09-29 的正文里漏记，2026-10-03 重读书签时补上。#19 The Rundown AI（`https://www.therundown.ai/`，feed 为 `https://www.therundown.ai/feed`）同样漏记，仍未接入。

---

## 二、付费墙 / 反爬 —— 5 条

**用户已明确：付费墙源直接跳过。**

| # | 名称 | 网址 | 实测 |
|---|---|---|---|
| 28 | AI News | `https://www.artificialintelligence-news.com/` | 202 / 超时 |
| 36 | The Information | `https://www.theinformation.com/newsletters` | **403 付费墙** |
| 37 | 华尔街日报中文 | `https://cn.wsj.com/` | **401 付费墙** |
| 38 | WSJ | `https://www.wsj.com/` | **401 付费墙** |
| 43 | Yahoo News | `https://www.yahoo.com/news/` | 429 限流 |

---

## 三、假阳性（探测到的不是文章 feed）

2026-09-29 这两家命中的 XML 是 **WordPress oEmbed**（单页嵌入元数据，不是文章列表），不能当 feed。

| # | 名称 | 探测到的地址 | 2026-10-03 |
|---|---|---|---|
| 26 | 红杉 | `hongshan.com/wp-json/oembed/1.0/embed?url=...` | 另有真 RSS `https://www.hongshan.com/feed/`。书签仍是「关于我们」，**尚未接入** |
| 32 | a16z | `a16z.com/wp-json/oembed/1.0/embed?url=...` | **已接入** `web-a16z-ai`，走网页列表，不走这条 oEmbed |

---

## 四、专项说明

### Hacker News（#12）— 已接入

**官方 API 域名被 SNI 阻断，改用 hnrss.org。**

诊断结果：

```
hackernews.firebaseio.com   DNS ✅ 解析正常   TCP ✅ 70ms 通   TLS ❌ 握手被重置
news.ycombinator.com        DNS ⚠️ 污染（解析到 31.13.84.34，Facebook 的 IP）
                            TCP ❌ 超时      但 HTTPS 却返回真实页面
```

官方 API（两步调用）**在本机不可用**：

```
https://hackernews.firebaseio.com/v0/topstories.json   → 取 ID 列表
https://hackernews.firebaseio.com/v0/item/{id}.json    → 取详情
```

**实际采用**（实测可用，且带 AI 过滤）：

```
https://hnrss.org/newest?q=AI&points=50
```

`hnrss.org` 的其他可用变体（供以后调整）：

```
https://hnrss.org/frontpage          20 条，无过滤
https://hnrss.org/newest             20 条，最新
https://hnrss.org/best               30 条，最高分
https://hnrss.org/frontpage?points=100   17 条，100 分以上
https://hnrss.org/newest?q=LLM&points=30 → 实测 502，不稳定
```

选用 `q=AI&points=50` 的理由：**内容全是 AI 相关**，且 50 分门槛已过滤低质帖，
能减少后续预筛的模型调用。

### MIT Tech Review AI（#27）— 无需接入

它**一直是示范源**（`rss-mit-tech-review-ai`，
feed 为 `https://www.technologyreview.com/topic/artificial-intelligence/feed`）。
本文档早先误标为"疏漏"，原因是直连不通造成"像是没接入"的错觉。

⚠️ 该域名**走代理仍不通**（6 次重试全部 `SSL UNEXPECTED_EOF`），
是唯一一个代理也解决不了的目标。

### Claude 博客（#10）— 已接入

`claude.com/blog/rss.xml` 与 `anthropic.com/rss.xml` 均为 404。2026-10-03 按网页列表接入 `web-claude-blog`：

- 列表项 `div.blog_cms_item`，标题 `.card_blog_title`，链接 `a.clickable_link`，日期 `.u-text-style-caption`
- 只收 `https://claude.com/blog/`
- 分级 T1，`owner_entity_id` 为 `anthropic`

### claude.dev Blog（#49）— 已接入

书签是 48 条之后新加的。RSS 为 `https://claude.dev/rss.xml`，频道说明是 Anthropic 开发者写的 Claude / Claude Code 文章。信源 `rss-claude-dev`，分级 T1_5。`industry/taxonomy.ts` 的 Anthropic 发布域名含 `claude.dev`。

### a16z（#32）— 已接入

`a16z.com/feed/` 与 `a16z.com/ai/feed/` 均为 404。信源 `web-a16z-ai` 读 `https://a16z.com/ai/` 主栏的 `[data-feed-item]`，排除播客和通讯。2026-10-03 首次抓取时，过滤后剩 4 篇书面文章。页面上的推荐轮播（GitHub 仓库、YouTube、栏目链接）没有收。分级 T2。

### Anthropic News — 已接入

不在书签夹里。`web-anthropic-news` 读 `https://www.anthropic.com/news` 的文章列表（`ul[class*="PublicationList"] > li`），只收 `https://www.anthropic.com/news/`。分级 T1。同一页顶部的产品页推荐没有并入。

---

## 五、已接入（对照用）

| # | 名称 | Feed | tier | 来源 |
|---|---|---|---|---|
| 11 | OpenAI News | `openai.com/news/rss.xml` | T1 | 原有示范源 |
| 20 | The Batch | `charonhub.deeplearning.ai/rss/` | T1_5 | 本轮新增 |
| 22 | Deep Learning Weekly | `deeplearningweekly.com/feed` | T2 | 本轮新增 |
| 23 | Import AI | `importai.substack.com/feed` | T2 | 原有示范源 |
| 25 | The Verge AI | `theverge.com/rss/ai-artificial-intelligence/index.xml` | T2 | 原有示范源 |
| 29 | WIRED AI | `wired.com/feed/tag/ai/latest/rss` | T2 | 本轮新增 |
| 30 | TechCrunch AI | `techcrunch.com/category/artificial-intelligence/feed/` | T2 | 原有示范源 |
| 31 | The Gradient | `thegradient.pub/rss/` | T2 | 本轮新增 |
| 33 | Interconnects | `interconnects.ai/feed` | T2 | 本轮新增 |
| 39 | OpenAI Alignment | `alignment.openai.com/rss.xml` | T1 | 本轮新增 |
| 40 | The Decoder | `the-decoder.com/feed/` | T2 | 原有示范源 |
| 45 | Strands Agents | `strandsagents.com/blog/feed.xml` | T1_5 | 本轮新增 |
| 46 | AI 极客新闻 | `aigeeknews.com/feed.xml` | T2 | 本轮新增 |
| 47 | System Design Newsletter | `newsletter.systemdesign.one/feed` | T2 | 本轮新增 |
| 48 | Modal Blog | `modal.com/blog/atom.xml` | T1_5 | 本轮新增 |
| 12 | **Hacker News (AI)** | `hnrss.org/newest?q=AI&points=50` | T2 | 本轮新增 |
| 27 | MIT Tech Review AI | `technologyreview.com/topic/artificial-intelligence/feed` | T2 | 原有示范源 |
| — | VentureBeat AI | `venturebeat.com/category/ai/feed/` | T2 | 额外补充（不在书签中） |
| — | Hugging Face Daily Papers | `huggingface.co/api/daily_papers` | T1 | 本轮新增（json_list，覆盖书签 #4、#5） |
| 49 | **claude.dev Blog** | `claude.dev/rss.xml` | T1_5 | 2026-10-03 新增 |
| 10 | **Claude Blog** | `claude.com/blog`（网页列表，无 RSS） | T1 | 2026-10-03 新增 |
| 32 | **a16z AI** | `a16z.com/ai/`（网页列表，只要书面文章） | T2 | 2026-10-03 新增 |
| — | **Anthropic News** | `anthropic.com/news`（网页列表） | T1 | 2026-10-03 新增（不在书签中） |
| — | **Ben's Bites** | `bensbites.com/feed` | T1 | 2026-10-27 新增（每日 AI 前沿与产品 Newsletter） |
| — | **Wisereads (Readwise)** | `wise.readwise.io/feed` | T1 | 2026-10-27 新增（每周深度长文与认知思维模型） |
| — | **橡树资本备忘录 (Howard Marks)** | `rss.art19.com/the-memo-by-howard-marks` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Compounding Quality** | `compoundingquality.net/feed` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Farnam Street (查理·芒格心智模型)** | `fs.blog/feed/` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Base Hit Investing** | `basehitinvesting.com/` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Fundsmith (Terry Smith)** | `fundsmith.co.uk/.../documents` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Dataroma (13F 持仓变动)** | `dataroma.com/m/home.php` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **Value Investors Club** | `valueinvestorsclub.com/ideas` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **MicroCapClub** | `microcapclub.com/blog/` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **聪明投资者** | `cmtzz.cn/` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **大道无形我有型 (段永平雪球问答)** | `xueqiu.com/u/1247347556` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **老唐的投资笔记 (唐朝深度财报分析)** | `xueqiu.com/u/8290096439` | T1 | 2026-10-26 新增（长期价值投资，仅金融专区） |
| — | **高盛研究 / 华尔街见闻 / 财新网等 18 个股票宏观信源** | 详见更新记录第一轮列表 | T1/T2 | 2026-10-26 新增（金融与股票圈子，仅金融专区） |

**用户明确不接入**：AIHOT（#18，聚合站，避免自我循环）、arXiv（#6）。

---

## 五之二、本轮修复的一个关键缺陷：max_tokens 不足

**现象**：202 篇文章处理失败，报 `No JSON object in model output`，
worker 明确提示"不会自己好"。

**根因**：评分步骤的 `max_tokens` 默认 **1024**（`analyze.ts:66`），
而推理型模型的**思考量与输入长度正相关**。用真实文章正文实测：

| 正文长度 | finish_reason | 思考 tokens | 结果 |
|---|---|---|---|
| 6,001 字 | `length` | **1024**（吃满） | ❌ 空 |
| 4,000 字 | `stop` | 539 | ✅ `{"attentionScore": 57}` |
| 4,550 字 | `length` | **1024**（吃满） | ❌ 空 |

失败文章的正文长度分布为 **18 万、11 万、9.7 万字**，远超阈值。
思考耗尽配额后 `finish_reason: length`，正文被完全挤掉。

**修复**（两处，均从默认值提高）：

| 文件 | 原值 | 新值 |
|---|---|---|
| `packages/backend/src/editorial/analyze.ts` | 1024 | **8192** |
| `packages/backend/src/providers/llm.ts` | 1500 | **8192** |

**效果**：`failed` 从 238 降至 17，`analyzed` 从 32 升至 251。

**参考**：AIHOT 给自己的评分模型 `glm-5.3-flash-selection` 配的是 **65,536**，
说明评分步骤本就需要很大配额；默认的 1024 是给不思考的模型准备的。

**另注**：本模型（`deepseek/deepseek-v4.1-flash`）**无法关闭思考**——
`thinking` / `enable_thinking` / `chat_template_kwargs` / `extra_body` 四种写法实测均无效。
可用的调节是 `reasoning_effort`（`low` 能把思考从 1837 降到 515 tokens）：

```bash
LLM_EXTRA_JSON={"reasoning_effort":"low"}
```

---

## 六、接入方式备忘

信源配置写在 `industry/sources.json`，然后：

```bash
cd quantara
node --env-file=.env scripts/seed.ts     # insert-only，已存在的跳过
```

**rss 类型必填**：`config.feedUrl`
**json_list 类型关键键**：`url`, `titlePaths`, `publishedAtPath`, `externalIdPath`, `urlTemplate`

**注意**：`urlTemplate` 的占位符是**单花括号** `{path}`，不是 `{{path}}`
（见 `json-list.ts` 的 `renderTemplate`）。例如：

```
"urlTemplate": "https://huggingface.co/papers/{paper.id}"
```

**tier 分级**（影响精选门槛，见 `industry/selection.ts`）：

```
T1    官方一手     门槛 60
T1_5  官方账号/准官方  门槛 65
T2    媒体与个人    门槛 76
```

**删源要手动**：`seed` 是 `ON CONFLICT (id) DO NOTHING`，只增不改。
移除信源需直接操作数据库：

```sql
DELETE FROM sources WHERE id = 'xxx';
```

---

## 七、进度

2026-10-03 按书签夹重读后的数量：

| 类别 | 数量 |
|---|---|
| 书签 | **49**（9 月 29 日的 48 条，加上后来的 #49 claude.dev） |
| 已有对应信源 | **22**（#4 与 #5 共用 `json-hf-daily-papers`） |
| 明确不接 | **2**（arXiv #6、AIHOT #18） |
| 尚未接入 | **25** |
| `industry/sources.json` | **35**（另含不在书签里的 VentureBeat、Anthropic News，以及上游示范源） |

尚未接入的书签编号：1、2、3、7、8、9、13、14、15、16、17、19、21、24、26、28、34、35、36、37、38、41、42、43、44。

2026-09-29 记过「健康 20、待重试 11」。那是当时的抓取诊断，这次没有重测。

---

## 八、本轮已完成的其他改动

| 改动 | 说明 |
|---|---|
| **移除 Tibo 重置监控** | `industry/features.ts` 里 `codexResetMonitor: false` |
| **移除 arXiv** | 用户要求；从 `sources.json` 和数据库删除 |
| **新增 Hacker News** | 见上文（#12） |
| **max_tokens 修复** | 见第五节之二 |
| **配置出口代理** | `.env` 的 `EGRESS_PROXY_URL` |

### 2026-10-03 接入

| 改动 | 说明 |
|---|---|
| **claude.dev Blog** | `rss-claude-dev` |
| **Claude Blog** | `web-claude-blog` |
| **a16z AI** | `web-a16z-ai`，排除播客和通讯 |
| **Anthropic News** | `web-anthropic-news` |
| **发布域名** | `claude.dev` 记入 Anthropic（`industry/taxonomy.ts`） |

### 关于 Tibo 重置监控

该模块由 `industry/features.ts` 的 `codexResetMonitor` 开关**统一控制**，
关闭后自动生效的范围：

- 侧边导航入口消失（`more.tsx`）
- 页面 `/codex-reset` 返回 404
- 接口 `/api/v1/codex-resets`、`/api/v1/codex-resets/recent`、
  `/api/site/codex-reset` 返回 404
- 定时任务 `monitor.tick` / `monitor.lookback` 不再注册（`schedules.ts`）
- sitemap 不再收录，OG 图路由返回 404，llms.txt 不再列出

**代码本身保留在仓库中**（`packages/backend/src/monitor/`、
`apps/web/app/features/monitor/`、`apps/web/app/routes/codex-reset.tsx`）。
如需彻底删除文件，按 `docs/customize.md` 的说明整块移除即可。

**注意**：该模块依赖 `SOCIALDATA_API_KEY`（付费采集服务），本机从未配置过。

## 九、aihot.news 上游信源总表（2026-10-04，手工合并）

这一节是一份总表。材料有两份，都是 2026-10-04：

- 早先从关于页、全部动态、精选和热点事件页记下的第九节。关于页当时写启用 **853** 个信源（X 512、RSS 170、网页 130、公众号 23、接口 18），当天抽样 **180** 条。公开条目里对得上名字的大约 **427** 个，写成有原文的 280 条，外加只计入热度的 113 条。
- 下载的《aihot.news 信息源全量清单》。官方口径这时写成 **865**（X 519、RSS 179、网页 124、公众号 23、接口 20）。公开内容里实际出现 **339** 条，另有模型评测榜 **69** 条。它多走了历史日报、周报、月报、RSS 和 sitemap，所以补回了早先没单列的 OpenAI、The Verge、arXiv 分类，以及只在历史日报里出现的 X 账号。

两个总数都留着。后台 `/admin/sources` 不公开，这仍不是那 865 条的全表。

合并是对着名字逐条看的，没有用脚本做模糊去重。能确定是同一条的，主页、出现位置和备注并到一行，全量清单里的那一行不删。同一家的 X、RSS、网页、公众号、接口仍然分行。不能确定是不是同一条的，两行都留，备注里写可能相关。已经接进 `industry/sources.json` 的，备注写已接入，行还在。没有 seed。

第一至第八节是书签和本站接入记录，没有改写。本站有、但这份 aihot 公开清单里没出现的，不写进这一节，包括 MIT Technology Review、WIRED、The Batch、Import AI、Deep Learning Weekly、The Gradient、Strands、AI 极客新闻、System Design Newsletter、AWS Machine Learning。Towards AI、红杉仍只在前面的待接入记录里。aihot.news 自己不作为一条信源。

主页优先用早先第九节记下的地址；X 账号用全量清单里的大小写。全量清单原来的主页大多是「-」，代表域名照它的写法留在「代表域名」。出现位置把两边的说法并成一套：关于页抽样、近7日动态、热点、事件页、历史日报、周报/月报、精选快照。

### X / Twitter（144）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| @typesafeai | X | https://x.com/typesafeai | x.com | 近7日动态、事件页 | 已接入 `x-typesafeai`。 |
| X：AI at Meta (@AIatMeta) | X | https://x.com/AIatMeta | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-aiatmeta`。 |
| X：Aidan Gomez（Cohere CEO，@aidangomez） | X | https://x.com/aidangomez | x.com | 近7日动态、热点、事件页 | 已接入 `x-aidangomez`。 |
| X：AK (@_akhaliq) | X | https://x.com/_akhaliq | x.com | 近7日动态、事件页、精选快照 | 已接入 `x-akhaliq`。 |
| X：Alexandr Wang（Scale AI 创始人/Meta 首席 AI 官） (@alexandr_wang) | X | https://x.com/alexandr_wang | x.com | 历史日报 | 已接入 `x-alexandr-wang`。 |
| X：Amanda Askell（Anthropic 研究员） (@AmandaAskell) | X | https://x.com/AmandaAskell | x.com | 近7日动态、事件页 | 已接入 `x-amandaaskell`。 |
| X：Ammaar Reshi (@ammaar) | X | https://x.com/ammaar | x.com | 近7日动态、事件页 | 已接入 `x-ammaar`。 |
| X：Andrej Karpathy (@karpathy) | X | https://x.com/karpathy | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-karpathy`。 |
| X：Andrew Milich (@milichab) | X | https://x.com/milichab | x.com | 近7日动态、事件页 | 已接入 `x-milichab`。 |
| X：Andrew Ng（DeepLearning.AI 创始人） (@AndrewYNg) | X | https://x.com/AndrewYNg | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-andrewyng`。 |
| X：Anthropic (@AnthropicAI) | X | https://x.com/AnthropicAI | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-anthropicai`。 |
| X：Aravind Srinivas（Perplexity CEO） (@AravSrinivas) | X | https://x.com/AravSrinivas | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-aravsrinivas`。 |
| X：ARC Prize (@arcprize) | X | https://x.com/arcprize | x.com | 近7日动态、事件页 | 已接入 `x-arcprize`。 |
| X：Arena (@arena) | X | https://x.com/arena | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-arena`。 |
| X：Arthur Mensch（Mistral CEO） (@arthurmensch) | X | https://x.com/arthurmensch | x.com | 近7日动态 | 已接入 `x-arthurmensch`。 |
| X：Artificial Analysis (@ArtificialAnlys) | X | https://x.com/ArtificialAnlys | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-artificialanlys`。 |
| X：Barret 李靖 (@barret_china) | X | https://x.com/barret_china | x.com | 关于页抽样、近7日动态、事件页 | 已接入 `x-barret-china`。 |
| X：Boris Cherny (@bcherny) | X | https://x.com/bcherny | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-bcherny`。 |
| X：cb_doge (@cb_doge) | X | https://x.com/cb_doge | x.com | 历史日报 | 已接入 `x-cb-doge`。 |
| X：ChatGPT (@ChatGPT) | X | https://x.com/ChatGPT | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-chatgpt`。 |
| X：Claude (@claudeai) | X | https://x.com/claudeai | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-claudeai`。 |
| X：Claude Devs (@ClaudeDevs) | X | https://x.com/ClaudeDevs | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-claudedevs`。 |
| X：Cloudflare Developers (@CloudflareDev) | X | https://x.com/CloudflareDev | x.com | 历史日报 | 已接入 `x-cloudflaredev`。 |
| X：Clément Delangue（Hugging Face CEO） (@ClementDelangue) | X | https://x.com/ClementDelangue | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-clementdelangue`。 |
| X：Cognition (@cognition) | X | https://x.com/cognition | x.com | 关于页抽样、近7日动态、事件页 | 已接入 `x-cognition`。 |
| X：Cohere（@cohere） | X | https://x.com/cohere | x.com | 近7日动态、热点、事件页 | 已接入 `x-cohere`。 |
| X：Cursor (@cursor_ai) | X | https://x.com/cursor_ai | x.com | 近7日动态、事件页 | 已接入 `x-cursor-ai`。 |
| X：DAIR.AI (@dair_ai) | X | https://x.com/dair_ai | x.com | 近7日动态、事件页 | 已接入 `x-dair-ai`。 |
| X：Dan Hendrycks (@hendrycks) | X | https://x.com/hendrycks | x.com | 近7日动态、热点、事件页、精选快照 | 已接入 `x-hendrycks`。 |
| X：Dario Amodei (@DarioAmodei) | X | https://x.com/DarioAmodei | x.com | 精选快照 | 已接入 `x-darioamodei`。 |
| X：DeepSeek (@deepseek_ai) | X | https://x.com/deepseek_ai | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-deepseek-ai`。 |
| X：Demis Hassabis (@demishassabis) | X | https://x.com/demishassabis | x.com | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `x-demishassabis`。 |
| X：ElevenLabs (@elevenlabs) | X | https://x.com/elevenlabs | x.com | 关于页抽样、近7日动态、事件页 | 已接入 `x-elevenlabs`。 |
| X：Elon Musk (@elonmusk, xAI) | X | https://x.com/elonmusk | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-elonmusk`。 |
| X：Elvis Saravia (@omarsar0, DAIR.AI) | X | https://x.com/omarsar0 | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-omarsar0`。 |
| X：Eric Zakariasson (@ericzakariasson) | X | https://x.com/ericzakariasson | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-ericzakariasson`。 |
| X：Ethan Mollick (@emollick) | X | https://x.com/emollick | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-emollick`。 |
| X：fal (@fal) | X | https://x.com/fal | x.com | 近7日动态、事件页 | 已接入 `x-fal`。 |
| X：Fei-Fei Li (@drfeifei, World Labs) | X | https://x.com/drfeifei | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-drfeifei`。 |
| X：Francois Chollet (@fchollet) | X | https://x.com/fchollet | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-fchollet`。 |
| X：Gemini (@GeminiApp) | X | https://x.com/GeminiApp | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-geminiapp`。 |
| X：Gemini Notebook (@Gemini_Notebook) | X | https://x.com/Gemini_Notebook | x.com | 近7日动态、历史日报、精选快照 | 已接入 `x-gemini-notebook`。 |
| X：Google (@Google) | X | https://x.com/Google | x.com | 近7日动态、事件页 | 已接入 `x-google`。 |
| X：Google AI (@GoogleAI) | X | https://x.com/GoogleAI | x.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-googleai`。 |
| X：Google AI for Developers (@googleaidevs) | X | https://x.com/googleaidevs | x.com | 历史日报、周报/月报、精选快照 | 已接入 `x-googleaidevs`。 |
| X：Google DeepMind (@GoogleDeepMind) | X | https://x.com/GoogleDeepMind | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-googledeepmind`。 |
| X：Greg Brockman (@gdb) | X | https://x.com/gdb | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-gdb`。 |
| X：Grok (@grok) | X | https://x.com/grok | x.com | 近7日动态、事件页 | 已接入 `x-grok`。 |
| X：Grok Bot (@bot) | X | https://x.com/bot | x.com | 关于页抽样、近7日动态、事件页 | 已接入 `x-bot`。 |
| X：Higgsfield AI (@higgsfield) | X | https://x.com/higgsfield | x.com | 近7日动态、事件页 | 已接入 `x-higgsfield`。 |
| X：Ilya Sutskever (@ilyasut) | X | https://x.com/ilyasut | x.com | 精选快照 | 已接入 `x-ilyasut`。 |
| X：Jakub Pachocki（OpenAI 首席科学家，@merettm） | X | https://x.com/merettm | x.com | 精选快照 | 已接入 `x-merettm`。 |
| X：Jason Liu (@jxnlco) | X | https://x.com/jxnlco | x.com | 近7日动态、精选快照 | 已接入 `x-jxnlco`。 |
| X：Jeff Dean (@JeffDean) | X | https://x.com/JeffDean | x.com | 历史日报、精选快照 | 已接入 `x-jeffdean`。 |
| X：Jensen Huang (@JensenHuang) | X | https://x.com/JensenHuang | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-jensenhuang`。 |
| X：Jim Fan (@DrJimFan) | X | https://x.com/DrJimFan | x.com | 历史日报、精选快照 | 已接入 `x-drjimfan`。 |
| X：Josh Woodward (@joshwoodward, Google Labs VP) | X | https://x.com/joshwoodward | x.com | 近7日动态、事件页、精选快照 | 已接入 `x-joshwoodward`。 |
| X：Karina Nguyen（@karinanguyen） | X | https://x.com/karinanguyen | x.com | 近7日动态、事件页 | 已接入 `x-karinanguyen`。 |
| X：karminski (@karminski3) | X | https://x.com/karminski3 | x.com | 事件页、历史日报、精选快照 | 已接入 `x-karminski3`。 |
| X：Kimi.ai (@Kimi_Moonshot) | X | https://x.com/Kimi_Moonshot | x.com | 事件页、历史日报、精选快照 | 已接入 `x-kimi-moonshot`。 |
| X：Krea AI (@krea_ai) | X | https://x.com/krea_ai | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-krea-ai`。 |
| X：Lee Robinson (@leerob) | X | https://x.com/leerob | x.com | 近7日动态 | 已接入 `x-leerob`。 |
| X：Lilian Weng (@lilianweng) | X | https://x.com/lilianweng | x.com | 精选快照 | 已接入 `x-lilianweng`。 |
| X：Logan Kilpatrick (@OfficialLoganK) | X | https://x.com/OfficialLoganK | x.com | 近7日动态、历史日报、精选快照 | 已接入 `x-officiallogank`。 |
| X：Luis Velasco（OpenAI FDE） (@luisvelasco) | X | https://x.com/luisvelasco | x.com | 近7日动态 | 已接入 `x-luisvelasco`。 |
| X：Luma AI (@LumaLabsAI) | X | https://x.com/LumaLabsAI | x.com | 近7日动态、历史日报、精选快照 | 已接入 `x-lumalabsai`。 |
| X：Manus (@ManusAI) | X | https://x.com/ManusAI | x.com | 关于页抽样、近7日动态 | 已接入 `x-manusai`。 |
| X：Marc Andreessen (@pmarca, a16z) | X | https://x.com/pmarca | x.com | 历史日报 | 已接入 `x-pmarca`。 |
| X：Mark Chen（OpenAI 首席研究官，@markchen90） | X | https://x.com/markchen90 | x.com | 精选快照 | 已接入 `x-markchen90`。 |
| X：Mark Zuckerberg (@finkd) | X | https://x.com/finkd | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-finkd`。 |
| X：Meshy (@MeshyAI) | X | https://x.com/MeshyAI | x.com | 近7日动态、事件页 | 已接入 `x-meshyai`。 |
| X：Michael Truell (@mntruell) | X | https://x.com/mntruell | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-mntruell`。 |
| X：Microsoft Research (@MSFTResearch) | X | https://x.com/MSFTResearch | x.com | 近7日动态、历史日报、周报/月报、精选快照 | 已接入 `x-msftresearch`。 |
| X：Midjourney (@midjourney) | X | https://x.com/midjourney | x.com | 近7日动态、历史日报、精选快照 | 已接入 `x-midjourney`。 |
| X：MiniMax (@MiniMax_AI) | X | https://x.com/MiniMax_AI | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-minimax-ai`。 |
| X：MiniMax Design (H3) (@Hailuo_AI) | X | https://x.com/Hailuo_AI | x.com | 近7日动态、事件页 | 已接入 `x-hailuo-ai`。 |
| X：Mira Murati（@miramurati） | X | https://x.com/miramurati | x.com | 精选快照 | 已接入 `x-miramurati`。 |
| X：ModelScope 魔搭 (@ModelScope2022) | X | https://x.com/ModelScope2022 | x.com | 历史日报 | 已接入 `x-modelscope2022`。 |
| X：Mustafa Suleyman（Microsoft AI CEO） (@mustafasuleyman) | X | https://x.com/mustafasuleyman | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-mustafasuleyman`。 |
| X：Nathan Lambert (@natolambert) | X | https://x.com/natolambert | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-natolambert`。 |
| X：Noah Zweben（@noahzweben） | X | https://x.com/noahzweben | x.com | 近7日动态、事件页 | 已接入 `x-noahzweben`。 |
| X：Noam Brown (@polynoamial) | X | https://x.com/polynoamial | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-polynoamial`。 |
| X：Noam Shazeer（@NoamShazeer） | X | https://x.com/NoamShazeer | x.com | 精选快照 | 已接入 `x-noamshazeer`。 |
| X：NVIDIA (@nvidia) | X | https://x.com/nvidia | x.com | 历史日报 | 已接入 `x-nvidia`。 |
| X：NVIDIA AI (@NVIDIAAI) | X | https://x.com/NVIDIAAI | x.com | 历史日报 | 已接入 `x-nvidiaai`。 |
| X：Odyssey (@odysseyml) | X | https://x.com/odysseyml | x.com | 近7日动态 | 已接入 `x-odysseyml`。 |
| X：OpenAI (@OpenAI) | X | https://x.com/OpenAI | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-openai`。 |
| X：OpenAI Developers (@OpenAIDevs) | X | https://x.com/OpenAIDevs | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-openaidevs`。 |
| X：OpenClaw (@openclaw) | X | https://x.com/openclaw | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-openclaw`。 |
| X：opencode (@opencode) | X | https://x.com/opencode | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-opencode`。 |
| X：OpenRouter (@OpenRouter) | X | https://x.com/OpenRouter | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-openrouter`。 |
| X：Perplexity (@perplexity_ai) | X | https://x.com/perplexity_ai | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-perplexity-ai`。 |
| X：Peter McCrory（Anthropic 首席经济学家，@PeterMcCrory） | X | https://x.com/PeterMcCrory | x.com | 近7日动态、精选快照 | 已接入 `x-petermccrory`。 |
| X：Peter Steinberger (@steipete) | X | https://x.com/steipete | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-steipete`。 |
| X：PixVerse (@PixVerse) | X | https://x.com/PixVerse | x.com | 近7日动态、事件页、历史日报 | 已接入 `x-pixverse`。 |
| X：Replit (@Replit) | X | https://x.com/Replit | x.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-replit`。 |
| X：Rohan Paul (@rohanpaul_ai) | X | https://x.com/rohanpaul_ai | x.com | 近7日动态、热点、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-rohanpaul-ai`。 |
| X：Runway (@runwayml) | X | https://x.com/runwayml | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-runwayml`。 |
| X：Sakana AI (@SakanaAILabs) | X | https://x.com/SakanaAILabs | x.com | 历史日报 | 已接入 `x-sakanaailabs`。 |
| X：Sam Altman (@sama) | X | https://x.com/sama | x.com | 关于页抽样、近7日动态、热点、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-sama`。 |
| X：Satya Nadella (@satyanadella) | X | https://x.com/satyanadella | x.com | 事件页、历史日报、精选快照 | 已接入 `x-satyanadella`。 |
| X：SemiAnalysis (@SemiAnalysis_) | X | https://x.com/SemiAnalysis_ | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-semianalysis-`。 |
| X：Sherwin Wu（@sherwinwu） | X | https://x.com/sherwinwu | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-sherwinwu`。 |
| X：Sky Computing Lab (@haoailab) | X | https://x.com/haoailab | x.com | 关于页抽样、近7日动态、历史日报、精选快照 | 已接入 `x-haoailab`。 |
| X：SpaceXAI (@SpaceXAI) | X | https://x.com/SpaceXAI | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-spacexai`。 |
| X：Sundar Pichai (@sundarpichai) | X | https://x.com/sundarpichai | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-sundarpichai`。 |
| X：Suno (@suno) | X | https://x.com/suno | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-suno`。 |
| X：swyx (@swyx) | X | https://x.com/swyx | x.com | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `x-swyx`。 |
| X：Tencent WorkBuddy (@WorkBuddy_AI) | X | https://x.com/WorkBuddy_AI | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-workbuddy-ai`。 |
| X：Testing Catalog (@testingcatalog) | X | https://x.com/testingcatalog | x.com | 近7日动态、热点、事件页、历史日报、精选快照 | 已接入 `x-testingcatalog`。 |
| X：Thariq (@trq212) | X | https://x.com/trq212 | x.com | 近7日动态、热点、事件页、历史日报、精选快照 | 已接入 `x-trq212`。 |
| X：Thinking Machines (@thinkymachines) | X | https://x.com/thinkymachines | x.com | 事件页、历史日报、精选快照 | 已接入 `x-thinkymachines`。 |
| X：Thomas Wolf（Hugging Face 联创/CSO） (@Thom_Wolf) | X | https://x.com/Thom_Wolf | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-thom-wolf`。 |
| X：Tianyi Cui（@tianyi） | X | https://x.com/tianyi | x.com | 近7日动态、事件页 | 已接入 `x-tianyi`。 |
| X：Tibo (@thsottiaux) | X | https://x.com/thsottiaux | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-thsottiaux`。 |
| X：Unsloth (@UnslothAI) | X | https://x.com/UnslothAI | x.com | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `x-unslothai`。 |
| X：Viggle AI (@ViggleAI) | X | https://x.com/ViggleAI | x.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `x-viggleai`。 |
| X：World Labs (@theworldlabs) | X | https://x.com/theworldlabs | x.com | 关于页抽样、近7日动态、事件页 | 已接入 `x-theworldlabs`。 |
| X：X.PIN (@thexpin) | X | https://x.com/thexpin | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-thexpin`。 |
| X：Yann LeCun (@ylecun) | X | https://x.com/ylecun | x.com | 关于页抽样、历史日报、精选快照 | 已接入 `x-ylecun`。 |
| X：Yuchen Jin (@Yuchenj_UW) | X | https://x.com/Yuchenj_UW | x.com | 近7日动态、热点、事件页、历史日报、精选快照 | 已接入 `x-yuchenj-uw`。 |
| X：华为云 (@HuaweiCloud1) | X | https://x.com/HuaweiCloud1 | x.com | 关于页抽样、历史日报、精选快照 | 已接入 `x-huaweicloud1`。 |
| X：可灵 Kling AI (@Kling_ai) | X | https://x.com/Kling_ai | x.com | 近7日动态、事件页、历史日报 | 已接入 `x-kling-ai`。 |
| X：唐杰（@jietang） | X | https://x.com/jietang | x.com | 精选快照 | 已接入 `x-jietang`。 |
| X：商汤 SenseTime (@SenseTime_AI) | X | https://x.com/SenseTime_AI | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-sensetime-ai`。 |
| X：宇树 Unitree (@UnitreeRobotics) | X | https://x.com/UnitreeRobotics | x.com | 近7日动态 | 已接入 `x-unitreerobotics`。 |
| X：小北 (@frxiaobei) | X | https://x.com/frxiaobei | x.com | 近7日动态、热点、事件页、历史日报、精选快照 | 已接入 `x-frxiaobei`。 |
| X：小米 MiMo (@XiaomiMiMo) | X | https://x.com/XiaomiMiMo | x.com | 关于页抽样、历史日报、精选快照 | 已接入 `x-xiaomimimo`。 |
| X：智谱 Z.ai (@Zai_org) | X | https://x.com/Zai_org | x.com | 事件页、历史日报、精选快照 | 已接入 `x-zai-org`。 |
| X：汗青 HQ (@hq4ai) | X | https://x.com/hq4ai | x.com | 近7日动态、事件页 | 已接入 `x-hq4ai`。 |
| X：洪明 (@hongming731) | X | https://x.com/hongming731 | x.com | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `x-hongming731`。 |
| X：百川智能 (@BaichuanAI) | X | https://x.com/BaichuanAI | x.com | 精选快照 | 已接入 `x-baichuanai`。 |
| X：百度 Baidu (@Baidu_Inc) | X | https://x.com/Baidu_Inc | x.com | 近7日动态、历史日报、周报/月报、精选快照 | 已接入 `x-baidu-inc`。 |
| X：硅基流动 SiliconFlow (@SiliconFlowAI) | X | https://x.com/SiliconFlowAI | x.com | 事件页、历史日报、周报/月报、精选快照 | 已接入 `x-siliconflowai`。 |
| X：罗福莉 (@_LuoFuli) | X | https://x.com/_LuoFuli | x.com | 关于页抽样、精选快照 | 已接入 `x-luofuli`。 |
| X：美团 LongCat (@Meituan_LongCat) | X | https://x.com/Meituan_LongCat | x.com | 历史日报、周报/月报、精选快照 | 已接入 `x-meituan-longcat`。 |
| X：腾讯混元 (@TencentHunyuan) | X | https://x.com/TencentHunyuan | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-tencenthunyuan`。 |
| X：蚂蚁百灵 (@AntLingAGI) | X | https://x.com/AntLingAGI | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-antlingagi`。 |
| X：谢赛宁 (@sainingxie) | X | https://x.com/sainingxie | x.com | 历史日报、精选快照 | 已接入 `x-sainingxie`。 |
| X：通义千问 / Qwen (@Alibaba_Qwen) | X | https://x.com/Alibaba_Qwen | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-alibaba-qwen`。 |
| X：郭明錤 Ming-Chi Kuo (@mingchikuo) | X | https://x.com/mingchikuo | x.com | 近7日动态 | 已接入 `x-mingchikuo`。 |
| X：阶跃星辰 StepFun (@StepFun_ai) | X | https://x.com/StepFun_ai | x.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `x-stepfun-ai`。 |
| X：面壁智能 OpenBMB (@OpenBMB) | X | https://x.com/OpenBMB | x.com | 近7日动态、历史日报、周报/月报、精选快照 | 已接入 `x-openbmb`。 |
| X：马东锡 NLP (@dongxi_nlp) | X | https://x.com/dongxi_nlp | x.com | 近7日动态、事件页 | 已接入 `x-dongxi-nlp`。 |

### 微信公众号（23）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| 公众号：DeepSeek（深度求索） | 公众号 | — | mp.weixin.qq.com | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：MiniMax（稀宇科技） | 公众号 | — | mp.weixin.qq.com | 历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：京东JoyAI | 公众号 | — | mp.weixin.qq.com | 关于页抽样、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：千问APP（阿里） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：卡尔的AI沃茨 | 公众号 | — | mp.weixin.qq.com | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：可灵AI（快手·视频） | 公众号 | — | mp.weixin.qq.com | 近7日动态、事件页、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：小米 MiMo | 公众号 | — | mp.weixin.qq.com | 历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：小红书技术（dots.llm） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：数字生命卡兹克 | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：昆仑万维（天工） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：智谱（GLM） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：月之暗面（Kimi） | 公众号 | — | mp.weixin.qq.com | 历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：火山引擎 | 公众号 | — | mp.weixin.qq.com | 近7日动态、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：生数科技（Vidu·视频） | 公众号 | — | mp.weixin.qq.com | 历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：百度智能云（文心） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：腾讯元宝 | 公众号 | — | mp.weixin.qq.com | 近7日动态、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：腾讯混元 | 公众号 | — | mp.weixin.qq.com | 事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：蚂蚁百灵（Ling） | 公众号 | — | mp.weixin.qq.com | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：豆包（字节） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：通义实验室（千问） | 公众号 | — | mp.weixin.qq.com | 历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：阶跃星辰（Step） | 公众号 | — | mp.weixin.qq.com | 事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：面壁智能（MiniCPM） | 公众号 | — | mp.weixin.qq.com | 关于页抽样、近7日动态、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |
| 公众号：龙猫LongCat（美团） | 公众号 | — | mp.weixin.qq.com | 历史日报、周报/月报、精选快照 | 两边都见到。早先备注：原文在微信里。未接入。 |

### RSS（61）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| 404 Media（RSS） | RSS | https://404media.co/ | 404media.co | 近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-404-media`。 |
| a16z：News（RSS） | RSS | https://a16z.news/ | a16z.news | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-a16z-news`。 |
| Ahead of AI（RSS） | RSS | https://magazine.sebastianraschka.com/ | magazine.sebastianraschka.com | 近7日动态、事件页 | 已接入 `rss-ahead-of-ai`。 |
| AI as Normal Technology（RSS） | RSS | https://normaltech.ai/ | normaltech.ai | 近7日动态、精选快照 | 已接入 `rss-normal-tech`。 |
| Ai2 / Allen Institute for AI（RSS） | RSS | https://allenai.org/ | allenai.org | 近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-allenai`。 |
| Answer.AI 官方研发博客（RSS） | RSS | https://answer.ai/ | answer.ai | 精选快照 | 已接入 `rss-answer-ai`。 |
| Anthropic：Claude.dev 开发者博客（RSS） | RSS | — | claude.dev | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-claude-dev`。行保留，没有从这份清单里拿掉。 |
| Apple Machine Learning Research（RSS） | RSS | https://machinelearning.apple.com/ | machinelearning.apple.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-apple-ml`。 |
| Apple：Newsroom（RSS） | RSS | https://apple.com/ | apple.com | 近7日动态、历史日报、周报/月报、精选快照 | 已接入 `rss-apple-newsroom`。 |
| Ars Technica：AI（RSS） | RSS | — | arstechnica.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-ars-technica-ai`。行保留。 |
| Bloomberg：Technology（RSS） | RSS | — | bloomberg.com | 历史日报、周报/月报 | 全量清单有，早先第九节没单列。未接入。 |
| Chips and Cheese（RSS） | RSS | https://chipsandcheese.com/ | chipsandcheese.com | 近7日动态、事件页 | 已接入 `rss-chips-and-cheese`。 |
| Chinmay Karkar：Notes & Research（JSON） | 接口 | https://chinmaykarkar.com/blog/ | chinmaykarkar.com | 精选快照 | 已接入 `json-chinmaykarkar`。收录强化学习与大模型后训练深度实验笔记。 |
| Claude Code：GitHub Releases（RSS） | RSS | — | github.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |
| Claude Platform：开发者版本说明（RSS） | RSS | https://platform.claude.com/ | platform.claude.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Databricks：Blog（RSS） | RSS | https://databricks.com/ | databricks.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-databricks`。 |
| Dwarkesh Patel：Podcast & Blog（RSS） | RSS | https://dwarkesh.com/ | dwarkesh.com | 近7日动态、历史日报、精选快照 | 已接入 `rss-dwarkesh`。 |
| elsewhere：文章（RSS） | RSS | https://elsewhere.news/ | elsewhere.news | 关于页抽样、近7日动态 | 已接入 `rss-elsewhere`。 |
| Ethan Mollick：One Useful Thing（RSS） | RSS | https://oneusefulthing.org/ | oneusefulthing.org | 近7日动态、历史日报、精选快照 | 已接入 `rss-one-useful-thing`。 |
| Factory 研究 / 产品（RSS） | RSS | https://factory.ai/ | factory.ai | 近7日动态、事件页、精选快照 | 两边都见到。未接入。 |
| Gary Marcus：The Road to AI We Can Trust（RSS） | RSS | https://garymarcus.substack.com/ | garymarcus.substack.com | 关于页抽样、近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-gary-marcus`。 |
| Google AI：DEV 作者专属（RSS） | RSS | https://dev.to/ | dev.to | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 页面上的订阅是 dev.to 全站，不是这个作者，没有接。 |
| Google Blog：AI（RSS） | RSS | https://blog.google/ | blog.google | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-google-blog`。 |
| Google Cloud：Databases（RSS） | RSS | https://cloud.google.com/ | cloud.google.com | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Google DeepMind：Blog（RSS） | RSS | — | deepmind.google | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-google-deepmind`。X @GoogleDeepMind 另列。 |
| Google Developers Blog（RSS） | RSS | https://developers.googleblog.com/ | developers.googleblog.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-google-developers`。 |
| Hugging Face：Blog（RSS） | RSS | — | huggingface.co | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-hugging-face`。Daily Papers、GitHub 新仓库和 X 账号另列。 |
| IT之家（RSS） | RSS | https://ithome.com/ | ithome.com | 近7日动态、热点、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-ithome`。 |
| Johann Rehberger / Embrace The Red（RSS） | RSS | https://embracethered.com/ | embracethered.com | 近7日动态、精选快照 | 已接入 `rss-embrace-the-red`。 |
| LangChain：Blog（RSS） | RSS | https://langchain.com/ | langchain.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-langchain`。 |
| Latent Space（RSS） | RSS | — | latent.space | 近7日动态、事件页 | 已接入 `rss-latent-space`。行保留。 |
| Lilian Weng：Lil'Log（RSS） | RSS | https://lilianweng.github.io/ | lilianweng.github.io | 精选快照 | 已接入 `rss-lilian-weng`。 |
| Linear：Now（RSS） | RSS | https://linear.app/ | linear.app | 历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| MarkTechPost（RSS） | RSS | https://marktechpost.com/ | marktechpost.com | 近7日动态、热点、事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Meta Engineering Blog（RSS） | RSS | https://engineering.fb.com/ | engineering.fb.com | 历史日报、周报/月报、精选快照 | 已接入 `rss-meta-engineering`。 |
| Meta：Newsroom · AI（RSS） | RSS | https://about.fb.com/ | about.fb.com | 近7日动态、精选快照 | 两边都见到。未接入。 |
| Microsoft Research 博客（RSS） | RSS | — | microsoft.com | 近7日动态、精选快照 | 已接入 `rss-microsoft-research`。Official Blog 和 X @MSFTResearch 另列。 |
| Microsoft：Official Blog（RSS） | RSS | https://blogs.microsoft.com/ | blogs.microsoft.com | 近7日动态、事件页、精选快照 | 两边都见到。未接入。 |
| Midjourney：Updates（RSS） | RSS | https://updates.midjourney.com/ | updates.midjourney.com | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-midjourney-updates`。 |
| MIT News（RSS） | RSS | https://news.mit.edu/ | news.mit.edu | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Modal 官方工程博客（RSS） | RSS | — | modal.com | 近7日动态、历史日报、精选快照 | 已接入 `rss-modal-blog`。早先第九节因已接入没再单列，这次从全量清单补回。 |
| Nathan Lambert：Interconnects（RSS） | RSS | — | interconnects.ai | 事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-interconnects`。X @natolambert 另列。 |
| Nature：Machine Learning 主题（RSS） | RSS | — | nature.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| Newcomer 新闻长文（RSS） | RSS | https://newcomer.co/ | newcomer.co | 近7日动态、事件页、精选快照 | 已接入 `rss-newcomer`。 |
| NVIDIA Blog（RSS） | RSS | — | blogs.nvidia.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-nvidia-blog`。Newsroom、NVIDIA AI Blog、两条 Technical Blog、Agentic AI 网页、X @nvidia、X @NVIDIAAI 都另列。 |
| NVIDIA：Newsroom（RSS） | RSS | https://nvidianews.nvidia.com/ | nvidianews.nvidia.com | 近7日动态、事件页、精选快照 | 已接入 `rss-nvidia-newsroom`。 |
| OpenAI Developers（RSS） | RSS | https://developers.openai.com/ | developers.openai.com | 关于页抽样、近7日动态、精选快照 | 已接入 `rss-openai-developers`。 |
| OpenAI：Alignment 研究博客（RSS） | RSS | — | alignment.openai.com | 历史日报、精选快照 | 已接入 `rss-openai-alignment`。失准报告是另一条网页，不并。 |
| OpenRouter：Announcements（RSS） | RSS | https://openrouter.ai/ | openrouter.ai | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Pragmatic Engineer（RSS） | RSS | https://newsletter.pragmaticengineer.com/ | newsletter.pragmaticengineer.com | 关于页抽样、近7日动态、历史日报、精选快照 | 已接入 `rss-pragmatic-engineer`。 |
| Sam Altman：Blog（RSS） | RSS | https://blog.samaltman.com/ | blog.samaltman.com | 精选快照 | 已接入 `rss-sam-altman`。 |
| SemiAnalysis 长文 RSS（RSS） | RSS | https://newsletter.semianalysis.com/ | newsletter.semianalysis.com | 近7日动态、事件页、精选快照 | 已接入 `rss-semianalysis`。 |
| Sierra：Blog（RSS） | RSS | https://sierra.ai/ | sierra.ai | 近7日动态、历史日报、精选快照 | 已接入 `rss-sierra`。 |
| Steve Yegge：Medium（RSS） | RSS | https://steve-yegge.medium.com/ | steve-yegge.medium.com | 精选快照 | 已接入 `rss-steve-yegge`。 |
| TechCrunch：AI（RSS） | RSS | — | techcrunch.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-techcrunch-ai`。行保留。 |
| The Decoder：AI News（RSS） | RSS | — | the-decoder.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-the-decoder`。行保留。 |
| The Verge：AI（RSS） | RSS | — | theverge.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-the-verge-ai`。订阅版科技是另一条 feed，不并。 |
| The Verge：订阅版科技（RSS） | RSS | — | theverge.com | 历史日报、周报/月报 | 未接入。和 The Verge：AI 不是同一条 feed。 |
| Thinking Machines Lab：官方博客（RSS） | RSS | https://thinkingmachines.ai/ | thinkingmachines.ai | 历史日报、精选快照 | 已接入 `rss-thinking-machines`。 |
| Together AI 研究与产品博客（RSS） | RSS | https://together.ai/ | together.ai | 精选快照 | 已接入 `rss-together`。 |
| VentureBeat：AI（RSS） | RSS | — | venturebeat.com | 历史日报 | 已接入 `rss-venturebeat-ai`。行保留。 |
| vLLM 官方博客（RSS） | RSS | https://vllm.ai/ | vllm.ai | 近7日动态、历史日报、精选快照 | 两边都见到。未接入。 |

### 网页（50）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| AGIBOT 智元（网页） | 网页 | https://agibot.com.cn/ | agibot.com.cn | 近7日动态、事件页 | 两边都见到。未接入。 |
| Andrej Karpathy：Blog（网页） | 网页 | https://karpathy.ai/ | karpathy.ai | 关于页抽样、近7日动态、精选快照 | 已接入 `rss-karpathy`。 |
| Anthropic：Alignment Science Blog（网页） | 网页 | https://alignment.anthropic.com/ | alignment.anthropic.com | 精选快照 | 未接入。不是 /news/，也不是 Claude 博客。 |
| Anthropic：Newsroom（网页） | 网页 | — | anthropic.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `web-anthropic-news`，只收 /news/。Research、Engineering、The Institute、Alignment Science、Transformer Circuits 另列。 |
| Artificial Analysis 完整文章（网页） | 网页 | https://artificialanalysis.ai/ | artificialanalysis.ai | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 未接入。主页 artificialanalysis.ai。早先还记了 https://x.com/artificialanlys 。X 账号另列。 |
| Artificial Intelligence News（网页） | 网页 | https://artificialintelligence-news.com/ | artificialintelligence-news.com | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Augment Code 博客（网页） | 网页 | https://augmentcode.com/ | augmentcode.com | 精选快照 | 两边都见到。未接入。 |
| Baseten 工程博客（网页） | 网页 | https://baseten.co/ | baseten.co | 近7日动态、事件页、精选快照 | 两边都见到。未接入。 |
| Black Forest Labs：Blog（网页） | 网页 | https://bfl.ai/ | bfl.ai | 历史日报、精选快照 | 两边都见到。未接入。 |
| Cerebras：Blog（网页） | 网页 | https://cerebras.ai/ | cerebras.ai | 关于页抽样、近7日动态 | 两边都见到。未接入。 |
| Claude：Blog（网页） | 网页 | — | claude.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `web-claude-blog`。claude.dev、Claude Code Releases、Platform 版本说明和 X 账号另列。 |
| Cognition 模型 / Devin 博客（网页） | 网页 | https://cognition.com/ | cognition.com | 关于页抽样、历史日报、精选快照 | 两边都见到。未接入。 |
| Cohere 产品与研究博客（网页） | 网页 | https://cohere.com/ | cohere.com | 关于页抽样、精选快照 | 两边都见到。未接入。 |
| Dario Amodei：Blog（网页） | 网页 | https://darioamodei.com/ | darioamodei.com | 精选快照 | 未接入。主页用 darioamodei.com。早先站点格写成 https://x.com/darioamodei 。X 账号另列。 |
| DataGuidance：Artificial Intelligence（网页） | 网页 | — | dataguidance.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| ElevenLabs：Blog（网页） | 网页 | https://elevenlabs.io/ | elevenlabs.io | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Every：最新文章（网页） | 网页 | https://every.to/ | every.to | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Fireworks AI（网页） | 网页 | https://fireworks.ai/ | fireworks.ai | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Goodfire Research（网页） | 网页 | https://goodfire.com/ | goodfire.com | 近7日动态、历史日报、精选快照 | 两边都见到。未接入。 |
| Google Research：Blog（网页） | 网页 | — | research.google | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 本站已接入的是 `rss-google-research`。aihot 把这一条标成网页。渠道不同，这一行仍留。 |
| Hamel Husain 长文（网页） | 网页 | https://hamel.dev/ | hamel.dev | 关于页抽样、近7日动态 | 已接入 `rss-hamel-husain`。 |
| Inception Labs：Blog（网页） | 网页 | https://inceptionlabs.ai/ | inceptionlabs.ai | 精选快照 | 两边都见到。未接入。 |
| Liquid AI 模型与工程博客（网页） | 网页 | https://liquid.ai/ | liquid.ai | 精选快照 | 两边都见到。未接入。 |
| Manus：Blog（网页） | 网页 | https://manus.im/ | manus.im | 关于页抽样、近7日动态、历史日报、精选快照 | 两边都见到。未接入。 |
| Meta AI：Blog（网页） | 网页 | https://ai.meta.com/ | ai.meta.com | 精选快照 | 两边都见到。未接入。 |
| Meta AI：Research Blog（网页） | 网页 | https://research.meta.ai/ | research.meta.ai | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| METR：Blog（网页） | 网页 | https://metr.org/ | metr.org | 近7日动态、历史日报、精选快照 | 订阅 https://metr.org/feed.xml 超过抓取大小上限，没有留下配置。 |
| METR：Notes（网页） | 网页 | https://metr.org/ | metr.org | 近7日动态、精选快照 | 和 Blog、Research 是同一条订阅，超过抓取大小上限，没有接。 |
| METR：Research（网页） | 网页 | https://metr.org/ | metr.org | 精选快照 | 和 Blog、Notes 是同一条订阅，超过抓取大小上限，没有接。 |
| Microsoft AI：官方博客（网页） | 网页 | https://microsoft.ai/ | microsoft.ai | 近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| MiniMax：Blog（网页） | 网页 | https://minimax.io/ | minimax.io | 历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Mistral AI：News（网页） | 网页 | — | mistral.ai | 近7日动态、历史日报、周报/月报、精选快照 | 本站已接入的是 `rss-mistral`。aihot 标成网页。这一行仍留。 |
| NVIDIA Blog：Agentic AI（网页） | 网页 | — | blogs.nvidia.com | 历史日报、周报/月报 | 未接入。与 NVIDIA Blog RSS 分开。 |
| OpenAI Developers：Blog（网页） | 网页 | https://developers.openai.com/ | developers.openai.com | 精选快照 | 与 OpenAI Developers RSS 同一条订阅 `rss-openai-developers`，没有再单接。 |
| OpenAI：失准报告与通报（网页） | 网页 | — | alignment.openai.com | 近7日动态、事件页、历史日报、精选快照 | 未接入。和已接入的 Alignment RSS 同在 alignment.openai.com，是另一条页面，不并。 |
| OpenAI：部署安全与系统卡（网页） | 网页 | https://deploymentsafety.openai.com/ | deploymentsafety.openai.com | 近7日动态、事件页、精选快照 | 已接入 `rss-openai-deployment-safety`。 |
| OpenMOSS / 复旦NLP / 上海创智 / MOSI（网页） | 网页 | https://openmoss.ai/ | openmoss.ai | 精选快照 | 两边都见到。未接入。 |
| Prime Intellect（网页） | 网页 | https://primeintellect.ai/ | primeintellect.ai | 关于页抽样、近7日动态、事件页、历史日报、精选快照 | 两边都见到。未接入。 |
| Runway：Changelog（网页） | 网页 | — | app.runwayml.com | 历史日报 | 未接入。与 Runway：News 分开。 |
| Runway：News（网页） | 网页 | https://runwayml.com/ | runwayml.com | 近7日动态、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Sakana AI：Blog（网页） | 网页 | https://sakana.ai/ | sakana.ai | 精选快照 | 已接入 `rss-sakana`。 |
| Sarvam AI（网页） | 网页 | https://sarvam.ai/ | sarvam.ai | 近7日动态、历史日报、精选快照 | 已接入 `rss-sarvam`。 |
| Stanford HAI News（网页） | 网页 | https://hai.stanford.edu/ | hai.stanford.edu | 近7日动态、精选快照 | 两边都见到。未接入。 |
| Suno：Blog（网页） | 网页 | https://suno.com/ | suno.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Thinking Machines Lab：News（网页） | 网页 | — | thinkingmachines.ai | 精选快照 | 未接入。与官方博客 RSS、X @thinkymachines 分开。 |
| Transluce（网页） | 网页 | https://transluce.org/ | transluce.org | 近7日动态、历史日报、精选快照 | 两边都见到。未接入。 |
| xAI：News（网页） | 网页 | https://x.ai/ | x.ai | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Zyphra Research（网页） | 网页 | https://zyphra.com/ | zyphra.com | 近7日动态、精选快照 | 两边都见到。未接入。 |
| 英国 AI Security Institute：Blog（网页） | 网页 | https://aisi.gov.uk/ | aisi.gov.uk | 近7日动态、精选快照 | 两边都见到。未接入。 |
| 蚂蚁百灵：Developer Blog（网页） | 网页 | https://developer.ant-ling.com/ | developer.ant-ling.com | 历史日报、精选快照 | 两边都见到。未接入。 |

### 官方博客与接口（18）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| Alibaba：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| browser-use：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| DeepSeek：API 更新日志 | 接口 | https://api-docs.deepseek.com/ | api-docs.deepseek.com | 历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| DeepSeek：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| Hugging Face：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| Microsoft：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| Nous Research：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| OpenAI：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| OpenBMB（清华 NLP）：GitHub 新仓库 | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| Qwen：Blog Retrieval（API） | 接口 | https://qwen.ai/ | qwen.ai | 事件页、历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| 字节 Seed：Research Feed（网页内嵌数据） | 接口 | https://seed.bytedance.com/ | seed.bytedance.com | 历史日报、精选快照 | 两边都见到。未接入。 |
| 字节 Seed：Research Papers（网页内嵌数据） | 接口 | — | arxiv.org | 关于页抽样、精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |
| 小米 MiMo：GitHub 新仓库（模型发布） | 接口 | — | github.com | 历史日报 | 全量清单有，早先第九节没单列。未接入。 |
| 小米 MiMo：官网发布与博客 | 接口 | https://mimo.xiaomi.com/ | mimo.xiaomi.com | 关于页抽样、近7日动态、精选快照 | 两边都见到。未接入。 |
| 美团 LongCat：HuggingFace 新模型 | 接口 | https://huggingface.co/ | huggingface.co | 历史日报、精选快照 | 页面给出的是已经接入的 Hugging Face Blog，不是新模型列表，没有接。 |
| 腾讯混元：Research（API） | 接口 | https://hunyuan.tencent.com/ | hunyuan.tencent.com | 事件页、精选快照 | 两边都见到。未接入。 |
| 蚂蚁 inclusionAI：GitHub 新仓库 | 接口 | — | github.com | 关于页抽样、事件页、历史日报、精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |
| 蚂蚁 inclusionAI：HuggingFace 新模型 | 接口 | https://huggingface.co/ | huggingface.co | 事件页、历史日报、精选快照 | 页面给出的是已经接入的 Hugging Face Blog，不是新模型列表，没有接。 |

### 官方博客与其他（37）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| Anthropic：Engineering（事故复盘 + 工程实践 · 网页） | 官方博客与其他 | https://anthropic.com/ | anthropic.com | 历史日报、精选快照 | 未接入。不是 /news/。 |
| Anthropic：Research（发表成果 · 网页） | 官方博客与其他 | https://anthropic.com/ | anthropic.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `web-anthropic-research`。收录 /research/ 下前沿研究成果。 |
| Anthropic：The Institute（旗舰研究长文 · 网页） | 官方博客与其他 | https://anthropic.com/ | anthropic.com | 历史日报、精选快照 | 未接入。不是 /news/。 |
| Anthropic：Transformer Circuits（可解释性研究） | 官方博客与其他 | https://transformer-circuits.pub/ | transformer-circuits.pub | 历史日报、精选快照 | 已接入 `rss-transformer-circuits`。 |
| ARC Prize：官方博客 | 官方博客与其他 | https://arcprize.org/ | arcprize.org | 精选快照 | 已接入 `rss-arc-prize`。 |
| BAIR：Berkeley AI Research Blog | 官方博客与其他 | — | bair.berkeley.edu | 历史日报、精选快照 | 已接入 `rss-bair`。行保留。 |
| Baseten Base Labs：模型研究 | 官方博客与其他 | https://labs.baseten.co/ | labs.baseten.co | 近7日动态、事件页 | 两边都见到。早先没标类型，分组按全量清单。未接入。 |
| Berkeley RDI：Blog（AI 安全与评测） | 官方博客与其他 | https://rdi.berkeley.edu/ | rdi.berkeley.edu | 历史日报、精选快照 | 已接入 `rss-berkeley-rdi`。 |
| Canary Media：Data Centers 原创报道 | 官方博客与其他 | https://canarymedia.com/ | canarymedia.com | 近7日动态 | 订阅是 Canary Media 全站，不是 Data Centers 栏目，没有接。 |
| Cato AI Labs：AI安全原创研究 | 官方博客与其他 | https://catonetworks.com/ | catonetworks.com | 精选快照 | 两边都见到。早先没标类型，分组按全量清单。未接入。 |
| Cloudflare Blog | 官方博客与其他 | — | blog.cloudflare.com | 历史日报、周报/月报 | 全量清单有，早先第九节没单列。未接入。 |
| CMU：Machine Learning Blog | 官方博客与其他 | https://blog.ml.cmu.edu/ | blog.ml.cmu.edu | 历史日报、精选快照 | 已接入 `rss-cmu-ml`。 |
| Cohere Labs：官方研究博客 | 官方博客与其他 | https://cohere.com/ | cohere.com | 精选快照 | 两边都见到。未接入。 |
| Cursor Blog | 官方博客与其他 | https://cursor.com/ | cursor.com | 事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-cursor`。 |
| Eugene Yan：Writing | 官方博客与其他 | https://eugeneyan.com/ | eugeneyan.com | 精选快照 | 已接入 `rss-eugene-yan`。 |
| FireRedTeam：原创语音与多模态项目 | 官方博客与其他 | — | github.com | 精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |
| GitHub Blog | 官方博客与其他 | — | github.blog | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 本站只接了 `rss-github-ai`（AI 与 ML）。这一行是 GitHub Blog 整站，范围更大，仍留，没有按整站接入。 |
| LG AI Research：官方研究博客 | 官方博客与其他 | https://lgresearch.ai/ | lgresearch.ai | 近7日动态、事件页 | 两边都见到。未接入。 |
| LlamaIndex：产品、工程与评测 | 官方博客与其他 | https://llamaindex.ai/ | llamaindex.ai | 近7日动态、历史日报、精选快照 | 两边都见到。早先没标类型，分组按全量清单。未接入。 |
| LMSYS：Blog（Chatbot Arena 团队） | 官方博客与其他 | https://lmsys.org/ | lmsys.org | 历史日报、周报/月报、精选快照 | 两边都见到。未接入。 |
| Moonshot AI：Kimi Blog | 官方博客与其他 | https://kimi.com/ | kimi.com | 关于页抽样、历史日报、精选快照 | 两边都见到。未接入。 |
| NVIDIA AI Blog | 官方博客与其他 | — | blogs.nvidia.com | 历史日报 | 未接入。与已接入的 NVIDIA Blog、Newsroom、Technical Blog 分开。 |
| NVIDIA Technical Blog（开发者技术博客 · RSS） | 官方博客与其他 | — | developer.nvidia.com | 历史日报 | 未接入。与下一条 Agentic AI / Generative AI、已接入的 NVIDIA Blog 分开。 |
| NVIDIA Technical Blog：Agentic AI / Generative AI | 官方博客与其他 | https://developer.nvidia.com/ | developer.nvidia.com | 近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-nvidia-technical`。 |
| OpenAI：官网动态（RSS · 排除企业/客户案例） | 官方博客与其他 | — | openai.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-openai-news`。早先第九节因已接入没再单列，这次补回。 |
| Preferred Networks：AI 研究与产品 | 官方博客与其他 | https://prtimes.jp/ | prtimes.jp | 近7日动态 | 订阅是 PR TIMES 全站稿，不是 Preferred Networks，没有接。 |
| PromptArmor：Threat Intelligence | 官方博客与其他 | https://promptarmor.com/ | promptarmor.com | 近7日动态、历史日报、精选快照 | 两边都见到。早先没标类型，分组按全量清单。未接入。 |
| Robbyant 蚂蚁灵波（官方 X） | 官方博客与其他 | — | x.com | 近7日动态 | 未接入。全量清单放在官方博客与其他，域名 x.com，没有主页。早先第九节放在 X，同样没有账号链接。同一条官方 X，不拆成两行。 |
| Simon Willison 博客 | 官方博客与其他 | — | simonwillison.net | 近7日动态、事件页、历史日报、精选快照 | 已接入 `rss-simon-willison`。行保留。 |
| TensorZero：实验与工程博客 | 官方博客与其他 | https://tensorzero.com/ | tensorzero.com | 精选快照 | 两边都见到。未接入。 |
| Tessl：产品与工程博客 | 官方博客与其他 | https://tessl.io/ | tessl.io | 关于页抽样、精选快照 | 已接入 `rss-tessl`。 |
| Tomer Tunguz 博客（VC 分析） | 官方博客与其他 | https://tomtunguz.com/ | tomtunguz.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-tomer-tunguz`。 |
| Trail of Bits：AI安全研究 | 官方博客与其他 | https://blog.trailofbits.com/ | blog.trailofbits.com | 历史日报、精选快照 | 已接入 `rss-trail-of-bits`。 |
| Tripo（官方 X） | 官方博客与其他 | — | x.com | 近7日动态、事件页、精选快照 | 未接入。全量清单放在官方博客与其他，域名 x.com，没有主页。早先第九节放在 X，同样没有账号链接。同一条，不拆开。 |
| World Labs：官网 | 官方博客与其他 | https://worldlabs.ai/ | worldlabs.ai | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 两边都见到。早先没标类型，分组按全量清单。未接入。 |
| 上海人工智能实验室 InternLM：原创项目 | 官方博客与其他 | — | github.com | 近7日动态、精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |
| 通义 QwenAudio：原创语音项目 | 官方博客与其他 | — | github.com | 精选快照 | 两边都见到。早先备注：页面没给出稳定站点。未接入。 |

### 社区与论文（6）

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| arXiv：cs.AI（全量分类） | 社区与论文 | — | arxiv.org | 历史日报 | 用户明确不接入 arXiv。行保留，只记录 aihot 在抓。 |
| arXiv：cs.CL（计算语言学，全量分类） | 社区与论文 | — | arxiv.org | 历史日报 | 用户明确不接入 arXiv。行保留。 |
| arXiv：cs.LG（机器学习，全量分类） | 社区与论文 | — | arxiv.org | 历史日报 | 用户明确不接入 arXiv。行保留。 |
| Hacker News 热门（buzzing.cc 中文翻译） | 社区与论文 | https://buzzing.cc/ | github.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 已接入 `rss-buzzing`。 |
| Hacker News：AI 热帖 | 社区与论文 | — | github.com | 近7日动态、事件页、历史日报、周报/月报、精选快照 | 本站已接入 `rss-hacker-news-ai`（hnrss.org）。aihot 这条代表域名写成 github.com，不一定是同一条 feed。两说都留。 |
| HuggingFace Daily Papers（社区热门论文） | 社区与论文 | https://huggingface.co/papers | arxiv.org | 近7日动态、事件页、历史日报、精选快照 | 已接入 `json-hf-daily-papers`。全量清单把代表域名写成 arxiv.org，那是论文原文。主页按本站配置写 huggingface.co/papers。 |

### 全量清单没有单列、照早先第九节补上的（121）

下面这些不在那 339 条里。113 条只在关于页当天抽样里出现，页面标成只计入热度，没有文章原文。另外 8 条是早先记下、全量清单没有对应行的：Hermes Desktop、Claude 应用发布说明、Spirit AI 千寻智能、Safe Superintelligence，以及 Elon Musk、Fei-Fei Li、Mark Chen、Thomas Wolf 各一条没给账号的名字。后四条可能就是上面带账号的那一行，关于页对不上账号，所以不并。

| 信息源 | 类型 | 主页或账号 | 代表域名 | 出现位置 | 备注 |
|---|---|---|---|---|---|
| Hermes Desktop：第三方桌面客户端更新 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。全量清单没有这一条。不是别的 Hermes 产品页。 |
| Claude 应用发布说明 | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。全量清单没有这一条。不是 Claude Blog，也不是 Platform 版本说明。 |
| Spirit AI 千寻智能：原创开源项目 | 接口 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。全量清单没有这一条。 |
| Elon Musk | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与「X：Elon Musk (@elonmusk, xAI)」是同一人。关于页没给账号，两行都留。 |
| Fei-Fei Li | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与「X：Fei-Fei Li (@drfeifei, World Labs)」是同一人。两行都留。 |
| Mark Chen | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与「X：Mark Chen（OpenAI 首席研究官，@markchen90）」是同一人。两行都留。 |
| Safe Superintelligence | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。全量清单没有这一条。关于页没给账号。 |
| Thomas Wolf | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与「X：Thomas Wolf（Hugging Face 联创/CSO） (@Thom_Wolf)」是同一人。两行都留。 |
| @levelsio | X | https://x.com/levelsio | x.com | 关于页抽样 | 已接入 `x-levelsio`。 |
| 36氪 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 9to5Mac | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 宝玉 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 比特网 AI | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 车东西 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 创业邦 | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 歸藏 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 郝培强 tinyfool | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 掘金 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 卡比卡比 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 卡兹克 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与公众号「数字生命卡兹克」是同一人。渠道不同，两行都留。 |
| 雷科技 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 青龍聖者 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 三易生活 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 数字尾巴 | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 图拉鼎 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 小互 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 逸尘 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 尤雨溪 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 余温 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 张小吉 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| 智东西 | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Adam D'Angelo | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| AI 产品黄叔 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| AI Business | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| AI Safety Memes | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Alex Banks | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Alex Finn | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Alex Kantrowitz | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Anima Anandkumar | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| AppSail | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Berry Xia | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Brian Merchant | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Carlos E. Perez | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| CNN Business Tech | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| ComputerBase | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Computerworld | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Cristina Criddle | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Cristóbal Valenzuela | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| CTech | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Cydiar | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Dan Shipper | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Dave Shapiro | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| David Ondrej | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Dawn Song | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| DealStreetAsia | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Deedy Das | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| DEV Community | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Dex Horthy | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Drew Harwell | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| DZone | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Ed Zitron | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Engadget | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Fortune Tech | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Frank Wang | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Garry Tan | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Georgi Gerganov | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Globes | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Glowin | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Golem.de | RSS | https://golem.de/ | golem.de | 关于页抽样 | 已接入 `rss-golem`。 |
| Guillermo Rauch | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| heise online | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| InfoQ | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| IT168 | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| iTnews | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Jan Leike | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Jared Palmer | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Jason Ng 阿禅 | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Jerry Liu | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与 LlamaIndex 博客相关，不能确定，两行都留。 |
| jimmy apples | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| John Schulman | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Jordan Schneider | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Kai | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Kate Clark | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| kirisawa_subaru | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Kol Tregaskes | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Kwindla Hultman Kramer | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Leo Xiang | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Linus ✦ Ekenstam | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| lllyasviel | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| LovartAI | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Matt Sheehan | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| MattVidPro | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Merve Noyan | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Michael Anti | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Mike Isaac | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Min Choi | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Mr Panda | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| NVIDIA RTX Spark | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。可能与 NVIDIA 的博客或 X 账号有关，不能确定，两行都留。 |
| Pedro Cuenca | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Peter Welinder | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Richards Tu | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Rowan Zellers | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Santiago | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Sayash Kapoor | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| SegmentFault思否 | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Selina Xu | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Silicon Republic | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Singularity Hub | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Soumith Chintala | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| stella | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Stratechery | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Subbarao Kambhampati | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| tangjinzhou | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| TechPowerUp | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| The Guardian Technology | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| There's An AI For That | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Turing Post | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| V2EX | 网页 | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Vasek Mlejnsky | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Viking | X | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|
| Webrazzi | RSS | — | — | 关于页抽样 | 只计入热度或仅在关于页抽样出现；页面没给出稳定站点。|

### 模型评测榜单（69）

这些来自 aihot 的 `/leaderboard/sources`，是模型评测榜，不是新闻信源。不混进上面的抓取源，也不接入。状态照全量清单：参与排名、仅供参考、观察中、等待成绩。

#### 综合评测与体验（17）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| Artificial Analysis · AA Index | Artificial Analysis | 参与排名 |
| LiveBench · 通用 | LiveBench | 参与排名 |
| Arena Text（LMArena 盲选） | LMArena | 参与排名 |
| Arena WebDev（网页盲选） | LMArena | 仅供参考 |
| LiveBench · 语言与指令 | LiveBench | 参与排名 |
| Arena 创作盲选 | LMArena | 参与排名 |
| Design Arena · 视觉设计 | Design Arena / Intelligence | 观察中 |
| EQ-Bench 4 · 情绪与人际理解 | EQ-Bench | 观察中 |
| Short-Story · 短篇小说 | Lech Mazur | 观察中 |
| ToneBench · 文风与脚本 | Towards AI | 观察中 |
| TubeLab · 视频脚本 | TubeLab | 观察中 |
| NC Bench · 作家工作流 | Novelcrafter | 观察中 |
| OpenVibeEval · 网页作品 | OpenVibeEval | 观察中 |
| SVGBench · 矢量图盲选 | SVGBench | 观察中 |
| Rapidata SVG · 真人比较 | Rapidata | 观察中 |
| Creative Writing v3 | EQ-Bench | 参与排名 |
| Longform Writing | EQ-Bench | 参与排名 |


#### 编程（13）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| DeepSWE v1.1 | DataCurve | 参与排名 |
| TapTap Maker | TapTap Maker | 仅供参考 |
| LiveBench · 编程综合 | LiveBench | 参与排名 |
| Hyper-τ-bench | Sierra | 观察中 |
| SWE-rebench | Nebius | 观察中 |
| LHTB（长时终端任务） | Tencent HY / Lehigh 等 | 观察中 |
| Terminal-Bench 4 | Harbor / Terminal-Bench | 仅供参考 |
| MirrorCode | Epoch AI | 仅供参考 |
| Code Migration | Vals AI | 观察中 |
| ProgramBench | Vals AI | 观察中 |
| FrontierCode | Cognition | 观察中 |
| FrontierSWE v2 | Proximal Labs | 观察中 |
| WeirdML | WeirdML | 观察中 |


#### 推理（11）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| LiveBench · 推理与数学 | LiveBench | 参与排名 |
| SimpleBench | SimpleBench | 观察中 |
| FrontierMath v2 · Tiers 1–3 | Epoch AI | 参与排名 |
| FrontierMath v2 · Tier 4 | Epoch AI | 参与排名 |
| Chess Puzzles | Epoch AI | 参与排名 |
| Mystery Game Puzzles | Epoch AI | 参与排名 |
| MathArena · ArXivLean | MathArena / ETH Zurich | 观察中 |
| MathArena · BrokenArXiv | MathArena / ETH Zurich | 观察中 |
| MathArena · ArXivMath | MathArena / ETH Zurich | 观察中 |
| ARC-AGI-2 | ARC Prize | 观察中 |
| ARC-AGI-3 | ARC Prize | 观察中 |


#### 知识（5）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| FACTS Parametric | Google DeepMind / Kaggle | 观察中 |
| Humanity's Last Exam | CAIS / Scale AI | 观察中 |
| BullshitBench · 错误前提识别 | Peter Gostev / BullshitBench | 观察中 |
| SimpleQA Verified | Epoch AI | 参与排名 |
| GPQA Diamond | Epoch AI | 参与排名 |


#### 专业办公（19）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| APEX-Agents 1.1 | Mercor | 参与排名 |
| Vals Finance Agent | Vals AI | 参与排名 |
| OfficeQA Pro | Databricks | 观察中 |
| Harvey Legal Agent Benchmark | Vals AI / Harvey | 观察中 |
| MCP Atlas | Scale AI | 观察中 |
| FinanceBenchmark | FinanceBenchmark | 观察中 |
| PRBench · Legal | Scale AI | 观察中 |
| PRBench · Finance | Scale AI | 观察中 |
| SpreadsheetBench 2 | Renmin University / AfterQuery | 观察中 |
| Vending-Bench 2 | Andon Labs | 观察中 |
| τ³-Banking | Sierra | 等待成绩 |
| EBR-bench | Epoch AI | 仅供参考 |
| Excel · EMB | Vals AI | 观察中 |
| Legal Research | Vals AI | 观察中 |
| TaxAgentBench | Vals AI | 观察中 |
| MedScribe | Vals AI | 观察中 |
| BioMysteryBench | Vals AI | 观察中 |
| AutomationBench | Zapier | 观察中 |
| Terminal-Bench Science | Harbor | 观察中 |


#### 视觉理解（2）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| Arena Vision | LMArena | 参与排名 |
| Roboflow Vision Evals | Roboflow | 观察中 |


#### 中文与多语言（2）

| 评测来源 | 运营方 | 状态 |
|---|---|---|
| AA 中文／多语言 | Artificial Analysis | 等待成绩 |
| RWS M-GATE | RWS | 观察中 |

行数：公开内容里的信源 339，补上的 121，评测榜 69。其中带账号的 X，和核对过订阅地址的，已写入 `industry/sources.json`。公众号、没有地址的、评测榜，以及订阅对不上这条栏目的，仍未接入。
