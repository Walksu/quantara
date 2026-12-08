# 信源

信源在后台“信源”页管理：新建、试抓一次看看抓到什么、改频率、启停、看失败原因和最近的条目。首次启动时，`industry/sources.json` 里的示范信源会被导入。

## 支持的信源类型

| 类型 | 适合 | 需要 |
|---|---|---|
| `rss` | 有 RSS / Atom 的博客、媒体、Substack、GitHub Releases/Commits 等 | 无 |
| `reddit_sub` | Reddit 垂直社区（如 r/LocalLLaMA, r/MachineLearning, r/robotics 等） | 官方免费 script 应用，配置 `REDDIT_CLIENT_ID` 与 `REDDIT_CLIENT_SECRET` |
| `youtube_channel` | YouTube 频道视频更新（通过官方 XML Feed 自动同步） | 填入 `channelId` 与 `feedUrl` |
| `web_list` | 没有 RSS 的网页列表（新闻页、博客列表、更新日志） | 写选择器；抓不到时可以经 Jina Reader 渲染（按次计费） |
| `json_list` | 返回 JSON 的接口（GitHub Releases 等） | 写字段路径 |
| `x_search` | X（推特）账号 | SocialData 的 key，按请求计费 |
| `mp_account` | 微信公众号 | 极致了（Dajiala）的 key，按请求计费 |
| `external` | 你自己的脚本推送进来的内容 | `INGEST_TOKEN`，见下文 |

每种信源认哪些配置项写在 `packages/backend/src/sources/config-keys.ts`。填了不认识的配置项，保存会被拒绝、抓取会直接失败并在后台显示原因，不会悄悄退回通用解析。

### rss

```json
{ "feedUrl": "https://example.com/feed.xml" }
```

可选：`summaryIsBody`（订阅里的摘要就是全文）、`allowCategories` / `denyCategories`（按订阅里的分类过滤）。

### reddit_sub

```json
{
  "subreddit": "LocalLLaMA",
  "sort": "hot",
  "minScore": 30,
  "limit": 25
}
```

- `subreddit`：Subreddit 名称（如 `LocalLLaMA`，可带或不带 `r/`）。
- `sort`：排序机制，可选 `hot`（热门，默认）、`top`（高赞）、`new`（最新）、`rising`（上升）。
- `time`：当 `sort` 为 `top` 时的聚合周期，可选 `hour`、`day`（默认）、`week`、`month`、`year`、`all`。
- `minScore`：点赞数过滤门槛（低于此分数的灌水帖自动忽略，避免信源噪音，默认 10）。
- `limit`：单次拉取数量（最大 60，默认 25）。

#### Reddit 开发者应用凭证获取指南
1. 访问 [https://www.reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) 并登录 Reddit 账号。
2. 页面滑至底部，点击 **"create another app..."**（或 "create app..."）。
3. 填写信息：
   - **name**：`Quantara`
   - **App type**：单选选中 **script**（重要！这是云服务器无交互后台抓取所要求的免费脚本应用）
   - **about url**：可留空或填网站地址
   - **redirect uri**：填 `http://localhost:3000`（script 应用必填占位）
4. 点击 **"create app"** 保存：
   - 应用名称正下方的字符串即为 **`REDDIT_CLIENT_ID`**
   - **`secret`** 字段对应的字符串即为 **`REDDIT_CLIENT_SECRET`**
5. 在 `.env` 中填入：
   ```env
   REDDIT_CLIENT_ID=你的_client_id
   REDDIT_CLIENT_SECRET=你的_client_secret
   REDDIT_USER_AGENT=quantara:v1.0.0 (by /u/你的reddit用户名)
   ```
   重启容器即可生效并享受每分钟 100 次的独立官方 API 配额，不受任何云服务器机房 IP 阻断影响。

### web_list

```json
{
  "url": "https://example.com/news",
  "itemSelector": "article",
  "linkSelector": "a",
  "titleSelector": "h2",
  "publishedAtSelector": "time"
}
```

- `parseMode`：`html`（默认，用选择器）、`markdown`（经 Jina 渲染后按 Markdown 读）、`docusaurus_changelog`。
- `detail`：列表缺日期、标题或摘要时抓详情页补齐（`publishedAtSelector`、`titleSelector`、`summarySelector` 等）。
- `allowUrlPrefixes` / `denyUrlPrefixes`：只收某些路径下的文章。

### x_search

```json
{ "query": "from:SomeAccount -filter:replies" }
```

普通账号会被自动合并成一次搜索（每次最多二十几个账号），省请求数。

### mp_account

```json
{ "ghid": "gh_xxxxxxxx", "nickname": "公众号名称" }
```

每个公众号按它的抓取间隔检查一次（查列表按次计费），新文章的正文一并取回。

## 分级、参与方式与全文

- **分级** `tier`：`T1` 官方一手（官网、官方博客、机构）、`T1_5` 官方账号与准官方创作者、`T2` 媒体与个人、`EXCLUDE_MP` 不参与精选。入选门槛按分级不同（`industry/selection.ts`）。
- **参与方式** `participation_mode`：`editorial` 进精选和全部动态；`hot_signal` 不单独展示，只作为“大家在讨论什么”的热度证据；`isolated` 不进任何公开页面。
- **一手** `first_party`：来源是当事方自己。事件页会优先展示一手报道。
- **全文**：`site_fulltext` 决定站内能不能显示全文，`syndicate_fulltext` 决定全文 RSS 能不能带正文。两者**默认都关**，只显示摘要和原文链接；来源明确允许时再打开。公众号、付费墙内容不会因为技术上抓得到就获得全文展示。

## 抓取频率

每个信源有自己的抓取间隔。每天 04:20 会按近 7 天的产出自动调整：产出多的抓得勤，最短 15 分钟；免费信源最长 60 分钟，按次计费的信源最长 120–180 分钟。

抓取失败不推进位置，下次从同一处继续；连续失败的信源在后台标红，每周一会在运营群发一份信源周报（配置了飞书内部群时）。

## 规则：旧文不刷屏

首次发现时原文已经发布超过 48 小时的资料、新信源第一次导入的存量条目、标记为回灌的推送，都按原文时间归档：不进入“今天”，也不推送。这条规则所有入口共用，防止一次性导入历史内容刷屏。

## 外部推送接口

自己写脚本抓的内容，可以推进站里，走和普通采集一样的判重、精选和归组。

```
POST /api/ingest/items
Authorization: Bearer <INGEST_TOKEN>
Content-Type: application/json

{
  "sourceId": "my-crawler",
  "sourceName": "我的抓取脚本",
  "items": [
    { "title": "必填", "url": "必填", "publishedAt": "2026-10-01T08:00:00+08:00", "author": "可选" }
  ]
}
```

- `INGEST_TOKEN` 在 `.env` 里设置，至少 16 位；不设置时接口一律返回 401。
- 每次最多 50 条；每个客户端每分钟最多 10 次。
- 返回 `{"ok": true, "created": <新建条数>}`。缺标题或网址的条目会被跳过，同一请求里重复的网址只取第一条。
- `sourceId` 不存在时会自动建一个 `external` 信源，默认不进公开页面：到后台把它的参与方式改成 `editorial` 才会出现在站上。
- 条目的 `raw._aihot.backfill` 为 `true` 时按历史回灌处理（不进入“今天”、不推送）。

## 分区隔离与分类路由规则 (`feed_rules`)

为了支持垂直专区（如“金融与资本市场”、“长期价值投资”）的高频垂直信息，同时保持主站“全部动态”（All feed）的高密度 AI 与科技前沿聚焦，系统支持在信源层级配置 JSONB 规则 `feed_rules`：

```json
{
  "feed_rules": {
    "allowed_categories": ["finance"]
  }
}
```

### 路由与过滤机制
1. **全部动态（主信息流）**：
   - 数据库底层在 `packages/backend/src/publication/pool.ts` 的 `globalFeedRulesCondition` 会自动识别 `feed_rules`。
   - 任何配置了 `allowed_categories`（且非空）的垂直信源，在默认未传 `category` 的“全部动态”中会被**严格剔除**，避免垂直高频资讯打扰主信息流。
2. **专属分类频道（如 `/all?category=finance`）**：
   - 当用户进入对应专区频道时，SQL 会匹配 `s.feed_rules->'allowed_categories' @> to_jsonb('finance')`，正常展现该垂直分类下的全部精选与动态。
3. **通用全站信源**：
   - 如常规 AI 科技媒体、行业前沿（如 `rss-bensbites`、`rss-readwise-wisereads` 等），`feed_rules` 留空 `{}`，既参与“全部动态”，也按内容理解模型自动归属到对应的主题与分类中。

