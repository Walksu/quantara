import { useState, useMemo, useTransition } from "react";
import { Link, useLoaderData, useSearchParams, useNavigate } from "react-router";
import type { ProposalsListResponse, SourceProposalItem, CreateProposalResponse } from "@aihot/contracts/proposals";
import { SITE } from "@aihot/industry/site";
import { apiGet, queryString } from "../lib/api.server";
import { pageMeta } from "../lib/seo";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { useSourcePreferences } from "../lib/source-preferences";
import { useMember } from "../lib/member";
import { IconExternal, IconSearch, IconCheck, IconClose } from "../components/icons";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "all";
  const search = url.searchParams.get("search") || "";
  const page = parseInt(url.searchParams.get("page") || "1", 10);

  const cookie = request.headers.get("cookie") || "";
  try {
    const data = await apiGet<ProposalsListResponse>(
      `/api/site/proposals${queryString({ status, search, page })}`,
      { headers: { cookie } }
    );
    return { data, status, search, page };
  } catch (err) {
    return {
      data: {
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        counts: { pending: 0, approved: 0, rejected: 0, total: 0 },
      } satisfies ProposalsListResponse,
      status,
      search,
      page,
    };
  }
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn ? "Source Landscape & Community Proposals" : "信源全景与社区共建提案",
    description: isEn
      ? `Explore 256+ verified official AI intelligence sources curated by ${SITE.nameEn}, or join the co-creation proposal pool to nominate top scholars and channels.`
      : `探索${SITE.nameZh}收录的256+官方AI情报源，或参与社区共建提案池，推荐优质学者博客与YouTube频道。`,
    path: isEn ? "/en/sources" : "/sources",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" };
}

export default function SourcesPage() {
  const { data } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { member, openModal } = useMember();
  const locale = useLocale();
  const isEn = locale === "en";

  const currentTab = (searchParams.get("tab") as "proposals" | "submit" | "official") || "proposals";
  const currentStatus = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Official sources from preferences context
  const {
    sources: officialSources,
    followingSet,
    mutedSet,
    toggleFollow,
    toggleMute,
    openDrawer,
  } = useSourcePreferences();

  // Optimistic voting state
  const [votesState, setVotesState] = useState<Record<string, { count: number; hasVoted: boolean }>>({});
  const [votingId, setVotingId] = useState<string | null>(null);

  // Form submission state
  const [formUrl, setFormUrl] = useState("");
  const [formName, setFormName] = useState("");
  const [formReason, setFormReason] = useState("");
  const [formSubmitter, setFormSubmitter] = useState(member?.nickname || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<CreateProposalResponse | null>(null);

  // Official tab search/filter state
  const [officialSearch, setOfficialSearch] = useState("");
  const [officialTier, setOfficialTier] = useState<string>("all");

  const setTab = (tab: "proposals" | "submit" | "official") => {
    const sp = new URLSearchParams(searchParams);
    sp.set("tab", tab);
    setSearchParams(sp, { preventScrollReset: true });
  };

  const setStatus = (status: string) => {
    const sp = new URLSearchParams(searchParams);
    if (status === "all") sp.delete("status");
    else sp.set("status", status);
    sp.delete("page");
    setSearchParams(sp, { preventScrollReset: true });
  };

  const handleVote = async (proposal: SourceProposalItem) => {
    const current = votesState[proposal.id] ?? {
      count: proposal.voteCount,
      hasVoted: !!proposal.hasVoted,
    };
    const nextHasVoted = !current.hasVoted;
    const nextCount = nextHasVoted ? current.count + 1 : Math.max(0, current.count - 1);

    // Optimistic UI update
    setVotesState((prev) => ({
      ...prev,
      [proposal.id]: { count: nextCount, hasVoted: nextHasVoted },
    }));
    setVotingId(proposal.id);

    try {
      const res = await fetch(`/api/site/proposals/${proposal.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        const result = await res.json();
        setVotesState((prev) => ({
          ...prev,
          [proposal.id]: { count: result.voteCount, hasVoted: result.hasVoted },
        }));
      }
    } catch {
      // Rollback on network failure
      setVotesState((prev) => ({
        ...prev,
        [proposal.id]: current,
      }));
    } finally {
      setVotingId(null);
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUrl.trim() || !formReason.trim()) {
      setSubmitError(isEn ? "Please fill in both the source URL and recommendation reason." : "请完整填写信源链接与推荐理由");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const res = await fetch("/api/site/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: formUrl.trim(),
          name: formName.trim() || undefined,
          reason: formReason.trim(),
          submitterName: formSubmitter.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.detail || data.message || (isEn ? "Submission failed, please try again later." : "提交失败，请稍后重试"));
      } else {
        setSubmitSuccess(data);
        setFormUrl("");
        setFormName("");
        setFormReason("");
      }
    } catch (err: any) {
      setSubmitError(err.message || (isEn ? "Network error, please check your connection." : "网络请求异常，请检查网络连接"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredOfficialSources = useMemo(() => {
    return officialSources.filter((s) => {
      if (officialTier !== "all" && s.tier !== officialTier) return false;
      if (officialSearch.trim()) {
        const q = officialSearch.trim().toLowerCase();
        return s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [officialSources, officialTier, officialSearch]);

  return (
    <div className="pb-16 pt-3">
      {/* Editorial Header */}
      <header className="border-b border-line-soft pb-6 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-accent">
              <span>Curated Source Intelligence</span>
              <span>·</span>
              <span>{isEn ? "Mode II: Community Proposals Plaza" : "形态二：社区共建提案广场"}</span>
            </div>
            <h1 className="mt-1 font-serif text-[26px] font-bold tracking-tight text-ink sm:text-[30px]">
              {isEn ? "Source Landscape & Co-Creation Pool" : "信源全景与社区共建池"}
            </h1>
            <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-ink-3">
              {isEn ? (
                <>
                  Indexing <span className="font-semibold text-ink">{officialSources.length || 256}</span> verified official intelligence sources. Powered by <span className="font-medium text-ink">AI Probe Scouts</span> that automatically assess connectivity and content depth across scholar blogs, YouTube channels, and RSS feeds. Once voted by the community, approved sources are directly integrated into the global feed.
                </>
              ) : (
                <>
                  全站收录 <span className="font-semibold text-ink">{officialSources.length || 256}</span> 家官方硬核信源。依托 <span className="font-medium text-ink">AI 探针特工</span> 对全网学者博客、YouTube 频道与 RSS 源进行自动化健康与深度研判，通过社区投票后直连收录并全网共享。
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("submit")}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13px] font-medium text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <span>{isEn ? "+ Propose Source" : "+ 推荐新信源"}</span>
            </button>
            <Link
              to={isEn ? "/en/pro?tab=sandbox" : "/pro?tab=sandbox"}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface px-3.5 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:border-line hover:text-ink"
            >
              <span>{isEn ? "Private Radar (PRO)" : "私人情报雷达 (PRO)"}</span>
            </Link>
            <button
              type="button"
              onClick={openDrawer}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface px-3.5 py-2 text-[13px] font-medium text-ink-3 transition-colors hover:border-line hover:text-ink"
            >
              <span>{isEn ? "Manage Subscriptions" : "订阅与静音管理"}</span>
            </button>
          </div>
        </div>

        {/* Global Metric Counters */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line-soft bg-surface/50 p-3.5">
            <div className="text-[12px] text-ink-4">{isEn ? "Official Sources" : "在册官方监测源"}</div>
            <div className="mt-1 font-mono text-[22px] font-bold text-ink">
              {officialSources.length || 256}
            </div>
          </div>
          <div className="rounded-xl border border-line-soft bg-surface/50 p-3.5">
            <div className="text-[12px] text-ink-4">{isEn ? "Proposals Pool" : "社区共建提案池"}</div>
            <div className="mt-1 font-mono text-[22px] font-bold text-accent">
              {data.counts.total}
            </div>
          </div>
          <div className="rounded-xl border border-line-soft bg-surface/50 p-3.5">
            <div className="text-[12px] text-ink-4">{isEn ? "Approved & Live" : "已采纳上线"}</div>
            <div className="mt-1 font-mono text-[22px] font-bold text-emerald-600">
              {data.counts.approved}
            </div>
          </div>
          <div className="rounded-xl border border-line-soft bg-surface/50 p-3.5">
            <div className="text-[12px] text-ink-4">{isEn ? "AI Probe Status" : "AI 探针状态"}</div>
            <div className="mt-1 flex items-center gap-2 text-[13.5px] font-medium text-ink">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{isEn ? "GLM-4 Active Patrol" : "GLM-4 智能巡检中"}</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-7 flex items-center gap-2 border-b border-line-soft pb-px">
          <button
            type="button"
            onClick={() => setTab("proposals")}
            className={`border-b-2 px-4 py-2.5 text-[14px] font-medium transition-all ${
              currentTab === "proposals"
                ? "border-accent text-accent font-semibold"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <span>{isEn ? "Proposals Plaza" : "共建提案广场"}</span>
            <span className="ml-1.5 rounded-full bg-bg-sunk px-2 py-0.5 font-mono text-[11px] text-ink-3">
              {data.counts.pending}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("submit")}
            className={`border-b-2 px-4 py-2.5 text-[14px] font-medium transition-all ${
              currentTab === "submit"
                ? "border-accent text-accent font-semibold"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <span>{isEn ? "Propose Source (AI Audit)" : "推荐新信源 (AI 探针初审)"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("official")}
            className={`border-b-2 px-4 py-2.5 text-[14px] font-medium transition-all ${
              currentTab === "official"
                ? "border-accent text-accent font-semibold"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <span>{isEn ? `All Official Sources (${officialSources.length || 256})` : `全部官方信源 (${officialSources.length || 256})`}</span>
          </button>
        </div>
      </header>

      {/* TAB 1: Proposals Plaza */}
      {currentTab === "proposals" && (
        <div className="mt-6">
          {/* Filters and Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatus("all")}
                className={`rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors ${
                  currentStatus === "all"
                    ? "bg-ink text-white"
                    : "bg-surface text-ink-3 border border-line-soft hover:border-line"
                }`}
              >
                {isEn ? `All Proposals (${data.counts.total})` : `全部提案 (${data.counts.total})`}
              </button>
              <button
                type="button"
                onClick={() => setStatus("pending_review")}
                className={`rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors ${
                  currentStatus === "pending_review"
                    ? "bg-accent text-white"
                    : "bg-surface text-ink-3 border border-line-soft hover:border-line"
                }`}
              >
                {isEn ? `🗳️ Voting (${data.counts.pending})` : `🗳️ 投票中 (${data.counts.pending})`}
              </button>
              <button
                type="button"
                onClick={() => setStatus("approved")}
                className={`rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors ${
                  currentStatus === "approved"
                    ? "bg-emerald-600 text-white"
                    : "bg-surface text-ink-3 border border-line-soft hover:border-line"
                }`}
              >
                {isEn ? `✅ Approved (${data.counts.approved})` : `✅ 已采纳上线 (${data.counts.approved})`}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const qVal = (form.elements.namedItem("search") as HTMLInputElement).value;
                const sp = new URLSearchParams(searchParams);
                if (qVal) sp.set("search", qVal);
                else sp.delete("search");
                setSearchParams(sp, { preventScrollReset: true });
              }}
              className="relative w-full sm:w-72"
            >
              <input
                type="text"
                name="search"
                defaultValue={searchQuery}
                placeholder={isEn ? "Search proposals by name, URL, or reason..." : "搜索提案名称、URL或理由..."}
                className="w-full rounded-full border border-line bg-surface py-1.5 pl-8 pr-3 text-[12.5px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none"
              />
              <span className="pointer-events-none absolute left-2.5 top-2 text-ink-4">
                <IconSearch size={14} />
              </span>
            </form>
          </div>

          {/* Proposals List */}
          {data.items.length === 0 ? (
            <div className="mt-12 rounded-2xl border border-dashed border-line-soft p-10 text-center">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-surface text-ink-4 border border-line-soft">
                <IconSearch size={18} />
              </div>
              <h3 className="font-serif text-[16px] font-bold text-ink">
                {isEn ? "No proposals found" : "当前暂无对应提案"}
              </h3>
              <p className="mt-1 text-[13px] text-ink-3">
                {isEn
                  ? "No reader has submitted a proposal in this category yet. Be the first pioneer to co-create!"
                  : "还没有读者提交此类型的信源，快来成为第一个发起共建提案的先锋！"}
              </p>
              <button
                type="button"
                onClick={() => setTab("submit")}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
              >
                <span>{isEn ? "+ Submit Proposal" : "+ 发起新提案"}</span>
              </button>
            </div>
          ) : (
            <div className="mt-6 grid gap-4">
              {data.items.map((proposal) => {
                const voteInfo = votesState[proposal.id] ?? {
                  count: proposal.voteCount,
                  hasVoted: !!proposal.hasVoted,
                };
                const isVoting = votingId === proposal.id;
                const probeScore = proposal.probeScore ?? 70;
                const probeScoreColor =
                  probeScore >= 85
                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                    : probeScore >= 60
                    ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                    : "bg-rose-500/10 text-rose-600 border-rose-500/20";

                return (
                  <article
                    key={proposal.id}
                    className="card rounded-2xl border border-line-soft bg-surface p-5 transition-all hover:border-line hover:shadow-xs"
                  >
                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-serif text-[17.5px] font-bold text-ink">
                            {proposal.name}
                          </h2>
                          <span className="rounded-md bg-bg-sunk px-2 py-0.5 text-[11px] font-medium uppercase text-ink-3">
                            {proposal.kind}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              proposal.status === "approved"
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                : proposal.status === "pending_review"
                                ? "bg-accent/10 text-accent border-accent/20"
                                : "bg-bg-sunk text-ink-4 border-line-soft"
                            }`}
                          >
                            {proposal.status === "approved"
                              ? (isEn ? "✅ Officially Indexed" : "✅ 官方已收录")
                              : proposal.status === "pending_review"
                              ? (isEn ? "🗳️ Voting in Progress" : "🗳️ 投票共建中")
                              : (isEn ? "Not Adopted" : "未采纳")}
                          </span>
                        </div>

                        <a
                          href={proposal.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-mono text-[12px] text-ink-3 hover:text-accent hover:underline break-all"
                        >
                          <span>{proposal.url}</span>
                          <IconExternal size={11} />
                        </a>
                      </div>

                      {/* AI Probe Scout Score Badge */}
                      <div className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold ${probeScoreColor}`}>
                        <span>{isEn ? "⚡ AI Probe Score:" : "⚡ AI 探针评分:"}</span>
                        <span className="font-mono text-[13px]">{probeScore}/100</span>
                      </div>
                    </div>

                    {/* Recommendation Reason */}
                    <div className="mt-3.5 rounded-xl border border-line-soft/80 bg-bg-sunk/40 p-3.5 text-[13px] leading-relaxed text-ink">
                      <div className="font-medium text-ink-3">
                        <span className="font-bold text-ink">{proposal.submitterName}</span>
                        {isEn ? " 's Recommendation Reason:" : " 的推荐理由："}
                      </div>
                      <p className="mt-1 text-[13px] leading-[1.6]">
                        “{proposal.reason}”
                      </p>
                    </div>

                    {/* AI Probe Verdict Box */}
                    {proposal.probeSummary && (
                      <div className="mt-3 rounded-xl border border-accent/15 bg-accent/5 p-3 text-[12.5px] leading-relaxed text-ink-2">
                        <span className="font-semibold text-accent">
                          {isEn ? "🤖 AI Probe Verdict: " : "🤖 AI 探针简评："}
                        </span>
                        <span>{proposal.probeSummary}</span>
                      </div>
                    )}

                    {/* Sample Articles detected by probe */}
                    {proposal.probeDetails?.sampleTitles && proposal.probeDetails.sampleTitles.length > 0 && (
                      <div className="mt-3 text-[12px] text-ink-3">
                        <span className="font-medium text-ink-4">
                          {isEn ? "Recently Discovered Content:" : "最新发现内容："}
                        </span>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-3">
                          {proposal.probeDetails.sampleTitles.slice(0, 3).map((title, i) => (
                            <li key={i} className="line-clamp-1">{title}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Card Footer: Metadata and Vote Button */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-3 text-[12px] text-ink-4">
                      <div>
                        <span>
                          {isEn
                            ? `Submitted on ${new Date(proposal.createdAt).toLocaleDateString("en-US")}`
                            : `提交于 ${new Date(proposal.createdAt).toLocaleDateString("zh-CN")}`}
                        </span>
                        {proposal.targetSourceId && (
                          <span className="ml-3 font-mono text-emerald-600">
                            {isEn ? `Source ID: ${proposal.targetSourceId}` : `信源标识: ${proposal.targetSourceId}`}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleVote(proposal)}
                          disabled={isVoting}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                            voteInfo.hasVoted
                              ? "bg-accent text-white shadow-xs"
                              : "border border-line-soft bg-surface text-ink-2 hover:border-accent hover:text-accent"
                          }`}
                        >
                          <span>
                            {voteInfo.hasVoted
                              ? (isEn ? "Voted" : "已投票支持")
                              : (isEn ? "👍 Vote" : "👍 投他一票")}
                          </span>
                          <span className="rounded-full bg-white/20 px-1.5 py-0.2 font-mono text-[11px] leading-tight">
                            {voteInfo.count}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Submit New Proposal */}
      {currentTab === "submit" && (
        <div className="mt-6 max-w-2xl mx-auto">
          <div className="rounded-2xl border border-line-soft bg-surface p-6 sm:p-8 shadow-xs">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-accent uppercase tracking-wider">
              <span>Automated Probe Scout</span>
              <span>·</span>
              <span>{isEn ? "AI Pre-Audit" : "智能探针初审"}</span>
            </div>
            <h2 className="mt-1 font-serif text-[22px] font-bold text-ink">
              {isEn ? "Propose New Source to the Pool" : "推荐新信源至共建池"}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
              {isEn
                ? "Supports scholar blogs, laboratory portals, Substack newsletters, YouTube channels, or standard RSS/Atom feeds. The probe records a score for reference. A low score does not reject the proposal. An administrator decides whether it joins the public catalog."
                : "支持输入学者博客、前沿实验室主页、Substack 专栏、YouTube 频道或 RSS/Atom 订阅源。提交后探针会记录连通情况和评分，分数再低也不会自动驳回。是否加入全站信源，由管理员审核决定。"}
            </p>

            {submitSuccess && (
              <div className="mt-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-ink">
                <div className="flex items-center gap-2 font-semibold text-emerald-700">
                  <IconCheck size={18} />
                  <span>{submitSuccess.message || (isEn ? "Proposal submitted successfully!" : "提案已成功提交！")}</span>
                </div>
                <div className="mt-2 text-[13px] text-ink-2">
                  <p><strong>{isEn ? "Detected Source: " : "检测信源："}</strong>{submitSuccess.proposal.name}</p>
                  <p><strong>{isEn ? "AI Probe Score: " : "AI 探针评分："}</strong>{submitSuccess.proposal.probeScore}/100</p>
                  <p className="mt-1"><strong>{isEn ? "Probe Verdict: " : "探针简评："}</strong>{submitSuccess.proposal.probeSummary}</p>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitSuccess(null);
                      setTab("proposals");
                    }}
                    className="rounded-full bg-emerald-700 px-4 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
                  >
                    {isEn ? "View in Proposals Plaza →" : "前往提案广场查看 →"}
                  </button>
                </div>
              </div>
            )}

            {submitError && (
              <div className="mt-5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3.5 text-[13px] text-rose-700">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmitProposal} className="mt-6 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-ink">
                  {isEn ? "Source URL" : "信源 URL"} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder={isEn ? "https://www.youtube.com/@AndrejKarpathy or https://example.com/feed" : "https://www.youtube.com/@AndrejKarpathy 或 https://example.com/feed"}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/40 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:bg-surface focus:outline-none"
                />
                <p className="mt-1 text-[11.5px] text-ink-4">
                  {isEn
                    ? "Supports YouTube channels, Substack, blog homepages, or standard RSS/Atom feeds. The probe will discover feeds automatically."
                    : "支持 YouTube 频道主页、Substack、博客主页或任何标准 RSS/Atom 源，探针将自动探查 feed。"}
                </p>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-ink">
                  {isEn ? "Source Name (Optional)" : "信源名称（可选）"}
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={isEn ? "Leave blank to let AI Probe parse metadata automatically" : "可留空，AI 探针特工将自动抓取网站元数据解析"}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/40 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-ink">
                  {isEn ? "Recommendation Reason & Core Value" : "推荐理由与核心价值"} <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  placeholder={isEn ? "Explain the author's background, technical depth, and core value for AI researchers or developers..." : "请说明该信源的作者背景、技术深度以及对 AI 行业研究员或开发者的核心参考价值..."}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/40 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-ink">
                  {isEn ? "Your Name / Nickname" : "您的署名 / 昵称"}
                </label>
                <input
                  type="text"
                  value={formSubmitter}
                  onChange={(e) => setFormSubmitter(e.target.value)}
                  placeholder={isEn ? "Community Pioneer" : "社区极客"}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/40 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-full bg-accent py-2.5 text-[13.5px] font-medium text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>{isEn ? "AI Probe Scout inspecting across networks..." : "AI 探针特工正在跨网检测中..."}</span>
                    </span>
                  ) : (
                    <span>{isEn ? "🚀 Run AI Audit & Submit Proposal" : "🚀 启动 AI 探针初审并提交提案"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: Official Active Sources Directory */}
      {currentTab === "official" && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {[
                { key: "all", labelZh: "全部级别", labelEn: "All Tiers" },
                { key: "T1", labelZh: "T1 顶刊实验室", labelEn: "T1 Top Journals" },
                { key: "T1_5", labelZh: "T1.5 顶级学者", labelEn: "T1.5 Scholars" },
                { key: "T2", labelZh: "T2 垂直资讯", labelEn: "T2 Tech Media" },
              ].map((tier) => (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => setOfficialTier(tier.key)}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    officialTier === tier.key
                      ? "bg-ink text-white"
                      : "bg-surface text-ink-3 border border-line-soft hover:border-line"
                  }`}
                >
                  {isEn ? tier.labelEn : tier.labelZh}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <input
                type="text"
                value={officialSearch}
                onChange={(e) => setOfficialSearch(e.target.value)}
                placeholder={isEn ? "Search official sources by name or ID..." : "搜索官方信源名称或ID..."}
                className="w-full rounded-full border border-line bg-surface py-1.5 pl-8 pr-3 text-[12.5px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none"
              />
              <span className="pointer-events-none absolute left-2.5 top-2 text-ink-4">
                <IconSearch size={14} />
              </span>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredOfficialSources.map((source) => {
              const isFollowing = followingSet.has(source.id);
              const isMuted = mutedSet.has(source.id);

              return (
                <div
                  key={source.id}
                  className="rounded-xl border border-line-soft bg-surface p-4 transition-all hover:border-line"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-ink truncate text-[14px]">
                          {source.name}
                        </span>
                        <span className="rounded bg-bg-sunk px-1.5 py-0.2 text-[10px] font-medium text-ink-3">
                          {source.tier}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-ink-4 truncate block mt-0.5">
                        {source.id}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleFollow(source.id)}
                        className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          isFollowing
                            ? "bg-accent text-white"
                            : "bg-surface-2 text-ink-3 hover:text-ink"
                        }`}
                      >
                        {isFollowing ? (isEn ? "Following" : "已关注") : (isEn ? "Follow" : "关注")}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMute(source.id)}
                        className={`rounded-full px-2 py-1 text-[11.5px] font-medium transition-colors ${
                          isMuted
                            ? "bg-rose-600 text-white"
                            : "text-ink-4 hover:text-rose-600"
                        }`}
                      >
                        {isMuted ? (isEn ? "Muted" : "已屏蔽") : (isEn ? "Mute" : "屏蔽")}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11.5px] text-ink-4 border-t border-line-soft pt-2">
                    <span>
                      {isEn ? "Articles: " : "收录文章: "}
                      <span className="font-mono">{source.articleCount || 0}</span>
                      {isEn ? "" : " 篇"}
                    </span>
                    <span>
                      {source.latestArticleAt
                        ? (isEn
                            ? `Active ${new Date(source.latestArticleAt).toLocaleDateString("en-US")}`
                            : `活跃于 ${new Date(source.latestArticleAt).toLocaleDateString("zh-CN")}`)
                        : (isEn ? "Patrolling" : "持续巡检中")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
