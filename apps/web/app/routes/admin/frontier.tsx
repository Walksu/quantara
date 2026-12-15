import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SITE } from "@aihot/industry/site";
import { Link, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { adminGet } from "../../lib/admin.server";
import { AdminError, useAdminMe } from "../../features/admin/action";
import { toast } from "../../features/admin/toast";
import { AdminPage, Badge, Card, Stat } from "../../features/admin/ui";
import { DEFAULT_READING_LISTS, DEFAULT_TOPICS } from "../../features/frontier/types";

interface RubricCheckItem {
  value: boolean;
  evidence: string;
}

interface CandidateRow {
  id: number;
  arxiv_id: string | null;
  issue_date: string;
  title: string;
  authors: string | null;
  affiliations: string | null;
  primary_category?: string | null;
  arxiv_url: string | null;
  pdf_url: string | null;
  github_url: string | null;
  code_url?: string | null;
  hf_model_url?: string | null;
  project_url?: string | null;
  first_page_image_url?: string | null;
  abstract: string | null;
  source_tags: string[];
  hf_upvotes: number;
  hf_rank?: number | null;
  alphaxiv_score?: number;
  x_mentions: number;
  x_handles: string[];
  x_s_tier_hits?: number;
  has_code: boolean;
  is_top_lab: boolean;
  matched_labs: string[];
  layer2_status?: string;
  drop_reason?: string | null;
  signal_score: number;
  rubric_score?: number;
  track_bonus?: number;
  final_score?: number;
  is_fast_track?: boolean;
  fast_track_reason?: string | null;
  has_model_disagreement?: boolean;
  tier_bucket?: string;
  rubric_checks?: Record<string, RubricCheckItem> | null;
  topic_id: string | null;
  topic_hints?: string[] | null;
  reading_list_ids?: string[];
  fact_check_status?: string;
  fact_check_notes?: { issues?: Array<{ claim: string; problem: string }> } | null;
  draft_payload?: {
    titleZh?: string;
    summaryZh?: string;
    curatorTakeZh?: string;
    keyPoints?: Array<{ index: string; leadZh: string; bodyZh: string }>;
    guardWarnings?: string[];
  } | null;
  review_status: "pending" | "approved" | "rejected";
  review_tags?: string[];
  review_note?: string | null;
  published_slug?: string | null;
  is_featured?: boolean;
  issue_order?: string | null;
}

interface OverviewData {
  activeDate: string;
  stage: string;
  counts: {
    total_l1: number;
    top20_l2: number;
    fast_track_s: number;
    shortlist_a: number;
    reserve_b: number;
    approved_l4: number;
    rejected_l4: number;
  };
  calibration: {
    approved_anchors: number;
    rejected_anchors: number;
    published_total: number;
    issue_total: number;
  };
  issues: Array<{
    issue_date: string;
    issue_number: number | null;
    status: string;
    candidate_count: number;
    top15_count: number;
    shortlist_count: number;
    published_count: number;
  }>;
  candidates: CandidateRow[];
  scholars: Array<{
    handle: string;
    display_name: string;
    affiliation: string | null;
    category: string;
    tier?: string;
    weight: number;
    topic_hint?: string | null;
    reading_list_hint?: string | null;
    enabled: boolean;
  }>;
  queueStatus?: FrontierQueueStatus;
}

interface FrontierReviewJobItem {
  id: number;
  candidateId: number | null;
  issueDate: string | null;
  action: "approve" | "batch_approve" | "reject" | "feature" | "rescue" | "labels";
  status: "queued" | "running" | "completed" | "failed";
  error: string | null;
  batchCandidateIds: number[];
}

interface FrontierQueueStatus {
  active: FrontierReviewJobItem[];
  recent: FrontierReviewJobItem[];
  summary: {
    queuedCount: number;
    runningCount: number;
    activeCount: number;
  };
}

const EMPTY_QUEUE: FrontierQueueStatus = {
  active: [],
  recent: [],
  summary: { queuedCount: 0, runningCount: 0, activeCount: 0 },
};

const REJECT_TAGS = ["太水/增量微弱", "Pure Prompt套壳", "评测玩具集", "缺少强基线", "偏垂直CV", "过度包装"];
const PASS_TAGS = ["机制硬核", "强基线消融", "Agent突破", "开源扎实"];

const CHECK_LABELS: Array<{ key: string; label: string }> = [
  { key: "has_strong_baseline", label: "强基线" },
  { key: "has_ablation", label: "消融" },
  { key: "has_quantitative_gain", label: "量化增益" },
  { key: "has_reproducible_artifact", label: "代码/权重" },
  { key: "is_pure_survey_or_opinion", label: "非纯综述", invert: true } as any,
  { key: "is_narrow_vertical_cv_or_domain", label: "非窄垂直", invert: true } as any,
];

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const qs = new URLSearchParams();
  if (url.searchParams.get("issueDate")) qs.set("issueDate", url.searchParams.get("issueDate")!);
  if (url.searchParams.get("stage")) qs.set("stage", url.searchParams.get("stage")!);
  const data = await adminGet<OverviewData>(request, `/api/admin/frontier/overview?${qs.toString()}`);
  return { data };
}

export const meta = () => [{ title: `前沿论文 v2.0 终审台 · ${SITE.nameZh}后台` }];

export default function AdminFrontierPage() {
  const { data } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const me = useAdminMe();
  const revalidator = useRevalidator();

  const [tab, setTab] = useState<string>(searchParams.get("stage") || "fast_track");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [publishedIds, setPublishedIds] = useState<Set<number>>(() => new Set());
  const [rejectedMap, setRejectedMap] = useState<Record<number, { tags: string[]; note: string | null }>>({});
  const [featuredByDate, setFeaturedByDate] = useState<Record<string, number>>({});
  const [optimisticRescuingIds, setOptimisticRescuingIds] = useState<Set<number>>(() => new Set());
  const [draftEdits, setDraftEdits] = useState<Record<number, { topicId: string; lists: string[]; tags: string[]; note: string }>>({});
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [rejectPopoverId, setRejectPopoverId] = useState<number | null>(null);
  const [newScholar, setNewScholar] = useState({ handle: "", displayName: "", affiliation: "" });
  const [runningFunnel, setRunningFunnel] = useState(false);
  const [addingScholar, setAddingScholar] = useState(false);

  const [queueStatus, setQueueStatus] = useState<FrontierQueueStatus>(() => data.queueStatus ?? EMPTY_QUEUE);
  const trackedJobsRef = useRef<Map<number, { action: string; candidateId: number | null; batchIds: number[] }>>(new Map());
  const sinceIdRef = useRef<number>(0);

  const sendCommand = useCallback(
    async <T = unknown>(method: "POST" | "PATCH", path: string, body?: unknown): Promise<T | null> => {
      try {
        const headers: Record<string, string> = { "x-csrf-token": me.csrf };
        if (body !== undefined) headers["content-type"] = "application/json";
        const res = await fetch(path, {
          method,
          credentials: "same-origin",
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (res.status === 401) {
          window.location.href = `/api/auth/login?return=${encodeURIComponent(window.location.pathname)}`;
          return null;
        }
        const text = await res.text();
        const json = text ? JSON.parse(text) : null;
        if (!res.ok) throw new AdminError(res.status, json?.detail ?? `请求失败（${res.status}）`);
        return (json ?? {}) as T;
      } catch (error) {
        const message = error instanceof AdminError ? error.message : "网络错误，请稍后再试";
        toast(message, "error");
        return null;
      }
    },
    [me.csrf],
  );

  // Sync queue snapshot on loader refresh
  useEffect(() => {
    if (data.queueStatus) {
      setQueueStatus(data.queueStatus);
    }
  }, [data.queueStatus]);

  // Prune optimistic overrides once server loader data reflects the committed state
  useEffect(() => {
    setPublishedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set(prev);
      for (const c of data.candidates) {
        if (c.review_status === "approved" && next.has(c.id)) {
          next.delete(c.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setRejectedMap((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const c of data.candidates) {
        if (c.review_status === "rejected" && next[c.id]) {
          delete next[c.id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [data.candidates]);

  const rescuingCandidateIds = useMemo(() => {
    const ids = new Set<number>(optimisticRescuingIds);
    for (const j of queueStatus.active) {
      if (j.action === "rescue" && j.candidateId != null) {
        ids.add(j.candidateId);
      }
    }
    return ids;
  }, [optimisticRescuingIds, queueStatus.active]);

  // Background queue polling ONLY while jobs are queued/running; silently revalidates when work completes.
  useEffect(() => {
    if (queueStatus.summary.activeCount === 0 && trackedJobsRef.current.size === 0) return;

    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/admin/frontier/queue-status?sinceId=${sinceIdRef.current}`, {
          credentials: "same-origin",
        });
        if (!res.ok || stopped) return;
        const nextStatus = (await res.json()) as FrontierQueueStatus;
        if (stopped) return;
        setQueueStatus(nextStatus);

        const activeIds = new Set(nextStatus.active.map((j) => j.id));
        const recentById = new Map(nextStatus.recent.map((j) => [j.id, j]));
        let shouldRevalidate = false;

        // Clear local rescue marker once no active rescue job remains for it
        const activeRescueIds = new Set(
          nextStatus.active.filter((j) => j.action === "rescue" && j.candidateId != null).map((j) => j.candidateId!),
        );
        setOptimisticRescuingIds((prev) => {
          if (prev.size === 0) return prev;
          let changed = false;
          const next = new Set<number>();
          for (const id of prev) {
            if (activeRescueIds.has(id)) next.add(id);
            else changed = true;
          }
          return changed ? next : prev;
        });

        for (const [jobId, meta] of trackedJobsRef.current.entries()) {
          if (activeIds.has(jobId)) continue;
          const done = recentById.get(jobId);
          if (!done) continue;
          trackedJobsRef.current.delete(jobId);

          if (done.status === "failed") {
            toast(`后台队列任务失败（${meta.action}）：${done.error ?? "请稍后重试"}`, "error");
            if (meta.action === "approve" && meta.candidateId != null) {
              setPublishedIds((prev) => {
                const next = new Set(prev);
                next.delete(meta.candidateId!);
                return next;
              });
            } else if (meta.action === "batch_approve" && meta.batchIds.length > 0) {
              setPublishedIds((prev) => {
                const next = new Set(prev);
                for (const id of meta.batchIds) next.delete(id);
                return next;
              });
            } else if (meta.action === "reject" && meta.candidateId != null) {
              setRejectedMap((prev) => {
                const next = { ...prev };
                delete next[meta.candidateId!];
                return next;
              });
            }
          } else {
            if (meta.action === "rescue") {
              toast("后台精读与事实验证已完成", "ok");
              shouldRevalidate = true;
            }
          }
        }

        if (nextStatus.summary.activeCount === 0 && trackedJobsRef.current.size === 0) {
          shouldRevalidate = true;
        }
        if (shouldRevalidate && revalidator.state === "idle") {
          revalidator.revalidate();
        }
      } catch {
        // Ignore transient poll errors; next tick retries
      }
    };

    const timer = setInterval(poll, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [queueStatus.summary.activeCount, revalidator]);

  const trackQueuedJob = useCallback(
    (
      res: { jobId?: number; action?: string; candidateId?: number | null } | null,
      fallbackAction: FrontierReviewJobItem["action"],
      candidateId: number | null,
      batchIds: number[] = [],
    ) => {
      if (!res?.jobId) return;
      const jobId = Number(res.jobId);
      if (sinceIdRef.current === 0 || jobId < sinceIdRef.current) {
        sinceIdRef.current = jobId;
      }
      trackedJobsRef.current.set(jobId, { action: res.action ?? fallbackAction, candidateId, batchIds });
      setQueueStatus((prev) => {
        if (prev.active.some((j) => j.id === jobId)) return prev;
        const item: FrontierReviewJobItem = {
          id: jobId,
          candidateId,
          issueDate: data.activeDate,
          action: (res.action as FrontierReviewJobItem["action"]) ?? fallbackAction,
          status: "queued",
          error: null,
          batchCandidateIds: batchIds,
        };
        const active = [...prev.active, item];
        return {
          ...prev,
          active,
          summary: {
            queuedCount: active.filter((j) => j.status === "queued").length,
            runningCount: active.filter((j) => j.status === "running").length,
            activeCount: active.length,
          },
        };
      });
    },
    [data.activeDate],
  );

  const switchStage = (nextStage: string) => {
    setTab(nextStage);
    setSelectedTopic("all");
    if (nextStage === "scholars") return;
    const next = new URLSearchParams(searchParams);
    next.set("stage", nextStage);
    setSearchParams(next);
  };

  const switchIssueDate = (date: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("issueDate", date);
    setSearchParams(next);
  };

  const getEdit = (c: CandidateRow) =>
    draftEdits[c.id] ?? {
      topicId: c.topic_id || "agents",
      lists: c.reading_list_ids ?? [],
      tags: c.review_tags ?? [],
      note: c.review_note ?? "",
    };

  const patchEdit = (id: number, c: CandidateRow, patch: Partial<{ topicId: string; lists: string[]; tags: string[]; note: string }>) => {
    const cur = getEdit(c);
    const next = { ...cur, ...patch };
    setDraftEdits((prev) => ({ ...prev, [id]: next }));
    return next;
  };

  const persistLabels = async (c: CandidateRow, next: { topicId: string; lists: string[] }) => {
    const out = await sendCommand<{ jobId?: number; action?: string; candidateId?: number | null }>(
      "PATCH",
      `/api/admin/frontier/candidates/${c.id}/labels`,
      { topicId: next.topicId, readingListIds: next.lists },
    );
    trackQueuedJob(out, "labels", c.id);
  };

  const handleTopicChange = (c: CandidateRow, nextTopicId: string) => {
    const next = patchEdit(c.id, c, { topicId: nextTopicId });
    void persistLabels(c, next);
  };

  const toggleTag = (c: CandidateRow, tag: string) => {
    const cur = getEdit(c);
    const exists = cur.tags.includes(tag);
    patchEdit(c.id, c, { tags: exists ? cur.tags.filter((t) => t !== tag) : [...cur.tags, tag] });
  };

  const toggleList = (c: CandidateRow, listId: string) => {
    const cur = getEdit(c);
    const exists = cur.lists.includes(listId);
    const next = patchEdit(c.id, c, { lists: exists ? cur.lists.filter((l) => l !== listId) : [...cur.lists, listId] });
    void persistLabels(c, next);
  };

  const handleRunFunnel = async () => {
    if (runningFunnel) return;
    setRunningFunnel(true);
    try {
      const out = await sendCommand("POST", "/api/admin/frontier/run", {
        issueDate: data.activeDate,
        topLimit: DEFAULT_TOPICS.length * 8,
      });
      if (out) {
        toast(`已完成 ${data.activeDate} v2.0 全部 5 阶段抓取、Checklist 核验与精读生成！`, "ok");
        revalidator.revalidate();
      }
    } finally {
      setRunningFunnel(false);
    }
  };

  const handleApprove = async (c: CandidateRow, featured = false) => {
    const edit = getEdit(c);
    setPublishedIds((prev) => new Set(prev).add(c.id));
    if (featured) {
      setFeaturedByDate((prev) => ({ ...prev, [c.issue_date]: c.id }));
    }
    const out = await sendCommand<{ jobId?: number; action?: string; candidateId?: number | null }>(
      "POST",
      `/api/admin/frontier/candidates/${c.id}/approve`,
      {
        topicId: edit.topicId,
        readingListIds: edit.lists,
        tags: edit.tags.length > 0 ? edit.tags : [PASS_TAGS[0]],
        note: edit.note,
        featured,
      },
    );
    if (out) {
      trackQueuedJob(out, "approve", c.id);
      toast(featured ? `已加入头条发布队列：${c.title}` : `已加入发布队列：${c.title}`, "ok");
    } else {
      setPublishedIds((prev) => {
        const next = new Set(prev);
        next.delete(c.id);
        return next;
      });
    }
  };

  const handleBatchApprove = async (targets: CandidateRow[]) => {
    if (targets.length === 0) return;
    const topicLabel =
      selectedTopic === "all"
        ? "当前视图全部"
        : selectedTopic === "unassigned"
          ? "未进 Stage 4"
          : DEFAULT_TOPICS.find((t) => t.id === selectedTopic)?.labelZh ?? selectedTopic;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`确认一键通过并发布「${topicLabel}」下的 ${targets.length} 篇候选论文？（已自动跳过「已毙掉」和「已发布」论文）`)
    ) {
      return;
    }
    const targetIds = targets.map((t) => t.id);
    setPublishedIds((prev) => {
      const next = new Set(prev);
      for (const id of targetIds) next.add(id);
      return next;
    });
    const items = targets.map((c) => {
      const edit = getEdit(c);
      return {
        id: c.id,
        topicId: edit.topicId,
        readingListIds: edit.lists,
        tags: edit.tags.length > 0 ? edit.tags : [PASS_TAGS[0]],
        note: edit.note,
      };
    });
    const out = await sendCommand<{ jobId?: number; action?: string }>(
      "POST",
      "/api/admin/frontier/batch-approve",
      { items },
    );
    if (out) {
      trackQueuedJob(out, "batch_approve", null, targetIds);
      toast(`已将「${topicLabel}」${targets.length} 篇加入后台发布队列，可继续其他操作`, "ok");
    } else {
      setPublishedIds((prev) => {
        const next = new Set(prev);
        for (const id of targetIds) next.delete(id);
        return next;
      });
    }
  };

  const handleReject = async (c: CandidateRow) => {
    const edit = getEdit(c);
    const noteText = edit.note.trim() || null;
    setRejectPopoverId(null);
    setRejectedMap((prev) => ({ ...prev, [c.id]: { tags: edit.tags, note: noteText } }));
    setPublishedIds((prev) => {
      if (!prev.has(c.id)) return prev;
      const next = new Set(prev);
      next.delete(c.id);
      return next;
    });
    const out = await sendCommand<{ jobId?: number; action?: string; candidateId?: number | null }>(
      "POST",
      `/api/admin/frontier/candidates/${c.id}/reject`,
      { tags: edit.tags, note: edit.note },
    );
    if (out) {
      trackQueuedJob(out, "reject", c.id);
      toast("已毙掉并加入校准记录队列", "ok");
    } else {
      setRejectedMap((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
    }
  };

  const handleRescue = async (c: CandidateRow) => {
    if (rescuingCandidateIds.has(c.id)) {
      toast("该论文已在精读队列中，可继续操作其他论文", "info");
      return;
    }
    setOptimisticRescuingIds((prev) => new Set(prev).add(c.id));
    const out = await sendCommand<{ jobId?: number; action?: string; candidateId?: number | null }>(
      "POST",
      `/api/admin/frontier/candidates/${c.id}/rescue`,
      {},
    );
    if (out) {
      trackQueuedJob(out, "rescue", c.id);
      toast(`已加入后台精读队列：${c.title}`, "ok");
    } else {
      setOptimisticRescuingIds((prev) => {
        const next = new Set(prev);
        next.delete(c.id);
        return next;
      });
    }
  };

  const handleFeature = async (c: CandidateRow) => {
    setFeaturedByDate((prev) => ({ ...prev, [c.issue_date]: c.id }));
    const out = await sendCommand<{ jobId?: number; action?: string; candidateId?: number | null }>(
      "POST",
      `/api/admin/frontier/candidates/${c.id}/feature`,
      {},
    );
    if (out) {
      trackQueuedJob(out, "feature", c.id);
      toast("已加入设为今日头条队列", "ok");
    }
  };

  const handleAddScholar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScholar.handle.trim() || addingScholar) return;
    setAddingScholar(true);
    try {
      const handleClean = newScholar.handle.replace(/^@/, "").trim();
      const out = await sendCommand("POST", "/api/admin/frontier/scholars", {
        handle: newScholar.handle.trim(),
        displayName: newScholar.displayName.trim() || undefined,
        affiliation: newScholar.affiliation.trim() || undefined,
        category: "researcher",
        tier: "A",
        weight: 1.8,
        enabled: true,
      });
      if (out) {
        toast(`已添加学者 @${handleClean}`, "ok");
        setNewScholar({ handle: "", displayName: "", affiliation: "" });
        revalidator.revalidate();
      }
    } finally {
      setAddingScholar(false);
    }
  };

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {queueStatus.summary.activeCount > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 font-mono text-[11px] text-accent">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          后台队列：排队 {queueStatus.summary.queuedCount} · 执行中 {queueStatus.summary.runningCount}
        </span>
      )}
      {data.issues.length > 0 && (
        <select
          value={data.activeDate}
          onChange={(e) => switchIssueDate(e.target.value)}
          className="rounded-control border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink"
        >
          {data.issues.map((iss) => (
            <option key={iss.issue_date} value={iss.issue_date}>
              {iss.issue_date} ({iss.published_count} 篇发布 / {iss.shortlist_count} 候选)
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        disabled={runningFunnel}
        onClick={handleRunFunnel}
        className="cursor-pointer rounded-control bg-accent px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {runningFunnel ? "正在执行 v2.0 流水线..." : "运行今日 v2.0 精选流水线"}
      </button>
    </div>
  );

  return (
    <AdminPage
      title="前沿论文 v2.0 终审台（日刊）"
      subtitle="硬共识 S 级直通 · 6 项二值 Checklist · 双模型分歧标黄 · 三档不硬删 · 独立事实验证。"
      actions={actions}
    >
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Stage 1 召回 / L2 分桶初筛" value={`${data.counts.total_l1} → ${data.counts.top20_l2}`} hint={`日期 ${data.activeDate}（${DEFAULT_TOPICS.length} 类各 ≤ 8）`} />
        <Stat label="S 级直通 · Fast-Track" value={data.counts.fast_track_s} tone="ok" hint="硬共识直通，LLM 无权淘汰" />
        <Stat label="A 级候选 · B 级备用" value={`${data.counts.shortlist_a} · ${data.counts.reserve_b}`} hint="不硬删，随时从 B 级捞回" />
        <Stat
          label="线上已发 · 校准反馈"
          value={`${data.calibration.published_total} 篇 / ${data.calibration.issue_total} 期`}
          hint={`校准样本 +${data.calibration.approved_anchors} / -${data.calibration.rejected_anchors}`}
        />
      </div>

      {/* Stage Filter Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-line-soft pb-3">
        {[
          { id: "fast_track", label: `终审队列 S+A (${data.counts.fast_track_s + data.counts.shortlist_a})` },
          { id: "shortlist", label: `仅 A 级候选 (${data.counts.shortlist_a})` },
          { id: "reserve", label: `B 级折叠备用区 (${data.counts.reserve_b})` },
          { id: "approved", label: `已发布库 (${data.calibration.published_total})` },
          { id: "rejected", label: `驳回校准样本 (${data.calibration.rejected_anchors})` },
          { id: "all", label: `当日 L1 全部 (${data.counts.total_l1})` },
          { id: "scholars", label: `X 学者雷达库 (${data.scholars.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchStage(t.id)}
            className={`cursor-pointer rounded-control px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              tab === t.id ? "bg-ink text-bg" : "text-ink-3 hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "scholars" ? (
        <Card title={`X (Twitter) 核心学者与前沿实验室雷达 (${data.scholars.length})`}>
          <form onSubmit={handleAddScholar} className="mb-5 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="@handle (必填)"
              value={newScholar.handle}
              onChange={(e) => setNewScholar((s) => ({ ...s, handle: e.target.value }))}
              className="rounded-control border border-line bg-bg px-3 py-1.5 text-[13px]"
            />
            <input
              type="text"
              placeholder="学者/实验室名称"
              value={newScholar.displayName}
              onChange={(e) => setNewScholar((s) => ({ ...s, displayName: e.target.value }))}
              className="rounded-control border border-line bg-bg px-3 py-1.5 text-[13px]"
            />
            <input
              type="text"
              placeholder="机构"
              value={newScholar.affiliation}
              onChange={(e) => setNewScholar((s) => ({ ...s, affiliation: e.target.value }))}
              className="rounded-control border border-line bg-bg px-3 py-1.5 text-[13px]"
            />
            <button type="submit" className="cursor-pointer rounded-control bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white">
              + 添加监控账号
            </button>
          </form>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.scholars.map((s) => (
              <div key={s.handle} className="flex items-center justify-between rounded-control border border-line-soft px-3 py-2 text-[12.5px]">
                <div className="min-w-0">
                  <div className="font-medium text-ink truncate">
                    @{s.handle} <span className="text-ink-3 font-normal">· {s.display_name}</span>
                  </div>
                  <div className="text-[11px] text-ink-4 truncate">
                    {s.affiliation || s.category}
                    {s.topic_hint ? ` · ${s.topic_hint}` : ""}
                  </div>
                </div>
                <Badge tone={s.tier === "S" ? "accent" : s.enabled ? "ok" : "muted"}>
                  {s.tier ?? "A"} · {s.weight}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : data.candidates.length === 0 ? (
        <Card>
          <div className="py-12 text-center text-[13.5px] text-ink-3">
            当前分档暂无候选论文。点击右上角「运行今日 v2.0 精选流水线」开始召回、渲染与核验。
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {(() => {
            const topicCounts = new Map<string, number>();
            for (const c of data.candidates) {
              const t = c.topic_id || "unassigned";
              topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
            }
            const unassignedCount = topicCounts.get("unassigned") ?? 0;
            const filteredCandidates =
              selectedTopic === "all"
                ? data.candidates
                : data.candidates.filter((c) => (c.topic_id || "unassigned") === selectedTopic);
            const showBatchPublish = tab !== "rejected" && tab !== "approved" && tab !== "scholars";
            const publishableCandidates = showBatchPublish
              ? filteredCandidates.filter((c) => {
                  if (c.review_status === "rejected" || rejectedMap[c.id] || c.review_status === "approved" || publishedIds.has(c.id)) {
                    return false;
                  }
                  if (tab === "all" && c.layer2_status !== "top_cut") return false;
                  return true;
                })
              : [];

            return (
              <>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-bg-subtle/60 p-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTopic("all")}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                      selectedTopic === "all"
                        ? "bg-accent text-white shadow-xs"
                        : "border border-line bg-bg text-ink-3 hover:text-ink"
                    }`}
                  >
                    全部 ({data.candidates.length})
                  </button>
                  {DEFAULT_TOPICS.map((t) => {
                    const cnt = topicCounts.get(t.id) ?? 0;
                    const active = selectedTopic === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTopic(t.id)}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] transition ${
                          active
                            ? "bg-accent font-medium text-white shadow-xs"
                            : cnt > 0
                              ? "border border-line bg-bg text-ink-2 hover:text-ink"
                              : "border border-line/60 bg-bg/50 text-ink-4 hover:text-ink-3"
                        }`}
                      >
                        {t.index} {t.labelZh} ({cnt})
                      </button>
                    );
                  })}
                  {unassignedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTopic("unassigned")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] transition ${
                        selectedTopic === "unassigned"
                          ? "bg-accent font-medium text-white shadow-xs"
                          : "border border-line bg-bg text-ink-3 hover:text-ink"
                      }`}
                    >
                      未进 Stage 4 ({unassignedCount})
                    </button>
                  )}
                  {showBatchPublish && (
                    <button
                      type="button"
                      disabled={publishableCandidates.length === 0}
                      onClick={() => handleBatchApprove(publishableCandidates)}
                      className="ml-auto cursor-pointer rounded-md bg-ok px-3 py-1 text-[11.5px] font-medium text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {`一键全部通过发布 (${publishableCandidates.length})`}
                    </button>
                  )}
                </div>
                {filteredCandidates.map((c) => {
            const edit = getEdit(c);
            const isExpanded = expandedId === c.id;
            const isRejectOpen = rejectPopoverId === c.id;
            const rejectedInfo = rejectedMap[c.id];
            const isRejected = c.review_status === "rejected" || Boolean(rejectedInfo);
            const isPublished = !isRejected && (c.review_status === "approved" || publishedIds.has(c.id));
            const isRescuing = rescuingCandidateIds.has(c.id);
            const overrideFeaturedId = featuredByDate[c.issue_date];
            const isFeatured = overrideFeaturedId !== undefined ? overrideFeaturedId === c.id : Boolean(c.is_featured);
            const displayRejectTags = rejectedInfo ? rejectedInfo.tags : (c.review_tags ?? []);
            const displayRejectNote = rejectedInfo ? rejectedInfo.note : c.review_note;

            return (
              <Card key={c.id} className="overflow-hidden">
                {/* Compact Left-Thumbnail + Right-Content Row */}
                <div className="flex flex-col gap-4 md:flex-row">
                  {/* Left: PDF First Page Thumbnail + Fact Check Lamp */}
                  <div className="w-full shrink-0 md:w-[155px] space-y-2">
                    <div className="h-[195px] w-full overflow-hidden rounded-control border border-line bg-bg-sunk">
                      {c.first_page_image_url ? (
                        <img
                          src={c.first_page_image_url}
                          alt={c.title}
                          className="h-full w-full object-cover object-top"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full flex-col justify-between p-2.5 text-[10px] text-ink-3">
                          <div className="font-mono text-[9px] text-ink-4">arXiv:{c.arxiv_id}</div>
                          <div className="font-serif text-[11px] font-medium leading-snug text-ink line-clamp-5">{c.title}</div>
                          <div className="font-mono text-[9px] text-ink-4">{c.primary_category || "Preprint"}</div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10.5px]">
                      {c.fact_check_status === "passed" ? (
                        <Badge tone="ok">核查 Passed</Badge>
                      ) : c.fact_check_status === "flagged" ? (
                        <Badge tone="warn">核查 Flagged</Badge>
                      ) : (
                        <Badge tone="muted">待写稿/核查</Badge>
                      )}
                      {c.has_model_disagreement && <Badge tone="warn">双模分歧</Badge>}
                    </div>
                  </div>

                  {/* Middle: Title, Verified Affiliations, Rubric Badges & One-Liner */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      {c.is_fast_track && <Badge tone="ok">S 级直通 · {c.fast_track_reason}</Badge>}
                      {!c.is_fast_track && c.tier_bucket === "shortlist" && <Badge tone="accent">A 级候选</Badge>}
                      {c.tier_bucket === "reserve" && <Badge tone="muted">B 级备用</Badge>}
                      {isPublished && (
                        <Badge tone="ok">{isFeatured ? "★ 今日头条" : `✓ 已发布${c.issue_order ? ` #${c.issue_order}` : ""}`}</Badge>
                      )}
                      {isRejected && <Badge tone="bad">✕ 已毙掉</Badge>}
                      <span className="rounded bg-bg-sunk px-1.5 py-0.5 text-ink">
                        Final {Number(c.final_score ?? c.signal_score).toFixed(1)}
                      </span>
                      <span className="text-ink-3">
                        (Ext {Number(c.signal_score).toFixed(0)} · Rubric {Number(c.rubric_score ?? 0).toFixed(0)}
                        {Number(c.track_bonus ?? 0) > 0 ? ` +${c.track_bonus}` : ""})
                      </span>
                      {(c.source_tags ?? []).map((st) => (
                        <span key={st} className="rounded bg-surface-2 px-1.5 py-0.5 text-ink-3">
                          {st}
                        </span>
                      ))}
                      {c.hf_upvotes > 0 && <span className="text-ink-2">HF 👍{c.hf_upvotes}{c.hf_rank ? ` (#${c.hf_rank})` : ""}</span>}
                      {c.x_mentions > 0 && <span className="text-ink-2">X ×{c.x_mentions} (S:{c.x_s_tier_hits ?? 0})</span>}
                    </div>

                    <div>
                      <h3 className="font-serif text-[17px] font-semibold leading-snug text-ink">
                        {c.title}
                      </h3>
                      {c.draft_payload?.titleZh && (
                        <div className="mt-0.5 text-[14px] font-medium text-ink-2">{c.draft_payload.titleZh}</div>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                        <span className="font-medium text-ink-2">{c.affiliations || "机构待核实"}</span>
                        {c.primary_category && <span className="font-mono text-ink-4">[{c.primary_category}]</span>}
                        {c.arxiv_url && (
                          <a href={c.arxiv_url} target="_blank" rel="noopener noreferrer" className="font-mono text-accent hover:underline">
                            arXiv:{c.arxiv_id} ↗
                          </a>
                        )}
                        {(c.code_url || c.github_url) && (
                          <a href={c.code_url || c.github_url!} target="_blank" rel="noopener noreferrer" className="font-mono text-ok hover:underline">
                            Code ↗
                          </a>
                        )}
                        {c.published_slug && (
                          <Link to={`/frontier/${c.published_slug}`} target="_blank" className="font-mono text-accent hover:underline">
                            前台预览 ↗
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* 6-Boolean Atomic Checklist Strip */}
                    {c.rubric_checks && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5 font-mono text-[10.5px]">
                        {CHECK_LABELS.map((item) => {
                          const ck = c.rubric_checks?.[item.key];
                          if (!ck) return null;
                          const positive = item.key.startsWith("is_") ? !ck.value : ck.value;
                          return (
                            <span
                              key={item.key}
                              title={ck.evidence}
                              className={`rounded px-1.5 py-0.5 ${
                                positive ? "bg-ok/10 text-ok" : "bg-hot/10 text-hot"
                              }`}
                            >
                              {positive ? "✓" : "✕"} {item.label}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Concise One-Liner */}
                    <p className="text-[13px] leading-relaxed text-ink-2">
                      {c.draft_payload?.summaryZh || (c.abstract ?? "").slice(0, 220)}
                    </p>

                    {c.fact_check_status === "flagged" && c.fact_check_notes?.issues?.length ? (
                      <div className="rounded border-l-2 border-amber bg-amber/5 px-2.5 py-1.5 text-[12px] text-ink-2">
                        <strong className="text-amber">事实核查提示：</strong>
                        {c.fact_check_notes.issues[0]!.problem}
                      </div>
                    ) : null}

                    {/* Expandable Full Curator Take, 4 Key Points & Checklist Evidence */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : c.id)}
                        className="cursor-pointer font-mono text-[11px] text-accent hover:underline"
                      >
                        {isExpanded ? "▲ 收起完整精读与原文引证" : "▼ 展开策展人锐评 · 4条量化要点 · Checklist引证"}
                      </button>
                      {isExpanded && (
                        <div className="mt-2 space-y-2 rounded-control border border-line-soft bg-bg p-3 text-[12.5px]">
                          {c.draft_payload?.curatorTakeZh && (
                            <div>
                              <strong className="text-ink">策展人锐评：</strong>
                              <span className="text-ink-2">{c.draft_payload.curatorTakeZh}</span>
                            </div>
                          )}
                          {c.draft_payload?.keyPoints?.map((kp) => (
                            <div key={kp.index} className="text-ink-2">
                              <span className="font-mono text-ink-4 mr-1.5">{kp.index}</span>
                              <strong className="text-ink">{kp.leadZh}</strong> {kp.bodyZh}
                            </div>
                          ))}
                          {c.rubric_checks && (
                            <div className="border-t border-line-soft pt-2 text-[11.5px] text-ink-3 space-y-1">
                              {Object.entries(c.rubric_checks).map(([k, v]) => (
                                <div key={k}>
                                  <span className="font-mono">{k}:</span> {String(v.value)} — {v.evidence}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Compact Action Column (Topic Dropdown + 3 Action Buttons + Reject Popover) */}
                  <div className="flex w-full shrink-0 flex-col justify-between gap-2.5 border-t border-line-soft pt-3 md:w-[250px] md:border-t-0 md:border-l md:pl-4 md:pt-0">
                    <div className="space-y-2">
                      <select
                        value={edit.topicId}
                        onChange={(e) => handleTopicChange(c, e.target.value)}
                        className="block w-full rounded-control border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink"
                      >
                        {DEFAULT_TOPICS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.index} {t.labelEn} · {t.labelZh}
                          </option>
                        ))}
                      </select>

                      <div className="flex flex-wrap gap-1">
                        {DEFAULT_READING_LISTS.map((rl) => {
                          const on = edit.lists.includes(rl.id);
                          return (
                            <button
                              key={rl.id}
                              type="button"
                              onClick={() => toggleList(c, rl.id)}
                              className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10.5px] ${
                                on ? "border-accent bg-accent/10 text-accent" : "border-line text-ink-4 hover:text-ink"
                              }`}
                            >
                              {on ? "✓ " : ""}{rl.labelEn.split(" ")[0]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {isRejected && (
                      <div className="rounded-control border border-hot/30 bg-hot/5 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-hot">驳回原因</div>
                        {displayRejectTags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {displayRejectTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-hot/40 bg-hot/10 px-2 py-0.5 text-[10.5px] font-medium text-hot"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                        {displayRejectNote && (
                          <p className="text-[11.5px] leading-snug text-ink-2 break-words">
                            {displayRejectNote}
                          </p>
                        )}
                        {displayRejectTags.length === 0 && !displayRejectNote && (
                          <p className="text-[11px] text-ink-4">未填写具体驳回备注</p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      {c.tier_bucket === "reserve" && !c.draft_payload && !isPublished && !isRejected && (
                        <button
                          type="button"
                          onClick={() => handleRescue(c)}
                          className="w-full cursor-pointer rounded-control border border-accent bg-accent/10 px-3 py-1.5 text-[12px] font-medium text-accent hover:bg-accent/20"
                        >
                          {isRescuing ? "⏳ 排队精读中..." : "捞回并生成精读"}
                        </button>
                      )}

                      <div className="flex gap-1.5">
                        {isPublished ? (
                          <button
                            type="button"
                            disabled
                            className="flex-1 cursor-default rounded-control border border-ok/40 bg-ok/15 px-2.5 py-1.5 text-[12px] font-medium text-ok"
                          >
                            ✓ 已发布
                          </button>
                        ) : isRejected ? (
                          <button
                            type="button"
                            disabled
                            className="flex-1 cursor-default rounded-control border border-hot/30 bg-hot/10 px-2.5 py-1.5 text-[12px] font-medium text-hot/80"
                          >
                            已毙掉
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApprove(c, false)}
                            className="flex-1 cursor-pointer rounded-control bg-ok px-2.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
                          >
                            通过发布
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRejected}
                          onClick={() => (isPublished ? handleFeature(c) : handleApprove(c, true))}
                          className="cursor-pointer rounded-control border border-accent px-2 py-1.5 text-[12px] font-medium text-accent hover:bg-accent/10 disabled:opacity-50"
                        >
                          {isFeatured ? "已头条" : "头条"}
                        </button>
                        {!isRejected && !isPublished && (
                          <button
                            type="button"
                            onClick={() => setRejectPopoverId(isRejectOpen ? null : c.id)}
                            className="cursor-pointer rounded-control border border-hot/40 px-2 py-1.5 text-[12px] font-medium text-hot hover:bg-hot/10"
                          >
                            毙掉
                          </button>
                        )}
                      </div>

                      {isRejectOpen && (
                        <div className="rounded-control border border-hot/30 bg-hot/5 p-2.5 space-y-2">
                          <div className="text-[11px] font-medium text-hot">快捷标注毙掉原因（回流校准）：</div>
                          <div className="flex flex-wrap gap-1">
                            {REJECT_TAGS.map((tag) => {
                              const on = edit.tags.includes(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => toggleTag(c, tag)}
                                  className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] ${
                                    on ? "border-hot bg-hot text-white" : "border-line bg-surface text-ink-3"
                                  }`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            type="text"
                            placeholder="补充备注（可选）"
                            value={edit.note}
                            onChange={(e) => patchEdit(c.id, c, { note: e.target.value })}
                            className="w-full rounded border border-line bg-surface px-2 py-1 text-[11.5px] text-ink"
                          />
                          <button
                            type="button"
                            onClick={() => handleReject(c)}
                            className="w-full cursor-pointer rounded bg-hot px-2.5 py-1 text-[11.5px] font-medium text-white hover:opacity-90"
                          >
                            确认毙掉并录入样本
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
                {filteredCandidates.length === 0 && (
                  <Card>
                    <div className="py-10 text-center text-[13px] text-ink-3">
                      当前分档的「{DEFAULT_TOPICS.find((t) => t.id === selectedTopic)?.labelZh ?? selectedTopic}」分类下暂无论文，点击「全部」查看其它分类。
                    </div>
                  </Card>
                )}
              </>
            );
          })()}
        </div>
      )}
    </AdminPage>
  );
}
