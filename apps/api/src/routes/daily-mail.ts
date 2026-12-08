// Daily report mail. Reception is off until an active subscriber turns it on.

import type { FastifyInstance } from "fastify";
import { beijingDate } from "@aihot/contracts/time";
import { getMemberByToken } from "@aihot/backend/members/store";
import {
  MailError,
  dailyMailView,
  stopDailyMail,
  subscribeDailyMail,
  unsubscribeByToken,
  switchLocaleByToken,
  loadDailyEdition,
  renderDailyMail,
  messageFor,
  type DailyMailLocale,
} from "@aihot/backend/mail/daily";
import { sendSmtp } from "@aihot/backend/mail/smtp";
import { sendProblem } from "../http/respond.ts";
import { extractMemberToken } from "./auth-member.ts";
import { siteHandler } from "./site.ts";

function tokenOf(req: { query?: unknown; body?: unknown; url: string }): string {
  const query = (req.query ?? {}) as { token?: unknown };
  if (typeof query.token === "string" && query.token.trim()) return query.token.trim();
  const body = req.body as { token?: unknown } | undefined;
  if (body && typeof body.token === "string") return body.token.trim();
  const fromUrl = new URL(req.url, "http://127.0.0.1").searchParams.get("token");
  return fromUrl?.trim() ?? "";
}

export function registerDailyMail(app: FastifyInstance) {
  app.get("/api/site/member/daily-mail", siteHandler(async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const member = await getMemberByToken(extractMemberToken(req));
    if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录" });
    return reply.send(await dailyMailView(member));
  }));

  app.post("/api/site/member/daily-mail", siteHandler(async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const member = await getMemberByToken(extractMemberToken(req));
    if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录" });
    const b = (req.body ?? {}) as { email?: unknown; locale?: unknown };
    const email = String(b.email ?? "");
    const locale = typeof b.locale === "string" ? (b.locale as DailyMailLocale) : undefined;
    try {
      const subscription = await subscribeDailyMail(member, email, locale);
      return reply.send({ configured: (await dailyMailView(member)).configured, subscription });
    } catch (error) {
      if (error instanceof MailError) return sendProblem(req, reply, { status: error.status, code: error.code, detail: error.detail });
      throw error;
    }
  }));

  app.post("/api/site/member/daily-mail/stop", siteHandler(async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const member = await getMemberByToken(extractMemberToken(req));
    if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录" });
    await stopDailyMail(member.id);
    return reply.send({ subscription: (await dailyMailView(member)).subscription });
  }));

  // One click from a mail client. Opening the link in a browser does not stop anything until the page posts.
  app.post("/api/site/daily-mail/unsubscribe", siteHandler(async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const result = await unsubscribeByToken(tokenOf(req));
    if (result === "missing") return sendProblem(req, reply, { status: 404, code: "unknown_token", detail: "这个链接无效" });
    return reply.send({ stopped: true, already: result === "already" });
  }));

  // One-click language switch from email footer
  app.get("/api/site/daily-mail/switch-locale", siteHandler(async (req, reply) => {
    reply.header("Content-Type", "text/html; charset=utf-8");
    reply.header("Cache-Control", "no-store");
    const query = (req.query ?? {}) as { token?: string; to?: string };
    const token = typeof query.token === "string" ? query.token.trim() : "";
    const to = (typeof query.to === "string" && ["zh", "en", "bilingual"].includes(query.to.toLowerCase())
      ? query.to.toLowerCase()
      : "zh") as DailyMailLocale;

    const result = await switchLocaleByToken(token, to);
    const isEn = to === "en";
    const isBi = to === "bilingual";

    const title = isEn
      ? "Language Updated · QUANTARA Daily Brief"
      : isBi
      ? "早报语言已更新为双语版 · Language Updated"
      : "早报语言已更新 · QUANTARA 每日晨报";

    const heading = isEn
      ? "Language Preference Updated"
      : isBi
      ? "早报语言已切换为「中英双语对照版」"
      : "早报语言已切换为「简体中文版」";

    const message = isEn
      ? "Your preference has been successfully recorded. Starting from the next morning edition (08:00 AM Beijing Time), you will receive the <strong>English Global Edition</strong>."
      : isBi
      ? "您的语言偏好已保存。自次日早晨 08:00 起，系统将为您投递包含中英标题与摘要对照的<strong>双语内参版</strong>。<br><span style='color:#64748b;font-size:13px;'>Your bilingual preference has been recorded.</span>"
      : "您的语言偏好已保存。自次日早晨 08:00 起，系统将为您投递<strong>简体中文典藏版</strong>晨报。";

    const btnText = isEn ? "Return to QUANTARA &rarr;" : "返回 QUANTARA 官网 &rarr;";

    if (result === "missing") {
      return reply.status(404).send(`<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>Link Expired / 链接已失效</title><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:60px 20px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:center;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:36px;box-shadow:0 4px 6px rgba(0,0,0,0.05);">
    <div style="font-size:36px;margin-bottom:12px;">⚠️</div>
    <h2 style="font-size:18px;color:#0f172a;margin-bottom:8px;">链接已失效或订阅不存在</h2>
    <p style="font-size:13.5px;color:#64748b;line-height:1.6;">Invalid or expired subscription link. Please visit your account settings to manage email preferences.</p>
    <a href="/" style="display:inline-block;margin-top:20px;background:#0f172a;color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:6px;font-size:13px;font-weight:600;">返回主站 / Return to Site</a>
  </div>
</body>
</html>`);
    }

    return reply.send(`<!DOCTYPE html>
<html lang="${isEn ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:60px 20px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;text-align:center;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:40px 32px;box-shadow:0 8px 16px rgba(15,23,42,0.04);">
    <div style="width:52px;height:52px;border-radius:50%;background:#ecfdf5;border:1px solid #a7f3d0;display:inline-flex;align-items:center;justify-content:center;margin-bottom:16px;">
      <span style="font-size:24px;color:#059669;line-height:1;">✓</span>
    </div>
    <h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:0 0 12px 0;">${heading}</h2>
    <p style="font-size:14px;color:#475569;line-height:1.65;margin:0 0 24px 0;">${message}</p>
    <div style="border-top:1px solid #f1f5f9;padding-top:20px;">
      <a href="/" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:11px 24px;border-radius:6px;font-size:13.5px;font-weight:600;box-shadow:0 2px 4px rgba(0,0,0,0.1);">
        ${btnText}
      </a>
    </div>
    <div style="font-size:11.5px;color:#94a3b8;margin-top:20px;">
      QUANTARA · 星瀚科技 · 鲁ICP备2025144651号-1
    </div>
  </div>
</body>
</html>`);
  }));

  // HTML visual preview for daily brief email template (Enterprise Design: ?lang=zh|en|bilingual)
  app.get("/api/site/daily-mail/preview", siteHandler(async (req, reply) => {
    reply.header("Content-Type", "text/html; charset=utf-8");
    reply.header("Cache-Control", "no-cache");
    const query = (req.query ?? {}) as { date?: string; lang?: string };
    const date = typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : beijingDate(Date.now());
    const lang = (typeof query.lang === "string" && ["zh", "en", "bilingual"].includes(query.lang.toLowerCase())
      ? query.lang.toLowerCase()
      : "zh") as DailyMailLocale;

    let letter = await loadDailyEdition(date);
    if (letter.groups.length === 0) {
      // Mock demonstration items when current edition window is empty
      letter = {
        groups: [
          {
            label: "AI 模型",
            items: [
              {
                title: "DeepSeek-V3.5 核心技术报告发布：双脑 MCTS 与 MoE 稀疏激活新范式",
                titleEn: "DeepSeek-V3.5 Technical Report: Dual-Brain MCTS and MoE Sparse Activation Paradigm",
                summary: "DeepSeek 团队最新公开了多模态大模型技术全案，提出了基于强化学习与动态门控路由的新一代架构，在代码生成与数学推理基准上全面对标顶尖商业模型。",
                summaryEn: "DeepSeek team unveils the next-generation architecture featuring reinforcement learning and dynamic routing, matching top commercial frontier models across code generation and reasoning benchmarks.",
                source: "DeepSeek Research",
                href: "https://xinghehuimeng.com.cn",
              },
              {
                title: "Anthropic 发布 Claude 3.7 Sonnet 混合推理模型与计算机操作自动化",
                titleEn: "Anthropic Releases Claude 3.7 Sonnet Hybrid Reasoning Model & Computer Use",
                summary: "引入即时思维扩展与混合思考深度模式，支持在秒级快速响应与长链慢思考之间无缝平滑切换，大幅提升复杂编程与代理式自动化工作流成功率。",
                summaryEn: "Introducing flexible thinking modes to seamlessly switch between rapid responses and extended reasoning chains for complex software engineering and agentic workflows.",
                source: "Anthropic News",
                href: "https://xinghehuimeng.com.cn",
              },
            ],
          },
          {
            label: "深度访谈",
            items: [
              {
                title: "专访李博杰：下一代 AI 原生系统底座、硬件亲和计算与智能体未来",
                titleEn: "Exclusive Interview with Bojie Li: Next-Gen AI System Foundation & Hardware-Affinity Architecture",
                summary: "深度解析软硬件联合设计如何解决万卡集群通信瓶颈，并展望了未来三年大模型基础设施由大算力时代向分布式协同智能体演进的必然趋势。",
                summaryEn: "In-depth discussion on co-designing hardware and distributed runtime to break communication bottlenecks and prepare infrastructure for autonomous agent ecosystems.",
                source: "量子基态独家访谈",
                href: "https://xinghehuimeng.com.cn/interviews",
              },
            ],
          },
          {
            label: "白皮书研报",
            items: [
              {
                title: "2026 全球具身智能与大模型基础设施全景深度产业白皮书",
                titleEn: "2026 Global Embodied Intelligence & LLM Infrastructure Industry Whitepaper",
                summary: "系统复盘全球 140+ 核心 AI 研发机构、算力架构与商业化落地路径，为开发者与企业决策层提供全方位的产业技术雷达内参。",
                summaryEn: "A comprehensive analysis covering 140+ global AI institutions, compute economics, and commercialization trajectories for engineering leaders and decision-makers.",
                source: "QUANTARA 智库",
                href: "https://xinghehuimeng.com.cn/products",
              },
            ],
          },
        ],
      };
    }
    const rendered = renderDailyMail(date, letter, "preview-sample-token", lang);
    return reply.send(rendered.html);
  }));

  // Send a live test email to the authenticated member or admin
  app.post("/api/site/member/daily-mail/test-send", siteHandler(async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const member = await getMemberByToken(extractMemberToken(req));
    if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录" });
    const view = await dailyMailView(member);
    if (!view.subscription?.email) return sendProblem(req, reply, { status: 400, code: "no_subscription", detail: "尚未开启邮件订阅" });
    const body = (req.body ?? {}) as { locale?: unknown };
    const reqLocale = typeof body.locale === "string" && ["zh", "en", "bilingual"].includes(body.locale)
      ? (body.locale as DailyMailLocale)
      : view.subscription.locale !== "auto"
      ? view.subscription.locale
      : "zh";

    const date = beijingDate(Date.now());
    let letter = await loadDailyEdition(date);
    if (letter.groups.length === 0) {
      letter = {
        groups: [
          {
            label: "AI 模型",
            items: [
              {
                title: "DeepSeek-V3.5 核心技术报告发布：双脑 MCTS 与 MoE 稀疏激活新范式",
                titleEn: "DeepSeek-V3.5 Technical Report: Dual-Brain MCTS and MoE Sparse Activation Paradigm",
                summary: "DeepSeek 团队最新公开了多模态大模型技术全案，提出了基于强化学习与动态门控路由的新一代架构，在代码生成与数学推理基准上全面对标顶尖商业模型。",
                summaryEn: "DeepSeek team unveils the next-generation architecture featuring reinforcement learning and dynamic routing, matching top commercial frontier models across code generation and reasoning benchmarks.",
                source: "DeepSeek Research",
                href: "https://xinghehuimeng.com.cn",
              },
            ],
          },
          {
            label: "深度访谈",
            items: [
              {
                title: "专访李博杰：下一代 AI 原生系统底座、硬件亲和计算与智能体未来",
                titleEn: "Exclusive Interview with Bojie Li: Next-Gen AI System Foundation & Hardware-Affinity Architecture",
                summary: "深度解析软硬件联合设计如何解决万卡集群通信瓶颈，并展望了未来三年大模型基础设施由大算力时代向分布式协同智能体演进的必然趋势。",
                summaryEn: "In-depth discussion on co-designing hardware and distributed runtime to break communication bottlenecks and prepare infrastructure for autonomous agent ecosystems.",
                source: "量子基态独家访谈",
                href: "https://xinghehuimeng.com.cn/interviews",
              },
            ],
          },
        ],
      };
    }
    const { mail } = messageFor(date, letter, view.subscription.email, "test-token", reqLocale);
    await sendSmtp(mail);
    return reply.send({ ok: true, sentTo: view.subscription.email, locale: reqLocale });
  }));
}
