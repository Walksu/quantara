import type { SiteItemDetail, PrimarySourceLink, PrimaryLinkType, PrimarySourceArchetype } from "@aihot/contracts/site";
import { IconArrowUpRight, IconDoc, IconDownload, IconExternal, IconGlobe, IconCode } from "../icons";

interface PrimarySourceCardProps {
  item: SiteItemDetail;
  isEn?: boolean;
}

const ARCHETYPE_NAMES: Record<PrimarySourceArchetype, { zh: string; en: string }> = {
  paper: { zh: "学术论文", en: "Academic Paper" },
  open_source: { zh: "开源仓库", en: "Open Source" },
  model_release: { zh: "模型发布", en: "Model Release" },
  official_announcement: { zh: "官方公告", en: "Official Announcement" },
  deep_dive: { zh: "一手复盘", en: "Original Deep Dive" },
};

function formatLinkLabel(link: PrimarySourceLink, isEn: boolean): string {
  // If original label is generic or long, localize elegantly
  if (link.label) {
    if (isEn) {
      if (link.label.includes("arXiv") || link.type === "paper_page") return "arXiv Paper";
      if (link.label.includes("PDF") || link.type === "paper_pdf") return "PDF Download";
      if (link.label.includes("GitHub") || link.type === "code_repo") return "GitHub Repository";
      if (link.label.includes("Hugging") || link.type === "model_weights") return "Hugging Face Weights";
      if (link.label.includes("项目") || link.type === "project_page") return "Project Homepage";
      if (link.label.includes("博客") || link.type === "official_blog") return "Official Blog Post";
      if (link.label.includes("推文") || link.type === "author_thread") return "Author Thread";
    }
    return link.label;
  }
  const defaultLabels: Record<PrimaryLinkType, { zh: string; en: string }> = {
    paper_page: { zh: "论文主页", en: "Paper Page" },
    paper_pdf: { zh: "PDF 原文直链", en: "PDF Download" },
    code_repo: { zh: "开源代码仓库", en: "Code Repository" },
    project_page: { zh: "项目主页", en: "Project Page" },
    official_blog: { zh: "官方发布博客", en: "Official Blog" },
    author_thread: { zh: "作者解读推文", en: "Author Thread" },
    model_weights: { zh: "模型权重卡片", en: "Model Weights" },
    demo_live: { zh: "在线体验", en: "Live Demo" },
    technical_report: { zh: "技术报告", en: "Technical Report" },
    video_keynote: { zh: "演讲视频", en: "Keynote Video" },
  };
  return isEn ? defaultLabels[link.type]?.en || "Source Link" : defaultLabels[link.type]?.zh || "信源直链";
}

function getLinkIcon(type: PrimaryLinkType) {
  switch (type) {
    case "paper_pdf":
      return <IconDownload size={13} className="shrink-0 text-ink-4 group-hover:text-accent transition-colors" />;
    case "paper_page":
    case "technical_report":
      return <IconDoc size={13} className="shrink-0 text-ink-4 group-hover:text-accent transition-colors" />;
    case "code_repo":
      return <IconCode size={13} className="shrink-0 text-ink-4 group-hover:text-accent transition-colors" />;
    case "project_page":
    case "demo_live":
    case "official_blog":
      return <IconGlobe size={13} className="shrink-0 text-ink-4 group-hover:text-accent transition-colors" />;
    default:
      return <IconExternal size={13} className="shrink-0 text-ink-4 group-hover:text-accent transition-colors" />;
  }
}

export function PrimarySourceCard({ item, isEn = false }: PrimarySourceCardProps) {
  const trace = item.primarySource;
  if (!trace) return null;

  const archetype = ARCHETYPE_NAMES[trace.archetype] || ARCHETYPE_NAMES.paper;

  return (
    <div className="space-y-2">
      {/* Meta Line: Type · Subtitle / Date */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-ink-4">
        <span>{isEn ? archetype.en : archetype.zh}</span>
        {trace.subtitle && (
          <>
            <span>·</span>
            <span>{trace.subtitle}</span>
          </>
        )}
        {trace.publishedOn && (
          <>
            <span>·</span>
            <span>{trace.publishedOn}</span>
          </>
        )}
      </div>

      {/* Primary Canonical Title */}
      <h3 className="font-serif text-[13.5px] font-bold leading-snug text-ink">
        {trace.title}
      </h3>

      {/* Core Entities (Institutions / Authors) */}
      {trace.entities && trace.entities.length > 0 && (
        <div className="text-[12px] leading-relaxed text-ink-3">
          {trace.entities.map((e) => e.name).join(" · ")}
        </div>
      )}

      {/* Core Thesis / Thesis Quote */}
      {trace.summary && (
        <p className="border-l-2 border-line pl-2.5 text-[12px] leading-relaxed text-ink-3 italic">
          “{trace.summary}”
        </p>
      )}

      {/* Direct Link Matrix */}
      {trace.links && trace.links.length > 0 && (
        <ul className="mt-2.5 space-y-0.5 border-t border-line/60 pt-2">
          {trace.links.map((link: PrimarySourceLink, idx: number) => (
            <li key={idx}>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between py-1 text-[12px] text-ink-2 transition-colors hover:text-accent"
              >
                <span className="flex items-center gap-1.5 truncate">
                  {getLinkIcon(link.type)}
                  <span className="truncate">{formatLinkLabel(link, isEn)}</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] text-ink-4 opacity-70 group-hover:opacity-100 group-hover:text-accent transition-all shrink-0">
                  {link.domain && <span className="font-mono text-[10.5px]">{link.domain}</span>}
                  <IconArrowUpRight size={11} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
