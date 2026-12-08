// Audio streaming, on-demand synthesis, and Daily Brief playlist routes.
// Public open access: no login or PRO restrictions.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  getArticleAudioPath,
  loadDailyBriefPlaylist,
  synthesizeArticleAudio,
  AUDIO_RETENTION_MS,
} from "@aihot/backend/audio/tts";
import { unlink } from "node:fs/promises";
import { sendProblem } from "../http/respond.ts";

export function registerAudio(app: FastifyInstance) {
  // 1. Stream article MP3 with full HTTP 206 Range support for seeking
  app.get("/api/site/articles/:id/audio.mp3", async (req: FastifyRequest, reply: FastifyReply) => {
    const id = (req.params as { id: string }).id;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Article not found" });
    }

    let filePath = getArticleAudioPath(id);

    // If audio file exists on disk, check if it has exceeded the 3-day retention limit
    if (existsSync(filePath)) {
      try {
        const fileStat = await stat(filePath);
        if (Date.now() - fileStat.mtimeMs > AUDIO_RETENTION_MS) {
          await unlink(filePath).catch(() => {});
          return sendProblem(req, reply, {
            status: 410,
            code: "audio_expired",
            detail: "资讯语音文件仅保留最近 3 天，该内容已过有效期并已自动删除",
          });
        }
      } catch {
        // Fallthrough
      }
    } else {
      // If audio is not yet generated, synthesize on-demand (synthesizeArticleAudio enforces 3-day limit)
      try {
        const result = await synthesizeArticleAudio(id);
        filePath = result.filePath;
      } catch (err: any) {
        req.log.warn({ err, id }, "Failed to generate on-demand audio");
        const status = err?.statusCode === 410 ? 410 : 404;
        const code = err?.statusCode === 410 ? "audio_expired" : "audio_not_ready";
        return sendProblem(req, reply, {
          status,
          code,
          detail: err?.message || "Audio is not available for this article",
        });
      }
    }

    let fileSize = 0;
    try {
      fileSize = (await stat(filePath)).size;
    } catch {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Audio file not found" });
    }

    const rangeHeader = req.headers.range;

    reply.header("Content-Type", "audio/mpeg");
    reply.header("Accept-Ranges", "bytes");
    reply.header("Cache-Control", "public, max-age=86400, s-maxage=86400");
    reply.header("X-Content-Type-Options", "nosniff");

    if (rangeHeader) {
      // Parse Range: bytes=start-end
      const match = rangeHeader.match(/bytes=(\d+)-(\d+)?/);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

        if (start >= fileSize || end >= fileSize || start > end) {
          reply.header("Content-Range", `bytes */${fileSize}`);
          return reply.code(416).send("Requested Range Not Satisfiable");
        }

        const chunkLength = end - start + 1;
        reply.code(206);
        reply.header("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        reply.header("Content-Length", chunkLength);

        return reply.send(createReadStream(filePath, { start, end }));
      }
    }

    reply.code(200);
    reply.header("Content-Length", fileSize);
    return reply.send(createReadStream(filePath));
  });

  // 2. Trigger on-demand audio synthesis
  app.post("/api/site/articles/:id/audio/generate", async (req: FastifyRequest, reply: FastifyReply) => {
    const id = (req.params as { id: string }).id;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      return sendProblem(req, reply, { status: 400, code: "invalid_id", detail: "Invalid article ID" });
    }

    const body = (req.body ?? {}) as { voice?: string; rate?: string; force?: boolean };

    try {
      const res = await synthesizeArticleAudio(id, {
        voice: body.voice,
        rate: body.rate,
        force: body.force,
      });

      return reply.send({
        ok: true,
        audio: {
          url: res.audioUrl,
          durationSeconds: res.durationSeconds,
          voice: body.voice || "zh-CN-YunxiNeural",
          status: "ready",
        },
      });
    } catch (err: any) {
      req.log.error({ err, id }, "Synthesis error");
      return sendProblem(req, reply, {
        status: 500,
        code: "synthesis_failed",
        detail: err.message || "Failed to synthesize audio",
      });
    }
  });

  // 3. Daily Brief audio playlist
  app.get("/api/site/audio/daily-brief", async (req: FastifyRequest, reply: FastifyReply) => {
    const limit = Math.min(Math.max(Number((req.query as { limit?: string }).limit) || 10, 1), 30);
    try {
      const data = await loadDailyBriefPlaylist(limit);
      return reply.header("Cache-Control", "public, max-age=300, s-maxage=300").send(data);
    } catch (err: any) {
      req.log.error({ err }, "Daily brief error");
      return sendProblem(req, reply, {
        status: 500,
        code: "internal_error",
        detail: "Failed to load daily brief playlist",
      });
    }
  });
}
