// PageSift Web Extraction Provider (YOLOW92/pagesift)
// High-performance, memory-bounded local web scraping and markdown conversion.
// Connects to local PageSift server (Firecrawl /v1/scrape compatible) to eliminate external token costs and latency.
import { credential } from "../config.ts";

export interface PageSiftScrapeResult {
  title: string | null;
  url: string;
  markdown: string;
  description?: string | null;
  statusCode?: number;
  metadata?: Record<string, unknown>;
}

export function isPageSiftEnabled(): boolean {
  if (process.env.PAGESIFT_DISABLED === "true") return false;
  return true;
}

export function getPageSiftBaseUrl(): string {
  const url = process.env.PAGESIFT_BASE_URL || credential("collectors", "PAGESIFT_BASE_URL") || "http://172.18.0.1:3002";
  return url.replace(/\/$/, "");
}

/**
 * Scrapes a single URL via local PageSift engine using the Firecrawl /v1/scrape API.
 * Returns clean Markdown and parsed page metadata. Returns null on failure to allow caller fallback.
 */
export async function pageSiftScrape(
  targetUrl: string,
  opts?: {
    timeoutMs?: number;
    onlyMainContent?: boolean;
    formats?: string[];
  },
): Promise<PageSiftScrapeResult | null> {
  if (!isPageSiftEnabled()) return null;

  const baseUrl = getPageSiftBaseUrl();
  const endpoint = `${baseUrl}/v1/scrape`;

  const controller = new AbortController();
  const timeoutMs = opts?.timeoutMs ?? 30_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        url: targetUrl,
        formats: opts?.formats ?? ["markdown"],
        onlyMainContent: opts?.onlyMainContent ?? true,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const json = (await res.json()) as {
      success?: boolean;
      data?: {
        markdown?: string;
        metadata?: {
          title?: string;
          description?: string;
          statusCode?: number;
          [key: string]: unknown;
        };
      };
    };

    if (!json.success || !json.data) {
      return null;
    }

    const markdown = (json.data.markdown ?? "").trim();
    const meta = json.data.metadata ?? {};
    const title = meta.title?.trim() || null;
    const description = meta.description?.trim() || null;

    return {
      title,
      url: targetUrl,
      markdown,
      description,
      statusCode: meta.statusCode,
      metadata: meta,
    };
  } catch {
    // If PageSift is temporarily unavailable or timed out, gracefully return null to fallback
    return null;
  } finally {
    clearTimeout(timer);
  }
}
