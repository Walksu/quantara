// One report in a feed: quiet editorial row matching code_artifact.html
// (no right thumbnails, no colored pills, hover-revealed actions, serif medium title).
import { memo, useState } from "react";
import { Link } from "react-router";
import { IntentLink } from "../../components/ui/IntentLink";
import type { GroupInfo, FeedItemSummary, TimelineFilters } from "@aihot/contracts/site";
import { CATEGORY_LABELS } from "@aihot/contracts/taxonomy";
import { CATEGORY_LABELS_EN, TAG_LABELS_EN } from "../../i18n/locale";
import { useLocale } from "../../i18n/use-locale";
import { beijingDate, shortSourceName, shortWhen } from "../../lib/format";
import { useIsStarred } from "../../lib/local-state";
import { MediaThumbs, SourceLine, StarButton } from "./parts";
import { GroupDevelopments, GroupSources, LatestDevelopment } from "./ReadingGroup";
import { QuotedLine } from "../item/QuotedPost";
import { useSourcePreferences } from "../../lib/source-preferences";
import { PrimarySourceBadge } from "../../components/source/PrimarySourceBadge";

export interface FeedItemProps {
  item: FeedItemSummary;
  group?: GroupInfo | null;
  filters?: TimelineFilters;
  read?: boolean;
  onOpen?: (id: string) => void;
  /** Show category and tags inline in metadata (全部动态, topics, search). */
  showTags?: boolean;
}

function sourceLabel(item: FeedItemSummary): string {
  if (item.channel === "x" && item.x) return item.x.authorName;
  return shortSourceName(item.source.name);
}

function RowThumb({ url }: { url: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      width={132}
      height={88}
      loading="lazy"
      decoding="async"
      onError={() => setHidden(true)}
      className="mt-0.5 h-[72px] w-[108px] shrink-0 rounded border border-line bg-bg-sunk object-cover transition-transform duration-300 group-hover/item:scale-[1.02] sm:h-[88px] sm:w-[132px]"
    />
  );
}

export const FeedItem = memo(function FeedItem({ item, group, filters, read = false, onOpen, showTags = false }: FeedItemProps) {
  const locale = useLocale();
  const isEn = locale === "en";
  const itemPath = isEn ? `/en/items/${item.id}` : `/items/${item.id}`;
  const isX = item.channel === "x" && !!item.x;
  const open = () => onOpen?.(item.id);
  const showSources = !!group && (group.additionalSourceCount > 0 || (group.developmentCount <= 1 && group.reportCount > 1));
  const showDevelopments = !!group?.story && group.developmentCount > 1;
  const tags = showTags ? item.tags.slice(0, 2) : [];
  const today = beijingDate(Date.now());
  const titleTone = read ? "text-ink-4" : "text-ink";
  const { isFollowing, toggleFollow } = useSourcePreferences();
  const sourceId = item.source?.id;
  const following = sourceId ? isFollowing(sourceId) : false;
  const starred = useIsStarred(item.id);
  const hasActiveAction = following || starred;

  const displayTitle = isEn ? (item.titleEn || item.title) : item.title;
  const displaySummary = isEn ? (item.summaryEn || item.summary || item.titleEn || item.title) : (item.summary ?? item.title);
  const displayReason = isEn ? (item.reasonEn || item.reason) : item.reason;
  const score = item.score === null ? null : Math.round(item.score);

  const factLabel = item.factCheck
    ? isEn
      ? item.factCheck.status === "CONFIRMED"
        ? "Verified"
        : item.factCheck.status === "PLAUSIBLE"
        ? "Corroborated"
        : item.factCheck.status === "DEBUNKED"
        ? "Debunked"
        : "Unverified"
      : item.factCheck.status === "CONFIRMED"
      ? "权威确证"
      : item.factCheck.status === "PLAUSIBLE"
      ? "多方印证"
      : item.factCheck.status === "DEBUNKED"
      ? "证实不实"
      : "存疑待定"
    : null;

  return (
    <article className="group/item relative min-w-0 py-7" data-item-id={item.id}>
      {/* Top row: quiet grey metadata line + hover-revealed actions */}
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-4">
          {item.category && (
            <>
              <Link
                to={isEn ? `/en/all?category=${item.category}` : `/all?category=${item.category}`}
                className="transition-colors hover:text-ink"
              >
                {(isEn && CATEGORY_LABELS_EN[item.category]) || CATEGORY_LABELS[item.category]}
              </Link>
              <span className="opacity-45" aria-hidden="true">·</span>
            </>
          )}

          <span>{sourceLabel(item)}</span>

          {factLabel && (
            <>
              <span className="opacity-45" aria-hidden="true">·</span>
              <span title={item.factCheck?.summary || undefined}>{factLabel}</span>
            </>
          )}

          {score !== null && (
            <>
              <span className="opacity-45" aria-hidden="true">·</span>
              <span className="num">{isEn ? `Score ${score}` : `评分 ${score}`}</span>
            </>
          )}

          <span className="opacity-45" aria-hidden="true">·</span>
          <time dateTime={item.timelineAt} className="num" suppressHydrationWarning>
            {shortWhen(item.timelineAt, today, locale)}
          </time>

          {showTags && item.selected && (
            <>
              <span className="opacity-45" aria-hidden="true">·</span>
              <span className="text-accent">{isEn ? "Featured" : "精选"}</span>
            </>
          )}

          {tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-2">
              <span className="opacity-45" aria-hidden="true">·</span>
              <Link
                to={isEn ? `/en/all?tag=${encodeURIComponent(t)}` : `/all?tag=${encodeURIComponent(t)}`}
                className="transition-colors hover:text-ink"
              >
                #{isEn ? (TAG_LABELS_EN[t] || t) : t}
              </Link>
            </span>
          ))}

          {item.primarySource && (
            <>
              <span className="opacity-45" aria-hidden="true">·</span>
              <PrimarySourceBadge trace={item.primarySource} isEn={isEn} />
            </>
          )}
        </div>

        {/* Actions: hidden at rest on desktop, revealed smoothly on hover or when active */}
        <div
          className={`relative z-20 flex shrink-0 items-center gap-1.5 transition-opacity duration-200 ${
            hasActiveAction ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover/item:opacity-100"
          }`}
        >
          {sourceId && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void toggleFollow(sourceId);
              }}
              title={following ? (isEn ? "Following" : "已关注该信源") : (isEn ? "Follow source" : "关注该信源")}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] transition-colors ${
                following
                  ? "bg-bg-sunk text-accent"
                  : "text-ink-4 hover:bg-bg-sunk hover:text-accent"
              }`}
            >
              <span>{following ? "★" : "☆"}</span>
              <span className="hidden sm:inline">{following ? (isEn ? "Following" : "已关注") : (isEn ? "Follow" : "关注")}</span>
            </button>
          )}
          <StarButton item={item} size={26} />
        </div>
      </div>

      {/* Main content: typography left, optional 3:2 thumbnail right */}
      <div className="flex items-start justify-between gap-5 sm:gap-7">
        <div className="min-w-0 flex-1">
          {isX && (
            <div className="mb-2 flex items-center gap-2">
              <SourceLine item={item} avatarSize={18} className="text-ink" />
            </div>
          )}

          {isX ? (
            <p className={`max-w-[66ch] whitespace-pre-line text-[15px] leading-[1.7] line-clamp-5 ${titleTone}`}>
              <IntentLink to={itemPath} onClick={open} className="transition-colors hover:text-accent after:absolute after:inset-0 after:content-['']">
                {displaySummary}
              </IntentLink>
            </p>
          ) : (
            <h3 className={`max-w-[44ch] font-serif text-[20px] font-medium leading-[1.45] sm:text-[21px] ${titleTone}`}>
              <IntentLink to={itemPath} onClick={open} className="transition-colors hover:text-accent after:absolute after:inset-0 after:content-['']">
                {displayTitle}
              </IntentLink>
            </h3>
          )}

          {isX && item.x!.media.length > 0 && <MediaThumbs media={item.x!.media} className="mt-2.5" />}
          {isX && item.x!.quoted?.text && <QuotedLine quoted={item.x!.quoted} />}

          {displayReason && (
            <p className="mt-2.5 max-w-[68ch] line-clamp-2 text-[14.5px] leading-[1.7] text-ink-3">
              {displayReason}
            </p>
          )}
        </div>

        {item.thumb && <RowThumb url={item.thumb.url} />}
      </div>

      {group && <LatestDevelopment group={group} />}
      {(showSources || showDevelopments) && (
        <div className="relative z-10 mt-3 flex flex-wrap items-start gap-x-4 gap-y-1">
          {showSources && <GroupSources group={group!} filters={filters} parentId={item.id} />}
          {showDevelopments && <GroupDevelopments group={{ ...group!, story: group!.story! }} filters={filters} parentId={item.id} />}
        </div>
      )}
    </article>
  );
});
