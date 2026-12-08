// Feed filters: the channel and category row, and search.
import { useEffect, useRef, useState } from "react";
import { Form, Link, useNavigation, useSearchParams } from "react-router";
import { CATEGORY_KEYS, CATEGORY_LABELS, CHANNEL_LABELS, type CategoryKey, type ChannelKey } from "@aihot/contracts/taxonomy";
import { IconClose, IconFilter, IconSearch } from "../../components/icons";
import { PillTabs } from "../../components/ui/Tabs";
import { useLocale, useLocalize, useT } from "../../i18n/use-locale";

/** Same page with some query parameters changed (paging state dropped). */
export function hrefWith(base: string, params: URLSearchParams, patch: Record<string, string | null>) {
  const sp = new URLSearchParams(params);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === "") sp.delete(k);
    else sp.set(k, v);
  }
  sp.delete("page");
  sp.delete("cursor");
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

/**
 * The feed's one filter row (精选 and 全部动态 alike): 全部, 一手, then the categories. One choice at a
 * time: picking 一手 clears the category and picking a category clears 一手. Older 资讯 / X links
 * still filter; the row then shows 全部.
 */
export function CategoryTabs({ base, category, channel = "all", layoutId, size = "md", className = "" }: { base: string; category: CategoryKey | null; channel?: ChannelKey; layoutId: string; size?: "md" | "sm"; className?: string }) {
  const [params] = useSearchParams();
  const l = useLocalize();
  const tr = useT();
  const locale = useLocale();
  const isEn = locale === "en";

  const categoryLabel = (k: CategoryKey) => {
    if (!isEn) return CATEGORY_LABELS[k];
    const map: Record<string, string> = {
      "ai-models": "Models",
      "infra": "Infra/Serving",
      "agent": "Agents",
      "security": "Security",
      "ai-products": "Products",
      "embodied": "Embodied AI",
      "industry": "Industry",
      "paper": "Papers",
      "tip": "Guides",
      "opinion": "Opinions",
      "finance": "Finance",
      "ai-fun": "Fun",
    };
    return map[k] || CATEGORY_LABELS[k];
  };

  const isGithubView = params.get("view") === "github";

  const items = [
    { key: "all", label: tr("chrome.filterAll") || (isEn ? "All" : "全部"), to: l(hrefWith(base, params, { category: null, channel: null, view: null })) },
    { key: "firstParty", label: isEn ? "First-Party" : CHANNEL_LABELS.firstParty, to: l(hrefWith(base, params, { category: null, channel: "firstParty", view: null })) },
    ...CATEGORY_KEYS.map((k) => ({ key: k, label: categoryLabel(k), to: l(hrefWith(base, params, { category: k, channel: null, view: null })) })),
    { key: "x", label: isEn ? "X Feeds" : (tr("chrome.filterX") || "X 动态"), to: l(hrefWith("/all", params, { category: null, channel: "x", view: null })) },
    ...(base === "/all" ? [{ key: "github", label: "Github Trending", to: l(hrefWith("/all", params, { category: null, channel: null, view: "github" })) }] : []),
  ];
  const active = isGithubView ? "github" : channel === "firstParty" ? "firstParty" : channel === "x" ? "x" : (category ?? "all");
  return <PillTabs items={items} active={active} layoutId={layoutId} label={tr("chrome.filter")} size={size} className={className} />;
}

/**
 * Secondary multi-dimensional filter bar: Quality score threshold, time window, and quick focus tags.
 * Follows Quantara's clean, minimalist ink/grayscale aesthetic.
 */
export function SecondaryFilterBar({
  base = "/all",
  minScore,
  sinceDays,
  tag,
  className = "",
}: {
  base?: string;
  minScore?: number | null;
  sinceDays?: number | null;
  tag?: string | null;
  className?: string;
}) {
  const [params] = useSearchParams();
  const l = useLocalize();
  const locale = useLocale();
  const isEn = locale === "en";
  const [open, setOpen] = useState(Boolean(minScore || sinceDays || tag));

  const activeFiltersCount = (minScore ? 1 : 0) + (sinceDays ? 1 : 0) + (tag ? 1 : 0);

  const scoreOptions = [
    { label: isEn ? "All Scores" : "全部质量", value: null },
    { label: isEn ? "≥80 Top" : "≥80 重磅突破", value: "80" },
    { label: isEn ? "≥70 Deep" : "≥70 深度优选", value: "70" },
    { label: isEn ? "≥60 Recommended" : "≥60 推荐精选", value: "60" },
  ];

  const timeOptions = [
    { label: isEn ? "All Time" : "全部时间", value: null },
    { label: isEn ? "24 Hours" : "24小时内", value: "1" },
    { label: isEn ? "3 Days" : "近 3 天", value: "3" },
    { label: isEn ? "7 Days" : "近 7 天", value: "7" },
    { label: isEn ? "30 Days" : "近 30 天", value: "30" },
  ];

  const quickTags = [
    "Agent", "开源/仓库", "推理", "安全/对齐", "评测/基准", "RAG", "具身智能", "金融科技",
  ];

  return (
    <div className={`text-[12.5px] ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition-colors ${
            activeFiltersCount > 0
              ? "bg-ink text-surface shadow-xs"
              : "border border-line-soft text-ink-3 hover:border-line-1 hover:text-ink bg-surface/80"
          }`}
        >
          <IconFilter size={13} className="shrink-0" />
          <span>{isEn ? "Advanced Filter" : "高级组合筛选"}</span>
          {activeFiltersCount > 0 && (
            <span className="rounded-full bg-surface/20 px-1.5 text-[11px] font-semibold text-surface">
              {activeFiltersCount}
            </span>
          )}
        </button>

        {activeFiltersCount > 0 && (
          <Link
            to={l(hrefWith(base, params, { minScore: null, sinceDays: null, tag: null }))}
            className="inline-flex items-center gap-1 text-[12px] text-ink-4 hover:text-ink transition-colors"
          >
            <IconClose size={12} />
            <span>{isEn ? "Clear filters" : "重置筛选"}</span>
          </Link>
        )}
      </div>

      {open && (
        <div className="mt-2.5 space-y-2 rounded-2xl border border-line-soft bg-bg-sunk/30 p-3 backdrop-blur-xs transition-all">
          {/* Quality score row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 shrink-0 text-ink-4 font-medium">{isEn ? "Quality:" : "质量分级:"}</span>
            <div className="flex flex-wrap items-center gap-1">
              {scoreOptions.map((opt) => {
                const active = (minScore ? String(minScore) : null) === opt.value;
                return (
                  <Link
                    key={opt.label}
                    to={l(hrefWith(base, params, { minScore: opt.value }))}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      active
                        ? "bg-ink font-semibold text-surface"
                        : "text-ink-3 hover:text-ink bg-surface border border-line-soft hover:border-line-1"
                    }`}
                  >
                    {opt.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Time window row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 shrink-0 text-ink-4 font-medium">{isEn ? "Time:" : "时间窗口:"}</span>
            <div className="flex flex-wrap items-center gap-1">
              {timeOptions.map((opt) => {
                const active = (sinceDays ? String(sinceDays) : null) === opt.value;
                return (
                  <Link
                    key={opt.label}
                    to={l(hrefWith(base, params, { sinceDays: opt.value }))}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      active
                        ? "bg-ink font-semibold text-surface"
                        : "text-ink-3 hover:text-ink bg-surface border border-line-soft hover:border-line-1"
                    }`}
                  >
                    {opt.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Quick Focus Tags row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 shrink-0 text-ink-4 font-medium">{isEn ? "Topics:" : "热门标签:"}</span>
            <div className="flex flex-wrap items-center gap-1">
              {quickTags.map((t) => {
                const active = tag === t;
                return (
                  <Link
                    key={t}
                    to={l(hrefWith(base, params, { tag: active ? null : t }))}
                    className={`rounded-full px-2 py-0.5 transition-colors ${
                      active
                        ? "bg-ink font-semibold text-surface"
                        : "text-ink-3 hover:text-ink bg-surface border border-line-soft hover:border-line-1"
                    }`}
                  >
                    #{t}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function useSlashFocus(ref: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement)?.isContentEditable)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ref]);
}

/**
 * Search field (GET /all?q=…). Desktop ("track"): at the end of the filter row as the same grey track,
 * at the height of md tabs, with a "/" hint. Phones ("bar"): full width with a separate 搜索 button.
 */
export function SearchField({ action = "/all", defaultValue = "", keep = {}, variant = "track", autoFocus = false }: { action?: string; defaultValue?: string; keep?: Record<string, string | null>; variant?: "track" | "bar"; autoFocus?: boolean }) {
  const [value, setValue] = useState(defaultValue);
  const navigation = useNavigation();
  const l = useLocalize();
  const tr = useT();
  const dest = l(action);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setValue(defaultValue), [defaultValue]);
  useSlashFocus(inputRef);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);
  const searching = navigation.state === "loading" && navigation.location?.pathname === dest && !!new URLSearchParams(navigation.location.search).get("q");
  const hidden = Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null));

  if (variant === "bar") {
    return (
      <Form method="get" action={dest} role="search" className="flex gap-2">
        {hidden}
        <label className="relative flex-1">
          <span className="sr-only">{tr("chrome.searchLabel")}</span>
          <IconSearch size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input
            ref={inputRef}
            name="q"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={tr("chrome.searchPlaceholder")}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="search"
            className="h-11 w-full rounded-full border border-line-strong bg-surface pl-10 pr-9 text-base text-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-4 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
          />
          {value && (
            <button type="button" aria-label={tr("chrome.searchClear")} onClick={() => { setValue(""); inputRef.current?.focus(); }} className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-4">
              <IconClose size={15} />
            </button>
          )}
        </label>
        <button type="submit" className={`h-11 shrink-0 rounded-full bg-accent px-5 text-[14.5px] font-semibold text-accent-contrast transition-[background-color,transform] active:scale-[0.98] ${searching ? "opacity-60" : ""}`}>
          {tr("chrome.searchSubmit")}
        </button>
      </Form>
    );
  }

  return (
    <Form method="get" action={dest} role="search" className="group relative w-full shrink-0 lg:w-60">
      {hidden}
      <label htmlFor="site-search" className="sr-only">
        {tr("chrome.searchLabel")}
      </label>
      <IconSearch size={16} className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${searching ? "text-accent" : "text-ink-4 group-focus-within:text-ink-3"}`} />
      <input
        ref={inputRef}
        id="site-search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={tr("chrome.searchPlaceholder")}
        maxLength={200}
        autoComplete="off"
        className="h-[42px] w-full rounded-full bg-bg-sunk pl-10 pr-10 text-[14px] text-ink outline-none ring-1 ring-inset ring-line-soft transition-[background-color,box-shadow] placeholder:text-ink-4 hover:ring-line-strong focus:bg-surface focus:shadow-[0_0_0_3px_var(--accent-soft)] focus:ring-accent dark:bg-bg-muted/60 dark:focus:bg-surface"
      />
      {value ? (
        <button
          type="button"
          aria-label={tr("chrome.searchClear")}
          onClick={() => {
            setValue("");
            inputRef.current?.focus();
          }}
          className="absolute right-3 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-ink-4 transition-colors hover:bg-bg-sunk hover:text-ink"
        >
          <IconClose size={13} />
        </button>
      ) : (
        <kbd className="mono pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-mark border border-line-strong bg-surface px-1.5 text-[10.5px] leading-4 text-ink-4 lg:block">/</kbd>
      )}
    </Form>
  );
}

/** Mobile home: the search icon at the end of the category row opens search on 全部动态. */
export function SearchIconLink() {
  const l = useLocalize();
  const tr = useT();
  return (
    <Link to={l("/all?search=1")} aria-label={tr("chrome.search")} className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-bg-sunk hover:text-ink">
      <IconSearch size={19} />
    </Link>
  );
}
