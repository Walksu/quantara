import { config } from "../../config.ts";
import { sql } from "../../db.ts";
import { newArticleId } from "../../lib/ids.ts";
import { publishArticle } from "../../publication/publish.ts";
import { deliverContent } from "../../notify/deliver.ts";
import { saveMarkdown, publishArticle as publishLibraryArticle, deleteDraft } from "../../library/store.ts";
import { beijingDate } from "@aihot/contracts/time";
import { collectFreshCandidateSignals } from "./sensors/index.ts";
import { runRadarHunterAgent, type TopicInvestigationDossier } from "../personas/radar-hunter.ts";
import type { CandidateSignal } from "./sensors/types.ts";

export interface RadarInvestigationRow {
  id: string;
  signal_type: string;
  signal_source_url: string;
  title: string;
  status: "pending_review" | "published" | "rejected";
  metrics_summary: string | null;
  dossier_json: TopicInvestigationDossier;
  agent_traces: unknown;
  article_id: string | null;
  library_article_id: string | null;
  sync_feishu: boolean;
  created_at: Date;
}

/**
 * 执行一次全网雷达巡航探查：
 * 抓取最新候选信号 ➔ 跑 Agent 深度研判成稿 ➔ 存入待审核草稿箱
 */
export async function executeRadarScoutRun(opts?: {
  signal?: CandidateSignal;
}): Promise<{
  investigationId: string;
  articleId: string;
  libraryArticleId: string | null;
  dossier: TopicInvestigationDossier;
} | null> {
  let targetSignal = opts?.signal;

  if (!targetSignal) {
    const candidates = await collectFreshCandidateSignals();
    if (candidates.length === 0) {
      console.log("[radar-scout] No fresh candidate signals found this round.");
      return null;
    }
    targetSignal = candidates[0]; // 选取最高权重信号
  }

  console.log(`[radar-scout] Investigating candidate signal: ${targetSignal.title} (${targetSignal.url})`);

  // 启动标准 8 轮 ReAct Agent 深度侦查
  const result = await runRadarHunterAgent(targetSignal);
  const { dossier } = result;

  const investigationId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const articleId = newArticleId();

  // 1. 创建草稿文章 (使用专用系统级源 src_radar，打上“雷达来源”标签)
  const allTags = Array.from(new Set(["雷达来源", ...dossier.tags]));

  const now = new Date();

  await sql`
    INSERT INTO articles (
      id, source_id, identity_key, url, title, body_text, body_status, language,
      processing_state, timeline_at, discovered_at, created_at, revision
    ) VALUES (
      ${articleId}, 'src_radar', ${targetSignal.url}, ${targetSignal.url}, ${dossier.headlineZh}, ${dossier.markdownDossier},
      'ok', 'zh', 'analyzed', ${now}, ${now}, ${now}, 1
    )
  `;

  await sql`
    INSERT INTO article_revisions (article_id, revision, title, body_text)
    VALUES (${articleId}, 1, ${dossier.headlineZh}, ${dossier.markdownDossier})
    ON CONFLICT (article_id, revision) DO NOTHING
  `;

  // 2. 写入 analyses 与 editorial_overrides 设置 visibility = 'withdrawn' (待审草稿，在人工审核通过前不公开显示在前台)
  await sql`
    INSERT INTO analyses (
      article_id, input_revision, origin, model, prompt_version,
      relevance, category, tags, subjects, title_zh, summary_zh, reason_zh, score, selected, output
    ) VALUES (
      ${articleId}, 1, 'model', 'gemini-2.5-flash', 'radar-hunter-v1',
      'pass', 'AI Infra & Agent', ${allTags}, ${[]}, ${dossier.headlineZh}, ${dossier.summaryZh},
      ${'雷达猎手全网嗅探深度研报'}, 92, true, ${sql.json(dossier as never)}
    )
  `;

  const overrideFields = {
    title: dossier.headlineZh,
    summary: dossier.summaryZh,
    reason: `由量子基态原生雷达猎手特工全网嗅探成稿 (${targetSignal.metrics})`,
    tags: allTags,
    score: 92, // 研报预设优质精选分
    selected: true,
  };

  await sql`
    INSERT INTO editorial_overrides (article_id, visibility, fields, version, updated_at)
    VALUES (${articleId}, 'withdrawn', ${sql.json(overrideFields as never)}, 1, now())
    ON CONFLICT (article_id) DO UPDATE SET
      visibility = 'withdrawn',
      fields = EXCLUDED.fields,
      version = editorial_overrides.version + 1,
      updated_at = now()
  `;

  // 3. 同时存入 library_articles (文章库) 作为普通草稿文章 (status = 'draft')
  // 混排在现有的文章管理列表中，打上“雷达来源”标签
  const slugBase = `radar-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let libraryArticleId: string | null = null;
  try {
    const libraryDoc = await saveMarkdown({
      title: dossier.headlineZh,
      summary: dossier.summaryZh,
      markdown: dossier.markdownDossier,
      slug: slugBase,
      author: "Quantara 雷达猎手",
      date: beijingDate(Date.now()),
    }, "radar_hunter_agent");
    libraryArticleId = libraryDoc.id;
  } catch (err) {
    console.warn("[radar-scout] Failed to save to library_articles:", err);
  }

  // 4. 沉淀至 radar_investigations 调查底稿库
  await sql`
    INSERT INTO radar_investigations (
      id, signal_type, signal_source_url, title, status, metrics_summary, dossier_json, agent_traces, article_id, library_article_id, sync_feishu
    ) VALUES (
      ${investigationId}, ${targetSignal.type}, ${targetSignal.url}, ${dossier.headlineZh}, 'pending_review',
      ${targetSignal.metrics}, ${sql.json(dossier as never)}, ${sql.json(result.traces as never)},
      ${articleId}, ${libraryArticleId}, true
    )
  `;

  return {
    investigationId,
    articleId,
    libraryArticleId,
    dossier,
  };
}

/**
 * 主理人人工审核通过并正式发布研报
 */
export async function approveRadarInvestigation(
  investigationId: string,
  reviewer = "admin",
  opts?: { syncFeishu?: boolean }
): Promise<boolean> {
  const [inv] = await sql<RadarInvestigationRow[]>`
    SELECT id, title, article_id, library_article_id, dossier_json, sync_feishu, signal_source_url
    FROM radar_investigations
    WHERE id = ${investigationId}
  `;

  if (!inv) return false;

  const shouldPushFeishu = opts?.syncFeishu ?? inv.sync_feishu;

  // 1. 更新调查状态为已发布
  await sql`
    UPDATE radar_investigations
    SET status = 'published', reviewed_at = now(), reviewed_by = ${reviewer}, sync_feishu = ${shouldPushFeishu}
    WHERE id = ${investigationId}
  `;

  // 2. 将文章库草稿转为正式发布
  if (inv.library_article_id) {
    try {
      await publishLibraryArticle(inv.library_article_id, reviewer);
    } catch (err) {
      console.warn("[radar-scout] publishLibraryArticle failed:", err);
    }
  }

  // 3. 将 feed 流文章从 withdrawn 转为 public
  if (inv.article_id) {
    await sql`
      UPDATE editorial_overrides
      SET visibility = 'public', updated_at = now(), updated_by = ${reviewer}
      WHERE article_id = ${inv.article_id}
    `;
    await publishArticle(inv.article_id);
  }

  // 4. 若勾选同步飞书，自动推送至飞书群 Webhook
  if (shouldPushFeishu) {
    const cardPayload = {
      config: { wide_screen_mode: true },
      header: {
        template: "turquoise",
        title: {
          tag: "plain_text",
          content: `[雷达探针首发调查] ${inv.title}`,
        },
      },
      elements: [
        {
          tag: "div",
          text: {
            tag: "lark_md",
            content: `**核心突破**：${inv.dossier_json.summaryZh}\n\n**为什么今天爆发**：${inv.dossier_json.whyNow}`,
          },
        },
        {
          tag: "action",
          actions: [
            {
              tag: "button",
              text: { tag: "plain_text", content: "查看完整技术研报" },
              type: "primary",
              url: `${config.siteUrl}/items/${inv.article_id}`,
            },
            {
              tag: "button",
              text: { tag: "plain_text", content: "原项目源码仓库" },
              type: "default",
              url: inv.signal_source_url,
            },
          ],
        },
      ],
    };

    try {
      await deliverContent({
        subjectKind: "selected",
        subjectId: inv.article_id ?? investigationId,
        dedupeKey: `radar:${inv.article_id ?? investigationId}`,
        contentAt: new Date(),
        card: cardPayload,
      });
    } catch (err) {
      console.warn("[radar-scout] Feishu delivery failed gracefully:", err);
    }
  }

  return true;
}

/**
 * 主理人驳回/放弃某篇雷达调查
 */
export async function rejectRadarInvestigation(
  investigationId: string,
  reviewer = "admin"
): Promise<boolean> {
  const [inv] = await sql<RadarInvestigationRow[]>`
    SELECT id, article_id, library_article_id FROM radar_investigations WHERE id = ${investigationId}
  `;
  if (!inv) return false;

  await sql`
    UPDATE radar_investigations
    SET status = 'rejected', reviewed_at = now(), reviewed_by = ${reviewer}
    WHERE id = ${investigationId}
  `;

  if (inv.library_article_id) {
    try {
      await deleteDraft(inv.library_article_id, reviewer);
    } catch (err) {
      console.warn("[radar-scout] deleteDraft for library article failed:", err);
    }
  }

  if (inv.article_id) {
    await sql`
      UPDATE editorial_overrides
      SET visibility = 'withdrawn', updated_at = now(), updated_by = ${reviewer}
      WHERE article_id = ${inv.article_id}
    `;
    await publishArticle(inv.article_id);
  }

  return true;
}
