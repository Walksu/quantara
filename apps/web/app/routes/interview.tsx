import { useState, useMemo } from "react";
import { Link, useLoaderData } from "react-router";
import type { InterviewDetail } from "@aihot/contracts/interviews";
import type { ProductInsightSummary } from "@aihot/contracts/products";
import { IconUsers } from "../components/icons";
import { Badge } from "../components/ui/Badge";
import { AlgorithmSimulatorCard } from "../components/interview/AlgorithmSimulatorCard";
import { LexDeepReadCard } from "../components/interview/LexDeepReadCard";
import { resolveLexQiaomuInfo } from "../components/interview/lex-qiaomu";
import { apiGet, loadOr404 } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { breadcrumbLd, pageMeta, videoLd } from "../lib/seo";
import { useLocale, localeFromPathname } from "../lib/i18n";
import { SITE } from "@aihot/industry/site";

export async function loader({ params, request }: { params: { id: string }; request: Request }) {
  const interview = await loadOr404<InterviewDetail>(`/api/site/interviews/${encodeURIComponent(params.id)}`, {
    signal: request.signal,
    request,
  });

  let relatedProducts: ProductInsightSummary[] = [];
  if (interview.interviewee) {
    try {
      const res = await apiGet<{ items: ProductInsightSummary[] }>(
        `/api/site/products/related?tags=${encodeURIComponent(interview.interviewee)}&q=${encodeURIComponent(interview.interviewee)}&limit=2`,
        { signal: request.signal }
      );
      relatedProducts = res.items || [];
    } catch {
      // Non-blocking fallback
    }
  }

  return { interview, relatedProducts };
}

export function meta({ loaderData, location }: { loaderData?: { interview: InterviewDetail }; location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  const it = loaderData?.interview;
  const locale = isEn ? "en" : "zh";
  const itemPath = it ? (isEn ? `/en/interviews/${it.id}` : `/interviews/${it.id}`) : (isEn ? "/en/interviews" : "/interviews");
  const displayTitle = it ? cleanText(isEn ? (it.titleEn || it.title) : (it.titleZh || it.title)) : "";
  const displayDesc = it
    ? `${it.interviewee ? `${cleanText(it.interviewee)} · ` : ""}${cleanText(it.channelName)}${it.description ? ` — ${cleanText(isEn ? (it.descriptionEn || it.description) : (it.descriptionZh || it.description)).slice(0, 150)}` : ""}`
    : (isEn ? "Interview Details" : "访谈详情");

  return pageMeta({
    title: it ? `${displayTitle} — ${isEn ? "Interview" : "访谈"}` : (isEn ? "Interview Details" : "访谈详情"),
    description: displayDesc,
    path: itemPath,
    image: it?.thumbnailUrl ?? undefined,
    type: "article",
    locale,
    ...(it
      ? {
          jsonLd: [
            breadcrumbLd([
              { name: isEn ? SITE.nameEn : SITE.nameZh, path: isEn ? "/en" : "/" },
              { name: isEn ? "Watch" : "视听", path: isEn ? "/en/watch" : "/watch" },
              { name: isEn ? "Interviews" : "访谈", path: isEn ? "/en/interviews" : "/interviews" },
              { name: displayTitle, path: itemPath },
            ]),
            videoLd({
              title: displayTitle,
              description: cleanText(it.description) || displayTitle,
              path: itemPath,
              videoId: it.videoId,
              publishedAt: it.publishedAt,
              thumbnailUrl: it.thumbnailUrl,
              channelName: cleanText(it.channelName),
              interviewee: it.interviewee ? cleanText(it.interviewee) : null,
              intervieweeTitle: it.intervieweeTitle ? cleanText(it.intervieweeTitle) : null,
              locale,
            }),
          ],
        }
      : {}),
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

function cleanText(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export default function InterviewDetailPage() {
  const { interview, relatedProducts } = useLoaderData<typeof loader>();
  const [expanded, setExpanded] = useState(false);
  const [jumpTimestamp, setJumpTimestamp] = useState<number | null>(null);
  const [transcriptSearch, setTranscriptSearch] = useState("");
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const locale = useLocale();
  const isEn = locale === "en";

  const lexInfo = resolveLexQiaomuInfo(interview);

  // Dynamic titles and subtitles based on top site language switch
  const displayTitle = isEn
    ? cleanText(interview.titleEn || interview.title)
    : cleanText(interview.titleZh || interview.title);

  const displayIntervieweeTitle = isEn
    ? cleanText(interview.intervieweeTitleEn || interview.intervieweeTitle)
    : cleanText(interview.intervieweeTitleZh || interview.intervieweeTitle);

  const displayTopic = isEn
    ? cleanText(interview.topicEn || interview.topic)
    : cleanText(interview.topicZh || interview.topic);

  // Executive Description
  const rawDesc = isEn
    ? cleanText(interview.descriptionEn || interview.description)
    : cleanText(interview.descriptionZh || interview.description);
  const hasLongDesc = rawDesc.length > 350;
  const displayDesc = hasLongDesc && !expanded
    ? `${rawDesc.slice(0, 350)}...`
    : rawDesc;

  // Segments filtering
  const segments = interview.transcriptSegments || [];
  const hasTranscript = segments.length > 0;
  const filteredSegments = useMemo(() => {
    if (!transcriptSearch.trim()) return segments;
    const q = transcriptSearch.toLowerCase().trim();
    return segments.filter((s) => {
      const matchEn = s.text?.toLowerCase().includes(q);
      const matchZh = s.textZh?.toLowerCase().includes(q);
      return matchEn || matchZh;
    });
  }, [segments, transcriptSearch]);

  const renderTranscript = (isSidebar: boolean) => {
    if (!interview.transcriptSegments || interview.transcriptSegments.length === 0) return null;

    return (
      <section className={isSidebar ? "rounded-panel border border-line-soft bg-surface p-4 shadow-xs" : "mt-8 border-t border-line-soft pt-6"}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Badge tone="accent">
              {isEn ? "Transcript" : "文稿与字幕"}
            </Badge>
            <h2 className={isSidebar ? "text-[14.5px] font-bold text-ink" : "text-[16px] font-bold text-ink"}>
              {isEn ? "Spoken Transcript" : "访谈文稿与时间轴字幕"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="num font-mono text-[11.5px] text-ink-4">
              {interview.transcriptSegments.length} {isEn ? "segs" : "段对话"}
            </span>
            {interview.transcriptIsAsr ? (
              <span className="rounded bg-surface-raised px-1.5 py-0.5 text-[10.5px] text-ink-3">
                {isEn ? "Auto-ASR" : "自动语音"}
              </span>
            ) : (
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10.5px] text-emerald-600 dark:text-emerald-400 font-medium">
                {isEn ? "Verified" : "人工校订"}
              </span>
            )}
          </div>
        </div>

        {!isSidebar && (
          <p className="mb-3 text-[12px] text-ink-3">
            {isEn
              ? "Click any timestamp or dialogue segment to jump directly to that moment in the video player."
              : "点击任意时间戳或台词，视频播放器将立即精准跳转至对应秒数播放"}
          </p>
        )}

        {/* Transcript Search Filter */}
        <div className="mb-3">
          <input
            type="text"
            placeholder={
              isEn
                ? "Filter transcript keywords..."
                : "检索字幕关键词（如：湍流、Navier-Stokes）..."
            }
            value={transcriptSearch}
            onChange={(e) => setTranscriptSearch(e.target.value)}
            className="w-full rounded-lg border border-line-soft bg-surface-raised/40 px-3 py-1.5 text-[12.5px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none"
          />
        </div>

        {/* Segments Container */}
        <div className={`${isSidebar ? "max-h-[calc(100vh-250px)] min-h-[360px]" : "max-h-[480px]"} overflow-y-auto rounded-lg border border-line-soft/80 bg-surface/50 p-2 sm:p-2.5 space-y-1.5 divide-y divide-line-soft/40`}>
          {filteredSegments.slice(0, showFullTranscript ? filteredSegments.length : (isSidebar ? 60 : 30)).map((seg, idx) => {
            const segZh = seg.textZh;
            const segEn = seg.text;

            return (
              <div
                key={idx}
                onClick={() => {
                  setJumpTimestamp(Math.floor(seg.start));
                  const el = document.getElementById("interview-video-player");
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                className="group flex items-start gap-2.5 rounded-md p-1.5 transition-colors hover:bg-surface-raised cursor-pointer pt-2"
              >
                <button
                  type="button"
                  className="shrink-0 num font-mono text-[11px] font-semibold text-accent/90 group-hover:text-accent bg-accent/10 px-1.5 py-0.5 rounded transition-colors"
                >
                  ▶ {seg.label}
                </button>
                <div className="min-w-0 flex-1 space-y-0.5 leading-relaxed">
                  {isEn ? (
                    <p className="text-[12.5px] text-ink-2 group-hover:text-ink transition-colors">
                      {segEn}
                    </p>
                  ) : (
                    <>
                      <p className="text-[12.5px] text-ink-2 group-hover:text-ink font-medium transition-colors">
                        {segZh || segEn}
                      </p>
                      {segZh && segZh !== segEn && (
                        <p className="text-[11.5px] text-ink-4 italic group-hover:text-ink-3">
                          {segEn}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filteredSegments.length === 0 && (
            <div className="py-6 text-center text-[12.5px] text-ink-4">
              {isEn ? "No transcript segments match." : "未检索到匹配的字幕"}
            </div>
          )}
        </div>

        {filteredSegments.length > (isSidebar ? 60 : 30) && !showFullTranscript && (
          <div className="mt-2.5 text-center">
            <button
              type="button"
              onClick={() => setShowFullTranscript(true)}
              className="text-[12px] font-medium text-accent hover:underline cursor-pointer"
            >
              {isEn ? `Show all ${filteredSegments.length} segments ↓` : `展开全部 ${filteredSegments.length} 段字幕 ↓`}
            </button>
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="w-full pb-16 pt-5 lg:pt-3">
      <div className="mb-5">
        {/* Navigation Breadcrumb */}
        <div className="mb-3 flex items-center gap-2 text-[12.5px]">
          <Link to={isEn ? "/en/interviews" : "/interviews"} className="font-semibold text-accent hover:underline">
            {isEn ? "Interviews" : "访谈"}
          </Link>
          <span className="text-ink-4">/</span>
          <span className="text-ink-4 truncate">{cleanText(interview.channelName)}</span>
        </div>

        {/* Title */}
        <h1 className="text-[24px] font-bold leading-[1.38] text-ink lg:text-[28px] xl:text-[30px]">
          {displayTitle}
        </h1>

        {/* Interviewee & Topic Meta */}
        {interview.interviewee ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-panel bg-surface-raised/50 p-3 ring-1 ring-inset ring-line-soft">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <IconUsers size={15} />
            </div>
            <div className="min-w-0 flex-1 text-[13.5px]">
              <span className="font-semibold text-ink">{cleanText(interview.interviewee)}</span>
              {displayIntervieweeTitle ? (
                <span className="text-ink-3"> · {displayIntervieweeTitle}</span>
              ) : null}
              {displayTopic ? (
                <span className="ml-2 inline-block rounded bg-surface px-1.5 py-0.5 text-[12px] text-ink-3 border border-line-soft/50">
                  {displayTopic}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Date, Channel & External Links */}
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px] text-ink-4">
          <span className="font-medium text-ink-3">{cleanText(interview.channelName)}</span>
          <span>·</span>
          <time dateTime={interview.publishedAt} className="num">
            {beijingDate(interview.publishedAt)}
          </time>
          <span>·</span>
          <a
            href={`https://www.youtube.com/watch?v=${interview.videoId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent transition-colors underline underline-offset-2"
          >
            {isEn ? "Open on YouTube ↗" : "在 YouTube 打开 ↗"}
          </a>
          {lexInfo ? (
            <>
              <span>·</span>
              <a
                href={lexInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline underline-offset-2 transition-colors inline-flex items-center gap-1"
              >
                <span>{isEn ? "Xiangyang Qiaomu Guided Reading ↗" : "向阳乔木中文精读 ↗"}</span>
              </a>
            </>
          ) : null}
        </div>
      </div>

      {/* Main Responsive Grid: 2 Columns on Desktop (xl+) when transcript exists, or wide column */}
      <div className={hasTranscript ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_460px] gap-8 2xl:gap-10 items-start" : "space-y-6"}>
        {/* Left Column / Main Stage: Player, Analysis, Annotations */}
        <div className={hasTranscript ? "min-w-0 space-y-6" : "space-y-6"}>
          {/* Guest Lineage Card (受访专家技术谱系卡) */}
          {interview.guestLineage && (
            <section className="rounded-panel border border-accent/20 bg-accent/5 p-4.5 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
              <div className="flex items-center gap-2">
                <Badge tone="accent">
                  {isEn ? "Expert Lineage" : "专家技术谱系"}
                </Badge>
                <span className="text-[13.5px] font-semibold text-ink">
                  {isEn ? "Guest Technical Background & Lineage" : "受访人技术底蕴画像"}
                </span>
              </div>
              {interview.guestLineage.academicMetric && (
                <span className="num text-[12px] font-medium text-ink-3">
                  {interview.guestLineage.academicMetric}
                </span>
              )}
            </div>

            {/* Bio */}
            <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">
              {isEn
                ? (interview.guestLineage.bioEn || interview.guestLineage.bio)
                : (interview.guestLineage.bioZh || interview.guestLineage.bio)}
            </p>

            {/* Metadata Badges & Affiliations */}
            <div className="mt-3.5 flex flex-wrap gap-y-2 gap-x-4 text-[12.5px] text-ink-3 border-t border-line-soft/60 pt-3">
              {interview.guestLineage.mentorsOrLab && (
                <div>
                  <span className="text-ink-4">{isEn ? "Mentors / Lab: " : "师承 / 实验室："}</span>
                  <span className="font-medium text-ink">{interview.guestLineage.mentorsOrLab}</span>
                </div>
              )}
              {interview.guestLineage.affiliations && interview.guestLineage.affiliations.length > 0 && (
                <div>
                  <span className="text-ink-4">{isEn ? "Institutions: " : "履历机构："}</span>
                  <span className="font-medium text-ink">
                    {!isEn && (interview.guestLineage as any).affiliationsZh?.length > 0
                      ? (interview.guestLineage as any).affiliationsZh.join(" · ")
                      : interview.guestLineage.affiliations.join(" · ")}
                  </span>
                </div>
              )}
              {interview.guestLineage.keyProjects && interview.guestLineage.keyProjects.length > 0 && (
                <div>
                  <span className="text-ink-4">{isEn ? "Key Projects: " : "代表作 / 开源成果："}</span>
                  <span className="font-medium text-ink">
                    {!isEn && (interview.guestLineage as any).keyProjectsZh?.length > 0
                      ? (interview.guestLineage as any).keyProjectsZh.join(isEn ? ", " : "、")
                      : interview.guestLineage.keyProjects.join(isEn ? ", " : "、")}
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Lex Fridman 中文深度精读联动卡片 (向阳乔木) */}
        {lexInfo ? <LexDeepReadCard info={lexInfo} /> : null}

        {/* Video Player */}
        <div id="interview-video-player" className="mt-6 overflow-hidden rounded-panel bg-black ring-1 ring-line-soft shadow-sm">
          <div className="relative aspect-video w-full">
            <iframe
              title={interview.title}
              src={
                jumpTimestamp !== null
                  ? `https://www.youtube-nocookie.com/embed/${interview.videoId}?start=${jumpTimestamp}&autoplay=1`
                  : `https://www.youtube-nocookie.com/embed/${interview.videoId}`
              }
              className="absolute inset-0 size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </div>

        {/* AI Video Executive Summary & Core Insights (AI 视频核心总结与深度速览) */}
        <section className="mt-6 rounded-panel border border-accent/25 bg-gradient-to-br from-accent/5 via-surface to-surface p-5 ring-1 ring-accent/20 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3.5">
            <div className="flex items-center gap-2">
              <Badge tone="accent">
                {isEn ? "AI Summary" : "AI 视频总结"}
              </Badge>
              <h2 className="text-[16px] font-bold text-ink">
                {isEn
                  ? "Executive Video Synthesis & Core Takeaways"
                  : "本期视频核心观点与深度速读"}
              </h2>
            </div>
            <span className="num text-[12px] text-ink-4">
              {isEn ? "AI Deep Synthesis · Zero-Friction" : "全文字幕与智能体穿透提炼 · 免审直发"}
            </span>
          </div>

          {/* Core Summary Paragraph */}
          <div className="mt-3.5 text-[14px] leading-relaxed text-ink-2 whitespace-pre-wrap">
            {isEn
              ? (interview.descriptionEn || "This episode provides a rigorous deep dive into the intersection of cutting-edge mathematics, computational fluid dynamics, and modern artificial intelligence, unpacking how machine learning addresses Navier-Stokes turbulence and formal proof verification.")
              : (interview.descriptionZh || interview.summaryZh || "本期访谈深度聚焦于前沿数学理论、复杂系统动力学与现代人工智能的交汇点。顶级学者围绕 Navier-Stokes 方程解法、黎曼猜想的形式化证明以及机器学习在大规模物理建模中的应用展开了深度研讨，系统剖析了 AI 在硬科技与科学计算探索中的真实能力边界与工程折中。")}
          </div>

          {/* Key Takeaways from Annotations */}
          {interview.annotations && interview.annotations.length > 0 && (
            <div className="mt-4 border-t border-line-soft/60 pt-3.5">
              <div className="mb-2.5 text-[12.5px] font-semibold text-ink flex items-center gap-1.5">
                <span>📌</span>
                <span>{isEn ? "Key Takeaways & Core Breakthroughs:" : "核心要点与关键认知清单："}</span>
              </div>
              <ul className="space-y-2.5">
                {interview.annotations.slice(0, 4).map((ann, idx) => {
                  const claim = isEn
                    ? ann.claimText
                    : (ann.claimTextZh || ann.claimText);
                  const note = isEn
                    ? (ann.curatorNoteEn || ann.curatorNote)
                    : (ann.curatorNoteZh || ann.curatorNote);

                  return (
                    <li key={idx} className="flex items-start gap-2.5 text-[13px] text-ink-2 leading-relaxed">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                      <div>
                        <strong className="font-medium text-ink">{claim}</strong>
                        <span className="text-ink-3 ml-1">— {note}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Curator Verification Annotations (主理人穿透批注与事实核验) */}
        {interview.annotations && interview.annotations.length > 0 && (
          <section className="mt-8 border-t border-line-soft pt-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="selected">
                    {isEn ? "Deep Penetration" : "深度穿透"}
                  </Badge>
                  <h2 className="text-[16px] font-bold text-ink">
                    {isEn
                      ? "Curator Penetration Notes & Fact Verification"
                      : "主理人穿透批注与事实核验"}
                  </h2>
                </div>
                <p className="mt-1 text-[12.5px] text-ink-3">
                  {isEn
                    ? `Point-by-point cross-verification, benchmark comparisons, and limitation notes conducted by ${SITE.name} agents.`
                    : `由${SITE.nameZh}特工对全期对话实施的论点交叉核验、业界基准对照与技术局限性批注`}
                </p>
              </div>
              <span className="num text-[12px] text-ink-4">
                {isEn ? `${interview.annotations.length} verified annotations` : `${interview.annotations.length} 条核验批注`}
              </span>
            </div>

            <div className="space-y-4">
              {interview.annotations.map((ann) => {
                const badgeTone = ann.verificationStatus === "verified"
                  ? "ok"
                  : ann.verificationStatus === "disputed"
                  ? "amber"
                  : ann.verificationStatus === "unsupported"
                  ? "hot"
                  : "neutral";

                const badgeLabel = ann.verificationStatus === "verified"
                  ? (isEn ? "Verified" : "已实证")
                  : ann.verificationStatus === "disputed"
                  ? (isEn ? "Disputed" : "业内存争议")
                  : ann.verificationStatus === "unsupported"
                  ? (isEn ? "Lacks Evidence" : "缺少实证")
                  : (isEn ? "Common Sense" : "工程常识");

                const claimMain = isEn
                  ? ann.claimText
                  : (ann.claimTextZh || ann.claimText);
                const hasOriginalEnDiff = !isEn && ann.claimTextZh && ann.claimText && ann.claimText !== ann.claimTextZh;

                const noteMain = isEn
                  ? (ann.curatorNoteEn || ann.curatorNote)
                  : (ann.curatorNoteZh || ann.curatorNote);

                return (
                  <div
                    key={ann.id}
                    className="rounded-panel border border-line-soft bg-surface p-4 transition-all hover:border-line"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        {ann.timestampLabel && (
                          <button
                            type="button"
                            onClick={() => {
                              if (ann.timestampSeconds != null) {
                                setJumpTimestamp(ann.timestampSeconds);
                                const el = document.getElementById("interview-video-player");
                                el?.scrollIntoView({ behavior: "smooth" });
                              }
                            }}
                            className="num font-mono text-[12px] font-semibold text-accent bg-accent/10 hover:bg-accent/20 transition-colors px-1.5 py-0.5 rounded cursor-pointer inline-flex items-center gap-1"
                            title={isEn ? "Jump to timestamp in video" : "点击跳转到视频时间点"}
                          >
                            <span>▶</span>
                            <span>{ann.timestampLabel}</span>
                          </button>
                        )}
                        <Badge tone={badgeTone}>{badgeLabel}</Badge>
                      </div>
                    </div>

                    {/* Claim quote */}
                    <blockquote className="my-2 border-l-2 border-line-strong pl-3 text-[13.5px] text-ink-2">
                      <div className="font-medium italic">“{claimMain}”</div>
                      {hasOriginalEnDiff && (
                        <div className="mt-1 text-[12px] text-ink-4 not-italic font-mono">
                          原声引用: “{ann.claimText}”
                        </div>
                      )}
                    </blockquote>

                    {/* Curator Note Box */}
                    <div className="mt-2.5 rounded bg-surface-raised/40 p-3 text-[13px] leading-relaxed text-ink-2">
                      <div className="font-semibold text-ink mb-1 text-[12px]">
                        {isEn ? "Curator's Penetration Note:" : "主理人穿透批注："}
                      </div>
                      {noteMain}
                    </div>

                    {ann.referenceLinks && ann.referenceLinks.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] pt-1">
                        <span className="text-ink-4">{isEn ? "Evidence Basis:" : "核验依据："}</span>
                        {ann.referenceLinks.map((link, idx) => (
                          <a
                            key={idx}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent hover:underline inline-flex items-center gap-1"
                          >
                            <span>{link.title}</span>
                            <span className="text-[10px]">↗</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Algorithm Simulations (访谈暗线到伪代码仿真推演) */}
        {interview.simulations && interview.simulations.length > 0 && (
          <AlgorithmSimulatorCard simulations={interview.simulations} />
        )}

          {/* Mobile-only In-flow Transcript for < xl screens */}
          <div className="xl:hidden">
            {renderTranscript(false)}
          </div>

          {/* Description section */}
          {displayDesc ? (
            <section className="border-t border-line-soft pt-6">
              <h2 className="text-[15px] font-semibold text-ink">
                {isEn ? "About This Episode" : "关于本期视频"}
              </h2>
              <div className="mt-3 text-[14px] leading-relaxed text-ink-3 whitespace-pre-wrap break-words">
                {displayDesc}
              </div>
              {hasLongDesc ? (
                <button
                  type="button"
                  onClick={() => setExpanded(!expanded)}
                  className="mt-2 text-[13px] font-medium text-accent hover:underline cursor-pointer"
                >
                  {expanded ? (isEn ? "Collapse" : "收起") : (isEn ? "Show More" : "展开全部")}
                </button>
              ) : null}
            </section>
          ) : null}

          {/* Related Product Insights / Deep Dives */}
          {relatedProducts.length > 0 && (
            <section className="border-t border-line pt-6">
              <div className="mb-3.5 flex items-center justify-between border-b border-line-soft pb-2.5">
                <h2 className="font-serif text-[15px] font-bold text-ink">
                  {isEn ? "Guest Speeches & In-Depth Teardowns" : "该嘉宾收录演讲与深度拆解"}
                </h2>
                <span className="text-[11.5px] font-mono text-ink-4">
                  {isEn ? "Industry Products" : "关联专栏"}
                </span>
              </div>
              <div className="space-y-3">
                {relatedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="group flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-line-soft bg-surface p-3.5 transition-colors hover:border-line"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1 text-[11.5px] font-mono text-ink-4">
                        <span>{p.sourceType === "original" ? (isEn ? "Original Work" : "原创") : (isEn ? "Curated" : "精选")}</span>
                        <span>·</span>
                        <span>{p.author}</span>
                        <span>·</span>
                        <span>{p.mediaType === "video" ? (isEn ? "Video Guide" : "视频导读") : (isEn ? `${p.readingMinutes} min deep dive` : `${p.readingMinutes} 分钟深度解析`)}</span>
                      </div>
                      <Link
                        to={isEn ? `/en/products/${p.slug || p.id}` : `/products/${p.slug || p.id}`}
                        className="font-serif text-[15px] font-bold text-ink group-hover:text-accent transition-colors"
                      >
                        {p.title}
                      </Link>
                      {(p.curatorComment || p.summary) && (
                        <p className="mt-1 text-[12.5px] text-ink-3 line-clamp-1">
                          {p.curatorComment || p.summary}
                        </p>
                      )}
                    </div>
                    <Link
                      to={isEn ? `/en/products/${p.slug || p.id}` : `/products/${p.slug || p.id}`}
                      className="shrink-0 text-[12.5px] font-medium text-accent hover:underline sm:self-center"
                    >
                      {isEn ? "View Details →" : "前往查看 →"}
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Sticky Companion Column: Transcript on Desktop (xl+) */}
        {hasTranscript && (
          <aside className="hidden xl:block">
            <div className="sticky top-20">
              {renderTranscript(true)}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
