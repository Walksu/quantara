import { useLocation } from "react-router";
import { pageMeta } from "../lib/seo";

/** Placeholder pages. The next pass fills these in; until then the route only names itself. */
const TITLES: Record<string, string> = {
  "/interviews": "访谈",
  "/pro": "PRO通讯订阅",
};

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" };
}

export function meta({ location }: { location: { pathname: string } }) {
  const title = TITLES[location.pathname] ?? "页面";
  return pageMeta({ title, description: title, path: location.pathname, noindex: true });
}

export default function EmptyPage() {
  const title = TITLES[useLocation().pathname] ?? "";
  return (
    <div className="min-h-[50vh]">
      <h1 className="pb-4 pt-5 text-[22px] font-semibold text-ink lg:pt-1">{title}</h1>
    </div>
  );
}
