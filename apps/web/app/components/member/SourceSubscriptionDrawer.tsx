import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useSourcePreferences, type SourceCustomRule } from "../../lib/source-preferences";
import { useMember } from "../../lib/member";
import { IconClose, IconSearch } from "../icons";

const TOP_AI_LABS_IDS = [
  "rss-openai-news",
  "rss-google-deepmind",
  "rss-cambridge-casp",
  "rss-openai-developers",
  "json-hf-daily-papers",
  "rss-mit-tech-review-ai",
  "rss-the-batch",
  "rss-aws-ml",
  "rss-a16z-news",
  "x-runwayml",
];

const CATEGORY_OPTIONS = [
  { key: "ai-models", label: "模型" },
  { key: "ai-products", label: "产品" },
  { key: "embodied", label: "具身智能" },
  { key: "industry", label: "行业" },
  { key: "paper", label: "论文" },
  { key: "tip", label: "教程" },
  { key: "opinion", label: "观点" },
  { key: "finance", label: "金融" },
  { key: "ai-fun", label: "AI趣闻" },
];

export function SourceSubscriptionDrawer() {
  const {
    sources,
    followingSet,
    mutedSet,
    followingCount,
    mutedCount,
    customRules,
    loading,
    isDrawerOpen,
    closeDrawer,
    toggleFollow,
    toggleMute,
    updateCustomRule,
    getCustomRule,
    batchFollow,
    maxFollowing,
    canFollowMore,
    tier,
    allowCustomRules,
    limitModalOpen,
    limitModalReason,
    openLimitModal,
    closeLimitModal,
  } = useSourcePreferences();

  const { member, openModal } = useMember();

  const [activeTab, setActiveTab] = useState<"all" | "following" | "muted" | "custom">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTier, setSelectedTier] = useState<string>("all");
  const [expandedRuleSourceId, setExpandedRuleSourceId] = useState<string | null>(null);

  const customRuleCount = useMemo(() => {
    return Object.values(customRules).filter((r) => {
      return (
        r &&
        (r.hideFromAll ||
          r.hideFromSelected ||
          (r.allowedCategories && r.allowedCategories.length > 0) ||
          (r.deniedCategories && r.deniedCategories.length > 0))
      );
    }).length;
  }, [customRules]);

  const filteredSources = useMemo(() => {
    return sources.filter((s) => {
      const hasRule =
        customRules[s.id] &&
        (customRules[s.id].hideFromAll ||
          customRules[s.id].hideFromSelected ||
          (customRules[s.id].allowedCategories && customRules[s.id].allowedCategories!.length > 0) ||
          (customRules[s.id].deniedCategories && customRules[s.id].deniedCategories!.length > 0));

      // Tab filter
      if (activeTab === "following" && !followingSet.has(s.id)) return false;
      if (activeTab === "muted" && !mutedSet.has(s.id)) return false;
      if (activeTab === "custom" && !hasRule) return false;

      // Tier filter
      if (selectedTier !== "all" && s.tier !== selectedTier) return false;

      // Search query filter
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchesName = s.name.toLowerCase().includes(query);
        const matchesId = s.id.toLowerCase().includes(query);
        if (!matchesName && !matchesId) return false;
      }

      return true;
    });
  }, [sources, activeTab, followingSet, mutedSet, customRules, selectedTier, searchQuery]);

  if (!isDrawerOpen && !limitModalOpen) return null;

  const handleFollowTopLabs = () => {
    const idsToFollow = sources
      .filter((s) => TOP_AI_LABS_IDS.includes(s.id))
      .map((s) => s.id);
    const toAdd = idsToFollow.filter((id) => !followingSet.has(id));
    if (toAdd.length === 0) return;
    if (followingCount + toAdd.length > maxFollowing) {
      openLimitModal(
        tier === "free"
          ? `一键批量关注 10 家顶尖 AI 实验室需要 ${toAdd.length} 个关注名额（当前免费配额为 5 家）。升级为 PRO 会员即可一键解锁全量顶尖机构！`
          : `超出当前套餐最大关注上限 (${maxFollowing} 家)，请升级企业团队版以获取无限制全量关注。`
      );
      return;
    }
    batchFollow(idsToFollow);
  };

  return (
    <>
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs transition-opacity duration-300"
            onClick={closeDrawer}
          />

          <div className="fixed inset-y-0 right-0 flex h-full w-full max-w-xl">
        <div className="flex h-full min-w-0 w-full flex-col overflow-x-hidden border-l border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl animate-in slide-in-from-right duration-300">
          {/* Drawer Header */}
          <div className="p-4 sm:p-6 border-b border-line-soft shrink-0 bg-surface">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="font-serif text-[18px] font-bold tracking-tight text-ink sm:text-[20px]">
                  官方信源订阅与过滤
                </h2>
                <p className="text-[12.5px] text-ink-3">
                  收录 {sources.length} 家 AI 机构、顶级实验室、前沿博主与专栏
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
              >
                <IconClose size={18} />
              </button>
            </div>

            {/* Membership Quota Banner */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line-soft bg-surface-2/60 px-3 py-2 text-[12px]">
              <div className="flex items-center gap-2 min-w-0">
                {tier === "pro_team" ? (
                  <>
                    <span className="shrink-0 text-[14px]">💎</span>
                    <span className="font-semibold text-accent truncate">
                      企业团队版 · 无限制关注与定制分流
                    </span>
                  </>
                ) : tier === "pro_personal" ? (
                  <>
                    <span className="shrink-0 text-[14px]">👑</span>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-gold-deep">PRO 关注配额:</span>
                      <span className="font-mono font-bold text-ink">{followingCount} / 50</span>
                      <span className="text-ink-4">家</span>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="shrink-0 text-[14px]">📖</span>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-ink-3">普通读者配额:</span>
                      <span className={`font-mono font-bold ${followingCount >= 5 ? "text-amber-600 dark:text-amber-400" : "text-ink"}`}>
                        {followingCount} / 5
                      </span>
                      <span className="text-ink-4">家</span>
                      {followingCount >= 5 && (
                        <span className="rounded bg-amber-500/15 px-1 py-0.2 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                          已达上限
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              {tier === "free" ? (
                <Link
                  to="/pro?tab=membership#pricing"
                  onClick={closeDrawer}
                  className="shrink-0 text-[11.5px] font-semibold text-accent hover:underline flex items-center gap-0.5"
                >
                  <span>升级 PRO (解锁 50 家) ↗</span>
                </Link>
              ) : tier === "pro_personal" ? (
                <Link
                  to="/pro?tab=membership#pricing"
                  onClick={closeDrawer}
                  className="shrink-0 text-[11.5px] font-medium text-ink-3 hover:text-accent"
                >
                  <span>升至团队版 ↗</span>
                </Link>
              ) : (
                <span className="shrink-0 text-[11px] font-mono text-ink-4">TOP VIP</span>
              )}
            </div>

            {/* Tabs */}
            <div className="scrollbar-none mt-4 flex gap-1 overflow-x-auto rounded-xl border border-line-soft bg-surface-2 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all ${
                  activeTab === "all"
                    ? "bg-surface text-ink shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                全部信源 ({sources.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("following")}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all flex items-center justify-center gap-1 ${
                  activeTab === "following"
                    ? "bg-surface text-amber-600 dark:text-amber-400 shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                <span>⭐ 已关注</span>
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.2 text-[10.5px] font-bold">
                  {followingCount} / {maxFollowing >= 999 ? "∞" : maxFollowing}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("muted")}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all flex items-center justify-center gap-1 ${
                  activeTab === "muted"
                    ? "bg-surface text-red-600 dark:text-red-400 shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                <span>🚫 已屏蔽</span>
                <span className="rounded-full bg-red-500/15 px-1.5 py-0.2 text-[10.5px] font-bold">
                  {mutedCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("custom")}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all flex items-center justify-center gap-1 ${
                  activeTab === "custom"
                    ? "bg-surface text-accent shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                <span>⚙️ 定制过滤</span>
                {customRuleCount > 0 && (
                  <span className="rounded-full bg-accent/15 text-accent px-1.5 py-0.2 text-[10.5px] font-bold">
                    {customRuleCount}
                  </span>
                )}
              </button>
            </div>

            {/* Search & Tier Filters */}
            <div className="mt-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <IconSearch
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
                />
                <input
                  type="text"
                  placeholder="搜索信源名称，如 OpenAI, CASP, DeepMind..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-line bg-surface-2 py-1.5 pl-9 pr-3 text-base text-ink placeholder:text-ink-4 focus:border-accent focus:outline-hidden sm:text-[13px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-ink-4 hover:text-ink"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="rounded-xl border border-line bg-surface-2 px-2.5 py-1.5 text-[12px] text-ink focus:border-accent focus:outline-hidden"
              >
                <option value="all">所有梯队</option>
                <option value="T1">T1 顶级源</option>
                <option value="T1_5">T1.5 精选源</option>
                <option value="T2">T2 跟踪源</option>
              </select>
            </div>

            {/* Quick Preset Action */}
            {activeTab === "all" && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-ink-3">
                <span>快捷推荐：</span>
                <button
                  type="button"
                  onClick={handleFollowTopLabs}
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline cursor-pointer"
                >
                  <span>⚡ 一键关注 10 家顶尖 AI 实验室</span>
                </button>
              </div>
            )}
          </div>

          {/* Source List Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 divide-y divide-line-soft">
            {loading ? (
              <div className="py-20 text-center text-[13px] text-ink-4">正在载入信源池...</div>
            ) : filteredSources.length === 0 ? (
              <div className="py-20 text-center text-ink-3">
                <span className="text-3xl">🔍</span>
                <p className="mt-3 text-[14px] font-medium">没有找到匹配的信源</p>
                <p className="mt-1 text-[12px] text-ink-4">
                  {activeTab === "following"
                    ? "您当前尚未关注任何信源，可以切换到“全部源”进行挑选"
                    : activeTab === "muted"
                    ? "当前没有被屏蔽的信源"
                    : activeTab === "custom"
                    ? "当前没有为任何信源设置定制分流规则"
                    : "尝试更换关键词或清除筛选条件"}
                </p>
              </div>
            ) : (
              filteredSources.map((source) => {
                const isFollowing = followingSet.has(source.id);
                const isMuted = mutedSet.has(source.id);
                const currentRule: SourceCustomRule = getCustomRule(source.id) || {};
                const isExpanded = expandedRuleSourceId === source.id;

                const hasActiveCustomRule =
                  currentRule.hideFromAll ||
                  currentRule.hideFromSelected ||
                  (currentRule.allowedCategories && currentRule.allowedCategories.length > 0) ||
                  (currentRule.deniedCategories && currentRule.deniedCategories.length > 0);

                return (
                  <div key={source.id} className="py-3 px-2 rounded-xl transition-colors hover:bg-surface-2/30">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {source.iconUrl ? (
                          <img
                            src={source.iconUrl}
                            alt={source.name}
                            className="size-9 rounded-full object-contain bg-white p-0.5 border border-line-soft shrink-0"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 border border-line-soft font-bold text-[13px] text-ink-3">
                            {source.name.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="max-w-full truncate text-[13.5px] font-medium text-ink">
                              {source.name}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.2 text-[10px] font-semibold uppercase ${
                                source.tier === "T1"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                  : source.tier === "T1_5"
                                  ? "bg-blue-500/15 text-blue-700 dark:text-blue-400"
                                  : "bg-surface-2 text-ink-4"
                              }`}
                            >
                              {source.tier}
                            </span>
                            {source.firstParty && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                                一手发布
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-ink-4 flex-wrap">
                            <span>收录 {source.articleCount ?? 0} 篇报道</span>
                            {source.kind === "x_search" && <span>· 社交动态</span>}
                            {source.kind === "rss" && <span>· 博客/官方站</span>}
                            {hasActiveCustomRule && (
                              <span className="rounded bg-accent/15 px-1.5 py-0.2 text-[10px] font-semibold text-accent">
                                定制过滤生效中
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Custom rule toggle */}
                        <button
                          type="button"
                          onClick={() => {
                            if (!allowCustomRules) {
                              openLimitModal("信源高级分流与分类过滤属于 PRO 会员专属特权，升级 PRO 即可精准排除特定分类或特定流。");
                              return;
                            }
                            setExpandedRuleSourceId(isExpanded ? null : source.id);
                          }}
                          title={allowCustomRules ? "定制该源的显示范围（精选/动态/分类）" : "PRO 特权：定制该源的显示范围"}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-all cursor-pointer ${
                            hasActiveCustomRule
                              ? "bg-accent/15 text-accent border border-accent/30 font-semibold"
                              : isExpanded
                              ? "bg-surface-2 text-ink border border-line-strong"
                              : !allowCustomRules
                              ? "border border-line-soft bg-surface text-ink-4 hover:border-gold-deep/40 hover:text-gold-deep"
                              : "border border-line bg-surface text-ink-3 hover:text-ink hover:bg-surface-2"
                          }`}
                        >
                          <span>⚙️</span>
                          <span className="hidden sm:inline">过滤</span>
                          {!allowCustomRules && <span className="text-[9.5px] font-bold text-gold-deep">PRO</span>}
                        </button>

                        {/* Follow button */}
                        <button
                          type="button"
                          onClick={() => toggleFollow(source.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold transition-all cursor-pointer ${
                            isFollowing
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/25"
                              : !canFollowMore
                              ? "border border-line-soft bg-surface text-ink-4 hover:border-accent hover:text-accent"
                              : "border border-line-strong bg-surface text-ink-2 hover:border-accent hover:text-accent hover:bg-surface-2"
                          }`}
                        >
                          <span>{isFollowing ? "⭐" : "+"}</span>
                          <span>{isFollowing ? "已关注" : "关注"}</span>
                        </button>

                        {/* Mute button */}
                        <button
                          type="button"
                          onClick={() => toggleMute(source.id)}
                          title={isMuted ? "取消全局屏蔽" : "全局屏蔽此源（全部流都不展示）"}
                          className={`grid size-7 place-items-center rounded-full text-[12px] transition-all cursor-pointer ${
                            isMuted
                              ? "bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30"
                              : "text-ink-4 hover:bg-surface-2 hover:text-ink"
                          }`}
                        >
                          🚫
                        </button>
                      </div>
                    </div>

                    {/* Expandable Custom Rule Editor */}
                    {isExpanded && (
                      <div className="mt-3 rounded-xl border border-line bg-surface-2/60 p-3.5 text-[12.5px] animate-in fade-in duration-200">
                        <div className="flex items-center justify-between border-b border-line-soft pb-2 mb-2.5">
                          <span className="font-semibold text-ink flex items-center gap-1.5">
                            <span>⚙️</span>
                            <span>个性化显示范围定制</span>
                          </span>
                          {hasActiveCustomRule && (
                            <button
                              type="button"
                              onClick={() => {
                                updateCustomRule(source.id, {});
                              }}
                              className="text-[11px] text-ink-4 hover:text-hot cursor-pointer"
                            >
                              恢复默认显示
                            </button>
                          )}
                        </div>

                        {/* Stream visibility checkboxes */}
                        <div className="space-y-2 text-ink-2">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              className="size-4 rounded accent-[var(--accent)]"
                              checked={currentRule.hideFromAll ?? false}
                              onChange={(e) => {
                                updateCustomRule(source.id, {
                                  ...currentRule,
                                  hideFromAll: e.target.checked,
                                });
                              }}
                            />
                            <span>不在“全部动态”中显示该信源</span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              className="size-4 rounded accent-[var(--accent)]"
                              checked={currentRule.hideFromSelected ?? false}
                              onChange={(e) => {
                                updateCustomRule(source.id, {
                                  ...currentRule,
                                  hideFromSelected: e.target.checked,
                                });
                              }}
                            />
                            <span>不在首页“精选推荐”中显示该信源</span>
                          </label>
                        </div>

                        {/* Category selection */}
                        <div className="mt-3 pt-2.5 border-t border-line-soft">
                          <div className="text-[12px] font-medium text-ink mb-1.5 flex items-center justify-between">
                            <span>分类限制：</span>
                            <span className="text-[11px] text-ink-4">
                              {currentRule.allowedCategories?.length
                                ? `仅在 ${currentRule.allowedCategories.length} 个分类显示`
                                : currentRule.deniedCategories?.length
                                ? `已排除 ${currentRule.deniedCategories.length} 个分类`
                                : "全部分类默认显示"}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {CATEGORY_OPTIONS.map((c) => {
                              const isDenied = currentRule.deniedCategories?.includes(c.key);
                              const isAllowed = currentRule.allowedCategories?.includes(c.key);

                              return (
                                <button
                                  key={c.key}
                                  type="button"
                                  onClick={() => {
                                    // Cycle state: normal -> allowed -> denied -> normal
                                    let nextRule: SourceCustomRule = { ...currentRule };
                                    if (isAllowed) {
                                      // Switch to denied
                                      const nextAllowed = (currentRule.allowedCategories || []).filter(
                                        (k) => k !== c.key
                                      );
                                      const nextDenied = [...(currentRule.deniedCategories || []), c.key];
                                      nextRule.allowedCategories = nextAllowed.length ? nextAllowed : undefined;
                                      nextRule.deniedCategories = nextDenied;
                                    } else if (isDenied) {
                                      // Switch to normal
                                      const nextDenied = (currentRule.deniedCategories || []).filter(
                                        (k) => k !== c.key
                                      );
                                      nextRule.deniedCategories = nextDenied.length ? nextDenied : undefined;
                                    } else {
                                      // Switch to allowed
                                      const nextAllowed = [...(currentRule.allowedCategories || []), c.key];
                                      nextRule.allowedCategories = nextAllowed;
                                    }
                                    updateCustomRule(source.id, nextRule);
                                  }}
                                  title="点击切换：默认显示 → 仅看此分类(绿) → 排除此分类(红) → 恢复"
                                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer flex items-center gap-1 ${
                                    isAllowed
                                      ? "bg-emerald-600 text-white shadow-xs"
                                      : isDenied
                                      ? "bg-red-500 text-white shadow-xs"
                                      : "bg-surface border border-line text-ink-3 hover:text-ink hover:bg-surface-2"
                                  }`}
                                >
                                  <span>{isAllowed ? "✓" : isDenied ? "✕" : ""}</span>
                                  <span>{c.label}</span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-1 text-[10.5px] text-ink-4">
                            提示：点击分类按钮可在【仅看该分类 (绿色)】、【排除该分类 (红色)】与【默认显示】之间切换。
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Recommend Source Banner */}
          <div className="border-t border-line-soft bg-accent/5 px-4 py-2.5 text-[12.5px] flex items-center justify-between">
            <span className="text-ink-2">没有找到你心仪的信源或频道？</span>
            <Link
              to="/sources"
              onClick={closeDrawer}
              className="font-medium text-accent hover:underline flex items-center gap-0.5"
            >
              <span>+ 提交新信源提案</span>
              <span>→</span>
            </Link>
          </div>

          {/* Drawer Footer Status */}
          <div className="border-t border-line-soft bg-surface-2/40 p-4 text-[12px] flex items-center justify-between">
            <div>
              {member ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <span>✓</span>
                  <span>已同步至云端 ({member.nickname})</span>
                </span>
              ) : (
                <span className="text-ink-3">
                  偏好保存在本地浏览器中 ·{" "}
                  <button
                    type="button"
                    onClick={() => openModal("google")}
                    className="font-medium text-accent hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    登录 Google 永久漫游 →
                  </button>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              className="rounded-lg bg-ink px-3 py-1.5 text-[12px] font-medium text-surface shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
    )}

      {/* Membership Quota Limit Modal */}
      {limitModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-ink/60 backdrop-blur-xs animate-in fade-in duration-200" onClick={closeLimitModal} />
          <div className="relative w-full max-w-md rounded-3xl border border-gold-deep/40 bg-surface p-6 shadow-2xl z-10 animate-in zoom-in-95 duration-200 text-ink">
            <div className="flex items-center justify-between border-b border-line-soft pb-3">
              <div className="flex items-center gap-2">
                <span className="text-[20px]">⭐</span>
                <h3 className="font-serif text-[17px] font-bold text-ink">
                  {tier === "free" ? "升级 PRO 畅享专属信源关注" : "信源关注配额上限提示"}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeLimitModal}
                className="grid size-7 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink cursor-pointer"
              >
                <IconClose size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-ink-2">
              <p className="rounded-xl border border-amber-soft bg-amber-soft/30 p-3 text-gold-deep font-medium">
                {limitModalReason || "您当前的关注配额已达上限，升级会员即可立即扩容！"}
              </p>

              <div className="rounded-2xl border border-line bg-surface-2/50 p-4 space-y-2 text-[12px]">
                <div className="font-semibold text-ink text-[13px] mb-1">各等级信源与阅读特权对比：</div>
                <div className="flex items-center justify-between py-1 border-b border-line-soft">
                  <span className="text-ink-3">普通读者：</span>
                  <span className="font-medium text-ink">5 家关注 · 基础流</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-line-soft">
                  <span className="font-semibold text-gold-deep">个人专业版 (PRO)：</span>
                  <span className="font-bold text-gold-deep">50 家关注 · 高级分流 · 5个私人沙箱</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="font-semibold text-accent">企业团队版 (Team)：</span>
                  <span className="font-bold text-accent">无限制关注 · 20个沙箱 · 团队Webhook</span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row items-center gap-2.5">
              <Link
                to="/pro?tab=membership#pricing"
                onClick={() => {
                  closeLimitModal();
                  closeDrawer();
                }}
                className="w-full sm:flex-1 text-center rounded-xl bg-gold-deep py-2.5 text-[13px] font-bold text-white shadow-xs hover:opacity-90 transition-opacity"
              >
                立即升级 PRO 会员 ↗
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeLimitModal();
                  openModal("key");
                }}
                className="w-full sm:w-auto rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-medium text-ink hover:bg-surface-2 transition-colors cursor-pointer"
              >
                兑换授权码
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
