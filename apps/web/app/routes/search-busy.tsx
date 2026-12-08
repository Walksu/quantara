import { titled } from "../lib/seo";
import { SITE, withSubject } from "@aihot/industry/site";
import { SearchBusy } from "./all";
import { localeFromPathname } from "../i18n/routing";

export function meta({ location }: { location?: { pathname: string } } = {}) {
  const isEn = localeFromPathname(location?.pathname ?? "") === "en";
  return [{ title: titled(isEn ? "Search Busy" : "搜索繁忙") }, { name: "robots", content: "noindex, follow" }];
}

export function headers() {
  return { "Cache-Control": "no-store" };
}

export default SearchBusy;
