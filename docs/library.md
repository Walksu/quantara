# 文章库

> 2026-10-04 定稿，同日落地。读者站 `/library` 列出已发布的稿子；一篇都没有时显示「还没有文章」。
> 只做文章库。访谈（`/interviews`）和 PRO 通讯订阅（`/pro`）是另一套，不共用表、接口和页面，页面仍是空的。
> 界面沿用读者站和后台现在的格调，见 [读者站界面改造对照](ui-myhot-style.md)。不新开配色、字号或布局。

文章库是本站自己的稿件。稿子由管理员手写后上传，只有 Markdown 和 PDF 两类。它不进采集、评分、归组、精选和热度，也不调用模型。

## 1. 现在的代码里有什么

| 已有 | 和文章库的关系 |
|---|---|
| `articles`、`publications` | 第三方动态。文章库不写入这两张表 |
| `/all`、`/api/site/pool` | 全部动态。文章库不复用这个列表 |
| `/library` | 读者列表和正文。`routes/empty.tsx` 只剩访谈和 PRO |
| `apps/web/app/lib/markdown.ts` | 条款页用的小型解析器，不支持围栏代码和图片。文章库不用它 |
| `content/sanitize.ts` 的 `sanitizeBody` | 正文 HTML 的白名单。文章库的 Markdown 转完后走这里 |
| `.data/`（`AIHOT_DATA_DIR`） | 已在 `.gitignore`。联系二维码在 `.data/uploads`。文章库的 PDF 和配图放在 `.data/library`，不要放进会按月删掉的 `imgcache` |
| `operations/backup.ts` | 文件包收 `uploads` 和 `library` |
| `operations/retention.ts` | 会删过期的 `stored_files` 和一个月以上的图片缓存。文章库文件不进这两处 |
| `contracts/http-policy.ts` 的 `API_OWNED_PATTERNS` | 网页进程只把这些路径转给接口进程。PDF 和配图的公开地址要加进这里，否则会被当成网页路由 |

网页只通过 HTTP 读接口，不碰数据库。这条不变。

## 2. 这一期做什么

管理员可以上传一篇 Markdown 或一份 PDF，配上 Markdown 的配图，预览后存成草稿，再发布。读者在 `/library` 看到已发布的稿子，点进去阅读或查看 PDF。撤回后读者打不开，文件还在。

这一期不做：分类、标签、搜索、评论、封面图、从精选动态生成稿件、本地图片打包成 zip、PDF 内文字或图片提取、语法高亮、公开 API v1、RSS、MCP、`llms.txt`。

## 3. 一篇稿子

两种稿子同一套列表、同一套状态。公开地址用 slug，磁盘目录用内部 id。slug 在第一次发布之后不再修改，避免已经公开的地址需要跳转。草稿阶段可以改 slug。标题、摘要、日期、作者和正文发布后仍可改。

状态只有三种：

| 状态 | 读者 | 文件 |
|---|---|---|
| `draft` | 404 | 保留 |
| `published` | 可见 | 保留 |
| `withdrawn` | 404 | 保留 |

草稿可以删除，连同它的目录一起删掉。已发布和已撤回的稿子只撤回或恢复，不提供彻底删除。

同一 slug 再保存一次，就是替换这一篇，不新建第二篇。种类不能改：一篇 Markdown 不能改成 PDF。预览时如果 slug 已经存在，写明将替换哪一篇。

### 3.1 Markdown

UTF-8 文本，最大 5MB。带 BOM 时去掉 BOM。不是合法 UTF-8 就拒绝。

文件开头可以有一块元数据，没有也能收。只认这五个键，别的键忽略。值里有冒号时用双引号包住。不引入完整的 YAML 库。

```markdown
---
title: 标题
summary: 列表上的一两句介绍
slug: my-piece
date: 2026-10-04
author: 作者名
---

正文从这里开始。
```

| 字段 | 规则 |
|---|---|
| 标题 | 先用 `title`。没有就用正文里第一个 `# 标题`。两个都没有就拒绝 |
| 摘要 | 先用 `summary`。没有就用第一段，列表上截到 160 字。可以空 |
| slug | 上传页按北京时间自动填写，精确到分钟。2026-10-04 19:40 写成 `202610041940`。不用文件名，也不用文内 `slug`。手改过的地址优先。必须匹配 `^[a-z0-9]+(?:-[a-z0-9]+)*$`，最长 80。发布之后不能再改 |
| 日期 | `date` 只写 `YYYY-MM-DD`，按北京时间当天 0 点。新建页先填今天；文内 `date` 优先于这个默认。手改的日期优先于文内。日期框清空、文内也没有日期时，第一次发布用当时的时间 |
| 作者 | 新建页默认 Nadia。文内 `author` 优先于这个默认。手写的作者优先于文内。作者框清空时再用文内；文内也没有，读者页就不显示作者 |

第一个一级标题如果就是这篇的标题，从正文里拿掉，避免和页面大标题重复。其余一级标题交给现有清洗，会变成二级标题。

选择文件后，编辑页用这次解析填上标题、摘要、日期和作者。地址用选择文件那一分钟的北京时间，例如 19:40 写成 `202610041940`。手改过的输入框以输入框为准。发布之后地址不再变。同一分钟再上传另一篇，地址会相同，保存会替换已经用这个地址的那篇。

原文存在数据库的文本列里，磁盘上不另留 `.md`。下载原稿时由这一列生成文件。

### 3.2 PDF

一个 PDF 文件，最大 30MB。文件头必须是 `%PDF-`，只改扩展名的文件拒绝。不解析 PDF 里的标题、正文和图片。

不从 PDF 里抽取标题、摘要或正文。选择文件后，标题用文件名（去掉 `.pdf`），地址用选择文件那一分钟的北京时间，规则与 Markdown 相同。摘要留空，需要自己写。日期和作者与 Markdown 相同：新建时日期默认今天，作者默认 Nadia。

文件存在 `.data/library/<文章id>/document.pdf`。再上传就覆盖这一个文件，并更新字节数和 SHA256。数据库记下原始文件名，下载时用它作为文件名。

### 3.3 配图

配图只属于某一篇 Markdown。PDF 不另传配图。

| 限制 | 值 |
|---|---|
| 格式 | PNG、JPG、WebP。用解码确认，不看扩展名。不收 SVG、GIF |
| 单张 | 最大 8MB |
| 一篇 | 最多 30 张 |
| 尺寸 | 最长边超过 2400 像素就缩小。去掉拍摄位置等元数据后再存 |

稿子里用上传时的文件名引用，中文名可以：

```markdown
![模型结构](配图.png)
```

只认文件名，不认目录。`./配图.png`、`images/配图.png` 都按 `配图.png` 对照。`https://` 外链图片拒绝，并指出是哪一张，这篇不能发布。

保存时：

- 草稿可以先保存。文里引用了还没传的文件名时，预览指出名字，不挡住保存。配图在「配图」里选，和 Markdown 文件不是同一个选择框；保存草稿时，选好的图片一起传上去。
- 发布时如果还缺配图，就拒绝。已经发布的稿子再保存时，缺配图也拒绝。
- 传过、文里还没写的：留着，不自动删。
- 同一篇里文件名重复：后一次覆盖这一张，稿子里的名字不用改。

删掉一张配图时，当前正文如果还引用这个文件名，就拒绝删除。

磁盘文件名用内容指纹，避免中文和特殊字符：

```text
.data/library/<文章id>/images/<sha256 前 16 位>.<扩展名>
```

数据库把这篇里的 `配图.png` 对应到这个文件，并记下类型、宽高、字节数和完整 SHA256。公开地址仍用原来的文件名。

## 4. 数据库

新迁移 `database/migrations/0039_library.sql`。现有编号有空号（0012、0025、0035），不要去补那些空号。用 `npm run db:migrate` 应用。

`library_articles`：

| 列 | 说明 |
|---|---|
| `id` | 文本主键，用现有的 `newArticleId()`（25 位 cuid2） |
| `slug` | 唯一 |
| `kind` | `markdown` 或 `pdf` |
| `status` | `draft`、`published`、`withdrawn` |
| `title` | 文本 |
| `summary` | 文本，默认空字符串 |
| `author` | 可空 |
| `markdown` | Markdown 原文。PDF 为空 |
| `html` | 转好的 HTML。PDF 为空 |
| `outline` | JSON 数组，元素是 `{ id, text }`，只收二级标题。PDF 为 `[]` |
| `published_at` | 读者看到的时间。草稿为空 |
| `display_on` | 编辑选的北京日历日 `YYYY-MM-DD`。草稿不因此写入 `published_at`。发布时用这一天的 0 点；没选则沿用已有的 `published_at`，再没有就用当时的时间 |
| `content_sha` | 原文或 PDF 的 SHA256 |
| `pdf_original_name`、`pdf_bytes` | 仅 PDF |
| `created_by` | 管理员名 |
| `created_at`、`updated_at` | |

`library_images`：

| 列 | 说明 |
|---|---|
| `article_id` + `original_name` | 联合主键。文章删除时级联删除这些行 |
| `stored_name` | 磁盘上的指纹文件名 |
| `content_type`、`bytes`、`width`、`height`、`sha256` | |
| `created_at` | |

路径由 `id` 和 `stored_name` 推出来，不另存一列路径，避免两处不一致。

删除草稿时先删 `.data/library/<id>` 整个目录，再删行。中途失败留下的空目录可以不管，这一期不做清扫任务。

## 5. 备份

`operations/backup.ts` 里打进压缩包的目录现在是 `uploads`。加上 `library`。数据库仍走现有的 `pg_dump`，里面有 Markdown 原文和配图对照。恢复时数据库和 `library` 目录要一起回来。

不要把文章库文件写进 `stored_files`，那张表会被按 `expires_at` 删掉。

## 6. Markdown 怎么变成网页

转换在接口进程里同步做完，不进 worker，不调模型。

1. 解析元数据，得到标题、摘要、slug、日期、作者和正文。
2. 用 CommonMark 解析器把正文转成 HTML，并排出版式：标题、段落、强调、列表、链接、引用、分隔线、行内代码、围栏代码、表格、删除线、任务列表、脚注，以及 `$…$` / `$$…$$`（也认 `\(...\)` 和 `\[...\]`）。`$100 和 $200` 这种前后有空格的价钱保持原文。解析器关掉原始 HTML，稿子里的 `<script>` 不当成 HTML。代码块不做语法着色。
3. 把 `![说明](配图.png)` 换成这篇配图的站内地址 `/library/<slug>/media/配图.png`。有说明文字时包成 `<figure><img alt><figcaption>`。
4. 结果交给 `sanitizeBody`。围栏代码变成 `pre/code`，语言类名沿用清洗器已经允许的 `language-*`。公式和脚注锚点是解析器生成的，清洗时先取出再放回，避免放宽动态正文的白名单。读者站 `.prose pre` 用等宽和浅底。公式样式只在文章库正文和后台预览加载。
5. 站内链接要保留。现有清洗默认只留 `http` 和 `https`。文章库这条路径要额外留下以 `/` 开头的站内路径和 `#` 锚点。不要为此放宽动态正文的清洗。
6. 二级标题写入 `outline`，锚点用稳定 id，和条款页一样给目录使用。

预览和保存用同一次转换。预览不写数据库。

## 7. 接口

读者接口挂在现有的 `/api/site/`，后台挂在 `/api/admin/`。后台沿用 `adminHandler`、CSRF 和 `audit()`，不新开角色。

发布、替换、撤回、删除草稿、上传和删除配图都写审计。审计主体用 `library:<id>`。

### 7.1 读者

| 方法 | 路径 | 行为 |
|---|---|---|
| GET | `/api/site/library?page=` | 只返回已发布。按 `published_at` 从新到旧，一页 20 条。字段：slug、kind、title、summary、author、publishedAt、cover。cover 是最早上传的配图文件名，没有则为空 |
| GET | `/api/site/library/:slug` | 已发布的一篇。Markdown 带 html 和 outline。PDF 带原始文件名和字节数。没有、草稿、已撤回都是 404 |

PDF 和配图不走 JSON，由接口进程直接发文件：

| 路径 | 行为 |
|---|---|
| `/library/:slug/file` | 已发布 PDF。`Content-Type: application/pdf`，`X-Content-Type-Options: nosniff`。默认内嵌；`?download=1` 时带上原始文件名下载 |
| `/library/:slug/media/:name` | 已发布文章的一张配图。`name` 是原始文件名，只取最后一段，拒绝 `..` 和斜杠。`ETag` 用 SHA256，`Cache-Control: public, max-age=3600`。同名替换后 ETag 变，所以不要标成永久缓存 |

这两条路径加入 `API_OWNED_PATTERNS`，开发服务器和生产网页进程才会转给接口。草稿和已撤回的文件地址也是 404。后台预览走下面的管理接口，不走这两条公开地址。

### 7.2 后台

Markdown 原文由浏览器读成文本，JSON 提交，可以走现有的 `useAdminAction`。PDF 和配图是二进制，用 `multipart/form-data`，解析方式照 `apps/api/src/routes/feedback.ts`：按 buffer 收下，再用 `Response.formData()`。不要走 base64。这两条路由的 body 上限分别按 32MB 和 9MB。Markdown 的 JSON（预览、新建、保存）同样放到 32MB，这样 5MB 正文在转义之后仍放得下。请求仍带 `x-csrf-token`。`useAdminAction` 会把正文设成 JSON，文件上传不要用它。

| 方法 | 路径 | 行为 |
|---|---|---|
| GET | `/api/admin/library?status=` | 全部或按状态。含种类、标题、slug、日期 |
| POST | `/api/admin/library/preview` | 只解析 Markdown，返回标题、摘要、slug、HTML、缺图名单、将新建还是替换。不写库 |
| POST | `/api/admin/library` | 新建草稿，或按 slug 替换已有的一篇 |
| GET | `/api/admin/library/:id` | 后台详情，含原文、配图名单、状态 |
| PUT | `/api/admin/library/:id` | 改 Markdown 原文或 PDF 的标题、摘要、日期、作者。已发布的 slug 拒绝修改 |
| POST | `/api/admin/library/:id/publish` | 草稿或已撤回变为已发布。缺图、缺标题、slug 不合法则拒绝 |
| POST | `/api/admin/library/:id/withdraw` | 已发布变为已撤回 |
| DELETE | `/api/admin/library/:id` | 仅草稿。删目录和行 |
| GET | `/api/admin/library/:id/markdown` | 下载原文 |
| GET | `/api/admin/library/:id/file` | 后台查看 PDF，草稿也能打开 |
| POST | `/api/admin/library/:id/images` | 上传一张配图。PDF 稿子拒绝 |
| DELETE | `/api/admin/library/:id/images/:name` | 正文还在引用就拒绝 |
| GET | `/api/admin/library/:id/media/:name` | 后台预览配图，草稿也能打开 |

## 8. 读者站界面

顶栏顺序已经是：精选、全部动态、热点榜、日报、主题、文章库、访谈、PRO 通讯订阅，然后分隔线、模型榜、Agent 接入。文章库继续放在这个位置。手机顶栏不显示这些链接，从「更多」进入；`/library` 已经在 `MORE_PATHS` 里，读文章时底部「更多」保持选中。

页面留在 `root.tsx` 的默认 1120 栏里，不要改成日报那种全宽，也不要改成模型榜那种宽表。

颜色、字体、圆角、分割线都用现有语义类：`text-ink`、`text-ink-3`、`text-ink-4`、`border-line-soft`、`bg-accent`。标题由 `.site h1, h2` 使用衬线。不加重做奶油头版。

### 8.1 列表 `/library`

桌面标题用和「全部动态」一样的 `h1`：`text-[24px] font-semibold`，文案是「文章库」。标题下不放筛选条和搜索框。

一页 20 条，新发布的在前。一条一行，底部分割线 `border-line-soft`：

- 标题：衬线，约 17.5px，链到 `/library/<slug>`
- 标题旁一个小标记：Markdown 写「文章」，PDF 写「PDF」。用现有的弱字号，不要做成按钮
- 下一行：北京时间日期（`YYYY-MM-DD`）和摘要。摘要 `text-ink-3`，约 13.5px，超出两行截断
- 右侧一块横图。有配图时用最早上传的一张，裁进这块里。没有配图就留空。不显示分数和来源

没有已发布稿子时用现有的 `EmptyState`，标题「还没有文章」，不要编一篇样例。超过一页时用现有的分页样式，地址 `/library?page=2`。

已发布列表可以被搜索引擎收录。列表页的 canonical 带页码，第 1 页不带 `page`。

### 8.2 Markdown 正文 `/library/:slug`

套用 `ArticleLayout`，和条款页 `CopyPage` 同一套阅读栏：正文最宽约 760px，宽屏右侧是目录。

- 眉题：「文章库」，链回 `/library`，`text-accent` 小字
- `h1` 是标题
- 有摘要时，标题下一段 `text-ink-3`、约 15px、行高 1.8
- 日期和作者一行弱字。没有作者就只显示日期
- 正文容器用 `prose prose-compact`。配图走现有的 `.prose img`：圆角、居中、自适应高度。说明文字走 `.prose figcaption`
- 二级标题多于两个时，右侧目录照 `CopyPage` 的做法。手机不显示这列目录

页头 `title` 用文章标题。`meta` 用摘要，没有摘要就用标题。已发布的文章 `indexable`，进站点地图：`loc` 为 `/library/<slug>`，`lastmod` 用 `updated_at`，`changefreq` 为 `monthly`，`priority` 0.6。列表页 `/library` 也写进站点地图。

### 8.3 PDF `/library/:slug`

页头和 Markdown 相同，标记是 PDF。页头下面：

- 一个主按钮「下载 PDF」，用读者站现有的 primary 按钮（`buttonClass("primary")`，蓝色胶囊），指向 `/library/<slug>/file?download=1`
- 其下用浏览器自己的方式嵌进 PDF：`iframe`，地址是 `/library/<slug>/file`，高度大约 70vh，手机上可以矮一些。嵌不出来时，下载按钮仍然在

不把 PDF 画成站点里的另一套阅读器。

## 9. 后台界面

在 `apps/web/app/routes/admin/layout.tsx` 的「内容」一组加上「文章库」，放在「内容诊断」后面，地址 `/admin/library`。仍用后台现有的顶栏、1320 宽栏、衬线页题、蓝色胶囊主按钮、黑底筛选、浅边卡片。不要做成读者站的奶油头版。

筛选用现有 `FilterChips`：全部、草稿、已发布、已撤回。

列表是后台表格：标题、种类、slug、状态、读者日期、更新时间。点一行进 `/admin/library/:id`。

新建页先选种类，两个选择是「Markdown」和「PDF」。

Markdown 编辑页：

- 上传 `.md`，或在多行文本框里改原文。文本框用后台的 `FIELD` 加 `rounded-panel`，不要和 `rounded-full` 叠在同一个元素上。正文最大 5MB。上传后按第 3.1 节把标题、摘要、地址、日期和作者填进表单
- 配图区：已上传的文件名、预览图、删除。上传按钮收 PNG、JPG、WebP
- 「预览」不保存，下方或旁边看转换结果和缺图提示
- 「保存草稿」「发布」。已发布的稿子保存后仍是已发布，并重新生成 HTML

PDF 编辑页：

- 上传 PDF，显示原始文件名和大小。标题和合法的文件名地址自动填上，不读取 PDF 正文
- 标题、摘要、slug、日期、作者。单行输入用 `rounded-full`。作者默认 Nadia，日期默认今天
- 草稿也能点开文件核对
- 保存和发布

撤回放在已发布稿子上，要确认。删除只出现在草稿上，要确认。

后台页面 `noindex`，沿用管理布局已有的设置。

## 10. 代码放哪

| 位置 | 内容 |
|---|---|
| `database/migrations/0039_library.sql` | 两张表 |
| `packages/backend/src/library/` | 解析、转换、存文件、发布和撤回 |
| `packages/contracts/src/` | 列表和详情的类型。网页和接口共用 |
| `apps/api/src/routes/site.ts` | 读者 JSON |
| `apps/api/src/routes/library.ts` | 后台 JSON、上传，以及 `/library/:slug/file` 和 `/library/:slug/media/:name`。`admin.ts` 与 `app.ts` 负责挂上 |
| `packages/contracts/src/http-policy.ts` | 上面两个文件路径归接口进程；尾斜杠重定向的正则里加上 `library` |
| `packages/backend/src/publication/sitemap.ts` | 已发布稿子和列表页 |
| `packages/backend/src/operations/backup.ts` | 备份目录加上 `library` |
| `apps/web/app/routes/library.tsx` | 列表 |
| `apps/web/app/routes/library-article.tsx` | Markdown 和 PDF 两种正文，按 `kind` 分支 |
| `apps/web/app/routes.ts` | `/library` 和 `/library/:slug`。`empty.tsx` 不再承接 `/library` |
| `apps/web/app/routes/admin/library.tsx`、`library-edit.tsx` | 后台列表和编辑 |
| `scripts/smoke.ts` | 保留 `/library`。没有稿子时列表仍应返回 200，并带有站名 |
| `tests/library.test.ts` | 见下一节 |

不改 `industry/sources.json`、评分、信源和动态阅读页。

## 11. 测试

用现有的 `node:test` 和测试库，不访问外网。至少覆盖：

- 元数据：五个键、缺标题被拒、文件名不合法时缺 slug 被拒、日期按北京时间 0 点
- 转换：围栏代码变成 `pre/code`，`<script>` 不出现在 HTML 里，配图文件名换成站内地址，外链图片被拒
- 配图：非图片字节被拒，超大或超过 30 张被拒，同名覆盖，正文仍引用时不能删
- PDF：文件头不对被拒，超过 30MB 被拒
- 公开读取：草稿不在列表里，发布后能读到，撤回后 JSON 和文件都是 404
- 同一 slug 再次保存是替换，种类不能改，发布后改 slug 被拒
- 删除草稿会去掉行。文件目录用测试用的临时数据目录核对

网页 `npm run typecheck -w @aihot/web` 要过。

## 12. 实现顺序

1. 迁移、解析、转换、文件存储和上面的测试。
2. 后台上传、预览、配图、发布、撤回。
3. 读者列表和两种正文页，接上已经存在的「文章库」导航。
4. 文件地址交给接口进程，已发布稿子写入站点地图，备份带上 `library` 目录。

每一步都可以单独看结果。第 3 步之前，读者站的文章库可以继续是空页面。
