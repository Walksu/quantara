# 文章有声收听与微软 Edge-TTS 广播级合成技术规范 (Audio Player & Edge-TTS Specification)

> **文档状态**：规划草案（Draft / For Future Implementation）  
> **设计目标**：打造对标 **a16z** 及 **Substack** 顶级专业水准的文章音频收听体验，支持单篇深度长文广播级朗读、全站常驻迷你播放器及今日精选连播模式。  
> **核心方案**：**方案 B —— 微软 Edge-TTS 神经语音引擎**。凭借微软公开的神经网络语音通道，实现**完全零成本、无需 API Key、发音自然抑扬顿挫的广播级高保真音频合成**。  
> **开放策略（⭐ 核心原则）**：**全员完全免费、零门槛开放收听**。**不限制 PRO、不限制未登录访客、不限制普通用户**。任何人无需登录即可无障碍完整收听全文，打造全网最大的科技资讯有声流量入口与品牌声誉引擎。

---

## 目录
1. [功能定位与产品体验愿景](#一功能定位与产品体验愿景)
2. [底层核心：微软 Edge-TTS 选型深度解析](#二底层核心微软-edge-tts-选型深度解析)
3. [系统架构与音频生成流水线](#三系统架构与音频生成流水线)
4. [前端交互与播放器组件设计](#四前端交互与播放器组件设计)
5. [数据库模型与 API 接口设计](#五数据库模型与-api-接口设计)
6. [全员开放策略与品牌增长飞轮](#六全员开放策略与品牌增长飞轮)
7. [分阶段落地演进路线图](#七分阶段落地演进路线图)

---

## 一、功能定位与产品体验愿景

### 1.1 为什么做“听文章”？
- **解放双眼与双手**：针对高净值科技读者、工程师与创业者在“通勤、驾车、健身、家务”等移动场景下的碎片化信息消费刚需；
- **平台调性与权威感跃升**：对标 a16z、The Information 和 Substack，具备高质量有声版本的科技媒体在权威感、用户粘性与停留时长上显著高于纯图文站点；
- **顶层流量漏斗（Top-of-Funnel）**：零门槛开放音频能够极大促进移动端社交传播，让高质量内容突破屏幕限制。

### 1.2 对标 a16z 的三大核心交互
1. **文章头部专属播放卡片（In-Article Audio Card）**：
   - 位于文章标题和元信息正下方；
   - 包含大号播放/暂停按钮、动态声波波形条（Waveform）、总时长指示（如 `🎧 收听全文 (5分30秒)`）；
   - 支持倍速调节（0.8x / 1.0x / 1.25x / 1.5x / 2.0x）与快进/快退 15 秒；
   - **完全零阻碍**：未登录访客点击即播，无强制登录弹窗、无试听截断。
2. **全局常驻浮窗播放器（Global Persistent Mini-Player）**：
   - 当用户向下滚动阅读文章、或切换到网站其他页面（如 `/all`、`/council`）时，**音频不中断**；
   - 自动收缩到底部固定迷你播放条，保证沉浸式连贯收听。
3. **今日晨报“一键连播”电台（Daily Brief Playlist）**：
   - 自动将今日精选排名前 5~10 篇的核心要点无缝衔接，形成“今日 AI 晨报”，支持全员一键连续收听。

---

## 二、底层核心：微软 Edge-TTS 选型深度解析

### 2.1 为什么选微软 Edge-TTS？
- **音质惊艳**：基于微软 Azure Speech 领先的深度神经网络大模型，中文语气自然、停顿连贯、发音饱满，彻底告别机械电子音；
- **完全免费**：通过微软 Edge 浏览器的公开神经语音通道交互，**无需注册微软账号、无需绑定信用卡、不需要任何 API Key**；
- **轻量级 Node.js 原生支持**：社区拥有高度成熟、稳定的驱动库（如 `msedge-tts` 或基于标准 WebSocket 协议自建），可以直接集成进后端服务；
- **持久化分发**：直接输出标准的 MP3 格式，生成一次永久缓存，用户秒开播放，服务器带宽消耗低。

### 2.2 推荐中文黄金音色清单

| 音色名称 (Voice ID) | 性别 | 风格与听感 | 适用场景 |
| :--- | :---: | :--- | :--- |
| **`zh-CN-YunxiNeural` (云希)** | 男声 | **沉稳大气、专业新闻播音腔**，抑扬顿挫极其自然（央视新闻联播风格） | **首选默认**。适合每日精选、科技重大事件、行业快讯 |
| **`zh-CN-XiaoxiaoNeural` (晓晓)** | 女声 | **温和知性、生动亲切**，富含情绪张力与娓娓道来的叙事感 | 深度长文、访谈复盘、行业内参特稿 |
| **`zh-CN-YunjianNeural` (云健)** | 男声 | **深沉厚重、纪录片影视解说腔**，富有思想深度 | 年度白皮书精读、高管闭门智囊团专题研报 |
| **`en-US-ChristopherNeural`** | 男声 | 专业美语科技播客腔 | 针对英文原版短推或未翻译原文的专业播音 |

### 2.3 SSML 韵律与语音参数配置
通过 SSML（Speech Synthesis Markup Language）对发音参数做微调：
- **语速 (Rate)**：默认建议 `+5%`（保持干练、高密度的科技播报节奏，不拖泥带水）；
- **音调 (Pitch)**：默认 `+0Hz`；
- **音频格式**：`audio-24khz-48kbitrate-mono-mp3`（音质极高且体积小，一分钟语音仅约 350KB）。

---

## 三、系统架构与音频生成流水线

```mermaid
flowchart TD
    Article[精选文章发布 published] --> AudioJobQueue[队列任务: audio.synthesize]
    
    subgraph AudioPipeline [音频生成流水线]
        Preprocess[1. 文本口语化预处理] --> CleanText[纯净播报文稿]
        CleanText --> SSMLBuilder[2. SSML 标签构建与音色注入]
        SSMLBuilder --> EdgeTTS[3. Edge-TTS WebSocket 神经语音合成]
        EdgeTTS --> MP3File[4. 输出标准化 MP3 文件]
        MP3File --> DurationCalc[5. 读取音频元数据与时长]
    end
    
    AudioJobQueue --> AudioPipeline
    DurationCalc --> Storage[保存至静态存储: /assets/audio/articles/:id.mp3]
    Storage --> DBUpdate[更新数据库: audio_url & audio_duration]
    DBUpdate --> Ready[全网用户无阻碍秒级收听]
```

### 3.1 文本口语化预处理规则（防念经算法）
直接把富文本 Markdown 丢给 TTS 会念出“反斜杠、括号、http网址”，必须经过专用清洗器：
1. **剔除所有 Markdown 格式**：标题符号 `#`、加粗 `**`、斜体 `*`、删除线 `~~` 全部移除；
2. **链接与图片净化**：`[文字](url)` 仅保留“文字”，图片 `![alt](url)` 直接剔除；
3. **代码块与表格处理**：代码块替换为口播提示词（如：*“此处为代码实现，详情见原文”*）；
4. **数字与英文缩写优化**：
   - 英文缩写如 `AI`、`LLM`、`GPT`、`API` 确保连续发音；
   - 百分数 `15.8%` 转化为 `百分之十五点八`；
5. **口语引言封装（品牌传播点）**：
   - 播报开头自动加上：“*欢迎收听 Quantara 今日精选。以下是关于《文章标题》的深度报道……*”；
   - 播报结尾加上：“*播报完毕，感谢收听 Quantara 科技内参。*”。

### 3.2 存储与 HTTP 206 范围请求优化
- **静态文件映射**：音频存储在服务器 `assets/audio/articles/:id.mp3`，通过 Fastify 静态插件直接对外提供服务：`/audio/articles/:id.mp3`；
- **支持 Range Request（HTTP 206）**：Fastify/Caddy 开启 `Accept-Ranges: bytes`，保证用户在网页端拖拽进度条时可以瞬间从任意时间点播放，无需等待整首下载。

---

## 四、前端交互与播放器组件设计

### 4.1 全局音频状态机 (Global Audio Context)
在前端使用 React Context 或 Zustand 建立单一实例播放控制器：
```typescript
interface AudioState {
  currentArticleId: string | null;
  audioUrl: string | null;
  title: string;
  isPlaying: boolean;
  duration: number;
  currentTime: number;
  playbackRate: number; // 0.8 | 1.0 | 1.25 | 1.5 | 2.0
  playlist: PlaylistItem[];
  isMiniPlayerOpen: boolean;
  // 操作方法
  play: (article: ArticleAudioMeta) => void;
  pause: () => void;
  seek: (seconds: number) => void;
  setRate: (rate: number) => void;
  playNext: () => void;
}
```

### 4.2 文章头部内嵌播放器 (`ArticleAudioPlayer.tsx`)
设计原型规范：
- **外观**：高级灰/黑金卡片背景，带圆角与磨砂质感；
- **左侧**：大号带微光动效的 `▶ 播放 / ⏸ 暂停` 圆形按钮（全员可用）；
- **中间**：
  - 上方：显示音频标题、播音员标识（`🎙 主播：云希 (专业新闻腔)`）；
  - 下方：自定义滑块进度条 + 8 根随播放跳动的声波动画柱条；
- **右侧**：
  - 快退 15s (`↺ 15`)、快进 15s (`↻ 15`)；
  - 倍速切换胶囊菜单（点击循环切换 `1.0x` $\rightarrow$ `1.25x` $\rightarrow$ `1.5x` $\rightarrow$ `2.0x` $\rightarrow$ `0.8x`）；
  - 分享/下载音频按钮。

### 4.3 全局底部常驻浮窗 (`GlobalAudioBar.tsx`)
- **出现时机**：当音频处于播放状态，且用户向下滚动超过内嵌播放器视口，或跳转到其他路由时；
- **布局**：固定在屏幕底部（`fixed bottom-0 left-0 right-0 z-50`），高 64px；
- **能力**：显示当前播放文章缩略图、精简标题、微型进度条、上一首/播放/下一首按钮，以及“展开播放列表”入口。

---

## 五、数据库模型与 API 接口设计

### 5.1 数据库结构升级
在 `articles` 表记录音频元数据：

```sql
-- 方案：为 articles 表扩充音频字段
ALTER TABLE articles
  ADD COLUMN audio_url VARCHAR(512),
  ADD COLUMN audio_duration_seconds INT DEFAULT 0,
  ADD COLUMN audio_voice VARCHAR(64) DEFAULT 'zh-CN-YunxiNeural',
  ADD COLUMN audio_status VARCHAR(32) DEFAULT 'none', -- 'none' | 'pending' | 'ready' | 'failed'
  ADD COLUMN audio_generated_at TIMESTAMPTZ;

CREATE INDEX idx_articles_audio_status ON articles(audio_status) WHERE audio_status = 'ready';
```

### 5.2 后端 API 规范（全部公开免鉴权）
1. **获取文章音频元数据（公开接口）**：
   - `GET /api/articles/:id/audio`
   - 返回：`{ audioUrl, duration, voice, status, transcript }`
2. **触发按需生成（系统后台或 Worker 专用）**：
   - `POST /api/articles/:id/audio/generate`
3. **获取今日晨报连播列表（公开接口）**：
   - `GET /api/audio/daily-brief?date=2026-10-06`
   - 返回今日排名前 10 的精选音频播放列表。

---

## 六、全员开放策略与品牌增长飞轮 (Growth & Open Access Strategy)

### 6.1 为什么要坚持“全员不设限收听”？
对标 a16z（Andreessen Horowitz）、The Information 和彭博社（Bloomberg）的最佳实践：
1. **扩大传播受众（Maximize Top-of-Funnel Reach）**：音频是非常天然的二次传播媒介。若给音频加付费锁或登录阻断，会直接扼杀用户在微信、Twitter/X、社群等场景中的即开即听意愿；
2. **移动/车载场景的强粘性**：未登录的听众在上下班路上完整收听了高品质的科技报道后，对 Quantara 品牌的专业度和好感度倍增；
3. **品牌声标植入（Audio Branding）**：每一次零门槛播报片头片尾的“*欢迎收听 Quantara 今日精选*”，都在高净值用户耳中强化心智，远比付费弹窗更有价值。

### 6.2 用户权益与增长协同矩阵

| 用户身份 | 有声收听权限 | 商业化与价值定位 |
| :--- | :--- | :--- |
| **未登录访客 (Guests)** | **100% 免费完整收听**<br>• 无需注册登录，点击即播<br>• 无 30 秒截断限制，畅听全文<br>• 支持完整倍速与进度拖拽 | **核心拉新通道**：通过惊艳的云希播音音质和精选内容，建立顶级媒体认知，促成主动注册与收藏。 |
| **免费注册用户 (Free Users)** | **100% 免费完整收听**<br>• 享受单篇及“今日晨报一键连播”<br>• 支持播放历史同步与书签标记 | **留存与活跃中心**：建立每日晨报收听习惯，逐步沉淀为日活用户。 |
| **PRO 会员 (Pro Members)** | **全量畅听 + 高阶会员特权**<br>• 独享深度特稿与独家白皮书研读<br>• 商业化付费点在于**深度独家内容、结构化研报与数据导出**，而非卡死基础收听体验 | **硬核内容变现**：PRO 会员购买的是更深的研究结论和特稿分析，有声播报作为基础标配服务。 |
| **私享智囊团 (Council)** | **专属闭门会议私密播客 (Private RSS)**<br>• 每周高管闭门推演录音与播客<br>• 提供私密 Token 订阅链接（可导入 Apple Podcasts / 小宇宙） | **高端圈层变现**：提供专属私密推演内容，与公开资讯播报形成高低搭配。 |

---

## 七、分阶段落地演进路线图

未来正式启动开发时，建议按照以下三个阶段稳步推进：

### 阶段一：核心合成引擎与静态分发 (Phase 1)
- **目标**：跑通后端 Edge-TTS 生成与存储链路；
- **交付物**：
  - 安装并封装 `msedge-tts` 核心合成服务；
  - 编写口语化文稿清洗函数（过滤 Markdown，注入品牌片头片尾）；
  - 配置文件存储与 Fastify 静态音频路由支持；
  - 验证云希、晓晓音色的生成速度（单篇约 2~3 秒生成完成）。

### 阶段二：文章内嵌播放器与全局浮窗 (Phase 2)
- **目标**：打造媲美 a16z 官网的视觉与全员零阻碍交互；
- **交付物**：
  - 开发 `ArticleAudioPlayer` 前端组件（带声波动画与倍速，访客免登录即播）；
  - 开发全局单一实例 `GlobalAudioBar` 浮窗，跨页面不中断播放；
  - 灰度开放全量精选文章的收听功能。

### 阶段三：今日晨报连播与播客生态 (Phase 3)
- **目标**：打造完整的通勤听报生态与全网分发；
- **交付物**：
  - 自动化每日早报音频打包与全员一键连播电台；
  - 生成标准 Podcast RSS Feed 供车载、Apple Podcasts、小宇宙订阅；
  - 结合移动端分享海报，形成“扫码即听”的社群裂变飞轮。

---

> **结语**：本技术规范全面记录了“文章有声收听”从音色选型（微软 Edge-TTS 云希/晓晓）、口语化清洗算法、音频存储分发、前端常驻播放器到**全员免费零门槛开放策略**的全套工程与产品方案。当前已完成完整技术归档，后续准备开发时可直接依此规范实施。
