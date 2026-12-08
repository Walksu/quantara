import test from "node:test";
import assert from "node:assert/strict";
import { sql, closeDb } from "@aihot/backend/db";
import {
  createControlApiKey,
  hasScope,
  listControlApiKeys,
  revokeControlApiKey,
  verifyControlToken,
} from "@aihot/backend/control/auth";
import { getIdempotentCachedLog, logControlAudit } from "@aihot/backend/control/audit";
import { buildApp } from "../apps/api/src/app.ts";
import { buildMcpServer } from "../apps/api/src/routes/mcp.ts";
import type { ControlPrincipal } from "@aihot/contracts/control";

test("Agentic Control Gateway: Authentication & Key Management", async (t) => {
  const testKeyName = `Test Bot ${Date.now()}`;

  await t.test("createControlApiKey generates prefixed key and saves hash", async () => {
    const key = await createControlApiKey({
      name: testKeyName,
      scopes: ["sources:read", "articles:read"],
      rateLimitPerMin: 60,
    });

    assert.ok(key.rawKey.startsWith("qnt_ctrl_"));
    assert.ok(key.keyId.startsWith("ck_"));
    assert.equal(key.name, testKeyName);
    assert.deepEqual(key.scopes, ["sources:read", "articles:read"]);

    // Verify raw key authenticates successfully
    const principal = await verifyControlToken(key.rawKey);
    assert.ok(principal);
    assert.equal(principal.name, testKeyName);
    assert.equal(principal.isMaster, false);
    assert.equal(hasScope(principal, "sources:read"), true);
    assert.equal(hasScope(principal, "sources:write"), false);
    assert.equal(hasScope(principal, "articles:publish"), false);

    // Verify master environment token
    process.env.QUANTARA_CONTROL_TOKEN = "test_master_secret_12345";
    const masterPrincipal = await verifyControlToken("test_master_secret_12345");
    assert.ok(masterPrincipal);
    assert.equal(masterPrincipal.isMaster, true);
    assert.equal(hasScope(masterPrincipal, "articles:publish"), true);
    assert.equal(hasScope(masterPrincipal, "sources:write"), true);

    // Verify revoking key
    const revoked = await revokeControlApiKey(key.keyId);
    assert.equal(revoked, true);

    const afterRevoke = await verifyControlToken(key.rawKey);
    assert.equal(afterRevoke, null);
  });
});

test("Agentic Control Gateway: Audit Logs & Idempotency", async (t) => {
  const testIdempotencyKey = `idem_${Date.now()}`;

  await t.test("logControlAudit writes log and getIdempotentCachedLog retrieves it", async () => {
    await logControlAudit({
      keyId: null,
      actorName: "Test Codex",
      action: "articles:publish",
      method: "POST",
      path: "/api/control/v1/articles/art_test/publish",
      clientIp: "127.0.0.1",
      idempotencyKey: testIdempotencyKey,
      requestPayload: { reason: "Automated test" },
      responseStatus: 200,
      durationMs: 42,
    });

    const cached = await getIdempotentCachedLog(testIdempotencyKey);
    assert.ok(cached);
    assert.equal(cached.status, 200);

    const nonExistent = await getIdempotentCachedLog("unknown_key_999");
    assert.equal(nonExistent, null);
  });
});

test("Agentic Control Gateway: RESTful Endpoints & Dual-Track Integration", async (t) => {
  const app = await buildApp();
  t.after(async () => {
    await app.close();
  });

  process.env.QUANTARA_CONTROL_TOKEN = "quantara_test_master_token_sec";

  await t.test("GET /api/control/v1/ping returns service status", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/control/v1/ping",
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.ok, true);
    assert.equal(body.service, "Quantara Agentic Control Gateway");
  });

  await t.test("GET /api/control/v1/openapi.json returns valid OpenAPI 3.0 specification", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/control/v1/openapi.json",
    });
    assert.equal(res.statusCode, 200);
    const spec = JSON.parse(res.body);
    assert.equal(spec.openapi, "3.0.3");
    assert.ok(spec.paths["/sources"]);
    assert.ok(spec.paths["/articles"]);
    assert.ok(spec.paths["/ebooks/{slug}/manifest"]);
    assert.ok(spec.paths["/news"]);
    assert.ok(spec.components.securitySchemes.bearerAuth);
  });

  await t.test("Rejects unauthenticated requests with 401 Problem Details", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/control/v1/sources",
    });
    assert.equal(res.statusCode, 401);
    const body = JSON.parse(res.body);
    assert.equal(body.code, "unauthorized");
  });

  await t.test("RBAC scope enforcement: Read-only token cannot perform writes", async () => {
    const readOnlyKey = await createControlApiKey({
      name: "ReadOnly Tester",
      scopes: ["sources:read"],
    });

    // Reading sources succeeds
    const readRes = await app.inject({
      method: "GET",
      url: "/api/control/v1/sources",
      headers: {
        authorization: `Bearer ${readOnlyKey.rawKey}`,
      },
    });
    assert.equal(readRes.statusCode, 200);

    // Writing sources rejected with 403 Forbidden
    const writeRes = await app.inject({
      method: "POST",
      url: "/api/control/v1/sources",
      headers: {
        authorization: `Bearer ${readOnlyKey.rawKey}`,
      },
      payload: {
        name: "Forbidden Test Feed",
        url: "https://example.com/feed.xml",
      },
    });
    assert.equal(writeRes.statusCode, 403);
    const writeBody = JSON.parse(writeRes.body);
    assert.equal(writeBody.code, "forbidden");
  });

  await t.test("Master token executes Article & eBook operations end-to-end", async () => {
    const masterHeaders = {
      authorization: "Bearer quantara_test_master_token_sec",
    };

    // 1. Create Article Draft
    const testSlug = `control-test-${Date.now()}`;
    const createRes = await app.inject({
      method: "POST",
      url: "/api/control/v1/articles",
      headers: masterHeaders,
      payload: {
        slug: testSlug,
        title: "Test Article via Agent Control Gateway",
        summary: "Automated test article summary",
        author: "Codex Agent",
        markdown: "# Test Title\n\nThis is an automated test draft.",
      },
    });
    assert.equal(createRes.statusCode, 200);
    const createdArticle = JSON.parse(createRes.body);
    assert.ok(createdArticle.id);
    assert.equal(createdArticle.slug, testSlug);

    // 2. Publish Article
    const publishRes = await app.inject({
      method: "POST",
      url: `/api/control/v1/articles/${createdArticle.id}/publish`,
      headers: masterHeaders,
      payload: { reason: "Automated testing publish" },
    });
    assert.equal(publishRes.statusCode, 200);

    // 3. Add eBook Chapter to Article
    const chapterRes = await app.inject({
      method: "POST",
      url: `/api/control/v1/ebooks/${testSlug}/chapters`,
      headers: masterHeaders,
      payload: {
        volumeTitle: "测试卷一",
        chapterIndex: 1,
        title: "第一章：测试微架构",
        summary: "测试章节概要",
        markdown: "# 第一章\n\n测试公式：$$\\text{Loss} \\le 0.05$$",
      },
    });
    assert.equal(chapterRes.statusCode, 200);
    const chapter = JSON.parse(chapterRes.body);
    assert.equal(chapter.title, "第一章：测试微架构");

    // 4. Compile EPUB for the eBook
    const epubRes = await app.inject({
      method: "POST",
      url: `/api/control/v1/ebooks/${testSlug}/compile-epub`,
      headers: masterHeaders,
    });
    assert.equal(epubRes.statusCode, 200);
    const epubData = JSON.parse(epubRes.body);
    assert.equal(epubData.status, "valid");
    assert.ok(epubData.epubSizeBytes > 500);
    assert.ok(epubData.hashSha256);

    // 5. Withdraw Article
    const withdrawRes = await app.inject({
      method: "POST",
      url: `/api/control/v1/articles/${createdArticle.id}/withdraw`,
      headers: masterHeaders,
      payload: { reason: "Testing withdrawal" },
    });
    assert.equal(withdrawRes.statusCode, 200);

    // Cleanup article
    await sql`DELETE FROM ebook_chapters WHERE book_id = ${createdArticle.id}`;
    await sql`DELETE FROM library_articles WHERE id = ${createdArticle.id}`;
  });
});

test("Agentic Control Gateway: Admin MCP Tools via McpServer", async (t) => {
  const controlPrincipal: ControlPrincipal = {
    keyId: "ck_test_mcp",
    name: "Codex MCP Workstation",
    scopes: ["admin:full"],
    isMaster: true,
    rateLimitPerMin: 500,
  };

  const server = buildMcpServer({
    key: null,
    control: controlPrincipal,
    clientIpHash: "127.0.0.1",
    userAgent: "Codex/1.0",
  });

  assert.ok(server);
});

test.after(async () => {
  await closeDb();
});
