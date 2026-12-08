import assert from "node:assert/strict";
import { test } from "node:test";
import { sql, closeDb } from "@aihot/backend/db";
import {
  runInterviewDeconstructorAgent,
  deconstructInterview,
  listInterviewAnnotations,
  approveAnnotation,
  rejectAnnotation,
  listRadarLeads,
  scoutRadarLead,
} from "@aihot/backend/agent/index";
import { getApprovedById, getAdminById } from "@aihot/backend/interviews/store";

test("Quantara Native Agent Interview Intelligence (方案四: 访谈智库深度穿透与双核联动)", { timeout: 180_000 }, async (t) => {
  const createdArticleIds: string[] = [];
  const createdInvestigationIds: string[] = [];

  t.after(async () => {
    await sql`DELETE FROM interview_annotations WHERE interview_id = ${mockInterviewId}`.catch(() => {});
    await sql`DELETE FROM radar_leads WHERE interview_id = ${mockInterviewId}`.catch(() => {});
    await sql`DELETE FROM interviews WHERE id = ${mockInterviewId}`.catch(() => {});
    for (const artId of createdArticleIds) {
      await sql`DELETE FROM articles WHERE id = ${artId}`.catch(() => {});
    }
    for (const invId of createdInvestigationIds) {
      await sql`DELETE FROM radar_investigations WHERE id = ${invId}`.catch(() => {});
    }
    await closeDb();
  });

  const mockInterviewId = `test_inv_${Date.now()}`;
  const mockVideoId = `vid_${Date.now()}`;

  // 准备测试用的访谈母数据
  await sql`
    INSERT INTO interviews (
      id, source_id, video_id, title, channel_name, interviewee, interviewee_title,
      topic, description, thumbnail_url, published_at, status
    ) VALUES (
      ${mockInterviewId}, 'src_radar', ${mockVideoId},
      '深入浅出混合显存架构与推理调度', 'Silicon Valley Deep Tech',
      '林博士', 'AI 系统架构科学家', '混合显存与稀疏量化',
      '探讨下一代显存架构设计，嘉宾宣称实现了工业级 FP4 零损耗加速，并透露了一所顶尖大学正在秘密开源的微内核。',
      'https://example.com/thumb.jpg', now(), 'approved'
    )
    ON CONFLICT (id) DO NOTHING
  `;

  await t.test("runInterviewDeconstructorAgent produces 3-layer structured intelligence", async () => {
    const transcriptSample = `
主持人：欢迎林博士。您此前在 DeepMind 核心架构组，最近大家对你们的显存调度很感兴趣。
林博士：是的，我们团队基于多轮优化，在 70B 模型上实现了业内首例零损耗 FP4 动态量化。目前业内其他团队带宽利用率普遍只有 65%，我们做到了 88%。
主持人：这听起来非常激进，有其他开源实现吗？
林博士：业内公开的目前没有。不过我们最近关注到伯克利团队秘密开发的一套名为 nano-kernel 的分块调度微内核，内部实测效果也非常惊人。
    `;

    const res = await runInterviewDeconstructorAgent({
      interviewId: mockInterviewId,
      title: "深入浅出混合显存架构与推理调度",
      channelName: "Silicon Valley Deep Tech",
      interviewee: "林博士",
      intervieweeTitle: "AI 系统架构科学家",
      topic: "混合显存与稀疏量化",
      description: "探讨下一代显存架构设计",
      transcriptText: transcriptSample,
    });

    assert.ok(res);
    assert.ok(res.payload);
    const { guestLineage, annotations, radarLeads } = res.payload;

    // 1. 验证第一层：嘉宾技术底蕴画像
    assert.ok(guestLineage);
    assert.ok(typeof guestLineage.bio === "string" && guestLineage.bio.length > 0);
    assert.ok(Array.isArray(guestLineage.affiliations));
    assert.ok(typeof guestLineage.confidence === "number");

    // 2. 验证第二层：争议断言事实交叉核验
    assert.ok(Array.isArray(annotations));
    assert.ok(annotations.length > 0);
    for (const ann of annotations) {
      assert.ok(typeof ann.claimText === "string");
      assert.ok(["verified", "disputed", "unsupported", "noted"].includes(ann.verificationStatus));
      assert.ok(typeof ann.curatorNote === "string" && ann.curatorNote.length > 0);
      assert.ok(Array.isArray(ann.referenceLinks));
    }

    // 3. 验证第三层：挖掘出的雷达暗线工单
    assert.ok(Array.isArray(radarLeads));
    if (radarLeads.length > 0) {
      assert.ok(typeof radarLeads[0].clueTitle === "string");
      assert.ok(typeof radarLeads[0].targetQueryOrUrl === "string");
    }
  });

  await t.test("deconstructInterview stores lineage, annotations and radar leads into DB", async () => {
    const transcriptSample = `
主持人：关于 nano-kernel 这个微内核，具体表现如何？
林博士：我们在多卡集群上实测吞吐提升了 40%，这是我们在伯克利实验室的同行开源的代码。
    `;

    const result = await deconstructInterview(mockInterviewId, { transcriptText: transcriptSample });
    assert.ok(result);
    assert.ok(result.savedAnnotationIds.length > 0);

    // 1. 验证 interviews 表中存储了 guest_lineage_json
    const [invRow] = await sql<any[]>`
      SELECT guest_lineage_json FROM interviews WHERE id = ${mockInterviewId}
    `;
    assert.ok(invRow.guest_lineage_json);
    assert.ok(typeof invRow.guest_lineage_json.bio === "string");

    // 2. 验证 interview_annotations 表中沉淀为 pending_review 待审状态
    const annList = await listInterviewAnnotations(mockInterviewId);
    assert.ok(annList.length > 0);
    assert.equal(annList[0].status, "pending_review");

    // 3. 验证主理人审核流转：批准一条批注
    const targetAnnId = annList[0].id;
    const approveOk = await approveAnnotation(targetAnnId, "tester");
    assert.equal(approveOk, true);

    const [updatedAnn] = await sql<any[]>`
      SELECT status, reviewed_by FROM interview_annotations WHERE id = ${targetAnnId}
    `;
    assert.equal(updatedAnn.status, "approved");
    assert.equal(updatedAnn.reviewed_by, "tester");

    // 4. 验证对外公开详情接口已包含谱系画像与已审核批注
    const publicDetail = await getApprovedById(mockInterviewId);
    assert.ok(publicDetail);
    assert.ok(publicDetail.guestLineage);
    assert.ok(publicDetail.annotations && publicDetail.annotations.length > 0);
    assert.equal(publicDetail.annotations[0].id, targetAnnId);

    // 5. 验证双核联动：测试雷达暗线派发
    const leads = await listRadarLeads({ interviewId: mockInterviewId });
    if (leads.length > 0) {
      const targetLead = leads[0];
      assert.equal(targetLead.status, "pending");

      // 派发该线索给雷达特工立项深挖
      const scoutRes = await scoutRadarLead(targetLead.id, "tester");
      assert.ok(scoutRes);
      assert.ok(scoutRes.investigationId);
      assert.ok(scoutRes.articleId);

      createdInvestigationIds.push(scoutRes.investigationId);
      createdArticleIds.push(scoutRes.articleId);

      // 验证工单状态更新为 investigated
      const [updatedLead] = await sql<any[]>`
        SELECT status, investigation_id FROM radar_leads WHERE id = ${targetLead.id}
      `;
      assert.equal(updatedLead.status, "investigated");
      assert.equal(updatedLead.investigation_id, scoutRes.investigationId);
    }
  });

  await sql.end({ timeout: 1 });
});
