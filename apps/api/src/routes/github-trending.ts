import type { FastifyInstance } from "fastify";
import { siteHandler } from "./site.ts";
import { listTrendingRepos, refreshTrendingRepos } from "@aihot/backend/github-trending/store";
import type { GithubTrendingDomain, GithubTrendingSince } from "@aihot/contracts/github-trending";

export function registerGithubTrending(app: FastifyInstance) {
  app.get(
    "/api/site/github-trending",
    siteHandler(async (req, reply) => {
      const q = req.query as { since?: string; domain?: string; language?: string; mode?: string; limit?: string };
      const since = (q.since as GithubTrendingSince) || "daily";
      const domain = (q.domain as GithubTrendingDomain) || "all";
      const mode = (q.mode as "momentum" | "stars") || "momentum";
      const language = q.language || "all";
      const limit = q.limit ? Math.min(150, Math.max(1, Number.parseInt(q.limit, 10))) : 80;

      const data = await listTrendingRepos({ since, domain, language, mode, limit });

      reply.header("Cache-Control", "public, max-age=120, s-maxage=300, stale-while-revalidate=600");
      return reply.send(data);
    })
  );

  // 触发即时更新
  app.post(
    "/api/site/github-trending/refresh",
    siteHandler(async (_req, reply) => {
      const result = await refreshTrendingRepos();
      return reply.send({ ok: true, ...result });
    })
  );
}
