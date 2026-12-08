import { SITE } from "@aihot/industry/site";
import { pageMeta } from "../lib/seo";
import { prepareCopy } from "../lib/site-copy";
import copyZh from "@aihot/industry/pages/terms.md?raw";
import copyEn from "@aihot/industry/pages/terms.en.md?raw";
import { CopyPage, LegalFooterLinks } from "../features/copy/CopyPage";
import { useLocale, localeFromPathname } from "../lib/i18n";

const TERMS_ZH = prepareCopy(copyZh);
const TERMS_EN = prepareCopy(copyEn);

/** Shared caches may keep this page for five minutes. */
export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = location?.pathname ? localeFromPathname(location.pathname) === "en" : false;
  return pageMeta({
    title: isEn ? "Terms of Use" : "使用规则",
    description: isEn
      ? `${SITE.name} content sources, account & billing terms, permitted usage, and disclaimer.`
      : `${SITE.nameZh}的内容来源、账号与付款、允许的使用方式，以及免责。`,
    path: isEn ? "/en/terms" : "/terms",
    image: "/og/pages/terms.png",
  });
}

export default function TermsPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const data = isEn ? TERMS_EN : TERMS_ZH;

  return (
    <CopyPage
      doc={data.doc}
      rendered={data.rendered}
      eyebrow={isEn ? SITE.name : SITE.nameZh}
      footer={
        <LegalFooterLinks
          links={[
            { to: isEn ? "/en/privacy" : "/privacy", label: isEn ? "Privacy Policy" : "隐私说明" },
            { to: isEn ? "/en/agent" : "/agent", label: isEn ? "Agent Integration" : "Agent 接入页" },
          ]}
          note={
            isEn
              ? `Terms of Use ${data.doc.meta["Version"] ?? data.doc.meta["版本"] ?? "1.2"} · ${data.doc.meta["Effective Date"] ?? data.doc.meta["生效日期"] ?? "2026-10-13"}`
              : `使用规则 ${data.doc.meta["版本"] ?? "1.2"} · ${data.doc.meta["生效日期"] ?? "2026-10-13"}`
          }
        />
      }
    />
  );
}
