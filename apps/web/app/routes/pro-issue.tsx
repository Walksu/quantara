import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type { ProIssueDetail, MemberProfile } from "@aihot/contracts/pro";
import type { Route } from "./+types/pro-issue";
import { ArticleLayout } from "../components/ui/Page";
import { FeishuHeadlineBanner } from "../components/pro/FeishuHeadlineBanner";
import { apiGet, loadOr404 } from "../lib/api.server";
import { beijingDate } from "../lib/format";
import { pageMeta } from "../lib/seo";
import { localeFromPathname } from "../i18n/locale";
import { useLocale } from "../i18n/use-locale";
import { useMember } from "../lib/member";

export async function loader({ params, request }: Route.LoaderArgs) {
  const cookie = request.headers.get("cookie") || "";
  let member: MemberProfile | null = null;
  if (cookie) {
    try {
      const meRes = await apiGet<{ member?: MemberProfile }>("/api/site/auth/me", {
        signal: request.signal,
        request,
      }).catch(() => null);
      member = meRes?.member || null;
    } catch {
      // Non-blocking
    }
  }

  const issue = await loadOr404<ProIssueDetail>(
    `/api/site/pro/issues/${encodeURIComponent(params.id)}`,
    { signal: request.signal, request }
  );
  const feishuInviteUrl = process.env.FEISHU_PRO_GROUP_INVITE_URL || "";
  return { issue, feishuInviteUrl, initialMember: member };
}

export function meta({ loaderData, location }: Route.MetaArgs & { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  const issue = loaderData?.issue;
  return pageMeta({
    title: issue
      ? isEn
        ? `Issue #${issue.issueNo} · ${issue.title} — PRO Brief — ${SITE.name}`
        : `第 ${issue.issueNo} 期 · ${issue.title} — PRO 内参`
      : isEn ? "PRO Intelligence Brief" : "PRO 内参",
    description: issue?.summary || issue?.title || (isEn ? `${SITE.name} PRO Intelligence` : `${SITE.nameZh} PRO 内参`),
    path: isEn
      ? issue ? `/en/pro/${issue.id}` : "/en/pro"
      : issue ? `/pro/${issue.id}` : "/pro",
    type: "article",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=30" };
}

export default function ProIssuePage() {
  const { issue, feishuInviteUrl, initialMember } = useLoaderData<typeof loader>();
  const { member: clientMember, isPro: clientIsPro, isTeam: clientIsTeam } = useMember();
  const member = clientMember || initialMember;
  const isTeam = Boolean(clientIsTeam || member?.tier === "pro_team");
  const isPro = Boolean(clientIsPro || member?.isPro || isTeam);
  const locale = useLocale();
  const isEn = locale === "en";

  return (
    <ArticleLayout>
      <article className="pb-16 pt-5 lg:pt-2">
        {/* Breadcrumb & Issue Badge */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12.5px]">
            <Link to={isEn ? "/en/pro" : "/pro"} className="font-semibold text-accent hover:underline">
              {isEn ? "PRO Letters" : "PRO 通讯"}
            </Link>
            <span className="text-ink-4">/</span>
            <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-gold-deep">
              ISSUE #{issue.issueNo}
            </span>
          </div>

          {isTeam ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/30 px-3 py-0.5 text-[11.5px] font-bold text-sky-400">
              <span>💎</span>
              <span>{isEn ? "Team VIP Active" : "企业团队版已激活"}</span>
            </span>
          ) : isPro ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-0.5 text-[11.5px] font-bold text-gold-deep">
              <span>👑</span>
              <span>{isEn ? "PRO Member Unlocked" : "PRO 尊享已解锁"}</span>
            </span>
          ) : null}
        </div>

        {/* Member VIP Access Ribbon */}
        {isTeam ? (
          <div className="mb-5 flex items-center justify-between rounded-2xl border border-sky-500/30 bg-gradient-to-r from-sky-500/10 via-indigo-500/10 to-transparent p-3.5 text-xs text-sky-400 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="text-sm">💎</span>
              <span className="font-medium">
                {isEn
                  ? "You are reading this intelligence brief with Quantara Enterprise Team Edition VIP access"
                  : "您正在以 Quantara 企业团队版尊享身份阅读此期内参"}
              </span>
            </div>
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300">
              {isEn ? "Team Edition" : "团队特权"}
            </span>
          </div>
        ) : isPro ? (
          <div className="mb-5 flex items-center justify-between rounded-2xl border border-gold-deep/30 bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-transparent p-3.5 text-xs text-gold-deep shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="text-sm">👑</span>
              <span className="font-medium">
                {isEn
                  ? "You are reading this intelligence brief with Quantara PRO Personal VIP access"
                  : "您正在以 Quantara PRO 个人专业版尊享身份阅读此期内参"}
              </span>
            </div>
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-gold-deep">
              {isEn ? "PRO VIP" : "PRO 尊享"}
            </span>
          </div>
        ) : null}

        {/* Headline Sponsor Banner (Fold-1 co-branding) */}
        {issue.headlineSponsor && (
          <FeishuHeadlineBanner sponsor={issue.headlineSponsor} issueId={issue.id} />
        )}

        {/* Title */}
        <h1 className="font-serif text-[26px] font-bold leading-[1.35] text-ink lg:text-[32px] xl:text-[36px] xl:leading-[1.3]">
          {issue.title}
        </h1>

        {/* Meta Info */}
        <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-4">
          <time dateTime={issue.publishedAt || issue.createdAt}>
            {beijingDate(issue.publishedAt || issue.createdAt)}
          </time>
          <span>·</span>
          <span>{isEn ? `~${issue.readingMinutes} min read` : `约 ${issue.readingMinutes} 分钟阅读`}</span>
        </p>

        {/* Lead Callout */}
        {issue.summary && (
          <div className="my-6 rounded-xl border border-line-soft bg-cream p-4.5 text-[15px] leading-relaxed text-cream-ink">
            <strong className="block text-gold-deep text-[13px] uppercase tracking-wider mb-1 font-semibold">
              {isEn ? "Executive Digest & Key Takeaways" : "本期核心导读"}
            </strong>
            {issue.summary}
          </div>
        )}

        {/* Markdown Content */}
        {issue.html ? (
          <div
            className="prose prose-compact mt-6 leading-relaxed lg:mt-8"
            dangerouslySetInnerHTML={{ __html: issue.html }}
          />
        ) : (
          <div className="prose prose-compact mt-6 whitespace-pre-wrap leading-relaxed lg:mt-8">
            {issue.contentMarkdown}
          </div>
        )}

        {/* Call to action card at the bottom */}
        <div className="mt-14 rounded-2xl border border-line bg-surface-2 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="font-serif text-[18px] font-semibold text-ink flex items-center gap-2">
                <span>{isTeam ? "💎" : isPro ? "👑" : "📫"}</span>
                <span>
                  {isTeam
                    ? (isEn ? "Enterprise Team VIP Feed Active" : "企业团队版 VIP 推送通道已就绪")
                    : isPro
                    ? (isEn ? "PRO Member Channel Active" : "PRO 尊享会员读者通道已开通")
                    : (isEn ? "Enjoyed this intelligence brief?" : "喜欢这份内参？")}
                </span>
              </h3>
              <p className="mt-1 text-[13px] text-ink-3">
                {isTeam
                  ? (isEn
                      ? "Team Webhook integration and high-speed API keys are available in the Developer Hub."
                      : "您可配置企业飞书/钉钉群 Webhook 实时接收新期内参，或前往开发者中心使用 300 QPM 商业 API。")
                  : isPro
                  ? (isEn
                      ? "Join the reader group for instant push or upgrade to Team edition for private webhook channels."
                      : "加入官方飞书群第一时间接收新期内参推送，或升级至企业团队版享受群机器人直推与 300 QPM 商业流控。")
                  : (isEn
                      ? "Join our reader channel or subscribe to PRO to receive weekly issues delivered straight to your workflow."
                      : "加入量子基态官方飞书订阅群，下一期周刊发布时第一时间通过卡片送达您的飞书。")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isTeam ? (
                <>
                  <Link
                    to={isEn ? "/en/pro?tab=feishu" : "/pro?tab=feishu"}
                    className="rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-accent-contrast shadow-xs hover:opacity-90 transition-opacity"
                  >
                    {isEn ? "Team Webhook Settings →" : "配置团队 Webhook →"}
                  </Link>
                  <Link
                    to={isEn ? "/en/developer" : "/developer"}
                    className="rounded-full border border-line bg-surface px-4 py-2 text-[12.5px] font-medium text-ink hover:bg-surface-2 transition-colors"
                  >
                    {isEn ? "Developer API →" : "开发者专线 →"}
                  </Link>
                </>
              ) : isPro ? (
                <>
                  {feishuInviteUrl && (
                    <a
                      href={feishuInviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-accent-contrast shadow-xs hover:opacity-90 transition-opacity"
                    >
                      {isEn ? "Join Feishu Group →" : "加入飞书群 →"}
                    </a>
                  )}
                  <Link
                    to={isEn ? "/en/pro?tab=membership#pricing" : "/pro?tab=membership#pricing"}
                    className="rounded-full border border-gold-deep/40 bg-surface px-4 py-2 text-[12.5px] font-medium text-gold-deep hover:bg-gold-deep hover:text-white transition-all"
                  >
                    {isEn ? "Upgrade to Team Edition ↗" : "升舱团队版 ↗"}
                  </Link>
                </>
              ) : (
                feishuInviteUrl ? (
                  <a
                    href={feishuInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-accent px-5 py-2.5 text-[13.5px] font-medium text-accent-contrast shadow-xs hover:opacity-90 transition-opacity"
                  >
                    {isEn ? "Join Feishu Group →" : "加入飞书群 →"}
                  </a>
                ) : (
                  <Link
                    to={isEn ? "/en/pro" : "/pro"}
                    className="rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-medium text-bg shadow-xs hover:opacity-90 transition-opacity"
                  >
                    {isEn ? "Go to Subscription Hub →" : "前往订阅专区 →"}
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      </article>
    </ArticleLayout>
  );
}