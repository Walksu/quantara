import { useLocation } from "react-router";
import { localize, localeFromPathname, type Locale } from "./locale.ts";
import { t, type MessageKey } from "./messages.ts";

export function useLocale(): Locale {
  const { pathname } = useLocation();
  return localeFromPathname(pathname);
}

export function useT(): (key: MessageKey) => string {
  const locale = useLocale();
  return (key) => t(locale, key);
}

export function useLocalize(): (href: string) => string {
  const locale = useLocale();
  return (href) => localize(href, locale);
}
