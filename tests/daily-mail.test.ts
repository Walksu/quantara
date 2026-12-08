import "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  deliverDailyMail,
  deliverDueDailyMail,
  renderDailyMail,
  stopDailyMail,
  subscribeDailyMail,
  unsubscribeByToken,
} from "@aihot/backend/mail/daily";
import { smtpSettings } from "@aihot/backend/mail/smtp";
import type { OutboundMail } from "@aihot/backend/mail/smtp";
import type { MemberProfile } from "@aihot/contracts/pro";
import { buildApp } from "../apps/api/src/app.ts";

const MARK = `dma-${Date.now()}`;
const DAY = "2099-12-31";
const EMPTY_DAY = "2099-12-30";
const INSIDE = new Date("2099-12-30T12:00:00.000Z");
const FAR = new Date("2099-12-28T12:00:00.000Z");
const HELD = new Date("2099-12-31T01:00:00.000Z");
const PRO = new Date(Date.now() + 30 * 86400_000);
const EXPIRED = new Date(Date.now() - 86400_000);
const SOURCE = `${MARK}-src`;

function profile(id: string, isPro: boolean): MemberProfile {
  return {
    id,
    nickname: "日报测试",
    avatarUrl: null,
    tier: isPro ? "pro_personal" : "free",
    validUntil: isPro ? PRO.toISOString() : null,
    isPro,
    remainingDays: isPro ? 30 : 0,
    hasWechatBound: false,
    email: `${id}@login.example`,
  };
}

test("daily report mail", async (t) => {
  const personal = `${MARK}-personal`;
  const team = `${MARK}-team`;
  const expired = `${MARK}-expired`;
  const free = `${MARK}-free`;
  const token = `${MARK}-session`;

  t.after(async () => {
    await sql`DELETE FROM articles WHERE source_id = ${SOURCE}`;
    await sql`DELETE FROM library_articles WHERE id LIKE ${`${MARK}%`}`;
    await sql`DELETE FROM digital_products WHERE id LIKE ${`${MARK}%`}`;
    await sql`DELETE FROM sources WHERE id = ${SOURCE}`;
    await sql`DELETE FROM members WHERE id LIKE ${`${MARK}%`}`;
    await sql.end({ timeout: 2 });
  });

  await sql`
    INSERT INTO members (id, nickname, email, tier, valid_until, session_token)
    VALUES
      (${personal}, '日报个人', ${`${personal}@login.example`}, 'pro_personal', ${PRO}, ${token}),
      (${team}, '日报团队', ${`${team}@login.example`}, 'pro_team', ${PRO}, null),
      (${expired}, '日报过期', ${`${expired}@login.example`}, 'pro_personal', ${EXPIRED}, null),
      (${free}, '日报免费', ${`${free}@login.example`}, 'free', null, null)`;

  await sql`INSERT INTO sources (id, name, kind, next_fetch_at) VALUES (${SOURCE}, '日报邮件', 'rss', '2100-01-01')`;

  async function news(id: string, title: string, opts: {
    summary?: string; category?: string | null; selected?: boolean; backfill?: boolean; at?: Date; visibleAfter?: Date; body?: string;
  } = {}) {
    const at = opts.at ?? INSIDE;
    const visible = opts.visibleAfter ?? INSIDE;
    const category = opts.category === undefined ? "ai-models" : opts.category;
    await sql`
      INSERT INTO articles (id, source_id, identity_key, url, title, published_at, discovered_at, timeline_at, body_text, body_status)
      VALUES (${id}, ${SOURCE}, ${`mail:${id}`}, ${`https://example.com/${id}`}, ${title}, ${at}, ${at}, ${at}, ${opts.body ?? "body"}, 'ok')`;
    await sql`
      INSERT INTO publications (
        article_id, title, summary, category, source_id, channel, url,
        discovered_at, timeline_at, sort_at, visibility, eligible, selected, backfill, visible_after
      ) VALUES (
        ${id}, ${title}, ${opts.summary ?? ""}, ${category}, ${SOURCE}, 'news', ${`https://example.com/${id}`},
        ${at}, ${at}, ${at}, 'public', true, ${opts.selected ?? true}, ${opts.backfill ?? false}, ${visible}
      )`;
  }

  for (let n = 1; n <= 9; n += 1) {
    await news(`${MARK}-n${n}`, `入选${n}`, { summary: n === 1 ? "这是入选摘要" : "", body: "原文不应进邮件" });
  }
  await news(`${MARK}-paper`, "论文一条", { category: "paper", summary: "论文摘要" });
  await news(`${MARK}-open`, "未分类也要出现", { category: null, summary: "未分类摘要" });
  await news(`${MARK}-pool`, "未入选不应出现", { selected: false });
  await news(`${MARK}-backfill`, "回补不应出现", { backfill: true });
  await news(`${MARK}-far`, "窗外不应出现", { at: FAR });
  await news(`${MARK}-held`, "未到点不应出现", { visibleAfter: HELD });
  await sql`
    INSERT INTO library_articles (id, slug, kind, status, title, summary, markdown, html, content_sha, published_at, created_by)
    VALUES (
      ${`${MARK}-lib`}, ${`${MARK}-piece`}, 'markdown', 'published', '窗口内文章', '文章摘要一句',
      '文章全文不应进邮件', '<p>文章全文不应进邮件</p>', 'sha-lib', ${INSIDE}, 'test'
    )`;
  await sql`
    INSERT INTO library_articles (id, slug, kind, status, title, markdown, html, content_sha, created_by)
    VALUES (${`${MARK}-draft`}, ${`${MARK}-draft`}, 'markdown', 'draft', '草稿不应出现', '草稿全文', '<p>草稿全文</p>', 'sha-draft', 'test')`;
  await sql`
    INSERT INTO library_articles (id, slug, kind, status, title, summary, markdown, html, content_sha, published_at, created_by)
    VALUES (
      ${`${MARK}-libfar`}, ${`${MARK}-far`}, 'markdown', 'published', '窗外文章不应出现', '窗外摘要',
      'md', '<p>md</p>', 'sha-far', ${FAR}, 'test'
    )`;
  await sql`
    INSERT INTO interviews (id, source_id, video_id, title, channel_name, description, published_at, status)
    VALUES (${`${MARK}-iv`}, ${SOURCE}, ${`${MARK}-vid`}, '窗口内访谈', '频道甲', '访谈简介一句', ${INSIDE}, 'approved')`;
  await sql`
    INSERT INTO interviews (id, source_id, video_id, title, description, published_at, status)
    VALUES (${`${MARK}-ivno`}, ${SOURCE}, ${`${MARK}-vidno`}, '拒绝访谈不应出现', '拒绝简介', ${INSIDE}, 'rejected')`;
  await sql`
    INSERT INTO interviews (id, source_id, video_id, title, description, published_at, status)
    VALUES (${`${MARK}-ivfar`}, ${SOURCE}, ${`${MARK}-vidfar`}, '窗外访谈不应出现', '窗外访谈', ${FAR}, 'approved')`;
  await sql`
    INSERT INTO digital_products (id, slug, title, cover_url, abstract, sample_markdown, full_markdown, price_cny, status, published_at)
    VALUES (
      ${`${MARK}-dp`}, ${`${MARK}-report`}, '窗口内研报', '/cover.png', '研报公开简介', '样章不应进邮件', '付费正文不应出现', 199, 'published', ${INSIDE}
    )`;
  await sql`
    INSERT INTO digital_products (id, slug, title, cover_url, abstract, sample_markdown, full_markdown, price_cny, status, published_at)
    VALUES (
      ${`${MARK}-dpdraft`}, ${`${MARK}-reportdraft`}, '研报草稿不应出现', '/cover.png', '草稿简介', '样章', '草稿正文', 199, 'draft', ${INSIDE}
    )`;

  await t.test("placeholders are not a configured mail server", () => {
    const previous = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASSWORD: process.env.SMTP_PASSWORD,
      SMTP_FROM: process.env.SMTP_FROM,
    };
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "daily@example.com";
    process.env.SMTP_PASSWORD = "change-me";
    process.env.SMTP_FROM = "量子基态日报 <daily@example.com>";
    assert.equal(smtpSettings().enabled, false);
    process.env.SMTP_HOST = "smtp.mail.quantara.test";
    process.env.SMTP_USER = "daily@quantara.test";
    process.env.SMTP_PASSWORD = "real-secret";
    process.env.SMTP_FROM = "量子基态日报 <daily@quantara.test>";
    assert.equal(smtpSettings().enabled, true);
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await t.test("only an active subscriber can turn reception on", async () => {
    await assert.rejects(() => subscribeDailyMail(profile(free, false), "reader@quantara.test"), /仅订阅用户可用/);
    const opened = await subscribeDailyMail(profile(personal, true), "Reader@Quantara.test");
    assert.equal(opened.email, "reader@quantara.test");
    assert.equal(opened.status, "active");
    await subscribeDailyMail(profile(team, true), "team@quantara.test");
    await sql`
      INSERT INTO daily_mail_subscriptions (member_id, email, status, token)
      VALUES (${expired}, 'expired@quantara.test', 'active', ${`${MARK}-expired-token`})`;
    await sql`
      INSERT INTO daily_mail_subscriptions (member_id, email, status, token)
      VALUES (${free}, 'free@quantara.test', 'active', ${`${MARK}-free-token`})`;
  });

  await t.test("the letter lists the whole morning edition once, and skips everyone else", async () => {
    const sent: OutboundMail[] = [];
    const first = await deliverDailyMail(DAY, async (message) => {
      sent.push(message);
    });
    assert.equal(first.status, "done");
    assert.equal(first.sent, 2);
    assert.deepEqual(sent.map((message) => message.to).sort(), ["reader@quantara.test", "team@quantara.test"]);
    const personalMail = sent.find((message) => message.to === "reader@quantara.test");
    assert.ok(personalMail);
    for (let n = 1; n <= 9; n += 1) assert.match(personalMail.text, new RegExp(`入选${n}`));
    assert.match(personalMail.text, /这是入选摘要/);
    assert.match(personalMail.text, /论文一条/);
    assert.match(personalMail.text, /未分类也要出现/);
    assert.match(personalMail.text, /窗口内文章/);
    assert.match(personalMail.text, /文章摘要一句/);
    assert.match(personalMail.text, new RegExp(`/library/${MARK}-piece`));
    assert.match(personalMail.text, /窗口内访谈/);
    assert.match(personalMail.text, /访谈简介一句/);
    assert.match(personalMail.text, new RegExp(`/interviews/${MARK}-iv`));
    assert.match(personalMail.text, /窗口内研报/);
    assert.match(personalMail.text, /研报公开简介/);
    assert.match(personalMail.text, new RegExp(`/reports/${MARK}-report`));
    assert.match(personalMail.text, /北京时间早晨 8:00/);
    assert.match(personalMail.text, /\/daily\/2099-12-31/);
    assert.doesNotMatch(personalMail.text, /未入选不应出现|回补不应出现|窗外不应出现|未到点不应出现|草稿不应出现|窗外文章不应出现|拒绝访谈不应出现|窗外访谈不应出现|研报草稿不应出现/);
    assert.doesNotMatch(personalMail.text, /原文不应进邮件|文章全文不应进邮件|样章不应进邮件|付费正文不应出现/);
    assert.match(personalMail.headers?.["List-Unsubscribe"] ?? "", /api\/site\/daily-mail\/unsubscribe\?token=/);
    assert.equal(personalMail.text.includes(`${personal}@login.example`) || personalMail.html.includes("login.example"), false);

    const again = await deliverDailyMail(DAY, async () => {
      throw new Error("should not send twice");
    });
    assert.equal(again.sent, 0);
    assert.equal(again.failed, 0);

    const empty = await deliverDailyMail(EMPTY_DAY, async () => {
      throw new Error("empty edition");
    });
    assert.equal(empty.status, "empty");
    const early = await deliverDueDailyMail(Date.parse("2099-12-30T23:30:00.000Z"));
    assert.equal(early.status, "before-window");
    assert.equal(early.date, "2099-12-31");
    assert.equal(early.sent, 0);
    const [emptyRows] = await sql<{ n: string }[]>`
      SELECT count(*)::text AS n FROM daily_mail_deliveries WHERE report_key = ${EMPTY_DAY}`;
    assert.equal(emptyRows?.n, "0");
  });

  await t.test("a failed letter is retried, and an unconfigured server writes nothing", async () => {
    await sql`DELETE FROM daily_mail_deliveries WHERE member_id = ${personal} AND report_key = ${DAY}`;
    const failed = await deliverDailyMail(DAY, async (message) => {
      if (message.to === "reader@quantara.test") throw new Error("mailbox down");
    });
    assert.equal(failed.failed, 1);
    assert.equal(failed.sent, 0);
    const retried: string[] = [];
    const second = await deliverDailyMail(DAY, async (message) => {
      retried.push(message.to);
    });
    assert.deepEqual(retried, ["reader@quantara.test"]);
    assert.equal(second.sent, 1);

    const previous = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASSWORD: process.env.SMTP_PASSWORD,
      SMTP_FROM: process.env.SMTP_FROM,
    };
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_USER = "daily@example.com";
    process.env.SMTP_PASSWORD = "change-me";
    process.env.SMTP_FROM = "量子基态日报 <daily@example.com>";
    await sql`DELETE FROM daily_mail_deliveries WHERE report_key = ${DAY}`;
    const skipped = await deliverDailyMail(DAY);
    assert.equal(skipped.status, "unconfigured");
    const [rows] = await sql<{ n: string }[]>`
      SELECT count(*)::text AS n FROM daily_mail_deliveries WHERE report_key = ${DAY}`;
    assert.equal(rows?.n, "0");
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await t.test("unsubscribe stops the mail and leaves the membership", async () => {
    const [before] = await sql<{ token: string; tier: string }[]>`
      SELECT s.token, m.tier FROM daily_mail_subscriptions s JOIN members m ON m.id = s.member_id WHERE s.member_id = ${personal}`;
    assert.equal(await unsubscribeByToken(before!.token), "stopped");
    assert.equal(await unsubscribeByToken(before!.token), "already");
    const [after] = await sql<{ status: string; tier: string }[]>`
      SELECT s.status, m.tier FROM daily_mail_subscriptions s JOIN members m ON m.id = s.member_id WHERE s.member_id = ${personal}`;
    assert.equal(after?.status, "unsubscribed");
    assert.equal(after?.tier, "pro_personal");
    await subscribeDailyMail(profile(personal, true), "reader@quantara.test");
    assert.equal(await stopDailyMail(personal), true);
    const rendered = renderDailyMail(DAY, {
      groups: [{
        label: "模型发布/更新",
        items: [
          { title: "一条", summary: "", source: "", href: "https://example.com/a" },
          { title: "两条", summary: "摘要", source: "来源", href: "https://example.com/b" },
        ],
      }],
    }, "token");
    assert.equal(rendered.entries, 2);
    assert.match(rendered.text, /北京时间早晨 8:00/);
  });

  await t.test("the http routes refuse guests and free members", async () => {
    const app = await buildApp();
    t.after(() => app.close());
    const guest = await app.inject({ method: "POST", url: "/api/site/member/daily-mail", payload: { email: "a@b.co" } });
    assert.equal(guest.statusCode, 401);
    const freeMember = `${MARK}-http-free`;
    const freeToken = `${MARK}-http-free-token`;
    await sql`
      INSERT INTO members (id, nickname, tier, session_token)
      VALUES (${freeMember}, '接口免费', 'free', ${freeToken})`;
    const refused = await app.inject({
      method: "POST",
      url: "/api/site/member/daily-mail",
      headers: { cookie: `quantara_member_token=${freeToken}` },
      payload: { email: "free-reader@quantara.test" },
    });
    assert.equal(refused.statusCode, 403);
    assert.match(refused.json().detail, /仅订阅用户可用/);
    const opened = await app.inject({
      method: "POST",
      url: "/api/site/member/daily-mail",
      headers: { cookie: `quantara_member_token=${token}` },
      payload: { email: "Reader@Quantara.test" },
    });
    assert.equal(opened.statusCode, 200);
    assert.equal(opened.json().subscription.email, "reader@quantara.test");
    const view = await app.inject({
      method: "GET",
      url: "/api/site/member/daily-mail",
      headers: { cookie: `quantara_member_token=${token}` },
    });
    assert.equal(view.json().eligible, true);
    assert.equal(view.json().subscription.status, "active");
    const [row] = await sql<{ token: string }[]>`SELECT token FROM daily_mail_subscriptions WHERE member_id = ${personal}`;
    const stopped = await app.inject({ method: "POST", url: `/api/site/daily-mail/unsubscribe?token=${encodeURIComponent(row!.token)}` });
    assert.equal(stopped.statusCode, 200);
    assert.equal(stopped.json().stopped, true);
    const missing = await app.inject({ method: "POST", url: "/api/site/daily-mail/unsubscribe?token=no-such-token" });
    assert.equal(missing.statusCode, 404);
  });
});
