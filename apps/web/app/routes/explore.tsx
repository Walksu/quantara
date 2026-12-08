import { SITE, withSubject } from "@aihot/industry/site";
import { pageMeta } from "../lib/seo";
import { localeFromPathname } from "../i18n/locale";
import { ResearchCanvas } from "../components/agent/ResearchCanvas";

export function meta({ location }: { location: { pathname: string } }) {
  const isEn = localeFromPathname(location.pathname) === "en";
  return pageMeta({
    title: isEn ? `AI Research Copilot — ${SITE.name}` : withSubject("基态探索 / 垂直知识 Agent"),
    description: isEn
      ? "Domain-specific AI multi-agent research copilot powered by Quantara: 256+ high-authority sources, 759+ founder interview transcripts, real-time GitHub trending radar, and architecture teardowns."
      : "量子基态垂直领域多智能体知识调研中枢：基于站内 256+ 顶尖信源、759+ 深度访谈逐字稿、GitHub 实时算法雷达与独家架构拆解，提供带权威引证的即时答疑与行业横评。",
    path: isEn ? "/en/explore" : "/explore",
    image: "/og/pages/explore.png",
  });
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120" };
}

export default function ExplorePage() {
  return (
    <div className="w-full pb-4 pt-1 sm:pt-2">
      <ResearchCanvas />
    </div>
  );
}
