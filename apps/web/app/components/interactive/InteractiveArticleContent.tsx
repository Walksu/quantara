import { useMemo } from "react";
import { FeatureShowcase, type FeatureShowcaseProps } from "./FeatureShowcase";
import { RichMediaCarousel, type RichMediaCarouselProps } from "./RichMediaCarousel";

interface InteractiveArticleContentProps {
  html: string;
  className?: string;
}

interface ContentSegment {
  type: "html" | "showcase" | "carousel" | "error";
  htmlContent?: string;
  showcaseProps?: FeatureShowcaseProps;
  carouselProps?: RichMediaCarouselProps;
  errorMessage?: string;
}

function unescapeHtmlAttr(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function safeParseWidgetJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (err) {
    // If standard JSON.parse fails due to unescaped newlines/tabs inside string literals
    try {
      const sanitized = raw.replace(/"((?:[^"\\]|\\.)*)"/gs, (_, inside) => {
        const escaped = inside
          .replace(/\n/g, "\\n")
          .replace(/\r/g, "\\r")
          .replace(/\t/g, "\\t");
        return `"${escaped}"`;
      });
      return JSON.parse(sanitized);
    } catch {
      throw err;
    }
  }
}

export function InteractiveArticleContent({
  html,
  className = "prose prose-compact mt-6 lg:mt-8",
}: InteractiveArticleContentProps) {
  const segments = useMemo<ContentSegment[]>(() => {
    if (!html) return [];

    const widgetRegex = /<div class="quantara-interactive-widget" data-widget="(showcase|carousel)" data-props="([\s\S]*?)"><\/div>/g;
    const result: ContentSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = widgetRegex.exec(html)) !== null) {
      const matchIndex = match.index;
      // Preceding HTML prose
      if (matchIndex > lastIndex) {
        const precedingHtml = html.slice(lastIndex, matchIndex);
        if (precedingHtml.trim()) {
          result.push({ type: "html", htmlContent: precedingHtml });
        }
      }

      const widgetKind = match[1];
      const rawProps = match[2] ?? "";

      try {
        const parsedProps = safeParseWidgetJson(unescapeHtmlAttr(rawProps));
        if (widgetKind === "showcase") {
          result.push({
            type: "showcase",
            showcaseProps: parsedProps as FeatureShowcaseProps,
          });
        } else if (widgetKind === "carousel") {
          result.push({
            type: "carousel",
            carouselProps: parsedProps as RichMediaCarouselProps,
          });
        }
      } catch (err) {
        result.push({
          type: "error",
          errorMessage: `交互组件配置解析错误: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      lastIndex = widgetRegex.lastIndex;
    }

    // Trailing HTML prose
    if (lastIndex < html.length) {
      const remainingHtml = html.slice(lastIndex);
      if (remainingHtml.trim()) {
        result.push({ type: "html", htmlContent: remainingHtml });
      }
    }

    return result;
  }, [html]);

  if (segments.length === 0) {
    return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  }

  return (
    <div className="interactive-article-flow">
      {segments.map((seg, idx) => {
        if (seg.type === "html" && seg.htmlContent) {
          return (
            <div
              key={idx}
              className={className}
              dangerouslySetInnerHTML={{ __html: seg.htmlContent }}
            />
          );
        }

        if (seg.type === "showcase" && seg.showcaseProps) {
          return (
            <div key={idx} className="my-8">
              <FeatureShowcase {...seg.showcaseProps} />
            </div>
          );
        }

        if (seg.type === "carousel" && seg.carouselProps) {
          return (
            <div key={idx} className="my-8">
              <RichMediaCarousel {...seg.carouselProps} />
            </div>
          );
        }

        if (seg.type === "error") {
          return (
            <div
              key={idx}
              className="my-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs font-mono text-rose-500"
            >
              {seg.errorMessage}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
