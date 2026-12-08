// Admin MCP Tools Extension for Agentic Control (Codex, Cursor, Claude Desktop)
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import type { ControlPrincipal } from "@aihot/contracts/control";
import { hasScope } from "@aihot/backend/control/auth";
import { createSource, fetchNow, listSources } from "@aihot/backend/admin/sources";
import {
  listAdmin,
  publishArticle,
  readPublished,
  saveMarkdown,
  updateMarkdown,
  withdrawArticle,
} from "@aihot/backend/library/store";
import { getBookManifest, listBookChapters, upsertBookChapter } from "@aihot/backend/library/ebooks";
import { generateEpub } from "@aihot/backend/library/epub";
import { mergeStories, searchContent, setVisibility } from "@aihot/backend/admin/content";
import { ingestItems } from "@aihot/backend/ingest/items";

function textResult(text: string, data?: unknown) {
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: data ? { ...((typeof data === "object" ? data : { data }) as object) } : undefined,
  };
}

function errorResult(message: string) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: `[Error] ${message}` }],
  };
}

export function registerControlMcpTools(server: McpServer, principal: ControlPrincipal) {
  const actor = principal.isMaster ? `master:${principal.name}` : `bot:${principal.name}`;

  // 1. Sources List
  server.registerTool(
    "control_sources_list",
    {
      description: "List information sources, scrape frequency, and health statistics.",
      inputSchema: z.object({
        q: z.string().optional().describe("Keyword search"),
        health: z.enum(["healthy", "failing", "stale"]).optional(),
        limit: z.number().int().min(1).max(100).default(30),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "sources:read")) return errorResult("Forbidden: requires sources:read scope");
      const res = await listSources({ q: args.q, health: args.health, page: 1 });
      const total = res.totals?.total ?? res.rows.length;
      const summary = `Found ${total} sources. (Showing ${res.rows.length} rows)`;
      return textResult(summary, res);
    }
  );

  // 2. Sources Create
  server.registerTool(
    "control_sources_create",
    {
      description: "Create and register a new information source (RSS, GitHub repo, ArXiv search, web crawl).",
      inputSchema: z.object({
        name: z.string().describe("Source display name"),
        url: z.string().url().describe("Feed or repo URL"),
        kind: z.enum(["rss", "atom", "json", "scraper", "github", "arxiv"]).default("rss"),
        category: z.string().default("infrastructure"),
        cronExpression: z.string().optional().describe("Cron schedule, e.g. '*/30 * * * *'"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "sources:write")) return errorResult("Forbidden: requires sources:write scope");
      const res = await createSource(args as any, actor);
      if (res.created) {
        return textResult(`Source created: ${res.source.name} (ID: ${res.source.id})`, res.source);
      }
      return textResult(`Source already exists: ${res.duplicate.name} (ID: ${res.duplicate.id})`, res.duplicate);
    }
  );

  // 3. Sources Fetch Now
  server.registerTool(
    "control_sources_fetch",
    {
      description: "Trigger immediate crawl of a specific source.",
      inputSchema: z.object({
        id: z.string().describe("Source ID"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "sources:write")) return errorResult("Forbidden: requires sources:write scope");
      const res = await fetchNow(args.id, actor);
      if (!res) return errorResult(`Source not found: ${args.id}`);
      return textResult(`Scrape triggered for source ${args.id}`, res);
    }
  );

  // 4. Articles List
  server.registerTool(
    "control_articles_list",
    {
      description: "List long-form articles and technical dossiers by status.",
      inputSchema: z.object({
        status: z.enum(["draft", "published", "withdrawn"]).optional(),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "articles:read")) return errorResult("Forbidden: requires articles:read scope");
      const rows = await listAdmin(args.status as any);
      return textResult(`Retrieved ${rows.length} articles.`, { articles: rows });
    }
  );

  // 5. Articles Upsert Draft
  server.registerTool(
    "control_articles_upsert",
    {
      description: "Create or update an article draft in Markdown (supports Showcase and Carousel interactive widgets).",
      inputSchema: z.object({
        id: z.string().optional().describe("Article ID if updating existing article"),
        slug: z.string().optional().describe("URL slug"),
        title: z.string().describe("Article title"),
        summary: z.string().optional().describe("Executive summary"),
        author: z.string().optional(),
        markdown: z.string().describe("Article markdown content"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "articles:write")) return errorResult("Forbidden: requires articles:write scope");
      if (args.id) {
        const updated = await updateMarkdown(args.id, args, actor);
        if (!updated) return errorResult(`Article not found: ${args.id}`);
        return textResult(`Article updated: ${updated.title} (ID: ${args.id})`, updated);
      }
      const created = await saveMarkdown(args as any, actor);
      return textResult(`Article draft created: ${created.title} (ID: ${created.id})`, created);
    }
  );

  // 6. Articles Publish
  server.registerTool(
    "control_articles_publish",
    {
      description: "Publish an article draft to production.",
      inputSchema: z.object({
        id: z.string().describe("Article ID"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "articles:publish")) return errorResult("Forbidden: requires articles:publish scope");
      await publishArticle(args.id, actor);
      return textResult(`Article successfully published to production: ${args.id}`);
    }
  );

  // 7. Articles Withdraw
  server.registerTool(
    "control_articles_withdraw",
    {
      description: "Withdraw/unpublish an article from production.",
      inputSchema: z.object({
        id: z.string().describe("Article ID"),
        reason: z.string().optional().default("Withdrawn via MCP Agent"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "articles:publish")) return errorResult("Forbidden: requires articles:publish scope");
      await withdrawArticle(args.id, actor);
      return textResult(`Article successfully withdrawn: ${args.id} (Reason: ${args.reason})`);
    }
  );

  // 8. E-Book Manifest
  server.registerTool(
    "control_ebook_manifest",
    {
      description: "Get full structure and reading time of an eBook whitepaper.",
      inputSchema: z.object({
        slug: z.string().describe("Article slug"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "ebooks:read")) return errorResult("Forbidden: requires ebooks:read scope");
      const article = await readPublished(args.slug);
      if (!article || !article.id) return errorResult(`eBook not found for slug: ${args.slug}`);
      const manifest = await getBookManifest(article.id, article.title, article.slug, article.summary);
      return textResult(`eBook '${manifest.bookTitle}': ${manifest.totalChapters} chapters in ${manifest.volumes.length} volumes.`, manifest);
    }
  );

  // 9. E-Book Upsert Chapter
  server.registerTool(
    "control_ebook_upsert_chapter",
    {
      description: "Idempotently upsert an eBook chapter by volume and chapter_index.",
      inputSchema: z.object({
        slug: z.string().describe("Article slug"),
        volumeTitle: z.string().default("正文卷"),
        chapterIndex: z.number().int().default(1),
        title: z.string().describe("Chapter title"),
        summary: z.string().optional(),
        markdown: z.string().describe("Chapter Markdown text"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "ebooks:write")) return errorResult("Forbidden: requires ebooks:write scope");
      const article = await readPublished(args.slug);
      if (!article || !article.id) return errorResult(`eBook not found for slug: ${args.slug}`);
      const ch = await upsertBookChapter({
        bookId: article.id,
        volumeTitle: args.volumeTitle,
        chapterIndex: args.chapterIndex,
        title: args.title,
        summary: args.summary,
        markdown: args.markdown,
      });
      return textResult(`Chapter saved: ${ch.title} (ID: ${ch.id}, Read time: ~${ch.estimatedReadMin}m)`, ch);
    }
  );

  // 10. E-Book Compile EPUB
  server.registerTool(
    "control_ebook_compile_epub",
    {
      description: "Pre-compile and validate an EPUB 3.0 publication.",
      inputSchema: z.object({
        slug: z.string().describe("Article slug"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "ebooks:compile")) return errorResult("Forbidden: requires ebooks:compile scope");
      const epubBuffer = await generateEpub(args.slug);
      if (!epubBuffer) return errorResult(`Failed to generate EPUB for: ${args.slug}`);
      const hash = createHash("sha256").update(epubBuffer).digest("hex");
      return textResult(
        `EPUB generated successfully: ${args.slug}.epub (${(epubBuffer.length / 1024).toFixed(1)} KB, SHA256: ${hash.slice(0, 16)}...)`,
        { sizeBytes: epubBuffer.length, hashSha256: hash }
      );
    }
  );

  // 11. News Search
  server.registerTool(
    "control_news_search",
    {
      description: "Search news items and stories by query.",
      inputSchema: z.object({
        q: z.string().describe("Search keyword"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "news:read")) return errorResult("Forbidden: requires news:read scope");
      const items = await searchContent(args.q);
      return textResult(`Found ${items.length} news items matching '${args.q}'.`, { items });
    }
  );

  // 12. News Create Flash Item
  server.registerTool(
    "control_news_create",
    {
      description: "Insert an urgent flash news item into the pipeline.",
      inputSchema: z.object({
        title: z.string().describe("News headline"),
        sourceUrl: z.string().url().describe("Original source URL"),
        summary: z.string().optional(),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "news:write")) return errorResult("Forbidden: requires news:write scope");
      const res = await ingestItems({
        sourceId: "mcp_agent_flash",
        sourceName: "MCP Agent Flash",
        items: [{ title: args.title, url: args.sourceUrl, publishedAt: new Date().toISOString() }],
      });
      return textResult(`Flash news item ingested: ${args.title}`, res);
    }
  );

  // 13. News Set Visibility
  server.registerTool(
    "control_news_set_visibility",
    {
      description: "Toggle news item front-end visibility (soft unpublish or re-enable).",
      inputSchema: z.object({
        id: z.string().describe("News item ID"),
        visible: z.boolean(),
        reason: z.string().optional().default("MCP control command"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "news:write")) return errorResult("Forbidden: requires news:write scope");
      await setVisibility(args.id, { visibility: args.visible ? "visible" : "hidden", reason: args.reason } as never, actor);
      return textResult(`Visibility for news item ${args.id} set to: ${args.visible ? "visible" : "hidden"}`);
    }
  );

  // 14. News Merge Stories
  server.registerTool(
    "control_news_merge_stories",
    {
      description: "Merge multiple related stories into one consolidated event.",
      inputSchema: z.object({
        fromStoryId: z.number().int(),
        intoStoryId: z.number().int(),
        reason: z.string().describe("Rationale for merger"),
      }),
    },
    async (args) => {
      if (!hasScope(principal, "news:admin")) return errorResult("Forbidden: requires news:admin scope");
      const res = await mergeStories(args.fromStoryId, args.intoStoryId, args.reason, actor);
      return textResult(`Stories merged: #${args.fromStoryId} into #${args.intoStoryId}`, res);
    }
  );
}
