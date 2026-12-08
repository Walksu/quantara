// Audit Logging & Idempotency Store for Agentic Control Gateway
import { sql } from "../db.ts";
import { newUuid } from "../lib/ids.ts";
import type { ControlAuditRecord } from "@aihot/contracts/control";

export async function logControlAudit(record: {
  keyId: string | null;
  actorName: string;
  action: string;
  method: string;
  path: string;
  clientIp: string;
  idempotencyKey?: string | null;
  requestPayload?: unknown;
  responseStatus: number;
  durationMs: number;
  errorMessage?: string | null;
}): Promise<void> {
  const id = `cal_${newUuid().replace(/-/g, "").slice(0, 16)}`;
  const payloadJson = record.requestPayload ? JSON.stringify(record.requestPayload) : null;

  try {
    await sql`
      INSERT INTO control_audit_logs (
        id, key_id, actor_name, action, method, path, client_ip, idempotency_key,
        request_payload, response_status, duration_ms, error_message, created_at
      ) VALUES (
        ${id}, ${record.keyId}, ${record.actorName}, ${record.action}, ${record.method},
        ${record.path}, ${record.clientIp}, ${record.idempotencyKey ?? null},
        ${payloadJson}::jsonb, ${record.responseStatus}, ${record.durationMs},
        ${record.errorMessage ?? null}, now()
      )
    `;
  } catch (err) {
    console.error("Failed to write control audit log:", err);
  }
}

export async function getIdempotentCachedLog(
  idempotencyKey: string
): Promise<{ status: number; payload: unknown } | null> {
  if (!idempotencyKey) return null;

  const rows = await sql<
    Array<{
      response_status: number;
      created_at: Date;
    }>
  >`
    SELECT response_status, created_at
    FROM control_audit_logs
    WHERE idempotency_key = ${idempotencyKey}
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (!rows[0]) return null;
  return {
    status: rows[0].response_status,
    payload: { idempotentReplay: true, recordedAt: rows[0].created_at },
  };
}
