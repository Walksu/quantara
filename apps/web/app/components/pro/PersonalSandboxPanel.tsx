import { useEffect, useState, useCallback } from "react";
import type {
  SandboxOverviewResponse,
  SandboxSourceItem,
  SandboxArticleItem,
  SandboxDigestItem,
} from "@aihot/contracts/sandbox";
import { useMember } from "../../lib/member";
import { IconExternal, IconCheck, IconTrash, IconClose } from "../icons";
import { useLocale } from "../../i18n/use-locale";

export function PersonalSandboxPanel() {
  const { member, isPro, openModal } = useMember();
  const locale = useLocale();
  const isEn = locale === "en";

  const [overview, setOverview] = useState<SandboxOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add Source Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceWebhook, setSourceWebhook] = useState("");
  const [addingLoading, setAddingLoading] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccessMsg, setAddSuccessMsg] = useState<string | null>(null);

  // Webhook Modal State
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [globalWebhook, setGlobalWebhook] = useState("");
  const [savingWebhook, setSavingWebhook] = useState(false);

  // Action Loading States
  const [fetchingSourceId, setFetchingSourceId] = useState<string | null>(null);
  const [deletingSourceId, setDeletingSourceId] = useState<string | null>(null);
  const [generatingDigest, setGeneratingDigest] = useState(false);
  const [digestSuccessMsg, setDigestSuccessMsg] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    if (!member) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/site/pro/sandbox");
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
      } else if (res.status === 401) {
        setOverview(null);
      } else {
        const errJson = await res.json().catch(() => null);
        setError(errJson?.detail || (isEn ? "Failed to load private intelligence sandbox" : "无法加载私人情报沙箱数据"));
      }
    } catch (err: any) {
      setError(err.message || (isEn ? "Network request failed" : "网络请求异常"));
    } finally {
      setLoading(false);
    }
  }, [member, isEn]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceUrl.trim()) return;
    setAddingLoading(true);
    setAddError(null);
    setAddSuccessMsg(null);

    try {
      const res = await fetch("/api/site/pro/sandbox/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: sourceUrl.trim(),
          name: sourceName.trim() || undefined,
          feishuWebhook: sourceWebhook.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.detail || data.message || (isEn ? "Failed to bind private source" : "添加专属信源失败"));
      } else {
        setAddSuccessMsg(data.message || (isEn ? "Private source added successfully!" : "专属信源已成功添加！"));
        setSourceUrl("");
        setSourceName("");
        setSourceWebhook("");
        await fetchOverview();
        setTimeout(() => setShowAddModal(false), 1200);
      }
    } catch (err: any) {
      setAddError(err.message || (isEn ? "Request failed, please retry" : "请求异常，请稍后重试"));
    } finally {
      setAddingLoading(false);
    }
  };

  const handleFetchSource = async (sourceId: string) => {
    setFetchingSourceId(sourceId);
    try {
      const res = await fetch(`/api/site/pro/sandbox/sources/${sourceId}/fetch`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        await fetchOverview();
      } else {
        alert(data.detail || (isEn ? "Manual fetch failed" : "手动抓取失败"));
      }
    } catch (err) {
      alert(isEn ? "Request failed" : "请求异常");
    } finally {
      setFetchingSourceId(null);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (!confirm(isEn ? "Are you sure you want to remove this private source and its timeline?" : "确定要移除该专属信源及其所有捕获记录吗？")) return;
    setDeletingSourceId(sourceId);
    try {
      const res = await fetch(`/api/site/pro/sandbox/sources/${sourceId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchOverview();
      } else {
        const data = await res.json();
        alert(data.detail || (isEn ? "Failed to delete" : "移除信源失败"));
      }
    } catch (err) {
      alert(isEn ? "Request failed" : "请求异常");
    } finally {
      setDeletingSourceId(null);
    }
  };

  const handleGenerateDigest = async () => {
    setGeneratingDigest(true);
    setDigestSuccessMsg(null);
    try {
      const res = await fetch("/api/site/pro/sandbox/digest", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setDigestSuccessMsg(data.message || (isEn ? "Today's private brief generated!" : "今日专属简报生成完毕！"));
        await fetchOverview();
      } else {
        alert(data.detail || (isEn ? "Failed to synthesize brief" : "简报提炼失败"));
      }
    } catch (err) {
      alert(isEn ? "Network request failed" : "网络请求异常");
    } finally {
      setGeneratingDigest(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalWebhook.trim()) return;
    setSavingWebhook(true);
    try {
      const res = await fetch("/api/site/pro/sandbox/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: globalWebhook.trim() }),
      });
      if (res.ok) {
        setShowWebhookModal(false);
        setGlobalWebhook("");
        await fetchOverview();
        alert(isEn ? "Private webhook configured successfully!" : "私有飞书推送配置成功！");
      } else {
        const errJson = await res.json();
        alert(errJson.detail || (isEn ? "Failed to save configuration" : "配置保存失败"));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingWebhook(false);
    }
  };

  // Not logged in or guest showcase
  if (!member) {
    return (
      <div className="mt-8 rounded-3xl border border-line-soft bg-surface p-8 sm:p-10 text-ink shadow-xs">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-gold-deep uppercase tracking-wider">
          <span>Personal Intelligence Sandbox</span>
          <span>·</span>
          <span>{isEn ? "Exclusive Radar Privilege" : "专属雷达特权"}</span>
        </div>
        <h2 className="mt-2 font-serif text-[24px] font-bold text-ink sm:text-[28px]">
          {isEn
            ? "Dedicated 'Personal Intelligence Radar' for Investors & Decision-Makers"
            : "为投资人与技术决策者打造的专属“私人情报雷达”"}
        </h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-3">
          {isEn
            ? "Beyond the platform's 250+ top verified sources, PRO members can bind 5–20 private RSS feeds, technical blogs, or podcasts. Curated daily executive briefs and timelines are presented exclusively on your dashboard and webhook channel."
            : "不仅共享全站 256 家顶尖官方信源，更支持 PRO 会员绑定 5~20 个个人专属的硬核学者博客、未公开技术 RSS 或播客。系统通过独立后台队列调度，清洗出的精选日报和访谈时间轴仅呈现在您的私人控制台与专属飞书群中。"}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => openModal("google")}
            className="inline-flex items-center gap-2 rounded-full bg-gold-deep px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
          >
            <span>{isEn ? "Log in to Experience Sandbox" : "登录账号体验沙箱雷达"}</span>
          </button>
          <button
            type="button"
            onClick={() => openModal("key")}
            className="inline-flex items-center gap-2 rounded-full border border-gold-deep/40 bg-surface px-5 py-2.5 text-[13.5px] font-semibold text-gold-deep transition-all hover:bg-gold-deep hover:text-white"
          >
            <span>{isEn ? "Redeem PRO Code to Unlock 5–20 Feeds" : "兑换 PRO 授权码解锁 5~20 个名额"}</span>
          </button>
        </div>
      </div>
    );
  }

  const quota = overview?.quota ?? {
    tier: member.tier,
    isPro: Boolean(member.isPro),
    maxSources: member.isPro ? (member.tier === "pro_team" ? 20 : 5) : 1,
    usedSources: 0,
    remainingSources: member.isPro ? 5 : 1,
    canAdd: true,
  };

  return (
    <div className="mt-8 space-y-8">
      {/* 1. Sandbox Control & Quota Header */}
      <div className="rounded-3xl border border-line-soft bg-gradient-to-b from-surface to-bg-sunk/30 p-6 sm:p-8 text-ink shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[12px] font-semibold text-gold-deep">
              <span className="size-2 rounded-full bg-gold-deep animate-pulse" />
              <span>{isEn ? "PRIVATE RADAR · Personal Intelligence Console" : "PRIVATE RADAR · 私人专属情报雷达控制台"}</span>
            </div>
            <h2 className="mt-1 font-serif text-[22px] font-bold text-ink sm:text-[26px]">
              {isEn ? `${member.nickname}'s Private Sandbox` : `${member.nickname} 的专属私有沙箱`}
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">
              {isEn
                ? "Private feeds and timelines are physically isolated. Curated intelligence is strictly for your personal viewing and private webhook channel."
                : "私有信源与文章时间轴采用会员身份物理级隔离，清洗后的情报仅供您个人及私有飞书群阅读。"}
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              disabled={!quota.canAdd}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold-deep px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <span>{isEn ? "+ Bind Private Source" : "+ 绑定私有信源"}</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateDigest}
              disabled={generatingDigest || (overview?.articles.length || 0) === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:border-gold-deep hover:text-gold-deep disabled:opacity-50"
            >
              <span>{generatingDigest ? (isEn ? "🤖 Analyzing..." : "🤖 参谋分析中...") : (isEn ? "🤖 Generate Daily Brief" : "🤖 生成今日专属简报")}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWebhookModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface px-3 py-2 text-[12.5px] font-medium text-ink-3 transition-colors hover:border-line hover:text-ink"
            >
              <span>{isEn ? "⚙️ Private Webhook" : "⚙️ 私有飞书推送"}</span>
            </button>
          </div>
        </div>

        {/* Quota Indicators */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-line-soft bg-surface p-4">
            <div className="text-[12px] text-ink-4">{isEn ? "Private Feed Quota" : "专属信源配额"}</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono text-[22px] font-bold text-ink">
                {quota.usedSources}
              </span>
              <span className="font-mono text-[14px] text-ink-4">/ {quota.maxSources}</span>
            </div>
            {!quota.isPro && (
              <div className="mt-1 text-[11px] text-amber-600">
                {isEn ? "Trial quota · " : "非 PRO 体验名额 · "}
                <button onClick={() => openModal("key")} className="underline font-semibold cursor-pointer">
                  {isEn ? "Unlock more" : "解锁更多"}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-4">
            <div className="text-[12px] text-ink-4">{isEn ? "Captured Articles" : "已捕获私有动态"}</div>
            <div className="mt-1 font-mono text-[22px] font-bold text-ink">
              {overview?.articles.length || 0}
            </div>
            <div className="mt-1 text-[11px] text-ink-4">{isEn ? "Continuously monitored" : "持续自动清洗中"}</div>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-4">
            <div className="text-[12px] text-ink-4">{isEn ? "Push Channel" : "私有推送通道"}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[14px] font-semibold text-ink">
              {overview?.sources.some((s) => Boolean(s.feishuWebhook)) ? (
                <span className="text-emerald-600 flex items-center gap-1">
                  <span>✓</span> {isEn ? "Webhook Active" : "飞书群直推中"}
                </span>
              ) : (
                <span className="text-ink-4">{isEn ? "Not configured" : "未配置 Webhook"}</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-line-soft bg-surface p-4">
            <div className="text-[12px] text-ink-4">{isEn ? "Membership Level" : "当前会员级别"}</div>
            <div className="mt-1 font-mono text-[16px] font-bold text-gold-deep">
              {member.tier === "pro_team"
                ? (isEn ? "PRO Team Edition" : "PRO 企业团队版")
                : member.isPro
                ? (isEn ? "PRO Personal Edition" : "PRO 个人专业版")
                : (isEn ? "Standard Member" : "标准会员体验")}
            </div>
          </div>
        </div>

        {digestSuccessMsg && (
          <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-[13px] text-emerald-700 flex items-center justify-between">
            <span>{digestSuccessMsg}</span>
            <button type="button" onClick={() => setDigestSuccessMsg(null)} className="ml-2 font-bold cursor-pointer">✕</button>
          </div>
        )}
      </div>

      {/* 2. Latest AI Executive Briefing */}
      {overview?.latestDigest && (
        <section className="rounded-2xl border border-line-soft bg-surface p-6 sm:p-7 text-ink">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-4">
            <div>
              <h3 className="font-serif text-[18px] font-bold text-ink">
                {overview.latestDigest.title}
              </h3>
              <span className="text-[12px] text-ink-4">
                {isEn ? "Generated at " : "生成于 "}
                {new Date(overview.latestDigest.createdAt).toLocaleTimeString(isEn ? "en-US" : "zh-CN", { hour: "2-digit", minute: "2-digit" })}
                {overview.latestDigest.sentToFeishu && (isEn ? " · Pushed to private channel" : " · 已推送至私有飞书群")}
              </span>
            </div>
            <button
              type="button"
              onClick={handleGenerateDigest}
              disabled={generatingDigest}
              className="text-[12px] font-medium text-accent hover:underline cursor-pointer"
            >
              {isEn ? "Re-synthesize →" : "重新提炼 →"}
            </button>
          </div>

          <div className="prose prose-sm max-w-none mt-4 text-[13.5px] leading-relaxed text-ink space-y-3 whitespace-pre-wrap font-sans">
            {overview.latestDigest.contentZh}
          </div>
        </section>
      )}

      {/* 3. Private Sources Management */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-[18px] font-bold text-ink">
            {isEn
              ? `Bound Private Sources (${overview?.sources.length || 0}/${quota.maxSources})`
              : `已绑定的私有信源 (${overview?.sources.length || 0}/${quota.maxSources})`}
          </h3>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            disabled={!quota.canAdd}
            className="text-[12.5px] font-medium text-gold-deep hover:underline disabled:opacity-50 cursor-pointer"
          >
            {isEn ? "+ Add New Source" : "+ 添加新信源"}
          </button>
        </div>

        {overview?.sources.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-soft p-8 text-center bg-surface">
            <span className="text-[28px]">📥</span>
            <p className="mt-2 text-[13.5px] font-medium text-ink">
              {isEn ? "You haven't bound any private sources yet" : "您还没有绑定任何私有信源"}
            </p>
            <p className="mt-1 text-[12.5px] text-ink-4">
              {isEn
                ? "Click the button above to bind independent blogs, YouTube channels, or specialized RSS to launch your private radar."
                : "点击上方按钮，输入您关注的独立博客、YouTube 频道或技术专栏 RSS，启动您的私人雷达。"}
            </p>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="mt-4 rounded-full bg-gold-deep px-4 py-1.5 text-[12.5px] font-semibold text-white hover:opacity-90"
            >
              {isEn ? "Bind First Source" : "绑定第一个信源"}
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {overview?.sources.map((src) => {
              const isFetching = fetchingSourceId === src.id;
              const isDeleting = deletingSourceId === src.id;

              return (
                <div
                  key={src.id}
                  className="rounded-2xl border border-line-soft bg-surface p-4 flex flex-col justify-between transition-all hover:border-line"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[14.5px] text-ink block truncate">
                          {src.name}
                        </span>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[11px] text-ink-4 hover:text-accent truncate block mt-0.5"
                        >
                          {src.url}
                        </a>
                      </div>
                      <span
                        className={`rounded px-1.5 py-0.2 text-[10px] font-semibold uppercase ${
                          src.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-rose-500/10 text-rose-600"
                        }`}
                      >
                        {src.status === "active" ? (isEn ? "ACTIVE" : "监控中") : (isEn ? "ERROR" : "异常")}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11.5px] text-ink-4 border-t border-line-soft pt-2">
                      <span>{isEn ? `Captured: ` : `已捕获: `}<strong className="font-mono text-ink">{src.itemCount}</strong> {isEn ? "items" : "条"}</span>
                      <span>{isEn ? `Scanned ${src.fetchCount} times` : `扫描 ${src.fetchCount} 次`}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-2 text-[12px]">
                    <span className="text-[11px] text-ink-4">
                      {src.lastFetchAt
                        ? isEn
                          ? `Scanned ${new Date(src.lastFetchAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`
                          : `已扫描 ${new Date(src.lastFetchAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
                        : (isEn ? "Pending" : "待扫描")}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleFetchSource(src.id)}
                        disabled={isFetching}
                        className="font-medium text-gold-deep hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {isFetching ? (isEn ? "Scanning..." : "扫描中...") : (isEn ? "Scan Now" : "立即扫描")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSource(src.id)}
                        disabled={isDeleting}
                        className="text-ink-4 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                        title={isEn ? "Remove source" : "移除信源"}
                      >
                        <IconTrash size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Private Radar Intelligence Timeline */}
      <section className="space-y-4">
        <h3 className="font-serif text-[18px] font-bold text-ink">
          {isEn ? "Private Radar Intelligence Timeline" : "私人情报雷达时间轴 (Private Timeline)"}
        </h3>

        {overview?.articles.length === 0 ? (
          <div className="rounded-2xl border border-line-soft bg-surface p-8 text-center text-ink-4 text-[13px]">
            {isEn
              ? "No captured articles yet. Click 'Scan Now' on a source to trigger ingestion."
              : "暂无捕获的文章动态，请点击信源上的“立即扫描”触发抓取。"}
          </div>
        ) : (
          <div className="space-y-3">
            {overview?.articles.map((art) => (
              <article
                key={art.id}
                className="rounded-2xl border border-line-soft bg-surface p-4 sm:p-5 transition-all hover:border-line hover:shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-soft text-gold-deep px-1.5 py-0.2 text-[11px] font-medium">
                        {art.sourceName || (isEn ? "Private Feed" : "私有通道")}
                      </span>
                      <a
                        href={art.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-serif text-[16px] font-bold text-ink hover:text-accent transition-colors inline-flex items-center gap-1"
                      >
                        <span>{art.title}</span>
                        <IconExternal size={13} className="text-ink-4" />
                      </a>
                    </div>

                    {art.summaryZh && (
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-2 bg-bg-sunk/30 rounded-xl p-3 border border-line-soft/60">
                        {art.summaryZh}
                      </p>
                    )}

                    {art.keyTakeaways && art.keyTakeaways.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {art.keyTakeaways.map((point, idx) => (
                          <span
                            key={idx}
                            className="rounded-full bg-surface-2 border border-line-soft px-2.5 py-0.5 text-[11.5px] text-ink-3"
                          >
                            {point}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="font-mono text-[11.5px] text-ink-4 shrink-0">
                    {new Date(art.discoveredAt).toLocaleDateString(isEn ? "en-US" : "zh-CN")}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal: Add Private Source */}
      {showAddModal && (
        <div
          role="dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-surface border border-line-soft p-6 text-ink shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <h3 className="font-serif text-[18px] font-bold">
                {isEn ? "Bind Private Intelligence Source" : "绑定专属私有信源"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-ink-4 hover:text-ink cursor-pointer"
              >
                <IconClose size={18} />
              </button>
            </div>

            {addSuccessMsg && (
              <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-[13px] text-emerald-700">
                {addSuccessMsg}
              </div>
            )}

            {addError && (
              <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-[13px] text-rose-700">
                {addError}
              </div>
            )}

            <form onSubmit={handleAddSource} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12.5px] font-semibold text-ink">
                  {isEn ? "Source URL *" : "信源 URL "}<span className="text-rose-500">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder={isEn ? "https://example.com/rss or YouTube Channel URL" : "https://example.com/rss 或 YouTube 频道 URL"}
                  className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-deep focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-ink">
                  {isEn ? "Source Name (Optional)" : "信源名称（可选）"}
                </label>
                <input
                  type="text"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder={isEn ? "Leave empty to auto-detect site metadata" : "留空则自动抓取网站元数据解析"}
                  className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-deep focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-ink">
                  {isEn ? "Private Feishu/Slack Webhook (Optional)" : "私有飞书群 Webhook（可选）"}
                </label>
                <input
                  type="url"
                  value={sourceWebhook}
                  onChange={(e) => setSourceWebhook(e.target.value)}
                  placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                  className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-deep focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-ink-4">
                  {isEn
                    ? "When configured, core updates or summaries captured by this source will be pushed to your channel automatically."
                    : "配置后，当该私有信源捕获核心动态或生成简报时，将自动推送到您的群中。"}
                </p>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-full px-4 py-1.5 text-[12.5px] font-medium text-ink-3 hover:text-ink cursor-pointer"
                >
                  {isEn ? "Cancel" : "取消"}
                </button>
                <button
                  type="submit"
                  disabled={addingLoading}
                  className="rounded-full bg-gold-deep px-5 py-1.5 text-[12.5px] font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {addingLoading ? (isEn ? "Binding & Probing..." : "绑定并探测中...") : (isEn ? "Confirm & Bind" : "确定绑定")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Configure Webhook */}
      {showWebhookModal && (
        <div
          role="dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowWebhookModal(false);
          }}
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-surface border border-line-soft p-6 text-ink shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <h3 className="font-serif text-[18px] font-bold">
                {isEn ? "Configure Private Feishu Webhook" : "配置私有飞书群推送"}
              </h3>
              <button
                type="button"
                onClick={() => setShowWebhookModal(false)}
                className="text-ink-4 hover:text-ink cursor-pointer"
              >
                <IconClose size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveWebhook} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12.5px] font-semibold text-ink">
                  {isEn ? "Feishu Custom Bot Webhook URL" : "飞书自定义机器人 Webhook 地址"}
                </label>
                <input
                  type="url"
                  required
                  value={globalWebhook}
                  onChange={(e) => setGlobalWebhook(e.target.value)}
                  placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                  className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-deep focus:outline-none"
                />
                <p className="mt-1.5 text-[11.5px] text-ink-3 leading-relaxed">
                  {isEn
                    ? "Add a custom bot in your private Feishu standup group and paste the webhook URL here. Personal radar digests will be delivered directly."
                    : "在您的私有飞书群中添加“自定义机器人”，将获得的 Webhook 地址粘贴在此处。私人雷达简报将直接推送到该群。"}
                </p>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWebhookModal(false)}
                  className="rounded-full px-4 py-1.5 text-[12.5px] font-medium text-ink-3 hover:text-ink cursor-pointer"
                >
                  {isEn ? "Cancel" : "取消"}
                </button>
                <button
                  type="submit"
                  disabled={savingWebhook}
                  className="rounded-full bg-gold-deep px-5 py-1.5 text-[12.5px] font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingWebhook ? (isEn ? "Saving..." : "保存中...") : (isEn ? "Save Configuration" : "保存配置")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}