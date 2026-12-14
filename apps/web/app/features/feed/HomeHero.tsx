// Frameless editorial hero spread matching code_artifact.html:
// 1.55fr lead story (only image on the page + serif medium headline + audio trigger)
// and 1fr right wire column ("还在架上"), divided by 1px hairlines.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { HotStripEntry, TimelineCard } from "@aihot/contracts/site";
import { CATEGORY_LABELS } from "@aihot/contracts/taxonomy";
import { DailyBriefButton } from "../../components/audio/DailyBriefButton";
import { IconClose } from "../../components/icons";
import { CATEGORY_LABELS_EN } from "../../i18n/locale";
import { beijingDate, shortSourceName } from "../../lib/format";
import { homeReadFrom, t } from "../../i18n/messages";
import { useLocale, useLocalize } from "../../i18n/use-locale";
import { useMember } from "../../lib/member";

const VALUE_BANNER_DISMISSED_KEY = "quantara_home_value_banner_dismissed_v1";

const CORE_AI_CATEGORIES = new Set(["ai-models", "infra", "agent", "paper", "ai-products", "embodied"]);
const CORE_AI_TAGS = new Set([
  "模型发布", "论文/研究", "Agent", "编码", "AI编码", "推理", "多模态",
  "数据/训练", "部署/工程", "MCP/工具调用", "评测/基准", "具身智能", "安全/对齐",
  "OpenAI", "Anthropic", "DeepSeek", "DeepMind", "Google", "Meta", "xAI",
  "Hugging Face", "arXiv",
]);
const CORE_AI_PATTERN = /\b(llm|large\s+language\s+model|gpt-?\d|chatgpt|claude|gemini|deepseek|qwen|kimi|llama|mistral|grok|openai|anthropic|deepmind|hugging\s?face|arxiv|agent|agentic|ai\s?coding|coding\s?agent|cursor|claude\s?code|codex|reasoning|inference|vllm|sglang|transformer|diffusion|multimodal|rag|mcp|gpu|tpu|nvidia|blackwell|cuda|vla|embodied|robotics|foundation\s?model|alignment|benchmark|ai\s+model|ai\s+chip)\b|大模型|智能体|推理|算力|论文|多模态|具身/i;
const GENERIC_NON_AI_PATTERN = /\b(dropbear|openssh|openssl|glibc|sudo|systemd|busybox|linux\s+kernel|kernel\s+cve|ssh\s+server|cve-\d{4}-\d+|nginx|apache\s+http|postgres\s+cve|windows\s+patch|firmware\s+update)\b/i;

export function isGenericNonAiNoise(card: TimelineCard): boolean {
  const { item } = card;
  if (item.tags.some((tag) => tag === "非AI/通用工具" || tag === "非AI")) {
    return true;
  }
  const text = `${item.title} ${item.titleEn || ""} ${item.summary || ""} ${item.summaryEn || ""}`;
  if (GENERIC_NON_AI_PATTERN.test(text) && !CORE_AI_PATTERN.test(text) && !CORE_AI_CATEGORIES.has(item.category ?? "")) {
    return true;
  }
  return false;
}

export function isCoreAiLeadCandidate(card: TimelineCard): boolean {
  if (isGenericNonAiNoise(card)) return false;
  const { item } = card;
  if (item.category && CORE_AI_CATEGORIES.has(item.category)) return true;
  if (item.tags.some((tag) => CORE_AI_TAGS.has(tag))) return true;
  const text = `${item.title} ${item.titleEn || ""} ${item.summary || ""} ${item.summaryEn || ""} ${item.source.name}`;
  return CORE_AI_PATTERN.test(text);
}

export function selectHomeLead(cards: TimelineCard[]): { lead: TimelineCard | null; shelfCards: TimelineCard[] } {
  const ranked = [...todayCards(cards)].sort((a, b) => (b.item.score ?? -1) - (a.item.score ?? -1));
  if (ranked.length === 0) return { lead: null, shelfCards: [] };

  const coreLead = ranked.find((c) => isCoreAiLeadCandidate(c));
  const nonNoiseLead = ranked.find((c) => !isGenericNonAiNoise(c));
  const lead = coreLead ?? nonNoiseLead ?? ranked[0]!;

  const remaining = ranked.filter((c) => c.item.id !== lead.item.id);
  const cleanRemaining = remaining.filter((c) => !isGenericNonAiNoise(c));
  const noiseRemaining = remaining.filter((c) => isGenericNonAiNoise(c));
  const shelfCards = [...cleanRemaining, ...noiseRemaining].slice(0, 4);

  return { lead, shelfCards };
}

export function HomeValueBanner() {
  const locale = useLocale();
  const l = useLocalize();
  const { member, loading } = useMember();
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      setDismissed(window.localStorage.getItem(VALUE_BANNER_DISMISSED_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!mounted || loading || member || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(VALUE_BANNER_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label={t(locale, "home.valuePropBadge")}
      className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control border border-line bg-surface-2/70 px-3.5 py-2 text-[12.5px] text-ink-3"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
          {t(locale, "home.valuePropBadge")}
        </span>
        <span className="truncate text-ink-2">
          {t(locale, "home.valuePropTitle")}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <Link
          to={l("/frontier")}
          className="font-medium text-accent transition-opacity hover:opacity-80"
        >
          {t(locale, "home.valuePropFrontier")} →
        </Link>
        <Link
          to={l("/about")}
          className="text-ink-3 transition-colors hover:text-ink"
        >
          {t(locale, "home.valuePropAbout")}
        </Link>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t(locale, "home.valuePropDismiss")}
          title={t(locale, "home.valuePropDismiss")}
          className="grid size-6 place-items-center rounded-full text-ink-4 transition-colors hover:bg-bg-sunk hover:text-ink"
        >
          <IconClose size={13} />
        </button>
      </div>
    </div>
  );
}

function hrefOf(entry: HotStripEntry, l: (path: string) => string): string {
  if (entry.storyPublicId) return l(`/story/${entry.storyPublicId}`);
  if (entry.itemId) return l(`/items/${entry.itemId}`);
  return l("/hot");
}

function todayCards(cards: TimelineCard[]): TimelineCard[] {
  const today = beijingDate(Date.now());
  return cards.filter((c) => beijingDate(c.anchorAt) === today);
}

/** Older loaded items with a high score. Empty when the first page is almost all today. */
export function watchingCards(cards: TimelineCard[]): TimelineCard[] {
  const today = beijingDate(Date.now());
  const older = cards.filter((c) => beijingDate(c.anchorAt) !== today && c.item.score !== null);
  const high = older.filter((c) => (c.item.score ?? 0) >= 85);
  const pool = high.length >= 2 ? high : older.filter((c) => (c.item.score ?? 0) >= 75);
  return [...pool].sort((a, b) => (b.item.score ?? 0) - (a.item.score ?? 0)).slice(0, 4);
}

export function HomeLead({ cards, hot }: { cards: TimelineCard[]; hot: HotStripEntry[] | null; dayCounts?: Record<string, number> }) {
  const locale = useLocale();
  const isEn = locale === "en";
  const l = useLocalize();
  const { lead, shelfCards } = selectHomeLead(cards);
  if (!lead) return null;

  const shelf: Array<{ title: string; to: string; cat?: string; source?: string }> = shelfCards.map((c) => ({
    title: isEn ? (c.item.titleEn || c.item.title) : c.item.title,
    to: l(`/items/${c.item.id}`),
    cat: c.item.category ? ((isEn && CATEGORY_LABELS_EN[c.item.category]) || CATEGORY_LABELS[c.item.category]) : undefined,
    source: shortSourceName(c.item.source.name),
  }));
  const used = new Set([lead.item.title, ...shelf.map((s) => s.title)]);
  for (const entry of hot ?? []) {
    if (shelf.length >= 4) break;
    if (used.has(entry.title)) continue;
    shelf.push({ title: entry.title, to: hrefOf(entry, l), cat: isEn ? "Trending" : "热点追踪" });
    used.add(entry.title);
  }

  const score = lead.item.score === null ? null : Math.round(lead.item.score);
  const leadTitle = isEn ? (lead.item.titleEn || lead.item.title) : lead.item.title;
  const leadSummary = isEn ? (lead.item.summaryEn || lead.item.summary) : lead.item.summary;
  const leadSource = shortSourceName(lead.item.source.name);

  return (
    <section
      className={`grid grid-cols-1 border-b border-line py-8 sm:py-12 ${
        shelf.length > 0 ? "lg:grid-cols-[1.55fr_1fr]" : ""
      }`}
      aria-label={t(locale, "home.lead")}
    >
      {/* Left: Frameless Lead Story */}
      <article className={shelf.length > 0 ? "pb-8 border-b border-line lg:border-b-0 lg:border-r lg:pb-0 lg:pr-12" : "max-w-3xl"}>
        <div className="mb-4 inline-flex items-center gap-2 text-[12px] tracking-[0.06em] text-ink-3">
          <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
          <span>
            {t(locale, "home.lead")}
            {score !== null && ` · ${isEn ? `Score ${score}` : `评分 ${score}`}`}
            {leadSource && ` · ${leadSource}`}
          </span>
        </div>

        <h1 className="mb-4 font-serif text-[26px] font-medium leading-[1.38] tracking-[-0.01em] text-ink sm:text-[32px]">
          <Link to={l(`/items/${lead.item.id}`)} className="transition-colors hover:text-accent">
            {leadTitle}
          </Link>
        </h1>

        {leadSummary && (
          <p className="mb-6 max-w-[62ch] text-[15px] leading-[1.75] text-ink-3">
            {leadSummary}
          </p>
        )}

        {lead.item.thumb && (
          <Link
            to={l(`/items/${lead.item.id}`)}
            className="group mb-6 block aspect-video w-full overflow-hidden rounded bg-bg-sunk"
          >
            <img
              src={lead.item.thumb.url}
              alt=""
              aria-hidden="true"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
            />
          </Link>
        )}

        <div className="flex flex-wrap items-center gap-7">
          <Link
            to={l(`/items/${lead.item.id}`)}
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent transition-opacity hover:opacity-80"
          >
            <span>{score === null ? t(locale, "home.read") : homeReadFrom(locale, score)}</span>
            <span aria-hidden="true">→</span>
          </Link>
          <DailyBriefButton />
        </div>
      </article>

      {/* Right: Still on Shelf (On the Wire) */}
      {shelf.length > 0 && (
        <aside className="flex flex-col pt-8 lg:pl-11 lg:pt-0">
          <div className="mb-2 text-[12px] tracking-[0.08em] text-ink-4">
            {t(locale, "home.stillOnShelf")}
          </div>
          <div className="flex flex-col divide-y divide-line">
            {shelf.map((s) => (
              <article key={s.to + s.title} className="group py-5 last:pb-0">
                <Link to={s.to} className="block">
                  {s.cat && (
                    <div className="mb-1.5 text-[11px] tracking-[0.05em] text-ink-4">
                      {s.cat}
                    </div>
                  )}
                  <h3 className="mb-1.5 font-serif text-[16px] font-medium leading-[1.5] text-ink transition-colors group-hover:text-accent">
                    {s.title}
                  </h3>
                  {s.source && (
                    <div className="text-[12px] text-ink-4">{s.source}</div>
                  )}
                </Link>
              </article>
            ))}
          </div>
        </aside>
      )}
    </section>
  );
}

export function Watching(_props: { cards: TimelineCard[] }) {
  return null;
}
