import { useEffect, useState } from "react";
import { Link, useNavigate, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { HeadlineSponsorDetail, ProIssueDetail } from "@aihot/contracts/pro";
import { AdminPage, Badge, Card } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { IconBolt, IconCheck, IconMail, IconSend, IconTrash } from "../../components/icons";

export async function loader({ params, request }: { params: { id?: string }; request: Request }) {
  const isNew = !params.id || params.id === "new";

  const sponsorsData = await adminGet<{ items: HeadlineSponsorDetail[] }>(
    request,
    "/api/admin/headline/sponsors"
  ).catch(() => ({ items: [] }));
  const sponsors = sponsorsData.items || [];

  if (isNew) {
    // Get next issue number from list
    const listData = await adminGet<{ items: Array<{ issueNo: number }> }>(
      request,
      "/api/admin/pro/issues"
    ).catch(() => ({ items: [] }));
    const maxNo = (listData.items || []).reduce((max, i) => Math.max(max, i.issueNo), 0);
    return {
      isNew: true,
      issue: {
        id: `issue-${maxNo + 1}`,
        issueNo: maxNo + 1,
        title: "",
        summary: "",
        contentMarkdown: "",
        status: "draft" as const,
        coverUrl: null,
        metadata: {},
        publishedAt: null,
        createdAt: new Date().toISOString(),
        readingMinutes: 1,
      } as ProIssueDetail,
      sponsors,
    };
  }

  const data = await adminGet<{ item: ProIssueDetail }>(
    request,
    `/api/admin/pro/issues/${encodeURIComponent(params.id!)}`
  );
  return {
    isNew: false,
    issue: data.item,
    sponsors,
  };
}

export const meta = () => [{ title: `编辑 PRO 内参 · ${SITE.nameZh}后台` }];

export default function AdminProEditPage() {
  const { isNew, issue, sponsors } = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  const [issueNo, setIssueNo] = useState(issue.issueNo);
  const [title, setTitle] = useState(issue.title);
  const [summary, setSummary] = useState(issue.summary || "");
  const [contentMarkdown, setContentMarkdown] = useState(issue.contentMarkdown || "");
  const [status, setStatus] = useState(issue.status);

  // Headline Sponsor States
  const [headlineSponsorId, setHeadlineSponsorId] = useState(issue.headlineSponsor?.sponsorId || "");
  const [headlineTagline, setHeadlineTagline] = useState(issue.headlineSponsor?.tagline || "");
  const [headlineCtaText, setHeadlineCtaText] = useState(issue.headlineSponsor?.ctaText || "");
  const [headlineCtaUrl, setHeadlineCtaUrl] = useState(issue.headlineSponsor?.ctaUrl || "");

  const selectedSponsor = sponsors.find((s) => s.id === headlineSponsorId) || null;

  const handleSponsorSelect = (newId: string) => {
    setHeadlineSponsorId(newId);
    if (newId) {
      const sp = sponsors.find((s) => s.id === newId);
      if (sp) {
        if (!headlineTagline) setHeadlineTagline(sp.defaultTagline);
        if (!headlineCtaText) setHeadlineCtaText(sp.defaultCtaText);
        if (!headlineCtaUrl) setHeadlineCtaUrl(sp.defaultCtaUrl);
      }
    }
  };

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [msg, setMsg] = useState("");

  const handleSave = async (overrideStatus?: "draft" | "published") => {
    if (!title.trim()) {
      alert("请填写内参标题");
      return null;
    }

    setSaving(true);
    setMsg("");
    const targetStatus = overrideStatus || status;

    const payload = {
      id: issue.id,
      issueNo,
      title: title.trim(),
      summary: summary.trim(),
      contentMarkdown: contentMarkdown.trim(),
      status: targetStatus,
      headlineSponsorId: headlineSponsorId || null,
      headlineTagline: headlineTagline.trim() || null,
      headlineCtaText: headlineCtaText.trim() || null,
      headlineCtaUrl: headlineCtaUrl.trim() || null,
    };

    try {
      let res;
      if (isNew) {
        res = await fetch("/api/admin/pro/issues", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch(`/api/admin/pro/issues/${issue.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json();
      if (res.ok && json.item) {
        setMsg("已成功保存！");
        if (isNew) {
          navigate(`/admin/pro/${json.item.id}`);
        }
        return json.item;
      } else {
        alert("保存失败: " + (json.detail || "未知错误"));
        return null;
      }
    } catch (err: any) {
      alert("请求异常: " + err.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleAiGenerate = async () => {
    if (!confirm("确定要用 AI 汇编内容吗？这会覆盖当前的标题、导读和正文草稿。")) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/pro/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueNo }),
      });
      const json = await res.json();
      if (res.ok && json.draft) {
        setTitle(json.draft.title || "");
        setSummary(json.draft.summary || "");
        setContentMarkdown(json.draft.contentMarkdown || "");
        setMsg("AI 初稿生成成功！请检查并微调。");
      } else {
        alert("生成失败: " + (json.detail || "响应超时"));
      }
    } catch (err: any) {
      alert("生成异常: " + err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleTestPush = async () => {
    if (isNew) {
      alert("请先保存草稿后再发送测试消息");
      return;
    }
    setPushing(true);
    try {
      const res = await fetch(`/api/admin/pro/issues/${issue.id}/test-push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        alert("测试卡片已推送到管理员测试群！请在飞书手机/电脑端查收。");
      } else {
        alert("测试推送失败: " + (json.detail || "请检查 FEISHU_PRO_TEST_WEBHOOK_URL 配置"));
      }
    } catch (err: any) {
      alert("推送异常: " + err.message);
    } finally {
      setPushing(false);
    }
  };

  const handlePublish = async () => {
    if (!confirm("确定要正式发布本期内参并推送到所有飞书群吗？")) return;
    const saved = await handleSave("published");
    if (!saved) return;

    setPushing(true);
    try {
      const res = await fetch(`/api/admin/pro/issues/${saved.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushToFeishu: true }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setStatus("published");
        alert(
          `发布成功！已成功推送到 ${json.pushResult?.sentCount || 0} 个飞书群（失败: ${
            json.pushResult?.failedCount || 0
          }）。前台已更新归档。`
        );
      } else {
        alert("发布接口返回异常: " + (json.detail || "未知错误"));
      }
    } catch (err: any) {
      alert("发布异常: " + err.message);
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("确定要删除这期内参吗？删除后不可恢复。")) return;
    try {
      const res = await fetch(`/api/admin/pro/issues/${issue.id}`, { method: "DELETE" });
      if (res.ok) {
        navigate("/admin/pro");
      } else {
        alert("删除失败");
      }
    } catch (err: any) {
      alert("异常: " + err.message);
    }
  };

  return (
    <AdminPage
      title={isNew ? "新建 PRO 内参" : `编辑第 ${issue.issueNo} 期内参`}
      subtitle="在左侧编辑图文内容，右侧实时所见即所得预览飞书卡片效果。"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/admin/pro"
            className="rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-3 transition-colors hover:text-ink hover:bg-surface-2"
          >
            返回列表
          </Link>
          <button
            type="button"
            disabled={generating}
            onClick={handleAiGenerate}
            className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <IconBolt size={14} className="text-amber-500" />
            <span>{generating ? "AI 汇编中..." : "AI 汇编初稿"}</span>
          </button>
          {!isNew && (
            <button
              type="button"
              disabled={pushing}
              onClick={handleTestPush}
              className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
            >
              <IconSend size={13} className="text-[#2f6bff]" />
              <span>{pushing ? "测试推送中..." : "发送测试卡片"}</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="inline-flex items-center gap-1.5 rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <IconCheck size={14} />
            <span>{saving ? "保存中..." : "保存草稿"}</span>
          </button>
          <button
            type="button"
            disabled={pushing || saving}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <IconSend size={13} />
            <span>{status === "published" ? "重新推送全员" : "正式发布并全员推送"}</span>
          </button>
        </div>
      }
    >
      {msg && (
        <div className="mb-4 rounded-lg bg-ok/10 border border-ok/20 px-4 py-2.5 text-[13px] text-ok">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Markdown and Metadata Editor (7 cols) */}
        <div className="space-y-4 lg:col-span-7">
          <Card title="期号与基本信息">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-3">期数 (Issue No)</label>
                <input
                  type="number"
                  min="1"
                  value={issueNo}
                  onChange={(e) => setIssueNo(Number(e.target.value))}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[12.5px] font-medium text-ink-3">内参标题</label>
                <input
                  type="text"
                  placeholder="例如：模型上下文工程的真实瓶颈与自主 Agent 范式演进"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-[12.5px] font-medium text-ink-3">
                核心导读（用于前台 Callout 与飞书卡片首段，建议 80~150 字）
              </label>
              <textarea
                rows={3}
                placeholder="本期核心变量提炼..."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="mt-1 w-full rounded-control border border-line bg-surface p-3 text-[13px] text-ink leading-relaxed focus:border-accent focus:outline-hidden"
              />
            </div>
          </Card>

          {/* Headline Sponsor Card */}
          <Card title="飞书周报 Headline 独家冠名 (单期独家呈现)">
            <div className="space-y-4">
              <div>
                <label className="block text-[12.5px] font-medium text-ink-3">
                  本期冠名赞助商
                </label>
                <select
                  value={headlineSponsorId}
                  onChange={(e) => handleSponsorSelect(e.target.value)}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                >
                  <option value="">-- 无冠名赞助（常规独立内参） --</option>
                  {sponsors.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      🌟 {sp.name}（{sp.defaultTagline.slice(0, 24)}...）
                    </option>
                  ))}
                </select>
              </div>

              {headlineSponsorId && (
                <>
                  <div>
                    <label className="block text-[12.5px] font-medium text-ink-3">
                      特设技术标语 / 口号 (Tagline)
                    </label>
                    <input
                      type="text"
                      placeholder="例如：下一代高可用 Postgres 全栈开发云"
                      value={headlineTagline}
                      onChange={(e) => setHeadlineTagline(e.target.value)}
                      className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        卡片按钮文案 (CTA Text)
                      </label>
                      <input
                        type="text"
                        placeholder="例如：体验 Supabase 控制台"
                        value={headlineCtaText}
                        onChange={(e) => setHeadlineCtaText(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-medium text-ink-3">
                        跳转目标链接 (Target URL)
                      </label>
                      <input
                        type="text"
                        placeholder="https://supabase.com"
                        value={headlineCtaUrl}
                        onChange={(e) => setHeadlineCtaUrl(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {!isNew && issue.headlineSponsor && (
                    <div className="rounded-lg bg-surface-2 p-3 text-[12px] text-ink-3 flex items-center justify-between">
                      <span>📊 点击统计：</span>
                      <span>
                        飞书端点击: <strong>{issue.headlineSponsor.clicksFeishu}</strong> · 网页端点击: <strong>{issue.headlineSponsor.clicksWeb}</strong> · 总点击: <strong>{issue.headlineSponsor.totalClicks}</strong>
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </Card>

          <Card title="正文图文内容 (Markdown)">
            <p className="mb-2 text-[12px] text-ink-4">
              支持完整 Markdown 语法（标题、粗体、列表、引用块、代码块），将在前台详情页精致排版呈现。
            </p>
            <textarea
              rows={22}
              value={contentMarkdown}
              onChange={(e) => setContentMarkdown(e.target.value)}
              placeholder="## 本期导读&#10;&#10;...&#10;&#10;### 📌 关键动态与模型演进&#10;&#10;..."
              className="w-full font-mono rounded-control border border-line bg-surface p-3.5 text-[13px] leading-relaxed text-ink focus:border-accent focus:outline-hidden"
            />
          </Card>

          {!isNew && (
            <div className="flex justify-between items-center pt-2">
              <span className="text-[12px] text-ink-4">ID: {issue.id}</span>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1 text-[12.5px] text-red-500 hover:underline"
              >
                <IconTrash size={13} />
                <span>删除此期</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Feishu Card Real-Time Simulator (5 cols) */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 space-y-4">
            <Card title="飞书群卡片实时模拟器 (Live Preview)">
              <p className="mb-3 text-[12px] text-ink-4">
                以下为手机端和桌面端飞书接收到此条内参时的真实渲染效果模拟：
              </p>

              {/* Feishu Card Frame Mock */}
              <div className="overflow-hidden rounded-xl border border-[#d2d6df] bg-white shadow-md text-[#1f2329]">
                {/* Feishu Blue/Theme Header Banner */}
                <div
                  className={`px-4 py-3 text-white transition-colors ${
                    selectedSponsor?.larkCardTheme === "carmine"
                      ? "bg-[#d83931]"
                      : selectedSponsor?.larkCardTheme === "turquoise"
                        ? "bg-[#009688]"
                        : selectedSponsor?.larkCardTheme === "indigo"
                          ? "bg-[#3f51b5]"
                          : "bg-[#2f6bff]"
                  }`}
                >
                  <div className="text-[11px] font-medium tracking-wide opacity-90 uppercase">
                    {selectedSponsor ? `独家联合呈现 · ${selectedSponsor.name}` : "量子基态 PRO 资讯内参"}
                  </div>
                  <div className="mt-0.5 text-[15px] font-semibold leading-snug">
                    【{SITE.nameZh} PRO 内参】第 {issueNo} 期 ·{" "}
                    {selectedSponsor ? `独家呈现 · ${selectedSponsor.name}` : title || "（请输入标题）"}
                  </div>
                </div>

                {/* Feishu Card Body */}
                <div className="p-4 text-[13.5px] leading-relaxed space-y-3">
                  {/* Fold-1 Headline Sponsor Block if present */}
                  {selectedSponsor && (
                    <>
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-500 text-[13px]">
                          <span>🌟</span>
                          <span>本期内参独家冠名 · {selectedSponsor.name}</span>
                        </div>
                        <div className="text-[12px] text-zinc-700 leading-snug pl-2 border-l-2 border-amber-500/50">
                          {headlineTagline || selectedSponsor.defaultTagline}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          感谢 {selectedSponsor.name} 独家支持。本周报直推 3,500+ 企业决策群。
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            className="w-full rounded bg-amber-500 py-1.5 text-center text-[12px] font-bold text-zinc-950 shadow-xs hover:bg-amber-400"
                          >
                            🛠️ {headlineCtaText || selectedSponsor.defaultCtaText || "了解详情"} ↗
                          </button>
                        </div>
                      </div>
                      <hr className="border-t border-[#ebedf0]" />
                    </>
                  )}

                  <div>
                    <span className="font-semibold text-[#1f2329]">本期导读：</span>
                    <span className="text-[#4e535c]">{summary || "（暂无导读摘要）"}</span>
                  </div>

                  <hr className="border-t border-[#ebedf0]" />

                  {/* Highlight Bullets Mock */}
                  <div className="space-y-1.5 text-[13px] text-[#4e535c]">
                    <div className="font-semibold text-[#1f2329] text-[13.5px]">📌 本周看点速览</div>
                    <p className="flex items-start gap-1.5">
                      <span className="text-[#2f6bff]">•</span>
                      <span>技术突破：模型上下文工程与推理成本评测</span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <span className="text-[#2f6bff]">•</span>
                      <span>专家对话：行业前沿科学家深入访谈核心论述</span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <span className="text-[#2f6bff]">•</span>
                      <span>深度好文：精选深度研报与架构长文精读</span>
                    </p>
                  </div>

                  <hr className="border-t border-[#ebedf0]" />

                  {/* Feishu Action Buttons Mock */}
                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      className="flex-1 rounded-md bg-[#2f6bff] py-2 text-center text-[13px] font-medium text-white shadow-xs"
                    >
                      📖 打开网页阅读完整版
                    </button>
                    <button
                      type="button"
                      className="rounded-md border border-[#dee0e3] bg-white px-3 py-2 text-center text-[13px] font-medium text-[#1f2329]"
                    >
                      🌐 官网
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-lg bg-surface-2 p-3 text-[12px] leading-relaxed text-ink-3">
                💡 <strong>提示</strong>：飞书卡片主按钮将直接唤起浏览器跳转到本站网页版{" "}
                <code>/pro/{issue.id}</code>，读者可以在网页端畅读完整正文。
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
