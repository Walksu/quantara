import { randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import { getMemberById } from "../members/store.ts";
import { libraryMarkdown } from "../library/markdown.ts";
import type {
  BookAdvisoryInput,
  CouncilAdvisoryBookingItem,
  CouncilAdvisoryBookingStatus,
  CouncilApplicationInput,
  CouncilApplicationItem,
  CouncilApplicationStatus,
  CouncilMemberProfile,
  CouncilMemoDetail,
  CouncilMemoSummary,
  CouncilRsvpStatus,
  CouncilSeatTier,
  CouncilSessionFormat,
  CouncilSessionItem,
  CouncilSessionStatus,
} from "@aihot/contracts/council";

interface CouncilMemberDbRow {
  id: string;
  member_id: string;
  seat_tier: CouncilSeatTier;
  company_name: string;
  title: string;
  industry_domain: string | null;
  contact_wechat: string | null;
  contact_phone: string | null;
  assistant_email: string | null;
  bio: string | null;
  advisory_hours_total: number;
  advisory_hours_remaining: number;
  nda_signed: boolean;
  nda_signed_at: Date | null;
  status: "active" | "expired" | "suspended";
  valid_until: Date;
  created_at: Date;
  updated_at: Date;
}

interface CouncilApplicationDbRow {
  id: string;
  applicant_name: string;
  applicant_company: string;
  applicant_title: string;
  seat_tier_interest: CouncilSeatTier;
  phone: string;
  wechat: string | null;
  work_email: string;
  referrer_name: string | null;
  core_challenges: string;
  status: CouncilApplicationStatus;
  reviewer_notes: string | null;
  member_id: string | null;
  created_at: Date;
  updated_at: Date;
}

interface CouncilSessionDbRow {
  id: string;
  session_no: number;
  title: string;
  topic: string;
  format: CouncilSessionFormat;
  location: string;
  max_seats: number;
  confirmed_seats: number;
  agenda: Array<{ time: string; activity: string; speaker?: string }>;
  scheduled_at: Date;
  status: CouncilSessionStatus;
  created_at: Date;
  updated_at: Date;
}

interface CouncilMemoDbRow {
  id: string;
  slug: string;
  session_id: string | null;
  title: string;
  summary: string;
  key_takeaways: string[];
  content_markdown: string;
  file_url: string | null;
  file_name: string | null;
  reading_minutes: number;
  view_count: number;
  status: "draft" | "published" | "archived";
  published_at: Date | null;
  created_at: Date;
}

interface CouncilAdvisoryBookingDbRow {
  id: string;
  council_member_id: string;
  requested_topic: string;
  preferred_dates: string;
  meeting_format: "online" | "in_person";
  hours_deducted: number;
  status: CouncilAdvisoryBookingStatus;
  meeting_link: string | null;
  curator_summary: string | null;
  scheduled_at: Date | null;
  created_at: Date;
}

function toMemberProfile(row: CouncilMemberDbRow): CouncilMemberProfile {
  const isExpired = new Date(row.valid_until).getTime() <= Date.now();
  return {
    id: row.id,
    memberId: row.member_id,
    seatTier: row.seat_tier,
    companyName: row.company_name,
    title: row.title,
    industryDomain: row.industry_domain,
    contactWechat: row.contact_wechat,
    contactPhone: row.contact_phone,
    assistantEmail: row.assistant_email,
    bio: row.bio,
    advisoryHoursTotal: Number(row.advisory_hours_total),
    advisoryHoursRemaining: Number(row.advisory_hours_remaining),
    ndaSigned: Boolean(row.nda_signed),
    ndaSignedAt: row.nda_signed_at ? row.nda_signed_at.toISOString() : null,
    status: isExpired ? "expired" : row.status,
    validUntil: row.valid_until.toISOString(),
    createdAt: row.created_at.toISOString(),
    isCouncilMember: row.status === "active" && !isExpired,
  };
}

function toApplicationItem(row: CouncilApplicationDbRow): CouncilApplicationItem {
  return {
    id: row.id,
    applicantName: row.applicant_name,
    applicantCompany: row.applicant_company,
    applicantTitle: row.applicant_title,
    seatTierInterest: row.seat_tier_interest,
    phone: row.phone,
    wechat: row.wechat,
    workEmail: row.work_email,
    referrerName: row.referrer_name,
    coreChallenges: row.core_challenges,
    status: row.status,
    reviewerNotes: row.reviewer_notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function toSessionItem(
  row: CouncilSessionDbRow,
  rsvp?: { status: CouncilRsvpStatus } | null
): CouncilSessionItem {
  return {
    id: row.id,
    sessionNo: row.session_no,
    title: row.title,
    topic: row.topic,
    format: row.format,
    location: row.location,
    maxSeats: Number(row.max_seats),
    confirmedSeats: Number(row.confirmed_seats),
    agenda: Array.isArray(row.agenda) ? row.agenda : [],
    scheduledAt: row.scheduled_at.toISOString(),
    status: row.status,
    isRsvped: Boolean(rsvp && rsvp.status !== "cancelled"),
    rsvpStatus: rsvp ? rsvp.status : null,
  };
}

function toMemoSummary(row: CouncilMemoDbRow): CouncilMemoSummary {
  return {
    id: row.id,
    slug: row.slug,
    sessionId: row.session_id,
    title: row.title,
    summary: row.summary,
    keyTakeaways: Array.isArray(row.key_takeaways) ? row.key_takeaways : [],
    readingMinutes: Number(row.reading_minutes || 25),
    status: row.status,
    publishedAt: row.published_at ? row.published_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Seed Initial Council Sessions & Confidential Memos
// ---------------------------------------------------------------------------

export async function ensureSeedCouncilData(): Promise<void> {
  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM council_sessions
  `;
  if (Number(count) > 0) return;

  // Insert initial sessions
  const agenda1 = [
    { time: "18:00 - 18:30", activity: "冷餐迎宾签到与查塔姆公约 (Chatham House Rule) 强调" },
    { time: "18:30 - 19:15", activity: "万卡集群真实故障率与 NVLink 算力损耗实测拆解", speaker: "特邀首席系统架构师" },
    { time: "19:15 - 20:30", activity: "闭门圆桌私享晚宴：大模型长上下文推理成本模型与供应商议价博弈" },
    { time: "20:30 - 21:30", activity: "1-on-1 自由交流与高保真技术战略对齐" },
  ];

  const agenda2 = [
    { time: "18:00 - 18:30", activity: "私密会客厅签到与高管名片交换" },
    { time: "18:30 - 19:20", activity: "深度推演：企业级生产多 Agent 拓扑崩溃模式与状态隔离防御", speaker: "量子基态主理人" },
    { time: "19:20 - 20:40", activity: "闭门私享晚宴：自研 Agent 平台 vs 采购成熟商业方案的真实 ROI 对比" },
    { time: "20:40 - 21:30", activity: "闭门技术问诊与架构方案现场评审" },
  ];

  await sql`
    INSERT INTO council_sessions (
      id, session_no, title, topic, format, location, max_seats, confirmed_seats, agenda, scheduled_at, status
    ) VALUES 
    (
      'cses_001_2026_q3',
      1,
      '2026 Q3 高管闭门私享研讨：大模型算力成本真相与真实微调避坑',
      '深度拆解十万卡集群真实掉线率、算力采购暗价与端侧小模型蒸馏实战经验',
      'offline_dinner',
      '北京·朝阳区某私密四合院会所',
      16,
      16,
      ${JSON.stringify(agenda1)}::jsonb,
      now() - interval '45 days',
      'completed'
    ),
    (
      'cses_002_2026_q4',
      2,
      '2026 Q4 高管闭门私享研讨：企业级多 Agent 落地瓶颈与自研架构抉择',
      '面向金融、车企与软件工程的生产多智能体协作拓扑、状态机治理与安全沙箱推演',
      'offline_dinner',
      '上海·外滩某顶层私密会客厅',
      18,
      11,
      ${JSON.stringify(agenda2)}::jsonb,
      now() + interval '18 days',
      'upcoming'
    )
  `;

  // Insert confidential memos
  const memoMarkdown1 = `
# 【绝密闭门纪要】2026 算力成本真相、万卡集群掉线率与供应链议价备忘录

> **保密声明**：本备忘录严格受《查塔姆研究所规则》与 Quantara Council 保密协议保护。所有结论基于 2026 Q3 北京闭门私享会 16 位头部技术决策者现场闭门推演整理，严禁对外截屏或私自分发。

## 一、 真实工业级万卡集群的工程现实与宣传断层

在当前大模型基础设施中，公开宣传的算力利用率（MFU）普遍标称达到 55%~65%，但在 16 家参会团队的真实万卡甚至五万卡日常训练中：
1. **真实 MFU 均值仅在 38% ~ 44%**：主要损耗发生在 Checkpoint 写入、跨节点网络抖动与 NCCL 集合通信死锁；
2. **硬件平均无故障时间 (MTBF)**：万卡集群的实际 MTBF 仅为 **14.2 小时**，即平均不到一天就必定有 GPU 挂掉或单卡掉线，导致重算惩罚严重；
3. **自适应弹性恢复的决定性价值**：具备毫秒级无损热切节点的团队，整体训练耗时比硬等恢复的团队节约高达 28.5% 的 GPU 租赁费用。

\`\`\`mermaid
flowchart TD
    A[万卡集群训练启动] --> B{检测到节点掉线 MTBF 14h}
    B -- 传统模式: 阻断重算 --> C[回滚上一 Checkpoint / 损耗40分钟算力]
    B -- Council推荐: 热切补偿 --> D[隔离故障卡 / 毫秒级在线参数热补]
    D --> E[训练持续推进 / 成本节约 28.5%]
\`\`\`

## 二、 算力采购与租赁供应链“暗盘价格”全景

各参会机构分享的实际成交成本显示出极大的信息差：
* **公开公有云刊例价**：普遍在 ¥18~24 / GPU时 (H800/H20级别)；
* **半年至一年长约真实底牌**：实际可谈至 **¥8.5 ~ ¥11.5 / GPU时**（附带 10%~15% 的电费与机房综合能耗减免）；
* **二手与出海算力套利陷阱**：部分中东/中亚转口算力存在 15%~20% 的 PCIe 降速阉割，采购前必须执行原生带宽物理跑分。
`;

  const memoMarkdown2 = `
# 【绝密闭门纪要】企业级多 Agent 拓扑崩溃模式与状态隔离防御白皮书

> **保密声明**：本备忘录整理自 10 余家一线 AI 团队实战惨痛教训。

## 一、 多 Agent 协同走向生产时的三大致命死锁

1. **死锁震荡 (Oscillation Deadlock)**：
   - 审查 Agent 与代码生成 Agent 陷入无限循环：“我觉得这里要重构” ➔ 生成 Agent 按照建议重写 ➔ 审查 Agent 提出新的风格异议；
   - 必须引入 **最高裁决者 Gatekeeper 步数硬熔断机制**（强制最大交接轮次 <= 3）。
2. **上下文污染与状态毒化 (Context Poisoning)**：
   - 当某一个从属 Agent 产生了微小的幻觉（如假想了一个不存在的工具），该幻觉会被后续所有 Agent 当作既定事实不断放大；
   - 解决方案：**沙箱间仅传递严格 Schema 校验的 JSON 契约，严禁共享全局 Raw Context**。
`;

  await sql`
    INSERT INTO council_memos (
      id, slug, session_id, title, summary, key_takeaways, content_markdown,
      file_url, file_name, reading_minutes, status, published_at
    ) VALUES
    (
      'cmemo_001_infra_cost',
      'infra-cost-truth-2026-q3',
      'cses_001_2026_q3',
      '【绝密闭门纪要】2026 算力成本真相、万卡集群掉线率与供应链议价备忘录',
      '基于 2026 Q3 北京闭门私享会 16 位头部技术决策者的现场共识整理。严格遵循查塔姆公约，全面披露头部大厂万卡真实利用率与算力暗折。',
      ${JSON.stringify([
        "万卡集群平均 MFU 真实水平在 38%~44%，并非宣传的 60%+",
        "算力租赁市场中长约暗折可达公开刊例 4.5~5.5 折",
        "长上下文推理成本中 KV Cache 显存占用是吞吐量第一杀手",
      ])}::jsonb,
      ${memoMarkdown1},
      'https://files.quantara.internal/council/memos/Quantara_Council_Memo_2026_Q3.pdf',
      'Quantara_Council_Memo_2026_Q3.pdf',
      20,
      'published',
      now() - interval '40 days'
    ),
    (
      'cmemo_002_agent_failures',
      'agent-swarm-failure-modes-2026',
      'cses_001_2026_q3',
      '【绝密闭门纪要】企业级多 Agent 拓扑崩溃模式与状态隔离防御白皮书',
      '汇聚 10 余家一线 AI 团队实战惨痛教训：为什么单 Agent 玩具走向多 Agent 生产时会出现状态死锁与令牌雪崩？',
      ${JSON.stringify([
        "死锁现象：两个 Agent 在循环验证中无休止重写对方代码",
        "令牌雪崩：未限制的 Tool 执行回路导致 10 分钟消耗数千美元",
        "架构分层：必须设立只读 Planner 与原子 Worker 物理隔离",
      ])}::jsonb,
      ${memoMarkdown2},
      'https://files.quantara.internal/council/memos/Quantara_Council_Memo_Agent_Swarm.pdf',
      'Quantara_Council_Memo_Agent_Swarm.pdf',
      25,
      'published',
      now() - interval '15 days'
    )
  `;
}

// ---------------------------------------------------------------------------
// Council Applications Operations
// ---------------------------------------------------------------------------

export async function submitCouncilApplication(
  input: CouncilApplicationInput,
  memberId?: string
): Promise<CouncilApplicationItem> {
  const id = `capp_${randomBytes(8).toString("hex")}`;
  const [row] = await sql<CouncilApplicationDbRow[]>`
    INSERT INTO council_applications (
      id, applicant_name, applicant_company, applicant_title, seat_tier_interest,
      phone, wechat, work_email, referrer_name, core_challenges, member_id
    ) VALUES (
      ${id}, ${input.applicantName.trim()}, ${input.applicantCompany.trim()},
      ${input.applicantTitle.trim()}, ${input.seatTierInterest}, ${input.phone.trim()},
      ${input.wechat?.trim() || null}, ${input.workEmail.trim()},
      ${input.referrerName?.trim() || null}, ${input.coreChallenges.trim()},
      ${memberId || null}
    )
    RETURNING id, applicant_name, applicant_company, applicant_title, seat_tier_interest,
              phone, wechat, work_email, referrer_name, core_challenges, status,
              reviewer_notes, member_id, created_at, updated_at
  `;

  return toApplicationItem(row);
}

export async function listCouncilApplications(
  status?: string,
  limit = 50
): Promise<CouncilApplicationItem[]> {
  const statusParam = status ? status : null;
  const rows = await sql<CouncilApplicationDbRow[]>`
    SELECT id, applicant_name, applicant_company, applicant_title, seat_tier_interest,
           phone, wechat, work_email, referrer_name, core_challenges, status,
           reviewer_notes, member_id, created_at, updated_at
    FROM council_applications
    WHERE (${statusParam}::text IS NULL OR status = ${statusParam})
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map(toApplicationItem);
}

export async function updateCouncilApplicationStatus(
  id: string,
  status: CouncilApplicationStatus,
  notes?: string
): Promise<CouncilApplicationItem | null> {
  const [row] = await sql<CouncilApplicationDbRow[]>`
    UPDATE council_applications
    SET status = ${status},
        reviewer_notes = COALESCE(${notes !== undefined ? notes : null}, reviewer_notes),
        updated_at = now()
    WHERE id = ${id}
    RETURNING id, applicant_name, applicant_company, applicant_title, seat_tier_interest,
              phone, wechat, work_email, referrer_name, core_challenges, status,
              reviewer_notes, member_id, created_at, updated_at
  `;
  return row ? toApplicationItem(row) : null;
}

// ---------------------------------------------------------------------------
// Council Members & Profiles
// ---------------------------------------------------------------------------

export async function getCouncilMemberByMemberId(
  memberId: string
): Promise<CouncilMemberProfile | null> {
  const [row] = await sql<CouncilMemberDbRow[]>`
    SELECT id, member_id, seat_tier, company_name, title, industry_domain,
           contact_wechat, contact_phone, assistant_email, bio,
           advisory_hours_total, advisory_hours_remaining,
           nda_signed, nda_signed_at, status, valid_until, created_at, updated_at
    FROM council_members
    WHERE member_id = ${memberId}
    LIMIT 1
  `;
  return row ? toMemberProfile(row) : null;
}

export async function getCouncilMemberById(
  id: string
): Promise<CouncilMemberProfile | null> {
  const [row] = await sql<CouncilMemberDbRow[]>`
    SELECT id, member_id, seat_tier, company_name, title, industry_domain,
           contact_wechat, contact_phone, assistant_email, bio,
           advisory_hours_total, advisory_hours_remaining,
           nda_signed, nda_signed_at, status, valid_until, created_at, updated_at
    FROM council_members
    WHERE id = ${id}
    LIMIT 1
  `;
  return row ? toMemberProfile(row) : null;
}

export async function createCouncilMember(input: {
  memberId: string;
  seatTier?: CouncilSeatTier;
  companyName: string;
  title: string;
  industryDomain?: string;
  contactWechat?: string;
  contactPhone?: string;
  assistantEmail?: string;
  bio?: string;
  validDays?: number;
  advisoryHours?: number;
}): Promise<CouncilMemberProfile> {
  const id = `ccl_${randomBytes(8).toString("hex")}`;
  const seatTier = input.seatTier || "fellow";
  const validDays = input.validDays || 365;
  const validUntil = new Date(Date.now() + validDays * 86400 * 1000);
  const defaultHours = seatTier === "advisory_partner" ? 12 : seatTier === "corporate" ? 8 : 4;
  const advisoryHours = input.advisoryHours ?? defaultHours;

  const [row] = await sql<CouncilMemberDbRow[]>`
    INSERT INTO council_members (
      id, member_id, seat_tier, company_name, title, industry_domain,
      contact_wechat, contact_phone, assistant_email, bio,
      advisory_hours_total, advisory_hours_remaining, nda_signed, valid_until
    ) VALUES (
      ${id}, ${input.memberId}, ${seatTier}, ${input.companyName.trim()},
      ${input.title.trim()}, ${input.industryDomain?.trim() || null},
      ${input.contactWechat?.trim() || null}, ${input.contactPhone?.trim() || null},
      ${input.assistantEmail?.trim() || null}, ${input.bio?.trim() || null},
      ${advisoryHours}, ${advisoryHours}, true, ${validUntil}
    )
    ON CONFLICT (member_id) DO UPDATE SET
      seat_tier = EXCLUDED.seat_tier,
      company_name = EXCLUDED.company_name,
      title = EXCLUDED.title,
      advisory_hours_total = council_members.advisory_hours_total + EXCLUDED.advisory_hours_total,
      advisory_hours_remaining = council_members.advisory_hours_remaining + EXCLUDED.advisory_hours_remaining,
      valid_until = EXCLUDED.valid_until,
      updated_at = now()
    RETURNING id, member_id, seat_tier, company_name, title, industry_domain,
              contact_wechat, contact_phone, assistant_email, bio,
              advisory_hours_total, advisory_hours_remaining,
              nda_signed, nda_signed_at, status, valid_until, created_at, updated_at
  `;

  return toMemberProfile(row);
}

export async function listCouncilMembers(status?: string): Promise<CouncilMemberProfile[]> {
  const statusParam = status ? status : null;
  const rows = await sql<CouncilMemberDbRow[]>`
    SELECT id, member_id, seat_tier, company_name, title, industry_domain,
           contact_wechat, contact_phone, assistant_email, bio,
           advisory_hours_total, advisory_hours_remaining,
           nda_signed, nda_signed_at, status, valid_until, created_at, updated_at
    FROM council_members
    WHERE (${statusParam}::text IS NULL OR status = ${statusParam})
    ORDER BY created_at DESC
  `;
  return rows.map(toMemberProfile);
}

// ---------------------------------------------------------------------------
// Council Sessions & RSVP
// ---------------------------------------------------------------------------

export async function listCouncilSessions(
  memberId?: string
): Promise<CouncilSessionItem[]> {
  await ensureSeedCouncilData();

  const councilMember = memberId ? await getCouncilMemberByMemberId(memberId) : null;

  const rows = await sql<CouncilSessionDbRow[]>`
    SELECT id, session_no, title, topic, format, location, max_seats, confirmed_seats,
           agenda, scheduled_at, status, created_at, updated_at
    FROM council_sessions
    ORDER BY session_no DESC
  `;

  let rsvpMap = new Map<string, { status: CouncilRsvpStatus }>();
  if (councilMember) {
    const rsvps = await sql<Array<{ session_id: string; status: CouncilRsvpStatus }>>`
      SELECT session_id, status FROM council_session_rsvps WHERE council_member_id = ${councilMember.id}
    `;
    for (const r of rsvps) {
      rsvpMap.set(r.session_id, { status: r.status });
    }
  }

  return rows.map((r) => toSessionItem(r, rsvpMap.get(r.id)));
}

export async function rsvpCouncilSession(
  sessionId: string,
  memberId: string,
  details?: { dietaryPreference?: string; specialTopics?: string }
): Promise<{ success: boolean; rsvpId: string; confirmedSeats: number }> {
  const councilMember = await getCouncilMemberByMemberId(memberId);
  if (!councilMember || !councilMember.isCouncilMember) {
    throw new Error("只有有效的智囊团理事成员才可预约锁定闭门私享席位");
  }

  const [session] = await sql<CouncilSessionDbRow[]>`
    SELECT id, max_seats, confirmed_seats, status FROM council_sessions WHERE id = ${sessionId} LIMIT 1
  `;
  if (!session) {
    throw new Error("闭门会期不存在");
  }
  if (session.status !== "upcoming") {
    throw new Error("该闭门会期已结束或已关闭报名");
  }
  if (session.confirmed_seats >= session.max_seats) {
    throw new Error("该场闭门私享席位已满 (限额 " + session.max_seats + " 席)");
  }

  const rsvpId = `crsvp_${randomBytes(8).toString("hex")}`;
  const memberObj = await getMemberById(memberId);
  const attendeeName = memberObj?.nickname || councilMember.companyName;

  await sql`
    INSERT INTO council_session_rsvps (
      id, session_id, council_member_id, attendee_name, attendee_title,
      dietary_preference, special_topics, status
    ) VALUES (
      ${rsvpId}, ${sessionId}, ${councilMember.id}, ${attendeeName}, ${councilMember.title},
      ${details?.dietaryPreference?.trim() || null}, ${details?.specialTopics?.trim() || null},
      'confirmed'
    )
    ON CONFLICT (session_id, council_member_id) DO UPDATE SET
      status = 'confirmed',
      dietary_preference = EXCLUDED.dietary_preference,
      special_topics = EXCLUDED.special_topics
  `;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM council_session_rsvps WHERE session_id = ${sessionId} AND status = 'confirmed'
  `;
  const confirmedSeats = Number(count);

  await sql`
    UPDATE council_sessions SET confirmed_seats = ${confirmedSeats} WHERE id = ${sessionId}
  `;

  return { success: true, rsvpId, confirmedSeats };
}

// ---------------------------------------------------------------------------
// Confidential Memos with Anti-Leak Watermark
// ---------------------------------------------------------------------------

export async function listCouncilMemos(
  isCouncilMember: boolean
): Promise<CouncilMemoSummary[]> {
  await ensureSeedCouncilData();

  const rows = await sql<CouncilMemoDbRow[]>`
    SELECT id, slug, session_id, title, summary, key_takeaways, reading_minutes, status, published_at, created_at
    FROM council_memos
    WHERE status = 'published'
    ORDER BY published_at DESC
  `;

  return rows.map(toMemoSummary);
}

export async function getCouncilMemoBySlug(
  slug: string,
  memberId?: string
): Promise<CouncilMemoDetail | null> {
  await ensureSeedCouncilData();

  const [row] = await sql<CouncilMemoDbRow[]>`
    SELECT id, slug, session_id, title, summary, key_takeaways, content_markdown,
           file_url, file_name, reading_minutes, view_count, status, published_at, created_at
    FROM council_memos
    WHERE slug = ${slug}
    LIMIT 1
  `;
  if (!row) return null;

  const councilMember = memberId ? await getCouncilMemberByMemberId(memberId) : null;
  const hasAccess = Boolean(councilMember?.isCouncilMember);

  const summary = toMemoSummary(row);
  const watermarkText = hasAccess
    ? `Quantara Council 绝密内部副本 · ${councilMember?.companyName} ${councilMember?.title} (${councilMember?.id.slice(-6)}) · 严禁外传`
    : null;

  return {
    ...summary,
    hasAccess,
    contentMarkdown: hasAccess ? row.content_markdown : undefined,
    contentHtml: hasAccess ? libraryMarkdown.render(row.content_markdown) : undefined,
    fileUrl: hasAccess ? row.file_url : null,
    fileName: hasAccess ? row.file_name : null,
    watermarkText,
  };
}

// ---------------------------------------------------------------------------
// 1-on-1 Advisory Booking Operations
// ---------------------------------------------------------------------------

export async function bookAdvisoryHour(
  memberId: string,
  input: BookAdvisoryInput
): Promise<CouncilAdvisoryBookingItem> {
  const councilMember = await getCouncilMemberByMemberId(memberId);
  if (!councilMember || !councilMember.isCouncilMember) {
    throw new Error("只有有效的智囊团理事才可发起 1-on-1 主理人架构咨询预约");
  }

  const hoursToDeduct = Math.max(1, input.hours || 1);
  if (councilMember.advisoryHoursRemaining < hoursToDeduct) {
    throw new Error(
      `您的剩余咨询顾问工时不足 (剩余 ${councilMember.advisoryHoursRemaining} 小时，申请扣减 ${hoursToDeduct} 小时)`
    );
  }

  const bookingId = `cadvis_${randomBytes(8).toString("hex")}`;
  const meetingFormat = input.meetingFormat || "online";

  // Atomically deduct remaining advisory hours
  await sql`
    UPDATE council_members
    SET advisory_hours_remaining = advisory_hours_remaining - ${hoursToDeduct},
        updated_at = now()
    WHERE id = ${councilMember.id}
  `;

  const [row] = await sql<CouncilAdvisoryBookingDbRow[]>`
    INSERT INTO council_advisory_bookings (
      id, council_member_id, requested_topic, preferred_dates, meeting_format, hours_deducted, status
    ) VALUES (
      ${bookingId}, ${councilMember.id}, ${input.requestedTopic.trim()},
      ${input.preferredDates.trim()}, ${meetingFormat}, ${hoursToDeduct}, 'requested'
    )
    RETURNING id, council_member_id, requested_topic, preferred_dates, meeting_format,
              hours_deducted, status, meeting_link, curator_summary, scheduled_at, created_at
  `;

  return {
    id: row.id,
    councilMemberId: row.council_member_id,
    companyName: councilMember.companyName,
    applicantName: councilMember.title,
    requestedTopic: row.requested_topic,
    preferredDates: row.preferred_dates,
    meetingFormat: row.meeting_format,
    hoursDeducted: Number(row.hours_deducted),
    status: row.status,
    meetingLink: row.meeting_link,
    curatorSummary: row.curator_summary,
    scheduledAt: row.scheduled_at ? row.scheduled_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listAdvisoryBookings(
  memberId?: string
): Promise<CouncilAdvisoryBookingItem[]> {
  const councilMember = memberId ? await getCouncilMemberByMemberId(memberId) : null;
  const whereClause = councilMember ? sql`WHERE council_member_id = ${councilMember.id}` : sql``;

  const rows = await sql<CouncilAdvisoryBookingDbRow[]>`
    SELECT id, council_member_id, requested_topic, preferred_dates, meeting_format,
           hours_deducted, status, meeting_link, curator_summary, scheduled_at, created_at
    FROM council_advisory_bookings
    ${whereClause}
    ORDER BY created_at DESC
  `;

  return rows.map((row) => ({
    id: row.id,
    councilMemberId: row.council_member_id,
    requestedTopic: row.requested_topic,
    preferredDates: row.preferred_dates,
    meetingFormat: row.meeting_format,
    hoursDeducted: Number(row.hours_deducted),
    status: row.status,
    meetingLink: row.meeting_link,
    curatorSummary: row.curator_summary,
    scheduledAt: row.scheduled_at ? row.scheduled_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function updateAdvisoryBookingStatus(
  bookingId: string,
  status: CouncilAdvisoryBookingStatus,
  details?: { meetingLink?: string; curatorSummary?: string; scheduledAt?: string }
): Promise<CouncilAdvisoryBookingItem | null> {
  const [row] = await sql<CouncilAdvisoryBookingDbRow[]>`
    UPDATE council_advisory_bookings
    SET status = ${status},
        meeting_link = COALESCE(${details?.meetingLink !== undefined ? details.meetingLink : null}, meeting_link),
        curator_summary = COALESCE(${details?.curatorSummary !== undefined ? details.curatorSummary : null}, curator_summary),
        scheduled_at = COALESCE(${details?.scheduledAt ? new Date(details.scheduledAt) : null}, scheduled_at)
    WHERE id = ${bookingId}
    RETURNING id, council_member_id, requested_topic, preferred_dates, meeting_format,
              hours_deducted, status, meeting_link, curator_summary, scheduled_at, created_at
  `;

  if (!row) return null;

  return {
    id: row.id,
    councilMemberId: row.council_member_id,
    requestedTopic: row.requested_topic,
    preferredDates: row.preferred_dates,
    meetingFormat: row.meeting_format,
    hoursDeducted: Number(row.hours_deducted),
    status: row.status,
    meetingLink: row.meeting_link,
    curatorSummary: row.curator_summary,
    scheduledAt: row.scheduled_at ? row.scheduled_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  };
}
