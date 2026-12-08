import { useState, useEffect } from "react";
import type { LibraryOutlineItem } from "@aihot/contracts/library";

interface FloatingStickyTocProps {
  outline: LibraryOutlineItem[];
  title?: string;
  className?: string;
}

export function FloatingStickyToc({
  outline,
  title = "本文目录",
  className = "",
}: FloatingStickyTocProps) {
  const [activeId, setActiveId] = useState<string>(outline[0]?.id || "");

  useEffect(() => {
    if (!outline || outline.length === 0) return;

    // Observe each section heading
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          setActiveId(visibleEntries[0]!.target.id);
        }
      },
      {
        rootMargin: "-80px 0px -60% 0px",
        threshold: [0, 0.5, 1.0],
      }
    );

    for (const item of outline) {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    }

    const handleScroll = () => {
      if (window.scrollY < 120 && outline[0]) {
        setActiveId(outline[0].id);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", handleScroll);
    };
  }, [outline]);

  if (!outline || outline.length === 0) return null;

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;

    const navOffset = 84;
    const bodyRect = document.body.getBoundingClientRect().top;
    const elementRect = el.getBoundingClientRect().top;
    const offsetPosition = elementRect - bodyRect - navOffset;

    window.scrollTo({
      top: offsetPosition,
      behavior: "smooth",
    });
    setActiveId(id);
  };

  return (
    <section className={`border-t border-line pt-3.5 ${className}`} aria-label="文章导航目录">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold text-ink-3">{title}</h2>
        <span className="font-mono text-[11px] text-ink-4">{outline.length}</span>
      </div>

      <nav className="mt-3">
        <ol className="-ml-px space-y-0.5 border-l border-line max-h-[calc(100vh-280px)] overflow-y-auto scrollbar-thin">
          {outline.map((item) => {
            const isActive = activeId === item.id;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={(e) => scrollToSection(e, item.id)}
                  className={`-ml-px block border-l py-1.5 pl-3 text-[12.5px] leading-snug transition-colors ${
                    isActive
                      ? "border-accent font-medium text-ink"
                      : "border-transparent text-ink-3 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  <span className="line-clamp-2">{item.text}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>
    </section>
  );
}
