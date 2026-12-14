// Page metadata from one place: title template, canonical address, OG images, robots. The site's name
// and wording come from the industry pack (industry/site.ts); its address from SITE_URL.
import type { MetaDescriptor } from "react-router";
import { SITE, siteBrand } from "@aihot/industry/site";
import { localize, localeFromPathname, stripLocale, type Locale } from "../i18n/locale";
import { t } from "../i18n/messages";

/**
 * The site's address: SITE_URL while rendering on the server (what crawlers and share previews read),
 * the page's own origin in the browser.
 */
export function siteUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return (process.env.SITE_URL || SITE.defaultUrl).replace(/\/+$/, "");
}

export const HOME_TITLE = SITE.homeTitle;
export const SITE_DESCRIPTION = SITE.description;

export interface PageMetaInput {
  title?: string | null;
  /** Use `title` verbatim as the document title (no " · <site>" suffix). */
  rawTitle?: boolean;
  description?: string | null;
  path: string;
  image?: string | null;
  noindex?: boolean;
  nofollow?: boolean;
  type?: "website" | "article";
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
  /** Reader language. Defaults from `path` when omitted. */
  locale?: Locale;
}

/**
 * A list page's own address (canonical, og:url) from the filters it applied: tracking and unknown
 * parameters (`?from=timeline`, `utm_*`) never become part of it. The page caches keep one copy across
 * such parameters, so the address in that copy must not depend on them either.
 */
export function listPath(path: string, params: Record<string, string | number | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") sp.set(k, String(v));
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

/** "Title · Site". */
export function titled(title: string, locale: Locale = "zh"): string {
  return `${title} · ${siteBrand(locale)}`;
}

export function pageMeta(input: PageMetaInput): MetaDescriptor[] {
  const base = siteUrl();
  const locale = input.locale ?? localeFromPathname(input.path.split("?")[0] ?? "/");
  const path = localize(input.path, locale);
  const homeTitle = locale === "en" ? t(locale, "site.homeTitle") : HOME_TITLE;
  const title = input.title ? (input.rawTitle ? input.title : titled(input.title, locale)) : homeTitle;
  const description = input.description ?? (locale === "en" ? t(locale, "site.description") : SITE_DESCRIPTION);
  const url = `${base}${path}`;
  const defaultImage = locale === "en" ? `${base}/og/site-en.png` : `${base}/og/site.png`;
  const image = input.image ? (input.image.startsWith("http") ? input.image : `${base}${input.image}`) : defaultImage;
  const bare = stripLocale(path.split("?")[0] ?? "/");
  const query = path.includes("?") ? path.slice(path.indexOf("?")) : "";
  const zhUrl = `${base}${bare}${query}`;
  const enUrl = `${base}${localize(`${bare}${query}`, "en")}`;
  const tags: MetaDescriptor[] = [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { tagName: "link", rel: "alternate", hrefLang: "zh-CN", href: zhUrl },
    { tagName: "link", rel: "alternate", hrefLang: "en", href: enUrl },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: zhUrl },
    { property: "og:site_name", content: siteBrand(locale) },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:title", content: input.title ?? homeTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:locale", content: locale === "en" ? "en_US" : "zh_CN" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: input.title ?? homeTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
  ];
  if (input.noindex) tags.push({ name: "robots", content: input.nofollow ? "noindex, nofollow" : "noindex, follow" });

  // Webmaster & Search Engine Verification (Google, Baidu, Bing)
  if (path === "/" || path === "/en" || bare === "/") {
    const env = typeof process !== "undefined" ? process.env : undefined;
    const googleVerify = env?.GOOGLE_SITE_VERIFICATION;
    const baiduVerify = env?.BAIDU_SITE_VERIFICATION;
    const bingVerify = env?.BING_SITE_VERIFICATION;
    if (googleVerify) tags.push({ name: "google-site-verification", content: googleVerify });
    if (baiduVerify) tags.push({ name: "baidu-site-verification", content: baiduVerify });
    if (bingVerify) tags.push({ name: "msvalidate.01", content: bingVerify });
  }

  if (input.jsonLd) tags.push({ "script:ld+json": input.jsonLd });
  return tags;
}

/** Page meta that follows the request path, so /en keeps an English canonical URL. */
export function readerMeta(pathname: string, input: PageMetaInput): MetaDescriptor[] {
  return pageMeta({ ...input, locale: localeFromPathname(pathname) });
}

export function organizationLd() {
  const base = siteUrl();
  const founder = SITE.organization.founder;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE.organization.name,
    url: base,
    logo: `${base}/icon.png`,
    ...(founder ? { founder: { "@type": "Person", name: founder.name, ...(founder.description ? { description: founder.description } : {}), ...(founder.url ? { sameAs: [founder.url] } : {}) } } : {}),
  };
}

export function breadcrumbLd(items: Array<{ name: string; path: string }>) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${base}${it.path}` })),
  };
}

export interface ArticleLdInput {
  title: string;
  description: string;
  path: string;
  publishedAt: string | Date;
  updatedAt?: string | Date | null;
  image?: string | null;
  authorName?: string | null;
  authorUrl?: string | null;
  category?: string | null;
  keywords?: string[];
  locale?: Locale;
}

/** Schema.org NewsArticle structured data for Google News, Rich Snippets, and GEO / AI citations. */
export function articleLd(input: ArticleLdInput) {
  const base = siteUrl();
  const locale = input.locale ?? "zh";
  const url = `${base}${input.path}`;
  const pubDate = new Date(input.publishedAt).toISOString();
  const modDate = input.updatedAt ? new Date(input.updatedAt).toISOString() : pubDate;
  const image = input.image
    ? (input.image.startsWith("http") ? input.image : `${base}${input.image}`)
    : `${base}/og/site.png`;

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: input.title,
    description: input.description,
    inLanguage: locale === "en" ? "en-US" : "zh-CN",
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    image: [image],
    datePublished: pubDate,
    dateModified: modDate,
    author: input.authorName
      ? {
          "@type": "Organization",
          name: input.authorName,
          ...(input.authorUrl ? { url: input.authorUrl } : {}),
        }
      : organizationLd(),
    publisher: organizationLd(),
    ...(input.category ? { articleSection: input.category } : {}),
    ...(input.keywords && input.keywords.length > 0 ? { keywords: input.keywords.join(", ") } : {}),
  };
}

export const newsArticleLd = articleLd;

function safeIsoDate(value: string | Date): string | undefined {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export interface ScholarlyArticleLdInput {
  title: string;
  description: string;
  path: string;
  publishedAt: string | Date;
  updatedAt?: string | Date | null;
  image?: string | null;
  authors?: string | string[] | null;
  affiliations?: string | null;
  arxivId?: string | null;
  arxivUrl?: string | null;
  pdfUrl?: string | null;
  venueLabel?: string | null;
  topic?: string | null;
  keywords?: string[];
  locale?: Locale;
}

/** Schema.org ScholarlyArticle structured data for frontier papers, Google Scholar / Search & GEO citations. */
export function scholarlyArticleLd(input: ScholarlyArticleLdInput) {
  const base = siteUrl();
  const locale = input.locale ?? "zh";
  const url = `${base}${input.path}`;
  const pubDate = safeIsoDate(input.publishedAt);
  const modDate = input.updatedAt ? safeIsoDate(input.updatedAt) : pubDate;
  const image = input.image
    ? (input.image.startsWith("http") ? input.image : `${base}${input.image}`)
    : `${base}/og/${locale === "en" ? "site-en.png" : "site.png"}`;

  const authorList = (
    Array.isArray(input.authors)
      ? input.authors
      : (input.authors ?? "").split(",")
  )
    .map((a) => a.trim())
    .filter(Boolean);

  const sameAs = [input.arxivUrl, input.pdfUrl].filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));

  return {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: input.title,
    name: input.title,
    description: input.description,
    inLanguage: locale === "en" ? "en-US" : "zh-CN",
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    image: [image],
    ...(pubDate ? { datePublished: pubDate } : {}),
    ...(modDate ? { dateModified: modDate } : {}),
    author: authorList.length > 0
      ? authorList.map((name) => ({
          "@type": "Person",
          name,
          ...(input.affiliations ? { affiliation: { "@type": "Organization", name: input.affiliations } } : {}),
        }))
      : organizationLd(),
    publisher: organizationLd(),
    ...(input.arxivId ? { identifier: `arXiv:${input.arxivId}` } : {}),
    ...(input.venueLabel ? { isPartOf: { "@type": "Periodical", name: input.venueLabel } } : {}),
    ...(input.topic ? { articleSection: input.topic } : {}),
    ...(input.keywords && input.keywords.length > 0 ? { keywords: input.keywords.join(", ") } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export interface VideoLdInput {
  title: string;
  description: string;
  path: string;
  videoId: string;
  publishedAt: string | Date;
  thumbnailUrl: string;
  channelName: string;
  interviewee?: string | null;
  intervieweeTitle?: string | null;
  locale?: Locale;
}

/** Schema.org VideoObject structured data for Google Video, Rich Snippets, and Perplexity/SearchGPT GEO citations. */
export function videoLd(input: VideoLdInput) {
  const base = siteUrl();
  const locale = input.locale ?? "zh";
  const url = `${base}${input.path}`;
  const pubDate = new Date(input.publishedAt).toISOString();

  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: input.title,
    description: input.description || input.title,
    thumbnailUrl: [input.thumbnailUrl],
    uploadDate: pubDate,
    embedUrl: `https://www.youtube-nocookie.com/embed/${input.videoId}`,
    contentUrl: `https://www.youtube.com/watch?v=${input.videoId}`,
    inLanguage: locale === "en" ? "en-US" : "zh-CN",
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    author: input.interviewee
      ? {
          "@type": "Person",
          name: input.interviewee,
          ...(input.intervieweeTitle ? { jobTitle: input.intervieweeTitle } : {}),
        }
      : {
          "@type": "Organization",
          name: input.channelName,
        },
    publisher: organizationLd(),
  };
}

export function collectionPageLd(name: string, description: string, path: string, locale: Locale = "zh") {
  const base = siteUrl();
  const url = `${base}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url,
    inLanguage: locale === "en" ? "en-US" : "zh-CN",
    publisher: organizationLd(),
  };
}
