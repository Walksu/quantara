# Quantara 商业化落地规范（六）：高管闭门私享智囊团与战略顾问 (Private Council & Advisory Spec)

> **版本**：v1.0.0  
> **状态**：已制定，准备实施 (Approved & In Implementation)  
> **定位**：面向科技企业 CTO、AI 独角兽创始人、算力/芯片大厂 VP 及顶级投资机构合伙人的“最高客单价、极高圈层纯度、深度定制化”的技术战略决策与私享生态中枢。  
> **商业定价矩阵**：
> - **资深专家理事 (Council Fellow)**：¥19,999 / 年（限知名技术领袖与首席架构师，含全年 4 场季度闭门沙龙、全年绝密 Memo 及 4 小时主理人架构咨询）
> - **机构企业理事 (Corporate Council Seat)**：¥49,999 / 年（含 2 个高管闭门席位、全团队无限畅读白皮书与全量 DaaS API、8 小时主理人架构深度评审）
> - **战略顾问年框 (Strategic Advisory Partner)**：¥99,999+ / 年（深度绑定，含 12 小时 1-on-1 架构与技术尽调顾问工时、专属技术闭门研讨定制及战略对接）

---

## 一、 战略定位与商业价值 (Strategic Positioning)

### 1. 为什么 Council 是商业化金字塔的“皇冠与终极护城河”？
* **认知代差变现**：在万物皆在营销的浮躁时代，真正决定企业生死存亡的深水区认知（如“某大模型真实微调陷阱”、“算力供应链真实报价”、“复杂工程多 Agent 崩溃断层”）绝不可能公开在互联网上讨论；
* **极高圈层纯度**：采用“申请审核制 + 邀请推荐制 (Application & Vetting)”，拒绝闲杂与纯销售人员，保证 100% 决策者纯度；
* **超高客单价与极高毛利率**：客单价高达数万元至十万元，服务交付依赖主理人的智力杠杆与线下闭门私享圈层，边际交付成本极低，年化毛利率保持在 90% 以上。

---

## 二、 核心交付物与业务支柱 (Core Pillars of Delivery)

```
                                【高管闭门私享智囊团端到端链路】

   [ 1. 发现与圈层展示 /council ] ──► 黑金质感落地页、Chatham House 宣言、席位对比
                                              │
                                              ▼
   [ 2. 准入申请与审核状态机 ] ────► council_applications 表、审批流、资质背调、在线签署 NDA
                                              │
                                              ▼
   [ 3. 会员席位与专属理事门户 ] ──► council_members 表、/council/portal、顾问工时核销看板
                                              │
                          ┌───────────────────┴───────────────────┐
                          ▼                                       ▼
             【交付物 A: 季度闭门私享会】               【交付物 B: 绝密战略 Memo 阅览室】
             council_sessions 会期排期                 council_memos 表、防泄密数字水印
             与 RSVP 席位锁定（每场限 15~20 席）         非理事访问模糊锁定诱导卡
                          │                                       │
                          └───────────────────┬───────────────────┘
                                              ▼
   [ 4. 1-on-1 主理人架构咨询预约 ] ──► council_advisory_bookings 表、日历排期与评审纪要
```

### 1. 查塔姆研究所规则 (Chatham House Rule)
所有季度闭门会议与绝密战略 Memo 严格执行查塔姆公约：
> *“参会人员可以自由使用讨论中获得的信息，但不得透露发言者及其所属机构的身份与背景。”*

### 2. 四大核心交付权益
1. **季度闭门私享沙龙 (Quarterly Closed-Door Summits)**：每季度一期，线下私密晚宴或加密连线，严格限额 15~20 席；
2. **绝密闭门战略纪要 (Confidential Council Memos)**：内部研讨核心洞察与决策树，带动态数字脱敏防伪盲水印；
3. **主理人 1-on-1 架构咨询工时 (Curator Advisory Hours)**：4~12 小时技术方案尽调、技术选型避坑与架构审查；
4. **决策者私享协作网络 (Council Network)**：CTO 与创始人之间的直接对接与资源共享。

---

## 三、 数据模型设计 (Database Schema: Migration 0049)

### 迁移脚本：`0049_council_and_advisory.sql`
包含 6 张核心数据表：
1. **`council_members`**：理事席位与高管档案表（席位级别、企业职务、顾问工时账户、保密协议签署时间）；
2. **`council_applications`**：入会申请表（姓名、机构、职位、痛点、推荐人、审批状态流）；
3. **`council_sessions`**：闭门会期表（会期主题、形式、地点、席位上限、日程大纲）；
4. **`council_session_rsvps`**：会期席位锁定表（高管出席确认、席位占用）；
5. **`council_memos`**：绝密战略纪要表（标题、摘要、脱敏核心洞察、全文 Markdown、加密附件）；
6. **`council_advisory_bookings`**：主理人 1-on-1 咨询预约表（需求主题、工时扣减、会议链接、总结留痕）。

---

## 四、 接口契约一览 (API Specifications)

| 接口地址 | 方法 | 鉴权等级 | 业务功能说明 |
| :--- | :--- | :--- | :--- |
| `/api/site/council/apply` | POST | 匿名/登录 | 提交加入高管智囊团申请 |
| `/api/site/council/sessions/upcoming` | GET | 公开 | 查询即将召开的闭门会期排期与议题亮点 |
| `/api/site/council/profile` | GET | 理事会员 | 查询当前理事席位权益、剩余顾问工时与专属助理 |
| `/api/site/council/sessions/:id/rsvp` | POST | 理事会员 | 一键锁定闭门席位（先到先得） |
| `/api/site/council/memos` | GET | 公开/理事 | 获取绝密纪要列表（非理事返回脱敏标题与锁定卡片） |
| `/api/site/council/memos/:slug` | GET | 理事会员 | 获取绝密纪要正文与加密水印附件 |
| `/api/site/council/advisory/book` | POST | 理事会员 | 发起主理人 1-on-1 咨询工时预约 |
| `/api/admin/council/applications` | GET | 管理员 | 后台查询准入申请列表 |
| `/api/admin/council/applications/:id` | PATCH | 管理员 | 审批申请状态（初审、面试、通过并下发席位） |
| `/api/admin/council/members` | GET/POST | 管理员 | 管理理事席位档案与工时额度 |
| `/api/admin/council/sessions` | POST/PATCH | 管理员 | 新建与发布闭门会期 |
| `/api/admin/council/memos` | POST/PATCH | 管理员 | 采编发布绝密闭门战略 Memo |
| `/api/admin/council/advisory` | GET/PATCH | 管理员 | 顾问工时排期与核销台账 |

---

## 五、 前端界面与全站商业化协同

1. **高端黑金落地专区 [`/council`](file:///d:/JINGNI/QUANTARA/quantara/apps/web/app/routes/council.tsx)**：
   - 沉浸式暗黑曜石与金色交织的奢华智库质感；
   - 查塔姆公约宣言卡片；
   - 往期闭门研讨议题大纲回顾；
   - 三大席位方案对比卡（¥19,999 / ¥49,999 / ¥99,999）；
   - 在线申请意向表单（表单即时校验与成功受理动效）。
2. **理事专属尊享门户 [`/council/portal`](file:///d:/JINGNI/QUANTARA/quantara/apps/web/app/routes/council-portal.tsx)**：
   - 个人席位身份看板（企业头衔、席位有效期、剩余咨询工时）；
   - 下期闭门晚宴席位快速锁定按钮；
   - 1-on-1 架构咨询日历发起器；
   - 绝密战略 Memo 阅览室（渲染动态防泄密数字水印）。
3. **后台管控中枢 [`/admin/council`](file:///d:/JINGNI/QUANTARA/quantara/apps/web/app/routes/admin/council.tsx)**：
   - 申请审批流程面板；
   - 会期名额与签到管控；
   - 绝密 Memo 发布抽屉；
   - 咨询工时台账记录。
4. **全站商业化生态协同**：
   - 在 `/sponsor` 中将“获赠 1 席季度高管闭门研讨特邀观察员席位”作为高单价赞助套餐杀手级权益；
   - 在 `/pro` 中为企业团队版提供升舱至 Council 绿色通道。
