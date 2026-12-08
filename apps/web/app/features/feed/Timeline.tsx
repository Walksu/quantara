// The day-grouped feed (精选 home, topics): a time rail with cards on desktop, dated rows under grey
// day bars on phones. Keeps its place across back navigation and loads further pages. There is no
// "new items" prompt: readers refresh for the latest head (feedback #1199).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigation } from "react-router";
import { Collapse } from "../../components/ui/Presence";
import type { TimelineCard, TimelineFilters, TimelineResponse } from "@aihot/contracts/site";
import { FeedItem } from "./FeedItem";
import { IconChevronDown, IconList } from "../../components/icons";
import { RingMark } from "../../components/Logo";
import { EmptyState } from "../../components/ui/Page";
import { beijingDate, beijingWeekday } from "../../lib/format";
import { markRead, useReadSet } from "../../lib/local-state";
import { isHydrated, isReload, markHydrated, readSnapshot, restoreAnchor, saveSnapshot } from "./restore";
import { useSourcePreferences } from "../../lib/source-preferences";
import { useLocale } from "../../i18n/use-locale";

const AUTO_BATCHES = 3;

interface ListState {
  cards: TimelineCard[];
  nextCursor: string | null;
  dayCounts: Record<string, number>;
  collapsed: string[];
  batches: number;
}

function filterQuery(f: TimelineFilters, extra: Record<string, string | number | null | undefined> = {}, locale?: string) {
  const sp = new URLSearchParams();
  if (f.channel !== "all") sp.set("channel", f.channel);
  if (f.category) sp.set("category", f.category);
  if (f.tag) sp.set("tag", f.tag);
  if (f.topic) sp.set("topic", f.topic);
  if (locale && locale !== "zh") sp.set("locale", locale);
  for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined && v !== "") sp.set(k, String(v));
  return sp.toString();
}

function fromResponse(r: TimelineResponse): ListState {
  return { cards: r.cards, nextCursor: r.nextCursor, dayCounts: r.dayCounts, collapsed: [], batches: 1 };
}

const WEEKDAY_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Sticky day line. */
export function DayHeader({ day, today, count, collapsed, onToggle }: { day: string; today: string; count: number | null; collapsed?: boolean; onToggle?: () => void }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const [, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = isEn ? `${MONTH_EN[m - 1] ?? m} ${d}` : `${m}月${d}日`;
  const dayIdx = new Date(`${day}T12:00:00+08:00`).getUTCDay();
  const weekday = isEn ? (WEEKDAY_EN[dayIdx] ?? "") : beijingWeekday(day);
  const todayWord = isEn ? "Today" : "今天";
  const headingText = day === today ? `${date} · ${todayWord}` : date;
  return (
    <div className="sticky top-16 z-20 -mx-4 border-b border-line bg-bg/95 px-4 backdrop-blur lg:mx-0 lg:px-0">
      <div className="flex h-12 items-baseline justify-between gap-3 pt-3">
        <div className="flex items-baseline gap-2.5">
          {onToggle ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={!collapsed}
              className="whitespace-nowrap text-left font-serif text-[20px] font-medium leading-none text-ink transition-colors hover:text-accent"
            >
              {headingText}
            </button>
          ) : (
            <time dateTime={day} className="whitespace-nowrap text-left font-serif text-[20px] font-medium leading-none text-ink">
              {headingText}
            </time>
          )}
          <span className="text-[13px] text-ink-4">
            {weekday}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {count !== null && (
            <span className="text-[13px] text-ink-4">
              {isEn ? (
                <>
                  <span className="num">{count}</span> {count === 1 ? "item" : "items"}
                </>
              ) : (
                <>
                  显示 <span className="num">{count}</span> 条
                </>
              )}
            </span>
          )}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={!collapsed}
              aria-label={isEn ? (collapsed ? `Expand ${date}` : `Collapse ${date}`) : (collapsed ? `展开${date}` : `收起${date}`)}
              className="grid size-6 place-items-center rounded-full text-ink-4 transition-colors hover:bg-bg-sunk hover:text-ink"
            >
              <IconChevronDown size={14} className={`transition-transform duration-200 ${collapsed ? "-rotate-90" : ""}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * One dated slot: clean 1px hairline row matching code_artifact.html.
 */
export function TimelineSlot({ at: _at, children, fresh = false, delay = 0, dataKey }: { at?: string; children: React.ReactNode; fresh?: boolean; delay?: number; dataKey?: string }) {
  return (
    <li
      data-card-key={dataKey}
      className={`group/slot border-b border-line last:border-b-0 ${fresh ? "animate-fade-up" : ""}`}
      style={fresh ? { animationDelay: `${delay}ms` } : undefined}
    >
      <div className="min-w-0">
        {children}
      </div>
    </li>
  );
}

export function Timeline({
  initial,
  filters,
  feedMode: controlledFeedMode,
  onFeedModeChange,
  hideFilterBar = false,
}: {
  initial: TimelineResponse;
  filters: TimelineFilters;
  feedMode?: "all" | "following";
  onFeedModeChange?: (mode: "all" | "following") => void;
  hideFilterBar?: boolean;
}) {
  const locale = useLocale();
  const location = useLocation();
  const navigation = useNavigation();
  const readSet = useReadSet();
  const historyKey = location.key;

  // Back navigation (client side): restore synchronously from the snapshot. A full reload restores
  // after hydration so the first client render matches the server HTML.
  const [state, setState] = useState<ListState>(() => {
    if (isHydrated()) {
      const snap = readSnapshot<ListState>(historyKey);
      if (snap && snap.data.cards.length > 0) return snap.data;
    }
    return fromResponse(initial);
  });
  const restoredRef = useRef(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [freshKeys, setFreshKeys] = useState<Set<string>>(() => new Set());
  const stateRef = useRef(state);
  stateRef.current = state;

  // Filters (i.e. the loader data) changed. A page still loading for the old filters is cancelled, and a
  // response that arrives anyway is dropped (it belongs to another list and cursor). Back or forward to a
  // filter already visited restores what that history entry had loaded and folded; a new one starts over.
  const filterKey = filterQuery(filters, {}, locale);
  const lastFilterKey = useRef(filterKey);
  const pageRequest = useRef<AbortController | null>(null);
  useEffect(() => () => pageRequest.current?.abort(), []);
  useLayoutEffect(() => {
    if (lastFilterKey.current !== filterKey) {
      lastFilterKey.current = filterKey;
      pageRequest.current?.abort();
      pageRequest.current = null;
      setLoadingMore(false);
      const snap = readSnapshot<ListState>(historyKey);
      if (snap && snap.data.cards.length > 0) {
        setState(snap.data);
        restoreAnchor(snap.anchor, snap.scrollY);
      } else {
        setState(fromResponse(initial));
      }
    }
  }, [filterKey, initial, historyKey]);

  useLayoutEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const snap = readSnapshot<ListState>(historyKey);
    if (!isHydrated()) {
      markHydrated();
      // A full load keeps the server's fresh list when the reader reloaded; after a back/forward
      // that reloaded the document, it restores the saved list and position.
      if (snap && snap.data.cards.length > 0 && !isReload()) {
        setState(snap.data);
        requestAnimationFrame(() => restoreAnchor(snap.anchor, snap.scrollY));
      }
      return;
    }
    if (snap && snap.data.cards.length > 0) restoreAnchor(snap.anchor, snap.scrollY);
  }, [historyKey]);

  // Save the snapshot whenever we leave this history entry.
  useEffect(() => {
    if (navigation.state === "loading" && navigation.location && navigation.location.key !== historyKey) {
      saveSnapshot(historyKey, stateRef.current);
    }
  }, [navigation.state, navigation.location, historyKey]);
  useEffect(() => {
    const save = () => saveSnapshot(historyKey, stateRef.current);
    const onHide = () => saveSnapshot(historyKey, stateRef.current, "[data-card-key]", true);
    // A prefetched navigation can commit without a loading render. Capture its anchor before the
    // router replaces the list; modifiers/new tabs leave this history entry in place.
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const to = new URL(link.href, window.location.href);
      if (to.origin === window.location.origin && to.pathname + to.search !== window.location.pathname + window.location.search) save();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", save);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", save);
      window.removeEventListener("pagehide", onHide);
    };
  }, [historyKey]);

  const loadMore = useCallback(async () => {
    const s = stateRef.current;
    if (!s.nextCursor || pageRequest.current) return;
    const key = filterQuery(filters, {}, locale);
    const controller = new AbortController();
    pageRequest.current = controller;
    const current = () => lastFilterKey.current === key && !controller.signal.aborted;
    setLoadingMore(true);
    setLoadError(false);
    try {
      const res = await fetch(`/api/site/timeline?${filterQuery(filters, { cursor: s.nextCursor }, locale)}`, { signal: controller.signal });
      if (res.status === 400) {
        // Cursor no longer fits: start over from the head.
        const head = await fetch(`/api/site/timeline?${key}`, { signal: controller.signal });
        if (head.ok && current()) setState(fromResponse((await head.json()) as TimelineResponse));
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as TimelineResponse;
      if (!current()) return;
      setState((prev) => {
        const seen = new Set(prev.cards.map((c) => c.key));
        const added = page.cards.filter((c) => !seen.has(c.key));
        setFreshKeys(new Set(added.map((c) => c.key)));
        return {
          ...prev,
          cards: [...prev.cards, ...added],
          nextCursor: page.nextCursor,
          dayCounts: { ...prev.dayCounts, ...page.dayCounts },
          batches: prev.batches + 1,
        };
      });
    } catch {
      if (current()) setLoadError(true);
    } finally {
      if (pageRequest.current === controller) {
        pageRequest.current = null;
        setLoadingMore(false);
      }
    }
  }, [filters]);

  // Auto-load a few batches when the sentinel nears the viewport, then hand over to a button.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !state.nextCursor || state.batches >= AUTO_BATCHES) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadMore();
    }, { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [state.nextCursor, state.batches, loadMore]);

  const { followingSet, mutedSet, followingCount, openDrawer } = useSourcePreferences();
  const [internalFeedMode, setInternalFeedMode] = useState<"all" | "following">("all");
  const feedMode = controlledFeedMode ?? internalFeedMode;
  const setFeedMode = onFeedModeChange ?? setInternalFeedMode;

  const displayCards = useMemo(() => {
    return state.cards.filter((c) => {
      const srcId = c.item.source?.id;
      if (!srcId) return feedMode === "all";
      if (mutedSet.has(srcId)) return false;
      if (feedMode === "following") {
        return followingSet.has(srcId);
      }
      return true;
    });
  }, [state.cards, feedMode, mutedSet, followingSet]);

  const today = beijingDate(Date.now());
  const days = useMemo(() => {
    const out: Array<{ day: string; cards: TimelineCard[] }> = [];
    for (const c of displayCards) {
      const d = beijingDate(c.anchorAt);
      const last = out[out.length - 1];
      if (last && last.day === d) last.cards.push(c);
      else out.push({ day: d, cards: [c] });
    }
    return out;
  }, [displayCards]);

  const toggleDay = (day: string) =>
    setState((s) => ({ ...s, collapsed: s.collapsed.includes(day) ? s.collapsed.filter((d) => d !== day) : [...s.collapsed, day] }));

  let order = 0;
  return (
    <div className="relative">
      {/* Feed Filter Bar: clean underline tabs */}
      {!hideFilterBar && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-line text-[13.5px]">
          <div className="-mb-px flex items-center gap-6">
            <button
              type="button"
              onClick={() => setFeedMode("all")}
              className={`border-b-[1.5px] py-2.5 transition-colors ${
                feedMode === "all"
                  ? "border-accent font-medium text-ink"
                  : "border-transparent text-ink-4 hover:text-ink-3"
              }`}
            >
              全网精选
            </button>
            <button
              type="button"
              onClick={() => setFeedMode("following")}
              className={`flex items-center gap-1.5 border-b-[1.5px] py-2.5 transition-colors ${
                feedMode === "following"
                  ? "border-accent font-medium text-ink"
                  : "border-transparent text-ink-4 hover:text-ink-3"
              }`}
            >
              <span>我的关注</span>
              {followingCount > 0 && (
                <span className="num text-[11px] text-ink-4">
                  {followingCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={openDrawer}
            className="inline-flex items-center gap-1.5 py-2 text-[12.5px] text-ink-3 transition-colors hover:text-ink"
          >
            <span>信源订阅管理</span>
          </button>
        </div>
      )}

      {feedMode === "all" && days.length === 0 && (
        <EmptyState title="这个筛选下还没有精选内容">换个类别看看，或者去全部动态里找找。</EmptyState>
      )}

      {feedMode === "following" && followingCount === 0 && (
        <div className="my-8 rounded-2xl border border-dashed border-line-strong bg-bg-sunk/20 p-8 text-center">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-surface text-ink-4 border border-line-soft">
            <IconList size={18} />
          </div>
          <h3 className="mb-1 font-serif text-[17px] font-bold text-ink">你还没有关注任何信源</h3>
          <p className="mx-auto mb-5 max-w-sm text-[13px] leading-relaxed text-ink-4">
            系统已汇集 250+ 家顶尖 AI 实验室、领军大厂与学术顶会官方源。自主挑选你感兴趣的信源，打造定制私人 Timeline。
          </p>
          <button
            type="button"
            onClick={openDrawer}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-[13px] font-medium text-white shadow-sm transition-transform active:scale-95 hover:opacity-90"
          >
            <span>挑选关注信源</span>
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}

      {feedMode === "following" && followingCount > 0 && days.length === 0 && (
        <div className="my-8 rounded-2xl border border-line-soft bg-bg-sunk/20 p-8 text-center">
          <div className="mb-2 text-3xl">🔍</div>
          <h3 className="mb-1 font-serif text-[17px] font-bold text-ink">关注信源在当前流中暂无内容</h3>
          <p className="mx-auto mb-5 max-w-md text-[13px] leading-relaxed text-ink-4">
            你已关注了 {followingCount} 个信源，但当前载入的内容中暂无匹配项。可尝试向下加载更早内容，或关注更多信源。
          </p>
          <div className="flex items-center justify-center gap-3">
            {state.nextCursor && (
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded-full border border-line-strong bg-surface px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-sunk"
              >
                {loadingMore ? "正在检索..." : "加载更早动态"}
              </button>
            )}
            <button
              type="button"
              onClick={openDrawer}
              className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-surface hover:opacity-90"
            >
              调整关注信源
            </button>
          </div>
        </div>
      )}

      {days.map(({ day, cards }) => {
        const collapsed = state.collapsed.includes(day);
        const count = feedMode === "all" ? (state.dayCounts[day] ?? cards.length) : cards.length;
        return (
          <section key={day} aria-label={day} className="lg:mb-1">
            <DayHeader day={day} today={today} count={count} collapsed={collapsed} onToggle={() => toggleDay(day)} />
            <Collapse open={!collapsed}>
                <ol className="lg:pt-1">
                  {cards.map((c) => {
                    const fresh = freshKeys.has(c.key);
                    const delay = fresh ? Math.min(order++, 10) * 40 : 0;
                    return (
                      <TimelineSlot key={c.key} dataKey={c.key} at={c.anchorAt} fresh={fresh} delay={delay}>
                        <FeedItem item={c.item} group={c.group} filters={filters} read={readSet.has(c.item.id)} onOpen={markRead} />
                      </TimelineSlot>
                    );
                  })}
                </ol>
            </Collapse>
          </section>
        );
      })}

      <div ref={sentinel} aria-hidden="true" />
      <FeedEnd loading={loadingMore} error={loadError} hasMore={!!state.nextCursor} manual={state.batches >= AUTO_BATCHES} empty={displayCards.length === 0} onMore={loadMore} />
    </div>
  );
}

/** The foot of a paged list: loading, retry, "加载更多" after a few automatic pages, or the end. */
export function FeedEnd({ loading, error, hasMore, manual, empty, onMore }: { loading: boolean; error: boolean; hasMore: boolean; manual: boolean; empty: boolean; onMore: () => void }) {
  return (
    <div className="flex justify-center py-6">
      {loading ? (
        <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-4">
          <RingMark className="size-4 text-accent" spinning /> 正在加载
        </span>
      ) : error ? (
        <button type="button" onClick={onMore} className="h-9 rounded-full border border-hot/30 px-4 text-[13px] text-hot hover:bg-hot-soft">
          加载失败，点此重试
        </button>
      ) : hasMore ? (
        manual && (
          <button type="button" onClick={onMore} className="h-9 rounded-full border border-line-strong bg-surface px-5 text-[13px] font-medium text-ink-2 transition-colors hover:border-ink-4 hover:text-ink">
            加载更多
          </button>
        )
      ) : (
        !empty && <span className="text-[12px] text-ink-4">已经到底了</span>
      )}
    </div>
  );
}
