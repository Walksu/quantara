import { SITE } from "@aihot/industry/site";
import { pageMeta } from "../lib/seo";
import { prepareCopy } from "../lib/site-copy";
import copyZh from "@aihot/industry/pages/privacy.md?raw";
import copyEn from "@aihot/industry/pages/privacy.en.md?raw";
import { CopyPage, LegalFooterLinks } from "../features/copy/CopyPage";
import { useLocale, localeFromPathname } from "../lib/i18n";

const PRIVACY_ZH = prepareCopy(copyZh);
const PRIVACY_EN = prepareCopy(copyEn);

/** Shared caches may keep this page for five minutes. */
export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn ? "Privacy Policy" : "隐私说明",
    description: isEn
      ? `How ${SITE.name} processes browser local state, accounts, billing, emails, feedback, and server logs.`
      : `${SITE.nameZh}如何处理浏览器本地数据、账号、付款、日报邮件、反馈和访问日志。`,
    path: isEn ? "/en/privacy" : "/privacy",
    image: "/og/pages/privacy.png",
  });
}

export default function PrivacyPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const data = isEn ? PRIVACY_EN : PRIVACY_ZH;

  return (
    <CopyPage
      doc={data.doc}
      rendered={data.rendered}
      eyebrow={isEn ? SITE.name : SITE.nameZh}
      footer={
        <LegalFooterLinks
          links={[
            { to: isEn ? "/en/terms" : "/terms", label: isEn ? "Terms of Use" : "使用规则" },
            { to: isEn ? "/en/feedback" : "/feedback", label: isEn ? "Feedback" : "反馈页" },
          ]}
          note={
            isEn
              ? `Privacy Policy ${data.doc.meta["Version"] ?? data.doc.meta["版本"] ?? "1.2"} · ${data.doc.meta["Effective Date"] ?? data.doc.meta["生效日期"] ?? "2026-10-13"}`
              : `隐私说明 ${data.doc.meta["版本"] ?? "1.2"} · ${data.doc.meta["生效日期"] ?? "2026-10-13"}`
          }
        />
      }
    />
  );
}
