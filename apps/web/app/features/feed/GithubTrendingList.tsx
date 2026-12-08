import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import type {
  GithubTrendingDomain,
  GithubTrendingResponse,
  GithubTrendingSince,
} from "@aihot/contracts/github-trending";
import { GITHUB_TRENDING_DOMAINS } from "@aihot/contracts/github-trending";
import { useLocale } from "../../i18n/use-locale";
import { IconExternal } from "../../components/icons";

/**
 * 微型水墨 Sparkline 折线图 (借鉴 Star History)
 * 零依赖纯内联 SVG，展现 7 点相对增长动能斜率
 */
function Sparkline({ points, className = "" }: { points?: number[]; className?: string }) {
  if (!points || points.length < 2) return null;
  const width = 52;
  const height = 16;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const step = width / (points.length - 1);

  const coords = points.map((p, i) => {
    const x = Math.round(i * step);
    const y = Math.round(height - ((p - min) / range) * (height - 4) - 2);
    return `${x},${y}`;
  });

  const pathD = `M ${coords.join(" L ")}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`shrink-0 overflow-visible ${className}`}
      aria-hidden="true"
    >
      <path
        d={pathD}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 格式化仓库立项黑马龄 (例如：创立于 3 天前 / 新立项 2 周)
 */
function formatRepoAge(dateStr?: string | null, isEn = false): { label: string; isRecent: boolean } | null {
  if (!dateStr) return null;
  const created = new Date(dateStr).getTime();
  if (Number.isNaN(created)) return null;

  const diffMs = Date.now() - created;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return { label: isEn ? "New: <24h" : "今日刚立项", isRecent: true };
  }
  if (diffDays <= 7) {
    return { label: isEn ? `New: ${diffDays}d ago` : `创立于 ${diffDays} 天前`, isRecent: true };
  }
  if (diffDays <= 30) {
    const weeks = Math.max(1, Math.round(diffDays / 7));
    return { label: isEn ? `New: ${weeks}w ago` : `新立项 ${weeks} 周`, isRecent: true };
  }
  if (diffDays <= 180) {
    const months = Math.max(1, Math.round(diffDays / 30));
    return { label: isEn ? `Early: ${months}mo` : `新秀 ${months} 个月`, isRecent: true };
  }
  if (diffDays <= 365) {
    return { label: isEn ? "<1y old" : "立项近 1 年", isRecent: false };
  }
  const year = new Date(dateStr).getFullYear();
  return { label: isEn ? `Since ${year}` : `创立于 ${year} 年`, isRecent: false };
}

export function GithubTrendingList({ initialData }: { initialData: GithubTrendingResponse }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const [searchParams, setSearchParams] = useSearchParams();

  const currentSince = (searchParams.get("since") as GithubTrendingSince) || initialData.since || "daily";
  const currentDomain = (searchParams.get("domain") as GithubTrendingDomain) || initialData.domain || "all";
  const currentMode = (searchParams.get("mode") as "momentum" | "stars") || initialData.mode || "momentum";

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<GithubTrendingResponse>(initialData);

  const domains = initialData.domains && initialData.domains.length > 0 ? initialData.domains : GITHUB_TRENDING_DOMAINS;

  const handleFetch = async (
    newSince: GithubTrendingSince,
    newDomain: GithubTrendingDomain,
    newMode: "momentum" | "stars" = currentMode
  ) => {
    setLoading(true);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("view", "github");
      if (newSince !== "daily") next.set("since", newSince);
      else next.delete("since");
      if (newDomain !== "all") next.set("domain", newDomain);
      else next.delete("domain");
      if (newMode !== "momentum") next.set("mode", newMode);
      else next.delete("mode");
      next.delete("lang");
      return next;
    });

    try {
      const res = await fetch(
        `/api/site/github-trending?since=${newSince}&domain=${newDomain}&mode=${newMode}&limit=80`
      );
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.warn("fetch github trending failed", err);
    } finally {
      setLoading(false);
    }
  };

  const handlePeriodChange = (newSince: GithubTrendingSince) => {
    handleFetch(newSince, currentDomain, currentMode);
  };

  const handleDomainChange = (newDomain: GithubTrendingDomain) => {
    handleFetch(currentSince, newDomain, currentMode);
  };

  const handleModeChange = (newMode: "momentum" | "stars") => {
    handleFetch(currentSince, currentDomain, newMode);
  };

  const periodLabel = (since: GithubTrendingSince) => {
    if (since === "weekly") return isEn ? "stars this week" : "本周新增";
    if (since === "monthly") return isEn ? "stars this month" : "本月新增";
    return isEn ? "stars today" : "今日新增";
  };

  const getDomainLabel = (cat: GithubTrendingDomain) => {
    const found = domains.find((d) => d.key === cat);
    if (!found) return null;
    return isEn ? found.labelEn : found.labelZh;
  };

  return (
    <div className="space-y-4">
      {/* 顶部综合控制栏：时间跨度与技术职能分类 */}
      <div className="space-y-3 rounded-card border border-line bg-surface p-3 sm:p-3.5">
        {/* 第一行：时间周期切换 + 模式切换 (黑马动能 vs 绝对增量) + 项目总数 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line-soft pb-2.5">
          {/* 左侧：时间周期胶囊 */}
          <div className="flex items-center gap-1 rounded-full bg-bg-sunk/60 p-0.5 text-[12.5px]">
            {(
              [
                { id: "daily", label: isEn ? "24h Spikes" : "今日飙升 (24h)" },
                { id: "weekly", label: isEn ? "Weekly" : "近7日趋势" },
                { id: "monthly", label: isEn ? "Monthly" : "月度新秀" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePeriodChange(p.id)}
                className={`rounded-full px-3 py-1 font-medium transition-all ${
                  currentSince === p.id
                    ? "bg-ink text-surface shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink hover:bg-surface/60"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* 右侧：Trendshift 风格的动能优先 vs 官方绝对增量切换 */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-bg-sunk/60 p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => handleModeChange("momentum")}
                className={`rounded-full px-2.5 py-0.5 font-medium transition-all ${
                  currentMode === "momentum"
                    ? "bg-ink text-surface shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
                title={isEn ? "Trendshift Anti-Monopoly Momentum Ranking" : "Trendshift 风格：新星黑马动能优先"}
              >
                ✦ {isEn ? "Early Wave" : "黑马动能"}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("stars")}
                className={`rounded-full px-2.5 py-0.5 font-medium transition-all ${
                  currentMode === "stars"
                    ? "bg-ink text-surface shadow-xs font-semibold"
                    : "text-ink-3 hover:text-ink"
                }`}
                title={isEn ? "Raw Star Gain Ranking" : "官方原始新增 Star 绝对值"}
              >
                {isEn ? "Raw Stars" : "绝对增量"}
              </button>
            </div>

            <div className="hidden sm:block text-[12px] font-mono text-ink-4">
              {data.items.length} {isEn ? "repos" : "个精选项目"}
            </div>
          </div>
        </div>

        {/* 第二行：技术职能/业务领域二级胶囊筛选 */}
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          {domains.map((d) => {
            const isActive = currentDomain === d.key;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => handleDomainChange(d.key)}
                className={`rounded-full px-3 py-0.5 font-medium transition-colors ${
                  isActive
                    ? "bg-ink text-surface shadow-xs font-semibold"
                    : "border border-line bg-bg-sunk/40 text-ink-3 hover:border-line-soft hover:text-ink hover:bg-surface"
                }`}
              >
                {isEn ? d.labelEn : d.labelZh}
              </button>
            );
          })}
        </div>
      </div>

      {/* 项目列表 */}
      <div className={`space-y-3 transition-opacity ${loading ? "opacity-50" : "opacity-100"}`}>
        {data.items.length === 0 ? (
          <div className="rounded-card border border-line bg-surface py-16 text-center text-[13.5px] text-ink-3">
            {isEn ? "No trending repositories found for current category." : "当前分类与周期下暂无上榜开源项目。"}
          </div>
        ) : (
          data.items.map((repo, idx) => {
            const domainBadge = getDomainLabel(repo.domainCategory);
            const repoAge = formatRepoAge(repo.repoCreatedAt, isEn);

            return (
              <article
                key={repo.id}
                className="group rounded-card border border-line bg-surface p-4 transition-colors hover:border-ink/40 hover:bg-bg-sunk/20"
              >
                {/* 顶部行：序号、项目名、新星黑马标、立项黑马龄、走势与指标 */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:justify-between">
                  {/* 标题、所属、黑马标与黑马龄 */}
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-[13px] font-bold text-ink-4">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <a
                      href={repo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[16px] font-bold text-ink hover:underline group-hover:text-ink"
                    >
                      <span className="font-mono font-medium text-ink-3">{repo.owner} /</span>
                      <span className="font-mono font-bold text-ink">{repo.repo}</span>
                      <IconExternal size={13} className="text-ink-4 group-hover:text-ink" />
                    </a>

                    {/* Trendshift 风格：新星黑马徽章 */}
                    {repo.isEarlyStar && (
                      <span
                        className="inline-flex items-center gap-1 rounded border border-ink/20 bg-bg-sunk px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink"
                        title={isEn ? "Early Wave Project: high surge momentum" : "新星黑马：近期高斜率爆发项目"}
                      >
                        <span className="text-[10px]">✦</span>
                        <span>{isEn ? "EARLY WAVE" : "新星黑马"}</span>
                      </span>
                    )}

                    {/* 项目立项黑马龄 (例如：创立于 3 天前 / 新立项 2 周) */}
                    {repoAge && (
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                          repoAge.isRecent
                            ? "border-ink/25 bg-bg-sunk/90 font-medium text-ink"
                            : "border-line-soft bg-bg-sunk/30 text-ink-4"
                        }`}
                        title={repo.repoCreatedAt ? `Created at: ${repo.repoCreatedAt.slice(0, 10)}` : undefined}
                      >
                        {repoAge.label}
                      </span>
                    )}
                  </div>

                  {/* 右侧：微型火花图 + 周期新增 + 总 Star / Fork */}
                  <div className="flex items-center gap-2.5 text-[12px] font-mono shrink-0">
                    {/* 微型走势图 */}
                    <div className="hidden sm:flex items-center text-ink-4 group-hover:text-ink-2 transition-colors" title="Recent Star Momentum">
                      <Sparkline points={repo.sparkline} />
                    </div>

                    {repo.currentPeriodStars > 0 && (
                      <span className="rounded bg-bg-sunk px-2 py-0.5 font-semibold text-ink border border-line-soft">
                        +{repo.currentPeriodStars.toLocaleString()} {periodLabel(currentSince)}
                      </span>
                    )}
                    <span className="text-ink-3" title="Total Stars">
                      ⭐ {repo.stars.toLocaleString()}
                    </span>
                    <span className="text-ink-4" title="Total Forks">
                      ⑂ {repo.forks.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* HelloGitHub 风格：中文极客架构导读与痛点微卡片 */}
                {repo.summaryZh && (
                  <div className="mt-2.5 rounded border border-line-soft bg-bg-sunk/45 p-2.5 text-[12.5px] leading-relaxed">
                    <div className="flex items-baseline gap-1.5 font-sans">
                      <span className="shrink-0 font-mono text-[11px] font-bold text-ink-3 tracking-wider uppercase">
                        [架构导读]
                      </span>
                      <span className="font-medium text-ink">
                        {repo.summaryZh}
                      </span>
                    </div>
                    {repo.painPoint && (
                      <div className="mt-1 flex items-baseline gap-1.5 text-[12px] text-ink-3">
                        <span className="shrink-0 font-mono text-[10.5px] font-semibold text-ink-4 uppercase">
                          突破痛点:
                        </span>
                        <span>{repo.painPoint}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* 原始英文描述说明 */}
                {repo.description && (
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
                    {repo.description}
                  </p>
                )}

                {/* 底部元数据栏 */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-2.5 text-[11.5px] text-ink-4">
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    {/* 领域分类徽章 */}
                    {domainBadge && (
                      <button
                        type="button"
                        onClick={() => handleDomainChange(repo.domainCategory)}
                        className="rounded bg-bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-3 hover:text-ink hover:bg-bg-sunk/80 border border-line-soft transition-colors"
                        title={isEn ? `Filter: ${domainBadge}` : `筛选：${domainBadge}`}
                      >
                        #{domainBadge}
                      </button>
                    )}

                    {/* 主语言 */}
                    {repo.language && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-3">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: repo.languageColor || "#888" }}
                        />
                        <span>{repo.language}</span>
                      </span>
                    )}

                    {/* Trendshift 风格：社区讨论来源水墨微标 [HN] [Reddit] [X] */}
                    {repo.socialPlatforms && repo.socialPlatforms.length > 0 && (
                      <div className="flex items-center gap-1">
                        {repo.socialPlatforms.map((platform) => {
                          let pName = platform.toUpperCase();
                          let pTitle = "Community Discussion";
                          if (platform === "hn") {
                            pName = "HN";
                            pTitle = isEn ? "Discussed on Hacker News" : "在 Hacker News 上引发热烈讨论";
                          } else if (platform === "reddit") {
                            pName = "Reddit";
                            pTitle = isEn ? "Discussed on Reddit" : "在 Reddit 上引发极客讨论";
                          } else if (platform === "x") {
                            pName = "X";
                            pTitle = isEn ? "Trending on X (Twitter)" : "在 X (Twitter) 上持续走热";
                          }
                          return (
                            <span
                              key={platform}
                              title={pTitle}
                              className="rounded border border-line-soft bg-bg-sunk/50 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-ink-3 hover:text-ink hover:border-line select-none transition-colors"
                            >
                              [{pName}]
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* 贡献者头像 */}
                    {repo.builtBy.length > 0 && (
                      <div className="flex items-center -space-x-1.5">
                        {repo.builtBy.map((u) => (
                          <img
                            key={u.username}
                            src={u.avatarUrl}
                            alt={u.username}
                            title={u.username}
                            className="size-4.5 rounded-full border border-surface bg-bg-sunk"
                            loading="lazy"
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 如果有关联的量子基态深度研报，展示极简水墨联动链接 */}
                  {repo.articleId && (
                    <Link
                      to={`/items/${repo.articleId}`}
                      className="inline-flex items-center gap-1 rounded bg-bg-sunk/80 px-2 py-0.5 font-medium text-ink hover:underline text-[11px]"
                    >
                      <span>[研报深度推演: {repo.articleTitle || "架构解析"} ↗]</span>
                    </Link>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
