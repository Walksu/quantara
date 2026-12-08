import { createHash } from "node:crypto";
import { sql } from "../db.ts";
import { libraryMarkdown } from "../library/markdown.ts";
import type {
  HeadlineMonthlyReportSummary,
  HeadlineSlotUpdateInput,
  HeadlineSponsorCreateInput,
  HeadlineSponsorDetail,
  HeadlineSponsorSlotItem,
  HeadlineSponsorSummary,
  IssueHeadlineMetadata,
  ProIssueCreateInput,
  ProIssueDetail,
  ProIssueListResponse,
  ProIssueStatus,
  ProIssueSummary,
  ProIssueUpdateInput,
  ProSubscriptionRow,
  ProSubscriptionStatus,
} from "@aihot/contracts/pro";

interface ProIssueDbRow {
  id: string;
  issue_no: number;
  title: string;
  summary: string;
  content_markdown: string;
  feishu_card: unknown;
  status: ProIssueStatus;
  cover_url: string | null;
  metadata: Record<string, unknown>;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
  headline_sponsor_id?: string | null;
  headline_slot_id?: string | null;
  headline_tagline?: string | null;
  headline_cta_text?: string | null;
  headline_cta_url?: string | null;
  headline_clicks_feishu?: number;
  headline_clicks_web?: number;
  sponsor_name?: string | null;
  sponsor_logo_url?: string | null;
  sponsor_default_tagline?: string | null;
  sponsor_default_cta_text?: string | null;
  sponsor_default_cta_url?: string | null;
  sponsor_lark_card_theme?: string | null;
}

function calculateReadingMinutes(markdown: string): number {
  return Math.max(1, Math.ceil((markdown || "").length / 400));
}

function toIssueSummary(r: ProIssueDbRow): ProIssueSummary {
  const clicksFeishu = r.headline_clicks_feishu ?? 0;
  const clicksWeb = r.headline_clicks_web ?? 0;
  const headlineSponsor: IssueHeadlineMetadata | null = r.headline_sponsor_id
    ? {
        sponsorId: r.headline_sponsor_id,
        sponsorName: r.sponsor_name || "",
        sponsorLogoUrl: r.sponsor_logo_url || "",
        tagline: r.headline_tagline || r.sponsor_default_tagline || "",
        ctaText: r.headline_cta_text || r.sponsor_default_cta_text || "了解详情",
        ctaUrl: r.headline_cta_url || r.sponsor_default_cta_url || "",
        larkCardTheme: r.sponsor_lark_card_theme || "wathet",
        clicksFeishu,
        clicksWeb,
        totalClicks: clicksFeishu + clicksWeb,
      }
    : null;

  return {
    id: r.id,
    issueNo: r.issue_no,
    title: r.title,
    summary: r.summary,
    coverUrl: r.cover_url,
    status: r.status,
    publishedAt: r.published_at ? r.published_at.toISOString() : null,
    createdAt: r.created_at.toISOString(),
    readingMinutes: calculateReadingMinutes(r.content_markdown),
    headlineSponsor,
  };
}

function toIssueDetail(r: ProIssueDbRow): ProIssueDetail {
  return {
    ...toIssueSummary(r),
    contentMarkdown: r.content_markdown,
    html: r.content_markdown ? libraryMarkdown.render(r.content_markdown) : "",
    feishuCard: r.feishu_card,
    metadata: r.metadata,
  };
}

const ISSUE_SELECT_SQL = sql`
  p.id, p.issue_no, p.title, p.summary, p.content_markdown, p.feishu_card, p.status, p.cover_url, p.metadata, p.published_at, p.created_at, p.updated_at,
  p.headline_sponsor_id, p.headline_slot_id, p.headline_tagline, p.headline_cta_text, p.headline_cta_url,
  coalesce(p.headline_clicks_feishu, 0) as headline_clicks_feishu,
  coalesce(p.headline_clicks_web, 0) as headline_clicks_web,
  hs.name AS sponsor_name, hs.logo_url AS sponsor_logo_url, hs.default_tagline AS sponsor_default_tagline,
  hs.default_cta_text AS sponsor_default_cta_text, hs.default_cta_url AS sponsor_default_cta_url, hs.lark_card_theme AS sponsor_lark_card_theme
`;

export async function listPublicIssues(page = 1, limit = 10): Promise<ProIssueListResponse> {
  const offset = (page - 1) * limit;
  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM pro_issues WHERE status = 'published'
  `;
  const total = Number(count);
  const rows = await sql<ProIssueDbRow[]>`
    SELECT ${ISSUE_SELECT_SQL}
    FROM pro_issues p
    LEFT JOIN headline_sponsors hs ON p.headline_sponsor_id = hs.id
    WHERE p.status = 'published'
    ORDER BY p.issue_no DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return {
    page,
    pageCount: Math.ceil(total / limit) || 1,
    total,
    items: rows.map(toIssueSummary),
  };
}

export async function getPublicIssueById(idOrNo: string): Promise<ProIssueDetail | null> {
  const asNumber = Number(idOrNo);
  const isNumber = !Number.isNaN(asNumber);

  const [row] = await sql<ProIssueDbRow[]>`
    SELECT ${ISSUE_SELECT_SQL}
    FROM pro_issues p
    LEFT JOIN headline_sponsors hs ON p.headline_sponsor_id = hs.id
    WHERE p.status = 'published' AND (p.id = ${idOrNo} ${isNumber ? sql`OR p.issue_no = ${asNumber}` : sql``})
    LIMIT 1
  `;
  return row ? toIssueDetail(row) : null;
}

export async function listAdminIssues(): Promise<ProIssueSummary[]> {
  const rows = await sql<ProIssueDbRow[]>`
    SELECT ${ISSUE_SELECT_SQL}
    FROM pro_issues p
    LEFT JOIN headline_sponsors hs ON p.headline_sponsor_id = hs.id
    ORDER BY p.issue_no DESC
  `;
  return rows.map(toIssueSummary);
}

export async function getAdminIssueById(id: string): Promise<ProIssueDetail | null> {
  const [row] = await sql<ProIssueDbRow[]>`
    SELECT ${ISSUE_SELECT_SQL}
    FROM pro_issues p
    LEFT JOIN headline_sponsors hs ON p.headline_sponsor_id = hs.id
    WHERE p.id = ${id}
    LIMIT 1
  `;
  return row ? toIssueDetail(row) : null;
}

export async function getNextIssueNo(): Promise<number> {
  const [{ next_no }] = await sql<[{ next_no: number }]>`
    SELECT coalesce(max(issue_no), 0) + 1 as next_no FROM pro_issues
  `;
  return Number(next_no);
}

export async function createIssue(input: ProIssueCreateInput): Promise<ProIssueDetail> {
  const id = input.id || `issue-${input.issueNo}`;
  const status = input.status || "draft";
  const publishedAt = status === "published" ? new Date() : null;

  await sql`
    INSERT INTO pro_issues (
      id, issue_no, title, summary, content_markdown, feishu_card, status, cover_url, metadata, published_at,
      headline_sponsor_id, headline_slot_id, headline_tagline, headline_cta_text, headline_cta_url
    ) VALUES (
      ${id},
      ${input.issueNo},
      ${input.title},
      ${input.summary || ""},
      ${input.contentMarkdown || ""},
      ${input.feishuCard ? sql.json(input.feishuCard as never) : null},
      ${status},
      ${input.coverUrl || null},
      ${sql.json((input.metadata || {}) as never)},
      ${publishedAt},
      ${input.headlineSponsorId || null},
      ${input.headlineSlotId || null},
      ${input.headlineTagline || null},
      ${input.headlineCtaText || null},
      ${input.headlineCtaUrl || null}
    )
  `;

  return (await getAdminIssueById(id))!;
}

export async function updateIssue(id: string, input: ProIssueUpdateInput): Promise<ProIssueDetail | null> {
  const existing = await getAdminIssueById(id);
  if (!existing) return null;

  const nextStatus = input.status ?? existing.status;
  const publishedAt =
    nextStatus === "published" && !existing.publishedAt ? new Date() : existing.publishedAt ? new Date(existing.publishedAt) : null;

  const coverUrl = (input.coverUrl ?? existing.coverUrl) ?? null;
  const feishuCard =
    input.feishuCard !== undefined
      ? input.feishuCard
        ? sql.json(input.feishuCard as never)
        : null
      : existing.feishuCard
        ? sql.json(existing.feishuCard as never)
        : null;
  const metadata =
    input.metadata !== undefined
      ? sql.json(input.metadata as never)
      : sql.json(existing.metadata as never);

  const headlineSponsorId =
    input.headlineSponsorId !== undefined
      ? (input.headlineSponsorId || null)
      : (existing.headlineSponsor?.sponsorId || null);

  const headlineSlotId =
    input.headlineSlotId !== undefined ? (input.headlineSlotId || null) : null;

  const headlineTagline =
    input.headlineTagline !== undefined ? (input.headlineTagline || null) : (existing.headlineSponsor?.tagline || null);

  const headlineCtaText =
    input.headlineCtaText !== undefined ? (input.headlineCtaText || null) : (existing.headlineSponsor?.ctaText || null);

  const headlineCtaUrl =
    input.headlineCtaUrl !== undefined ? (input.headlineCtaUrl || null) : (existing.headlineSponsor?.ctaUrl || null);

  await sql`
    UPDATE pro_issues
    SET
      issue_no = ${input.issueNo ?? existing.issueNo},
      title = ${input.title ?? existing.title},
      summary = ${input.summary ?? existing.summary},
      content_markdown = ${input.contentMarkdown ?? existing.contentMarkdown},
      feishu_card = ${feishuCard},
      status = ${nextStatus},
      cover_url = ${coverUrl},
      metadata = ${metadata},
      headline_sponsor_id = ${headlineSponsorId},
      headline_slot_id = ${headlineSlotId},
      headline_tagline = ${headlineTagline},
      headline_cta_text = ${headlineCtaText},
      headline_cta_url = ${headlineCtaUrl},
      published_at = ${publishedAt},
      updated_at = now()
    WHERE id = ${id}
  `;

  return getAdminIssueById(id);
}

export async function deleteIssue(id: string): Promise<boolean> {
  const res = await sql`DELETE FROM pro_issues WHERE id = ${id}`;
  return res.count > 0;
}

export async function publishIssue(id: string): Promise<ProIssueDetail | null> {
  await sql`
    UPDATE pro_issues
    SET status = 'published',
        published_at = coalesce(published_at, now()),
        updated_at = now()
    WHERE id = ${id}
  `;
  return getAdminIssueById(id);
}

// ---------------------------------------------------------------------------
// Headline Sponsorship Store & Attribution
// ---------------------------------------------------------------------------

interface HeadlineSponsorDbRow {
  id: string;
  name: string;
  logo_url: string;
  website_url: string;
  default_tagline: string;
  default_cta_text: string;
  default_cta_url: string;
  lark_card_theme: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_wechat: string | null;
  internal_notes: string | null;
  created_at: Date;
  updated_at: Date;
}

function toHeadlineSponsorDetail(r: HeadlineSponsorDbRow): HeadlineSponsorDetail {
  return {
    id: r.id,
    name: r.name,
    logoUrl: r.logo_url,
    websiteUrl: r.website_url,
    defaultTagline: r.default_tagline,
    defaultCtaText: r.default_cta_text,
    defaultCtaUrl: r.default_cta_url,
    larkCardTheme: r.lark_card_theme || "wathet",
    contactName: r.contact_name,
    contactEmail: r.contact_email,
    contactWechat: r.contact_wechat,
    internalNotes: r.internal_notes,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

export async function listHeadlineSponsors(): Promise<HeadlineSponsorDetail[]> {
  const rows = await sql<HeadlineSponsorDbRow[]>`
    SELECT id, name, logo_url, website_url, default_tagline, default_cta_text, default_cta_url, lark_card_theme,
           contact_name, contact_email, contact_wechat, internal_notes, created_at, updated_at
    FROM headline_sponsors
    ORDER BY created_at DESC
  `;
  return rows.map(toHeadlineSponsorDetail);
}

export async function getHeadlineSponsorById(id: string): Promise<HeadlineSponsorDetail | null> {
  const [row] = await sql<HeadlineSponsorDbRow[]>`
    SELECT id, name, logo_url, website_url, default_tagline, default_cta_text, default_cta_url, lark_card_theme,
           contact_name, contact_email, contact_wechat, internal_notes, created_at, updated_at
    FROM headline_sponsors
    WHERE id = ${id}
    LIMIT 1
  `;
  return row ? toHeadlineSponsorDetail(row) : null;
}

export async function createHeadlineSponsor(input: HeadlineSponsorCreateInput): Promise<HeadlineSponsorDetail> {
  const id = `hs_${Math.random().toString(36).slice(2, 10)}`;
  const [row] = await sql<HeadlineSponsorDbRow[]>`
    INSERT INTO headline_sponsors (
      id, name, logo_url, website_url, default_tagline, default_cta_text, default_cta_url,
      lark_card_theme, contact_name, contact_email, contact_wechat, internal_notes
    ) VALUES (
      ${id}, ${input.name}, ${input.logoUrl}, ${input.websiteUrl}, ${input.defaultTagline},
      ${input.defaultCtaText}, ${input.defaultCtaUrl}, ${input.larkCardTheme || 'wathet'},
      ${input.contactName || null}, ${input.contactEmail || null}, ${input.contactWechat || null},
      ${input.internalNotes || null}
    )
    RETURNING id, name, logo_url, website_url, default_tagline, default_cta_text, default_cta_url, lark_card_theme,
              contact_name, contact_email, contact_wechat, internal_notes, created_at, updated_at
  `;
  return toHeadlineSponsorDetail(row);
}

export async function updateHeadlineSponsor(
  id: string,
  input: Partial<HeadlineSponsorCreateInput>
): Promise<HeadlineSponsorDetail | null> {
  const existing = await getHeadlineSponsorById(id);
  if (!existing) return null;

  const [row] = await sql<HeadlineSponsorDbRow[]>`
    UPDATE headline_sponsors
    SET
      name = ${input.name ?? existing.name},
      logo_url = ${input.logoUrl ?? existing.logoUrl},
      website_url = ${input.websiteUrl ?? existing.websiteUrl},
      default_tagline = ${input.defaultTagline ?? existing.defaultTagline},
      default_cta_text = ${input.defaultCtaText ?? existing.defaultCtaText},
      default_cta_url = ${input.defaultCtaUrl ?? existing.defaultCtaUrl},
      lark_card_theme = ${input.larkCardTheme ?? existing.larkCardTheme},
      contact_name = ${input.contactName !== undefined ? (input.contactName || null) : (existing.contactName || null)},
      contact_email = ${input.contactEmail !== undefined ? (input.contactEmail || null) : (existing.contactEmail || null)},
      contact_wechat = ${input.contactWechat !== undefined ? (input.contactWechat || null) : (existing.contactWechat || null)},
      internal_notes = ${input.internalNotes !== undefined ? (input.internalNotes || null) : (existing.internalNotes || null)},
      updated_at = now()
    WHERE id = ${id}
    RETURNING id, name, logo_url, website_url, default_tagline, default_cta_text, default_cta_url, lark_card_theme,
              contact_name, contact_email, contact_wechat, internal_notes, created_at, updated_at
  `;
  return row ? toHeadlineSponsorDetail(row) : null;
}

interface HeadlineSlotDbRow {
  id: string;
  slot_key: string;
  period_type: "monthly" | "quarterly";
  sponsor_id: string | null;
  status: "available" | "reserved" | "active" | "completed";
  price_cny: number;
  custom_tagline: string | null;
  custom_cta_text: string | null;
  custom_cta_url: string | null;
  start_date: string | Date;
  end_date: string | Date;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
  sponsor_name?: string | null;
  sponsor_logo_url?: string | null;
  sponsor_website_url?: string | null;
  sponsor_default_tagline?: string | null;
  sponsor_default_cta_text?: string | null;
  sponsor_default_cta_url?: string | null;
  sponsor_lark_card_theme?: string | null;
}

function toHeadlineSlotItem(r: HeadlineSlotDbRow): HeadlineSponsorSlotItem {
  const startStr =
    r.start_date instanceof Date
      ? r.start_date.toISOString().slice(0, 10)
      : String(r.start_date).slice(0, 10);
  const endStr =
    r.end_date instanceof Date
      ? r.end_date.toISOString().slice(0, 10)
      : String(r.end_date).slice(0, 10);

  const sponsor: HeadlineSponsorSummary | null = r.sponsor_id
    ? {
        id: r.sponsor_id,
        name: r.sponsor_name || "",
        logoUrl: r.sponsor_logo_url || "",
        websiteUrl: r.sponsor_website_url || "",
        defaultTagline: r.sponsor_default_tagline || "",
        defaultCtaText: r.sponsor_default_cta_text || "",
        defaultCtaUrl: r.sponsor_default_cta_url || "",
        larkCardTheme: r.sponsor_lark_card_theme || "wathet",
      }
    : null;

  return {
    id: r.id,
    slotKey: r.slot_key,
    periodType: r.period_type,
    status: r.status,
    priceCny: r.price_cny,
    startDate: startStr,
    endDate: endStr,
    notes: r.notes,
    sponsor,
    customTagline: r.custom_tagline,
    customCtaText: r.custom_cta_text,
    customCtaUrl: r.custom_cta_url,
  };
}

export async function seedHeadlineSlotsIfEmpty(): Promise<void> {
  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM headline_sponsor_slots
  `;
  if (Number(count) > 0) return;

  const defaultSlots = [
    { slot_key: "2026-10", period_type: "monthly", price_cny: 25000, start_date: "2026-10-01", end_date: "2026-10-31", status: "active" },
    { slot_key: "2026-11", period_type: "monthly", price_cny: 25000, start_date: "2026-11-01", end_date: "2026-11-30", status: "reserved" },
    { slot_key: "2026-12", period_type: "monthly", price_cny: 28000, start_date: "2026-12-01", end_date: "2026-12-31", status: "available" },
    { slot_key: "2027-Q1", period_type: "quarterly", price_cny: 68000, start_date: "2027-01-01", end_date: "2027-03-31", status: "available" },
  ];

  for (const s of defaultSlots) {
    const id = `hslot_${s.slot_key.replace("-", "_").toLowerCase()}`;
    await sql`
      INSERT INTO headline_sponsor_slots (id, slot_key, period_type, price_cny, start_date, end_date, status)
      VALUES (${id}, ${s.slot_key}, ${s.period_type}, ${s.price_cny}, ${s.start_date}, ${s.end_date}, ${s.status})
      ON CONFLICT (slot_key) DO NOTHING
    `;
  }
}

export async function listHeadlineSlots(): Promise<HeadlineSponsorSlotItem[]> {
  await seedHeadlineSlotsIfEmpty();
  const rows = await sql<HeadlineSlotDbRow[]>`
    SELECT s.id, s.slot_key, s.period_type, s.sponsor_id, s.status, s.price_cny,
           s.custom_tagline, s.custom_cta_text, s.custom_cta_url, s.start_date, s.end_date, s.notes,
           s.created_at, s.updated_at,
           hs.name AS sponsor_name, hs.logo_url AS sponsor_logo_url, hs.website_url AS sponsor_website_url,
           hs.default_tagline AS sponsor_default_tagline, hs.default_cta_text AS sponsor_default_cta_text,
           hs.default_cta_url AS sponsor_default_cta_url, hs.lark_card_theme AS sponsor_lark_card_theme
    FROM headline_sponsor_slots s
    LEFT JOIN headline_sponsors hs ON s.sponsor_id = hs.id
    ORDER BY s.start_date ASC
  `;
  return rows.map(toHeadlineSlotItem);
}

export async function getHeadlineSlotByKey(slotKey: string): Promise<HeadlineSponsorSlotItem | null> {
  const [row] = await sql<HeadlineSlotDbRow[]>`
    SELECT s.id, s.slot_key, s.period_type, s.sponsor_id, s.status, s.price_cny,
           s.custom_tagline, s.custom_cta_text, s.custom_cta_url, s.start_date, s.end_date, s.notes,
           s.created_at, s.updated_at,
           hs.name AS sponsor_name, hs.logo_url AS sponsor_logo_url, hs.website_url AS sponsor_website_url,
           hs.default_tagline AS sponsor_default_tagline, hs.default_cta_text AS sponsor_default_cta_text,
           hs.default_cta_url AS sponsor_default_cta_url, hs.lark_card_theme AS sponsor_lark_card_theme
    FROM headline_sponsor_slots s
    LEFT JOIN headline_sponsors hs ON s.sponsor_id = hs.id
    WHERE s.slot_key = ${slotKey} OR s.id = ${slotKey}
    LIMIT 1
  `;
  return row ? toHeadlineSlotItem(row) : null;
}

export async function updateHeadlineSlot(
  slotKey: string,
  input: HeadlineSlotUpdateInput
): Promise<HeadlineSponsorSlotItem | null> {
  const existing = await getHeadlineSlotByKey(slotKey);
  if (!existing) return null;

  const sponsorId =
    input.sponsorId !== undefined ? (input.sponsorId || null) : (existing.sponsor?.id || null);

  await sql`
    UPDATE headline_sponsor_slots
    SET
      sponsor_id = ${sponsorId},
      status = ${input.status ?? existing.status},
      price_cny = ${input.priceCny ?? existing.priceCny},
      custom_tagline = ${input.customTagline !== undefined ? (input.customTagline || null) : (existing.customTagline || null)},
      custom_cta_text = ${input.customCtaText !== undefined ? (input.customCtaText || null) : (existing.customCtaText || null)},
      custom_cta_url = ${input.customCtaUrl !== undefined ? (input.customCtaUrl || null) : (existing.customCtaUrl || null)},
      notes = ${input.notes !== undefined ? (input.notes || null) : (existing.notes || null)},
      updated_at = now()
    WHERE slot_key = ${slotKey} OR id = ${slotKey}
  `;
  return getHeadlineSlotByKey(slotKey);
}

export async function recordHeadlineClick(
  issueId: string,
  options: {
    channel: "feishu" | "web";
    userAgent?: string;
    referrer?: string;
    clientIp?: string;
  }
): Promise<string> {
  const issue = await getAdminIssueById(issueId);
  if (!issue || !issue.headlineSponsor) {
    throw new Error(`Headline sponsor not found for issue ${issueId}`);
  }

  const sponsor = issue.headlineSponsor;
  let targetUrl = sponsor.ctaUrl || "https://quantara.top";

  const ipHash = options.clientIp
    ? createHash("sha256").update(options.clientIp).digest("hex").slice(0, 16)
    : null;

  if (options.channel === "feishu") {
    await sql`
      UPDATE pro_issues
      SET headline_clicks_feishu = headline_clicks_feishu + 1, updated_at = now()
      WHERE id = ${issueId}
    `;
  } else {
    await sql`
      UPDATE pro_issues
      SET headline_clicks_web = headline_clicks_web + 1, updated_at = now()
      WHERE id = ${issueId}
    `;
  }

  const eventId = `hclk_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  await sql`
    INSERT INTO headline_click_events (
      id, issue_id, sponsor_id, source_channel, target_url, ip_hash, user_agent, referrer
    ) VALUES (
      ${eventId}, ${issueId}, ${sponsor.sponsorId}, ${options.channel}, ${targetUrl}, ${ipHash},
      ${options.userAgent ? options.userAgent.slice(0, 500) : null},
      ${options.referrer ? options.referrer.slice(0, 500) : null}
    )
  `;

  try {
    const urlObj = new URL(targetUrl);
    if (!urlObj.searchParams.has("utm_source")) {
      urlObj.searchParams.set("utm_source", "quantara_feishu");
      urlObj.searchParams.set("utm_medium", "newsletter_headline");
      urlObj.searchParams.set("utm_campaign", `issue_${issue.issueNo}`);
      targetUrl = urlObj.toString();
    }
  } catch {
    // Keep targetUrl as is if parsing fails
  }

  return targetUrl;
}

export async function generateHeadlineMonthlyReport(slotKey: string): Promise<HeadlineMonthlyReportSummary> {
  const slot = await getHeadlineSlotByKey(slotKey);
  if (!slot) {
    throw new Error(`Slot not found: ${slotKey}`);
  }

  const issues = await sql<ProIssueDbRow[]>`
    SELECT ${ISSUE_SELECT_SQL}
    FROM pro_issues p
    LEFT JOIN headline_sponsors hs ON p.headline_sponsor_id = hs.id
    WHERE (
      p.headline_slot_id = ${slot.id}
      OR (
        p.headline_sponsor_id = ${slot.sponsor?.id || ''}
        AND p.published_at >= ${slot.startDate}::timestamptz
        AND p.published_at <= (${slot.endDate}::date + 1)::timestamptz
      )
    )
    AND p.status = 'published'
    ORDER BY p.issue_no ASC
  `;

  const issueIds = issues.map((i) => i.id);
  let totalFeishuDeliveries = 0;
  if (issueIds.length > 0) {
    const [row] = await sql<[{ count: string }]>`
      SELECT count(*)::text as count
      FROM pro_deliveries
      WHERE issue_id IN ${sql(issueIds)} AND status = 'sent'
    `;
    totalFeishuDeliveries = Number(row?.count || 0);
  }

  if (totalFeishuDeliveries === 0 && issues.length > 0) {
    const [subRow] = await sql<[{ count: string }]>`
      SELECT count(*)::text as count FROM pro_subscriptions WHERE status = 'active'
    `;
    totalFeishuDeliveries = Math.max(Number(subRow?.count || 0) || 12, 12) * issues.length;
  }

  const totalClicksFeishu = issues.reduce((sum, i) => sum + (i.headline_clicks_feishu || 0), 0);
  const totalClicksWeb = issues.reduce((sum, i) => sum + (i.headline_clicks_web || 0), 0);
  const totalClicks = totalClicksFeishu + totalClicksWeb;

  const estimatedReach = totalFeishuDeliveries * 25;
  const overallCtr = estimatedReach > 0 ? Number(((totalClicks / estimatedReach) * 100).toFixed(2)) : 0;

  return {
    slotKey,
    sponsorName: slot.sponsor?.name || "待指定赞助商",
    periodRange: `${slot.startDate} ~ ${slot.endDate}`,
    totalIssuesPushed: issues.length,
    totalFeishuGroupsDelivered: totalFeishuDeliveries,
    estimatedReach,
    totalClicksFeishu,
    totalClicksWeb,
    totalClicks,
    overallCtr,
    issues: issues.map((i) => ({
      issueNo: i.issue_no,
      title: i.title,
      publishedAt: i.published_at ? i.published_at.toISOString() : "",
      clicksFeishu: i.headline_clicks_feishu || 0,
      clicksWeb: i.headline_clicks_web || 0,
      totalClicks: (i.headline_clicks_feishu || 0) + (i.headline_clicks_web || 0),
    })),
  };
}

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------

interface ProSubDbRow {
  id: string;
  target_kind: "feishu_webhook";
  webhook_url: string;
  name: string;
  status: ProSubscriptionStatus;
  tier: "personal" | "team";
  valid_until: Date | null;
  max_seats: number;
  license_key_id: string | null;
  fail_count: number;
  last_delivered_at: Date | null;
  last_error: string | null;
  created_at: Date;
}

export async function listSubscriptions(): Promise<ProSubscriptionRow[]> {
  const rows = await sql<ProSubDbRow[]>`
    SELECT id, target_kind, webhook_url, name, status, tier, valid_until, max_seats, license_key_id, fail_count, last_delivered_at, last_error, created_at
    FROM pro_subscriptions
    ORDER BY created_at DESC
  `;
  return rows.map((r) => ({
    id: r.id,
    targetKind: r.target_kind,
    webhookUrl: r.webhook_url,
    name: r.name,
    tier: r.tier || "team",
    validUntil: r.valid_until ? r.valid_until.toISOString() : null,
    maxSeats: r.max_seats || 1,
    licenseKeyId: r.license_key_id,
    status: r.status,
    failCount: r.fail_count,
    lastDeliveredAt: r.last_delivered_at ? r.last_delivered_at.toISOString() : null,
    lastError: r.last_error,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function createSubscription(
  webhookUrl: string,
  name = "读者飞书群",
  options?: { keyCode?: string; memberId?: string }
): Promise<ProSubscriptionRow> {
  const cleanUrl = webhookUrl.trim();
  const id = `sub-${Math.random().toString(36).slice(2, 10)}`;

  let licenseKeyId: string | null = null;
  let validUntil: Date | null = null;
  let tier: "personal" | "team" = "team";
  let maxSeats = 5;

  if (options?.keyCode) {
    const rawCode = options.keyCode.trim().toUpperCase();
    const [keyRow] = await sql<[{ id: string; tier: string; valid_days: number; status: string }]>`
      SELECT id, tier, valid_days, status FROM license_keys WHERE key_code = ${rawCode} LIMIT 1
    `;
    if (keyRow && keyRow.status !== "revoked") {
      licenseKeyId = keyRow.id;
      validUntil = new Date(Date.now() + keyRow.valid_days * 86400 * 1000);
      tier = keyRow.tier === "pro_personal" ? "personal" : "team";
    }
  }

  const [row] = await sql<ProSubDbRow[]>`
    INSERT INTO pro_subscriptions (id, target_kind, webhook_url, name, status, tier, valid_until, license_key_id, max_seats)
    VALUES (${id}, 'feishu_webhook', ${cleanUrl}, ${name.trim() || '读者飞书群'}, 'active', ${tier}, ${validUntil}, ${licenseKeyId}, ${maxSeats})
    ON CONFLICT (webhook_url) DO UPDATE SET
      name = ${name.trim() || '读者飞书群'},
      status = 'active',
      tier = coalesce(${tier}, pro_subscriptions.tier),
      valid_until = coalesce(${validUntil}, pro_subscriptions.valid_until),
      license_key_id = coalesce(${licenseKeyId}, pro_subscriptions.license_key_id),
      fail_count = 0,
      last_error = null,
      updated_at = now()
    RETURNING id, target_kind, webhook_url, name, status, tier, valid_until, max_seats, license_key_id, fail_count, last_delivered_at, last_error, created_at
  `;

  return {
    id: row.id,
    targetKind: row.target_kind,
    webhookUrl: row.webhook_url,
    name: row.name,
    tier: row.tier || "team",
    validUntil: row.valid_until ? row.valid_until.toISOString() : null,
    maxSeats: row.max_seats || 1,
    licenseKeyId: row.license_key_id,
    status: row.status,
    failCount: row.fail_count,
    lastDeliveredAt: row.last_delivered_at ? row.last_delivered_at.toISOString() : null,
    lastError: row.last_error,
    createdAt: row.created_at.toISOString(),
  };
}

export async function updateSubscriptionStatus(
  id: string,
  status: ProSubscriptionStatus,
  error?: string
): Promise<void> {
  if (status === "failed") {
    await sql`
      UPDATE pro_subscriptions
      SET status = CASE WHEN fail_count >= 5 THEN 'disabled' ELSE 'failed' END,
          fail_count = fail_count + 1,
          last_error = ${error || null},
          updated_at = now()
      WHERE id = ${id}
    `;
  } else if (status === "active") {
    await sql`
      UPDATE pro_subscriptions
      SET status = 'active',
          fail_count = 0,
          last_delivered_at = now(),
          last_error = null,
          updated_at = now()
      WHERE id = ${id}
    `;
  } else {
    await sql`
      UPDATE pro_subscriptions
      SET status = ${status},
          last_error = ${error || null},
          updated_at = now()
      WHERE id = ${id}
    `;
  }
}

export async function recordDelivery(
  issueId: string,
  targetUrl: string,
  targetName: string,
  status: "pending" | "sending" | "sent" | "failed",
  response?: string
): Promise<void> {
  await sql`
    INSERT INTO pro_deliveries (issue_id, target_url, target_name, status, response, sent_at)
    VALUES (${issueId}, ${targetUrl}, ${targetName}, ${status}, ${response || null}, ${status === 'sent' ? new Date() : null})
  `;
}
