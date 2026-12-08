import { sql } from "../../db.ts";
import { init } from "@paralleldrive/cuid2";
import type {
  AgentResearchCitation,
  AgentResearchFocusMode,
  AgentResearchReport,
} from "@aihot/contracts";

const createId = init({ length: 16 });

export async function createResearchSession(opts: {
  userId?: string | null;
  title: string;
  focusMode: AgentResearchFocusMode;
  tier?: "standard" | "pro" | "team";
}): Promise<string> {
  const id = `res_${createId()}`;
  await sql`
    INSERT INTO agent_research_sessions (id, user_id, title, focus_mode, tier)
    VALUES (${id}, ${opts.userId || null}, ${opts.title}, ${opts.focusMode}, ${opts.tier || "standard"})
  `;
  return id;
}

export async function saveResearchMessage(opts: {
  sessionId: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: AgentResearchCitation[];
  mode?: "fast" | "deep";
  structuredData?: Record<string, unknown>;
  tokensUsed?: number;
}): Promise<string> {
  const id = `msg_${createId()}`;
  await sql`
    INSERT INTO agent_research_messages (
      id, session_id, role, content, citations, mode, structured_data, tokens_used
    )
    VALUES (
      ${id},
      ${opts.sessionId},
      ${opts.role},
      ${opts.content},
      ${JSON.stringify(opts.citations || [])}::jsonb,
      ${opts.mode || "fast"},
      ${JSON.stringify(opts.structuredData || {})}::jsonb,
      ${opts.tokensUsed || 0}
    )
  `;
  return id;
}

export async function listRecentResearchSessions(opts?: { userId?: string | null; limit?: number }): Promise<Array<{
  id: string;
  title: string;
  focusMode: string;
  createdAt: string;
}>> {
  const limit = opts?.limit ?? 20;
  const userId = opts?.userId;

  const rows = userId
    ? await sql<{
        id: string;
        title: string;
        focus_mode: string;
        created_at: Date;
      }[]>`
        SELECT id, title, focus_mode, created_at
        FROM agent_research_sessions
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
        LIMIT ${limit}
      `
    : await sql<{
        id: string;
        title: string;
        focus_mode: string;
        created_at: Date;
      }[]>`
        SELECT id, title, focus_mode, created_at
        FROM agent_research_sessions
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    focusMode: r.focus_mode,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function getResearchSessionReport(sessionId: string): Promise<AgentResearchReport | null> {
  const sessionRows = await sql<{
    id: string;
    title: string;
    focus_mode: string;
    created_at: Date;
  }[]>`
    SELECT id, title, focus_mode, created_at
    FROM agent_research_sessions
    WHERE id = ${sessionId}
    LIMIT 1
  `;

  if (sessionRows.length === 0) return null;
  const session = sessionRows[0]!;

  const messageRows = await sql<{
    id: string;
    content: string;
    citations: any;
    mode: string;
    tokens_used: number;
    created_at: Date;
  }[]>`
    SELECT id, content, citations, mode, tokens_used, created_at
    FROM agent_research_messages
    WHERE session_id = ${sessionId} AND role = 'assistant'
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (messageRows.length === 0) return null;
  const msg = messageRows[0]!;

  return {
    id: msg.id,
    sessionId: session.id,
    title: session.title,
    markdown: msg.content,
    citations: Array.isArray(msg.citations) ? msg.citations : [],
    focusMode: session.focus_mode as AgentResearchFocusMode,
    mode: (msg.mode as "fast" | "deep") || "deep",
    tokensUsed: msg.tokens_used,
    createdAt: msg.created_at.toISOString(),
  };
}
