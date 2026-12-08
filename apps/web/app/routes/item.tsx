import { SITE, withSubject } from "@aihot/industry/site";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import type { Route } from "./+types/item";
import type { SiteItemDetail } from "@aihot/contracts/site";
import type { ProductInsightSummary } from "@aihot/contracts/products";
import { apiGet, loadOr404 } from "../lib/api.server";
import { articleLd, breadcrumbLd, pageMeta, siteUrl, titled } from "../lib/seo";
import { fullDateTime, relativeTime } from "../lib/format";
import { markRead } from "../lib/local-state";
import { SelectedBadge } from "../components/ui/Badge";
import { ScoreLabel } from "../components/ui/Score";
import { PillTabs } from "../components/ui/Tabs";
import { ArticleLayout, RailSection } from "../components/ui/Page";
import { Menu, MenuItem } from "../components/ui/Menu";
import { StarButton } from "../features/feed/parts";
import { GroupSources } from "../features/feed/ReadingGroup";
import { StoryFollowups } from "../features/item/StoryFollowups";
import { MediaGallery } from "../features/item/MediaGallery";
import { QuotedPost } from "../features/item/QuotedPost";
import { IconArrowLeft, IconCopy, IconDownload, IconExternal, IconImage, IconMenu, IconSearch, IconShare } from "../components/icons";
import { ArticleAudioPlayer } from "../components/audio/ArticleAudioPlayer";
import { useAudio } from "../components/audio/AudioContext";
import { PrimarySourceCard } from "../components/source/PrimarySourceCard";
import { useLocale, useLocalize } from "../i18n/use-locale";
import { localeFromPathname } from "../i18n/routing";
import { TAG_LABELS_EN } from "../i18n/locale";

const PosterSheet = lazy(() => import("../features/item/PosterSheet"));

export async function loader({ params, request }: Route.LoaderArgs) {
  const item = await loadOr404<SiteItemDetail>(`/api/site/items/${encodeURIComponent(params.id)}`, { signal: request.signal, request });

  let relatedProducts: ProductInsightSummary[] = [];
  try {
    const tagsParam = (item.tags || []).slice(0, 5).join(",");
    const qParam = (item.title || "").slice(0, 40);
    const res = await apiGet<{ items: ProductInsightSummary[] }>(
      `/api/site/products/related?tags=${encodeURIComponent(tagsParam)}&q=${encodeURIComponent(qParam)}&limit=2`,
      { signal: request.signal }
    );
    relatedProducts = res.items || [];
  } catch {
    // Non-blocking fallback
  }

  return { item, relatedProducts };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location?: { pathname: string } } = {} as any) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  if (!loaderData) return [{ title: titled(isEn ? "Content Not Found" : "内容不存在") }, { name: "robots", content: "noindex" }];
  const { item } = loaderData;
  const locale = isEn ? "en" : "zh";
  const itemPath = isEn ? `/en/items/${item.id}` : `/items/${item.id}`;
  const displayTitle = isEn && item.titleEn?.trim() ? item.titleEn.trim() : item.title;
  const displaySummary = isEn && item.summaryEn?.trim() ? item.summaryEn.trim() : (item.summary ?? undefined);
  const firstMediaImage = item.media?.find((m: any) => m.type === "image" && m.url)?.url;
  const ogImage = firstMediaImage || `/og/items/${item.id}.png`;

  return pageMeta({
    title: displayTitle,
    description: displaySummary,
    path: itemPath,
    image: ogImage,
    type: "article",
    noindex: !item.indexable,
    locale,
    jsonLd: [
      breadcrumbLd([
        { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
        { name: item.selected ? (isEn ? "Featured" : "精选") : (isEn ? "All Updates" : "全部动态"), path: item.selected ? (isEn ? "/en" : "/") : (isEn ? "/en/all" : "/all") },
        { name: displayTitle, path: itemPath },
      ]),
      articleLd({
        title: displayTitle,
        description: displaySummary || displayTitle,
        path: itemPath,
        publishedAt: item.publishedAt,
        updatedAt: item.timelineAt || item.publishedAt,
        image: ogImage,
        authorName: item.source?.name,
        authorUrl: item.source?.url,
        category: item.category,
        keywords: item.tags,
        locale,
      }),
    ],
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=120" };
}

/** A 2px accent line across the top that follows long bodies. */
function ReadingProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (ref.current) ref.current.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0})`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return <div ref={ref} aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-[2px] origin-left scale-x-0 bg-accent transition-transform duration-150 ease-out" />;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function shareOrCopy(item: Pick<SiteItemDetail, "id" | "title">): Promise<"shared" | "copied" | null> {
  const url = `${siteUrl()}/items/${item.id}`;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: item.title, url });
      return "shared";
    }
    await navigator.clipboard.writeText(`${item.title}\n${url}`);
    return "copied";
  } catch {
    return null;
  }
}

export default function ItemPage() {
  const data = useLoaderData<any>();
  const item = data.item as SiteItemDetail;
  const relatedProducts = (data.relatedProducts ?? []) as ProductInsightSummary[];
  const navigate = useNavigate();
  const locale = useLocale();
  const isEn = locale === "en";
  const l = useLocalize();
  const { isMiniPlayerVisible } = useAudio();
  const hasTranslation = item.hasTranslation;
  const lang = item.bodyLanguage;
  const [posterRequested, setPosterRequested] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => markRead(item.id), [item.id]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1600);
    return () => clearTimeout(t);
  }, [toast]);
  const closePoster = useCallback(() => setPosterOpen(false), []);
  const openPoster = () => {
    setPosterRequested(true);
    setPosterOpen(true);
  };
  const share = async () => {
    const r = await shareOrCopy(item);
    if (r === "copied") setToast(isEn ? "Link copied" : "链接已复制");
  };

  const bodyHtml = lang === "zh" ? (item.body?.zh ?? item.body?.original) : (item.body?.original ?? item.body?.zh);
  const bodyLabel = !item.body
    ? null
    : isEn
    ? (lang === "original" ? (hasTranslation ? "Body · Original" : "Body") : "Body · Chinese Translation")
    : (lang === "zh" && item.body.zhKind === "translation" ? "正文 · AI 翻译" : lang === "original" && hasTranslation ? "正文 · 原文" : "正文");
  const isX = item.channel === "x" && !!item.x;
  const publishedIso = item.publishedAt ?? item.discoveredAt;
  const summaryOnly = item.readingMode === "summary-only";
  const showOutline = item.outline.length >= 3;
  const originalLabel = isX ? (isEn ? "View on X" : "在 X 查看原推") : (isEn ? "Open Source" : "打开原文");

  const related = item.relatedStories.filter((s) => s.publicId !== item.story?.publicId);

  const back = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(l(item.selected ? "/" : "/all"));
  };
  const backButton = (
    <button type="button" onClick={back} className="-ml-1.5 inline-flex h-8 items-center gap-1.5 rounded-full px-1.5 text-[14px] text-ink-2 transition-colors hover:text-ink lg:text-[13px] lg:text-ink-3">
      <IconArrowLeft size={16} /> {isEn ? "Back" : "返回"}
    </button>
  );
  const moreMenu = (
    <Menu label={isEn ? "More actions" : "更多操作"} trigger={<IconMenu size={17} />}>
      {(close) => (
        <>
          <MenuItem icon={<IconShare size={15} />} onSelect={() => { close(); void share(); }}>{isEn ? "Share link" : "分享链接"}</MenuItem>
          <MenuItem icon={<IconImage size={15} />} onSelect={() => { close(); openPoster(); }}>{isEn ? "Generate poster" : "生成分享海报"}</MenuItem>
          <MenuItem
            icon={<IconCopy size={15} />}
            onSelect={async () => {
              close();
              try {
                await navigator.clipboard.writeText(`${siteUrl()}/items/${item.id}`);
                setToast(isEn ? "Link copied" : "链接已复制");
              } catch {
                // clipboard unavailable
              }
            }}
          >
            {isEn ? "Copy link" : "复制链接"}
          </MenuItem>
          {item.markdownAvailable && (
            <MenuItem icon={<IconDownload size={15} />} href={`/items/${item.id}/markdown`} download onSelect={close}>
              {isEn ? "Export Markdown" : "导出 Markdown"}
            </MenuItem>
          )}
        </>
      )}
    </Menu>
  );
  // Desktop actions head the right rail, one row as tall as 返回 at the head of the left one.
  const actions = (
    <div className="flex items-center gap-1">
      <a
        href={item.links.original}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-ink-4 hover:text-ink"
      >
        {originalLabel} <IconExternal size={13} />
      </a>
      <StarButton item={item} size={32} />
      {moreMenu}
    </div>
  );
  const verdict = (item.selected || item.score !== null) && (
    <div className="flex items-center gap-2">
      {item.selected && <SelectedBadge />}
      <ScoreLabel score={item.score} />
    </div>
  );

  // Rails: the piece's facts on the left (wide screens), the editor's notes on the right, the outline
  // under the facts (or under the notes when only the right rail shows).
  const facts = (
    <RailSection title={isEn ? "Source" : "来源"}>
      <div className="text-[14px] font-semibold leading-snug text-ink">{isX ? item.x!.authorName : item.source.name}</div>
      <div className="mt-1 text-[12.5px] leading-relaxed text-ink-3">
        {isX ? `@${item.x!.handle} · X` : item.author ?? hostOf(item.links.original)}
      </div>
      <div className="mt-3 text-[12px] text-ink-4">{isEn ? "Published at" : "发布时间"}</div>
      <time dateTime={publishedIso} className="mono mt-0.5 block text-[12.5px] text-ink-2">
        {fullDateTime(publishedIso)}
      </time>
      <div className="mt-0.5 text-[12px] text-ink-4" suppressHydrationWarning>
        {relativeTime(publishedIso, undefined, isEn ? "en" : "zh")}
      </div>
    </RailSection>
  );
  const outline = showOutline && (
    <RailSection title={isEn ? "Table of Contents" : "本文目录"}>
      <nav aria-label={isEn ? "Table of Contents" : "本文目录"}>
        <ol className="-ml-px space-y-0.5 border-l border-line">
          {item.outline.map((o) => (
            <li key={o.id}>
              <a href={`#${o.id}`} className={`-ml-px block border-l border-transparent py-1 text-[12.5px] leading-snug text-ink-3 transition-colors hover:border-accent hover:text-ink ${o.level > 2 ? "pl-5" : "pl-3"}`}>
                {o.text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </RailSection>
  );
  const notes = (
    <>
      {item.reason && !summaryOnly ? (
        <RailSection title={isEn ? "Curator's Note" : "推荐理由"}>
          {verdict && <div className="mb-3">{verdict}</div>}
          <p className="text-[13.5px] leading-[1.8] text-ink-2">{item.reason}</p>
        </RailSection>
      ) : (
        verdict && <RailSection title={isEn ? "AI Score" : "AI 评分"}>{verdict}</RailSection>
      )}
      {item.factCheck && (
        <RailSection title={isEn ? "Agent Fact-Check" : "Agent 事实核验"}>
          <div
            className={`rounded-xl border p-3.5 ${
              item.factCheck.status === "CONFIRMED"
                ? "border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-950/20"
                : item.factCheck.status === "PLAUSIBLE"
                ? "border-sky-500/25 bg-sky-50/50 dark:bg-sky-950/20"
                : item.factCheck.status === "DEBUNKED"
                ? "border-rose-500/25 bg-rose-50/50 dark:bg-rose-950/20"
                : "border-amber-500/25 bg-amber-50/50 dark:bg-amber-950/20"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-3">
                <IconSearch className="h-3.5 w-3.5 text-ink-4 shrink-0" />
                <span>{isEn ? "Deep Verification" : "深度求证"}</span>
              </span>
              <span
                className={`inline-flex items-center rounded-mark px-2 py-0.5 text-[11px] font-bold ${
                  item.factCheck.status === "CONFIRMED"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                    : item.factCheck.status === "PLAUSIBLE"
                    ? "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300"
                    : item.factCheck.status === "DEBUNKED"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
                }`}
              >
                {item.factCheck.status === "CONFIRMED"
                  ? (isEn ? "Verified" : "权威确证")
                  : item.factCheck.status === "PLAUSIBLE"
                  ? (isEn ? "Corroborated" : "多方印证")
                  : item.factCheck.status === "DEBUNKED"
                  ? (isEn ? "Debunked" : "证实不实")
                  : (isEn ? "Unverified" : "存疑待定")}
              </span>
            </div>
            {item.factCheck.summary && (
              <p className="text-[13px] leading-relaxed text-ink-2">{item.factCheck.summary}</p>
            )}
            {item.factCheck.evidenceSources && item.factCheck.evidenceSources.length > 0 && (
              <div className="mt-3 border-t border-line/60 pt-2.5">
                <div className="mb-1.5 text-[11px] font-medium text-ink-4">
                  {isEn ? `Evidence References (${item.factCheck.evidenceSources.length})` : `核验溯源参考 (${item.factCheck.evidenceSources.length})`}
                </div>
                <ul className="space-y-1.5">
                  {item.factCheck.evidenceSources.map((s, idx) => (
                    <li key={idx} className="truncate text-[12px]">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                        title={s.title}
                      >
                        <IconExternal size={11} className="shrink-0" />
                        <span className="truncate">{s.title || s.url}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </RailSection>
      )}
      {item.primarySource && (
        <RailSection title={isEn ? "Primary Source" : "一手信源"}>
          <PrimarySourceCard item={item} isEn={isEn} />
        </RailSection>
      )}
      {item.tags.length > 0 && (
        <RailSection title={isEn ? "Tags" : "标签"}>
          <div className="flex flex-wrap gap-1.5">
            {item.tags.slice(0, 8).map((t) => (
              <Link key={t} to={l(`/all?tag=${encodeURIComponent(t)}`)} className="chip">
                #{isEn ? (TAG_LABELS_EN[t] || t) : t}
              </Link>
            ))}
          </div>
        </RailSection>
      )}
      {relatedProducts.length > 0 && (
        <RailSection title={isEn ? "Related Product" : "关联产品"}>
          <Link
            to={l(`/products/${relatedProducts[0].slug || relatedProducts[0].id}`)}
            className="block font-serif text-[13.5px] font-bold leading-snug text-ink hover:text-accent transition-colors"
          >
            {isEn ? ((relatedProducts[0] as any).titleEn || relatedProducts[0].title) : relatedProducts[0].title}
          </Link>
          <div className="mt-1 text-[12px] text-ink-3">
            {relatedProducts[0].author} · {relatedProducts[0].mediaType === "video" ? (isEn ? "Video Guide" : "视频导读") : (isEn ? `${relatedProducts[0].readingMinutes} min read` : `${relatedProducts[0].readingMinutes} 分钟阅读`)}
          </div>
          {(relatedProducts[0].curatorComment || relatedProducts[0].summary) && (
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-4 line-clamp-2">
              {isEn ? ((relatedProducts[0] as any).curatorCommentEn || (relatedProducts[0] as any).summaryEn || relatedProducts[0].curatorComment || relatedProducts[0].summary) : (relatedProducts[0].curatorComment || relatedProducts[0].summary)}
            </p>
          )}
        </RailSection>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-[var(--page-max-reading)] pb-8">
      {item.body && <ReadingProgress />}

      {/* Phones: a sticky bar with back, 收藏, the original, share and more. Desktop puts these in the rails. */}
      <div className="sticky top-16 z-30 -mx-4 flex h-12 items-center gap-1.5 border-b border-line-soft bg-bg/95 px-4 backdrop-blur lg:hidden">
        {backButton}
        <span className="flex-1" />
        <StarButton item={item} size={32} />
        <a href={item.links.original} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 px-1.5 text-[14px] text-ink-2">
          <IconExternal size={15} /> {isEn ? "Source" : "原文"}
        </a>
        <button type="button" aria-label={isEn ? "Share" : "分享"} onClick={share} className="inline-flex size-8 items-center justify-center rounded-full text-ink-3 hover:text-ink">
          <IconShare size={17} />
        </button>
        {moreMenu}
      </div>

      {/* The text on the page in one column; back and the facts in the left rail, actions and notes in the right. */}
      <ArticleLayout
        left={
          <>
            {backButton}
            {facts}
            {outline}
          </>
        }
        right={
          <>
            {actions}
            {notes}
            <div className="space-y-8 2xl:hidden">{outline}</div>
          </>
        }
      >
        <div className="hidden lg:block 2xl:hidden">{backButton}</div>
        <article className="pb-6 pt-6 lg:pt-2 2xl:pt-1">
          <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-3 2xl:hidden ${isX ? "" : "mb-3"}`}>
            <span className="font-semibold text-ink-2">{isX ? item.x!.authorName : item.source.name}</span>
            {isX && <span>· @{item.x!.handle} · X</span>}
            {item.author && !isX && <span>· {item.author}</span>}
            <span>·</span>
            <time dateTime={publishedIso} className="mono">{fullDateTime(publishedIso)}</time>
            <span suppressHydrationWarning>· {relativeTime(publishedIso, undefined, isEn ? "en" : "zh")}</span>
            {item.selected && (
              <span className="ml-1 lg:hidden">
                <SelectedBadge />
              </span>
            )}
            {item.score !== null && (
              <span className="ml-1 lg:hidden">
                <ScoreLabel score={item.score} />
              </span>
            )}
          </div>
          {!isX && <h1 className="text-[26px] font-bold leading-[1.38] tracking-[-0.01em] text-ink lg:text-[32px] lg:leading-[1.34] xl:text-[36px] xl:leading-[1.3]">{isEn ? (item.titleEn || item.title) : item.title}</h1>}
          {!isX && item.originalTitle && <p className="mt-2.5 text-[14px] leading-relaxed text-ink-4">{item.originalTitle}</p>}
          {!isX && <ArticleAudioPlayer item={item} />}

          {item.summary && (
            <section className={isX ? "mt-4" : "mt-7 xl:mt-8"}>
              <div className="mb-2 text-[12px] font-semibold text-accent">{summaryOnly ? (isEn ? "Summary" : "摘要") : (isEn ? "AI Overview" : "AI 导读")}</div>
              <p className="text-[18px] leading-[1.7] text-ink xl:text-[20px] xl:leading-[1.7]">{isEn ? (item.summaryEn || item.summary) : item.summary}</p>
            </section>
          )}

          {item.reason && !summaryOnly && (
            <section className="mt-6 border-t border-line pt-4 lg:hidden">
              <div className="mb-1 text-[12px] font-semibold text-ink-3">{isEn ? "Curator's Note" : "推荐理由"}</div>
              <p className="text-[15px] leading-[1.75] text-ink-2">{item.reason}</p>
            </section>
          )}

          {item.factCheck && (
            <section className="mt-6 rounded-xl border border-line-soft bg-surface/80 p-4 lg:hidden">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-3">
                  <IconSearch className="h-3.5 w-3.5 text-ink-4 shrink-0" />
                  <span>{isEn ? "Agent Fact-Check" : "Agent 事实核验"}</span>
                </span>
                <span
                  className={`inline-flex items-center rounded-mark px-2 py-0.5 text-[11px] font-bold ${
                    item.factCheck.status === "CONFIRMED"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                      : item.factCheck.status === "PLAUSIBLE"
                      ? "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300"
                      : item.factCheck.status === "DEBUNKED"
                      ? "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
                  }`}
                >
                  {item.factCheck.status === "CONFIRMED"
                    ? (isEn ? "Verified" : "权威确证")
                    : item.factCheck.status === "PLAUSIBLE"
                    ? (isEn ? "Corroborated" : "多方印证")
                    : item.factCheck.status === "DEBUNKED"
                    ? (isEn ? "Debunked" : "证实不实")
                    : (isEn ? "Unverified" : "存疑待定")}
                </span>
              </div>
              {item.factCheck.summary && (
                <p className="text-[14px] leading-relaxed text-ink-2">{item.factCheck.summary}</p>
              )}
              {item.factCheck.evidenceSources && item.factCheck.evidenceSources.length > 0 && (
                <div className="mt-3 border-t border-line/60 pt-2.5">
                  <div className="mb-1 text-[11px] font-medium text-ink-4">
                    {isEn ? `Evidence References (${item.factCheck.evidenceSources.length})` : `核验溯源参考 (${item.factCheck.evidenceSources.length})`}
                  </div>
                  <ul className="space-y-1">
                    {item.factCheck.evidenceSources.map((s, idx) => (
                      <li key={idx} className="truncate text-[12px]">
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-accent hover:underline"
                          title={s.title}
                        >
                          <IconExternal size={11} className="shrink-0" />
                          <span className="truncate">{s.title || s.url}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {item.primarySource && (
            <section className="mt-6 border-t border-line pt-4 lg:hidden">
              <div className="mb-2 text-[12px] font-semibold text-ink-3">
                {isEn ? "Primary Source" : "一手信源"}
              </div>
              <PrimarySourceCard item={item} isEn={isEn} />
            </section>
          )}

          {item.group && item.group.reportCount > 1 && (
            <div className="mt-5">
              <GroupSources group={item.group} parentId={item.id} />
            </div>
          )}

          {summaryOnly && (
            <p className="mt-7 rounded-control bg-bg-sunk px-4 py-3 text-[13.5px] leading-relaxed text-ink-3">
              {isEn ? "At the source's request, only a summary and source link are provided here. Please view original for full content." : "应来源方要求，这里只提供摘要与原文入口。完整内容请阅读原文。"}
            </p>
          )}

          {item.body && bodyHtml && (
            <section className="mt-9 border-t border-line pt-4 xl:mt-10">
              <div className="mb-6 flex items-center justify-between gap-3">
                <span className="text-[12px] text-ink-4">{bodyLabel}</span>
                {hasTranslation && (
                  <PillTabs
                    size="xs"
                    layoutId="item-body-lang"
                    label={isEn ? "Body language" : "正文语言"}
                    active={lang}
                    items={isEn ? [
                      { key: "original", label: "English", prefetch: "intent", replace: true, to: `/en/items/${item.id}` },
                      { key: "zh", label: "Chinese", prefetch: "intent", replace: true, to: `/en/items/${item.id}/original` },
                    ] : [
                      { key: "zh", label: "中文", prefetch: "intent", replace: true, to: `/items/${item.id}` },
                      { key: "original", label: "原文", prefetch: "intent", replace: true, to: `/items/${item.id}/original` },
                    ]}
                  />
                )}
              </div>
              {hasTranslation && lang === "zh" && !item.body.complete && (
                <p className="mb-5 rounded-control bg-bg-sunk px-3 py-2 text-[13px] text-ink-3">
                  {isEn ? "Translation in progress. Switch to original for full content." : "译文尚不完整，完整内容请切换到原文。"}
                </p>
              )}
              <div className="prose" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
            </section>
          )}

          {isX && item.x!.media.length > 0 && <MediaGallery media={item.x!.media} postUrl={item.links.original} />}
          {isX && item.x!.quoted?.text && <QuotedPost quoted={item.x!.quoted} original={lang === "original"} />}

          <p className="mt-8 text-[13px] text-ink-4">
            {isEn ? "Source: " : "来源："}
            <a href={item.links.original} target="_blank" rel="noopener noreferrer" className="text-ink-3 hover:text-accent">
              {isX ? item.x!.authorName : item.source.name}
            </a>
            <span> · {hostOf(item.links.original)}</span>
          </p>

          {item.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 lg:hidden">
              {item.tags.slice(0, 6).map((t) => (
                <Link key={t} to={l(`/all?tag=${encodeURIComponent(t)}`)} className="chip">
                  #{isEn ? (TAG_LABELS_EN[t] || t) : t}
                </Link>
              ))}
            </div>
          )}

          {item.story && <StoryFollowups story={item.story} currentId={item.id} />}

          {related.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-2 text-[14px] font-semibold text-ink">{isEn ? "Related Stories" : "相关事件"}</h2>
              <ul className="divide-y divide-line-soft">
                {related.map((s) => (
                  <li key={s.publicId}>
                    <Link to={l(`/story/${s.publicId}`)} className="block py-2.5 text-[14px] text-ink-2 hover:text-accent">
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {relatedProducts.length > 0 && (
            <section className="mt-10 border-t border-line pt-6">
              <h2 className="mb-4 text-[12px] font-semibold text-ink-3">
                {isEn ? "Related Products & Analysis" : "关联产品与深度拆解"}
              </h2>
              <div className="space-y-3">
                {relatedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="group relative rounded-xl border border-line-soft bg-surface p-4 transition-colors hover:border-line"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5 text-[11.5px] font-mono text-ink-4">
                      <span>{p.sourceType === "original" ? (isEn ? "Original" : "原创") : (isEn ? "Curated" : "精选")}</span>
                      <span>·</span>
                      <span>{p.author}</span>
                      <span>·</span>
                      <span>
                        {p.mediaType === "video"
                          ? (isEn ? "Featured Video" : "精选视频")
                          : (isEn ? `~${p.readingMinutes} min read` : `约 ${p.readingMinutes} 分钟深度解析`)}
                      </span>
                    </div>
                    <h3 className="font-serif text-[16px] font-bold leading-snug text-ink group-hover:text-accent transition-colors">
                      <Link to={l(`/products/${p.slug || p.id}`)}>
                        {isEn ? ((p as any).titleEn || p.title) : p.title}
                      </Link>
                    </h3>
                    {(p.curatorComment || p.summary) && (
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-3 line-clamp-2">
                        {isEn ? ((p as any).curatorCommentEn || (p as any).summaryEn || p.curatorComment || p.summary) : (p.curatorComment || p.summary)}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-2.5 text-[12px]">
                      <span className="text-ink-4">
                        {isEn ? "Underlying architectures & industry dynamics" : "深入理解底层架构与行业变量"}
                      </span>
                      <Link
                        to={l(`/products/${p.slug || p.id}`)}
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        {isEn ? "Read Analysis →" : "阅读拆解 →"}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </article>
      </ArticleLayout>

      {posterRequested && (
        <Suspense fallback={null}>
          <PosterSheet id={item.id} title={item.title} open={posterOpen} onClose={closePoster} />
        </Suspense>
      )}
      {toast && (
        <div role="status" className={`fixed left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[13px] text-bg shadow-[var(--shadow-pop)] ${isMiniPlayerVisible ? "bottom-[calc(140px+env(safe-area-inset-bottom))] lg:bottom-24" : "bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-8"}`}>
          {toast}
        </div>
      )}
    </div>
  );
}
