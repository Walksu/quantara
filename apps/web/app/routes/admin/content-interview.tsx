import { SITE } from "@aihot/industry/site";
import { useState } from "react";
import { Link, useNavigate, useLoaderData, useRevalidator } from "react-router";
import type { InterviewAdminDetail, InterviewStatus } from "@aihot/contracts/interviews";
import { useAdminAction } from "../../features/admin/action";
import { AdminPage, Badge, Button, Card, Field, Input } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { beijingDate } from "../../lib/format";

export async function loader({ params, request }: { params: { id: string }; request: Request }) {
  return adminGet<InterviewAdminDetail>(request, `/api/admin/interviews/${encodeURIComponent(params.id)}`);
}

export const meta = ({ loaderData }: { loaderData?: InterviewAdminDetail }) => [
  { title: `${loaderData?.title ?? "访谈详情"} · ${SITE.nameZh}后台` },
];

export default function AdminInterviewDetailPage() {
  const interview = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const { run, pending } = useAdminAction();

  const [status, setStatus] = useState<InterviewStatus>(interview.status);
  const [interviewee, setInterviewee] = useState(interview.interviewee ?? "");
  const [intervieweeTitle, setIntervieweeTitle] = useState(interview.intervieweeTitle ?? "");
  const [topic, setTopic] = useState(interview.topic ?? "");
  const [deconstructing, setDeconstructing] = useState(false);

  const handleDeconstruct = async () => {
    setDeconstructing(true);
    try {
      const ok = await run(
        "POST",
        `/api/admin/interviews/${interview.id}/deconstruct`,
        {},
        { success: "特工穿透解构完成，已生成底蕴画像与核验批注" }
      );
      if (ok) revalidator.revalidate();
    } finally {
      setDeconstructing(false);
    }
  };

  const handleApproveAnnotation = async (annId: string) => {
    const ok = await run(
      "POST",
      `/api/admin/interviews/annotations/${annId}/approve`,
      {},
      { success: "批注已通过审核" }
    );
    if (ok) revalidator.revalidate();
  };

  const handleRejectAnnotation = async (annId: string) => {
    const ok = await run(
      "POST",
      `/api/admin/interviews/annotations/${annId}/reject`,
      {},
      { success: "批注已驳回" }
    );
    if (ok) revalidator.revalidate();
  };

  const handleScoutLead = async (leadId: string) => {
    const ok = await run(
      "POST",
      `/api/admin/radar/leads/${leadId}/scout`,
      {},
      { success: "已派发至雷达猎手特工立项深挖，研报草稿已生成" }
    );
    if (ok) revalidator.revalidate();
  };

  const handleSave = async () => {
    const ok = await run(
      "PATCH",
      `/api/admin/interviews/${interview.id}`,
      {
        status,
        interviewee: interviewee.trim() || null,
        intervieweeTitle: intervieweeTitle.trim() || null,
        topic: topic.trim() || null,
      },
      { success: "修改已保存" },
    );
    if (ok) {
      revalidator.revalidate();
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("确定要删除这条访谈记录吗？此操作不可恢复。")) return;
    const ok = await run(
      "DELETE",
      `/api/admin/interviews/${interview.id}`,
      undefined,
      { success: "已删除" },
    );
    if (ok) {
      navigate("/admin/interviews");
    }
  };

  return (
    <AdminPage
      title={
        <div className="flex items-center gap-3">
          <Link to="/admin/interviews" className="text-ink-4 hover:text-ink text-[16px] font-sans">
            ← 返回列表
          </Link>
          <span className="truncate max-w-[600px]">{interview.title}</span>
        </div>
      }
      subtitle={`来源频道：${interview.channelName || interview.sourceName} · 发布于 ${beijingDate(interview.publishedAt)}`}
      actions={
        <div className="flex items-center gap-2">
          <Button
            tone="secondary"
            onClick={handleDeconstruct}
            disabled={!!pending || deconstructing}
            busy={deconstructing}
          >
            {deconstructing ? "特工解构中..." : "启动特工穿透解构"}
          </Button>
          <Button tone="danger" onClick={handleDelete} disabled={!!pending}>
            删除
          </Button>
          <Button tone="primary" onClick={handleSave} disabled={!!pending}>
            保存修改
          </Button>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Video player & Description */}
        <div className="space-y-6 lg:col-span-2">
          <Card title="视频预览">
            <div className="overflow-hidden rounded-panel bg-black ring-1 ring-line-soft">
              <div className="relative aspect-video w-full">
                <iframe
                  title={interview.title}
                  src={`https://www.youtube-nocookie.com/embed/${interview.videoId}`}
                  className="absolute inset-0 size-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[12.5px] text-ink-3">
              <span>视频 ID: {interview.videoId}</span>
              <a
                href={`https://www.youtube.com/watch?v=${interview.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                在 YouTube 打开 ↗
              </a>
            </div>
          </Card>

          <Card title="视频描述原文">
            <div className="max-h-[360px] overflow-y-auto text-[13px] leading-relaxed text-ink-3 whitespace-pre-wrap break-words bg-surface-raised/40 p-3 rounded-panel">
              {interview.description || "无描述"}
            </div>
          </Card>

          {/* 1. 受访专家技术谱系画像 (Guest Lineage Card) */}
          {interview.guestLineage && (
            <Card title="专家技术谱系画像">
              <p className="text-[13.5px] leading-relaxed text-ink-2">
                {interview.guestLineage.bio}
              </p>
              <div className="mt-3.5 space-y-2 border-t border-line-soft pt-3 text-[12.5px]">
                {interview.guestLineage.mentorsOrLab && (
                  <div>
                    <span className="text-ink-4">师承 / 实验室：</span>
                    <span className="font-medium text-ink">{interview.guestLineage.mentorsOrLab}</span>
                  </div>
                )}
                {interview.guestLineage.affiliations && interview.guestLineage.affiliations.length > 0 && (
                  <div>
                    <span className="text-ink-4">履历机构：</span>
                    <span className="font-medium text-ink">{interview.guestLineage.affiliations.join(" · ")}</span>
                  </div>
                )}
                {interview.guestLineage.keyProjects && interview.guestLineage.keyProjects.length > 0 && (
                  <div>
                    <span className="text-ink-4">代表作 / 开源成果：</span>
                    <span className="font-medium text-ink">{interview.guestLineage.keyProjects.join("、")}</span>
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* 2. 主理人穿透批注与事实核验审核区 (Annotations Review) */}
          {interview.annotations && interview.annotations.length > 0 && (
            <Card
              title="穿透批注与事实核验"
              right={<span className="text-[12px] text-ink-4">{interview.annotations.length} 条</span>}
            >
              <div className="space-y-4">
                {interview.annotations.map((ann) => {
                  const badgeTone: "ok" | "warn" | "bad" | "muted" = ann.verificationStatus === "verified"
                    ? "ok"
                    : ann.verificationStatus === "disputed"
                    ? "warn"
                    : ann.verificationStatus === "unsupported"
                    ? "bad"
                    : "muted";
                  const badgeLabel = ann.verificationStatus === "verified"
                    ? "已实证"
                    : ann.verificationStatus === "disputed"
                    ? "业内存争议"
                    : ann.verificationStatus === "unsupported"
                    ? "缺少实证"
                    : "工程常识";

                  return (
                    <div
                      key={ann.id}
                      className="rounded-panel border border-line-soft bg-surface-raised/30 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {ann.timestampLabel && (
                            <span className="num font-mono text-[11.5px] font-semibold text-accent bg-accent/10 px-1.5 py-0.5 rounded">
                              {ann.timestampLabel}
                            </span>
                          )}
                          <Badge tone={badgeTone}>{badgeLabel}</Badge>
                          <Badge tone={ann.status === "approved" ? "ok" : ann.status === "rejected" ? "muted" : "warn"}>
                            {ann.status === "approved" ? "已公开展示" : ann.status === "rejected" ? "已驳回" : "待审草稿"}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          {ann.status !== "approved" && (
                            <Button size="sm" tone="primary" onClick={() => handleApproveAnnotation(ann.id)}>
                              通过展示
                            </Button>
                          )}
                          {ann.status !== "rejected" && (
                            <Button size="sm" tone="ghost" onClick={() => handleRejectAnnotation(ann.id)}>
                              驳回
                            </Button>
                          )}
                        </div>
                      </div>

                      <blockquote className="border-l-2 border-line-strong pl-3 text-[13px] italic text-ink-2">
                        “{ann.claimText}”
                      </blockquote>

                      <div className="rounded bg-surface p-3 text-[12.5px] leading-relaxed text-ink-2 border border-line-soft">
                        <div className="font-semibold text-ink mb-1 text-[11.5px]">特工穿透批注：</div>
                        {ann.curatorNote}
                      </div>

                      {ann.referenceLinks && ann.referenceLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-4">
                          <span>依据：</span>
                          {ann.referenceLinks.map((l, i) => (
                            <a
                              key={i}
                              href={l.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent hover:underline inline-flex items-center gap-0.5"
                            >
                              <span>{l.title}</span>
                              <span className="text-[10px]">↗</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* 3. 雷达暗线工单与双核联动区 (Radar Leads) */}
          {interview.radarLeads && interview.radarLeads.length > 0 && (
            <Card
              title="双核联动 · 挖掘到的雷达暗线工单"
              right={<span className="text-[12px] text-ink-4">{interview.radarLeads.length} 条</span>}
            >
              <div className="space-y-3">
                {interview.radarLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-panel border border-accent/20 bg-accent/5 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge tone="accent">前瞻线索</Badge>
                        <span className="text-[13.5px] font-semibold text-ink">{lead.clueTitle}</span>
                        <Badge tone={lead.status === "investigated" ? "ok" : "muted"}>
                          {lead.status === "investigated" ? "已立项深挖" : "待派发"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-3">
                        {lead.clueSummary}
                      </p>
                      <div className="mt-1 text-[11.5px] text-ink-4 font-mono truncate">
                        目标：{lead.targetQueryOrUrl}
                      </div>
                    </div>
                    {lead.status === "pending" ? (
                      <Button
                        size="sm"
                        tone="primary"
                        onClick={() => handleScoutLead(lead.id)}
                        disabled={!!pending}
                      >
                        派发至雷达猎手
                      </Button>
                    ) : (
                      <span className="text-[12px] font-medium text-ok shrink-0">已生成研报草稿 ✓</span>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right col: Metadata & Edit controls */}
        <div className="space-y-6">
          <Card title="审核与元数据编辑">
            <div className="space-y-4">
              <div>
                <label className="block text-[12.5px] font-medium text-ink mb-1.5">展示状态</label>
                <div className="flex gap-2">
                  {(["approved", "pending", "rejected"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={`flex-1 rounded-panel px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        status === s
                          ? s === "approved"
                            ? "bg-ok text-white"
                            : s === "pending"
                              ? "bg-amber text-white"
                              : "bg-ink-4 text-white"
                          : "bg-surface-raised text-ink-3 hover:bg-surface-raised/80"
                      }`}
                    >
                      {s === "approved" ? "已通过" : s === "pending" ? "待审核" : "已拒绝"}
                    </button>
                  ))}
                </div>
              </div>

              <Field label="被访者姓名">
                <Input
                  value={interviewee}
                  onChange={(e) => setInterviewee(e.target.value)}
                  placeholder="例如：Sam Altman"
                />
              </Field>

              <Field label="被访者身份 / 头衔">
                <Input
                  value={intervieweeTitle}
                  onChange={(e) => setIntervieweeTitle(e.target.value)}
                  placeholder="例如：CEO of OpenAI"
                />
              </Field>

              <Field label="访谈核心话题">
                <Input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="例如：AGI 进展与安全"
                />
              </Field>
            </div>
          </Card>

          <Card title="识别信息">
            <dl className="space-y-2.5 text-[12.5px]">
              <div className="flex justify-between">
                <dt className="text-ink-4">模型置信度</dt>
                <dd>
                  <Badge tone={interview.modelConfidence === "high" ? "ok" : interview.modelConfidence === "medium" ? "info" : "muted"}>
                    {interview.modelConfidence ?? "无"}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-4">发布时间</dt>
                <dd className="num text-ink">{beijingDate(interview.publishedAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-4">收录时间</dt>
                <dd className="num text-ink">{beijingDate(interview.createdAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-4">所属信源</dt>
                <dd className="text-ink truncate max-w-[150px]">{interview.sourceName}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}
