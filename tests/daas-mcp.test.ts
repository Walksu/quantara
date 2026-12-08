import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  checkRateLimit,
  createApiKey,
  getApiKeyById,
  getDaaSOvreviewStats,
  getTodayKeyUsage,
  listApiKeys,
  recordKeyUsage,
  revokeApiKey,
  verifyApiKey,
} from "@aihot/backend/daas/index";
import { DAAS_PLANS } from "@aihot/contracts/daas";
import { MCP_TOOL_NAMES } from "@aihot/contracts/mcp";
import { buildApp } from "../apps/api/src/app.ts";

const MCP_HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};

function parseMcpPayload(payload: string) {
  if (payload.includes("data: ")) {
    const dataLine = payload.split("\n").find((l) => l.startsWith("data: "));
    if (dataLine) {
      return JSON.parse(dataLine.slice(6));
    }
  }
  return JSON.parse(payload);
}

test("DaaS & MCP Feed Commercial Data Engine", async (t) => {
  const testClient = `TestClient_${Date.now()}`;
  let testKeyId = "";
  let testRawKey = "";
  let teamKeyId = "";
  let teamRawKey = "";

  t.after(async () => {
    if (testKeyId) {
      await sql`DELETE FROM daas_audit_logs WHERE key_id = ${testKeyId}`;
      await sql`DELETE FROM daas_usage_daily WHERE key_id = ${testKeyId}`;
      await sql`DELETE FROM daas_api_keys WHERE id = ${testKeyId}`;
    }
    if (teamKeyId) {
      await sql`DELETE FROM daas_audit_logs WHERE key_id = ${teamKeyId}`;
      await sql`DELETE FROM daas_usage_daily WHERE key_id = ${teamKeyId}`;
      await sql`DELETE FROM daas_api_keys WHERE id = ${teamKeyId}`;
    }
    await sql.end({ timeout: 2 });
  });

  await t.test("1. Create and verify API Key with SHA-256 hash security", async () => {
    const created = await createApiKey({
      clientName: testClient,
      planTier: "developer",
      notes: "Test developer key for Claude Desktop",
    });

    assert.ok(created.rawKey.startsWith("qtr_live_"), "Raw key should have qtr_live_ prefix");
    assert.ok(created.key.id.startsWith("dkey_"), "Key ID should have dkey_ prefix");
    assert.equal(created.key.planTier, "developer");
    assert.equal(created.key.rateLimitPerMin, 60);
    assert.equal(created.key.dailyQuota, 5000);
    assert.equal(created.key.status, "active");

    testKeyId = created.key.id;
    testRawKey = created.rawKey;

    // Verify key via verifyApiKey
    const verified = await verifyApiKey(testRawKey);
    assert.ok(verified, "Should successfully verify valid raw key");
    assert.equal(verified.id, testKeyId);

    // Verify DB does not store raw key
    const [row] = await sql<{ hashed_key: string }[]>`
      SELECT hashed_key FROM daas_api_keys WHERE id = ${testKeyId}
    `;
    assert.notEqual(row?.hashed_key, testRawKey, "Database must store hash, never plaintext raw key");

    // Invalid raw key should fail
    const invalid = await verifyApiKey("qtr_live_invalid_fake_key_0000000000000");
    assert.equal(invalid, null, "Invalid raw key must return null");

    // Create Team plan key for commercial matrix tests
    const teamCreated = await createApiKey({
      clientName: `${testClient}_Team`,
      planTier: "team",
    });
    teamKeyId = teamCreated.key.id;
    teamRawKey = teamCreated.rawKey;
    assert.equal(teamCreated.key.planTier, "team");
    assert.equal(teamCreated.key.rateLimitPerMin, 300);
  });

  await t.test("2. Rate limiting and atomic usage tracking", async () => {
    // Check in-memory rate limiter
    const subj = `test_limit_${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      const res = checkRateLimit(subj, 3);
      assert.equal(res.allowed, true, `Call ${i + 1} should be allowed`);
    }
    const overflow = checkRateLimit(subj, 3);
    assert.equal(overflow.allowed, false, "4th call should be blocked by rate limiter");
    assert.ok(overflow.retryAfterSeconds > 0, "Should return positive retry-after");

    // Record key usage
    await recordKeyUsage({
      keyId: testKeyId,
      toolName: MCP_TOOL_NAMES.proInsight,
      status: "ok",
      durationMs: 42,
    });

    const usage = await getTodayKeyUsage(testKeyId);
    assert.ok(usage.callCount >= 1, "Today call count should increment");

    // Stats overview
    const stats = await getDaaSOvreviewStats();
    assert.ok(stats.totalKeys >= 2, "Overview totalKeys should include created keys");
    assert.ok(stats.todayCalls >= 1, "Overview todayCalls should be at least 1");
  });

  await t.test("3. MCP Endpoint: Public tools vs Commercial tools gating", async () => {
    const app = await buildApp();

    // 3.1 Public tool without API Key (Free tier anonymous): should succeed
    const pubRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: MCP_HEADERS,
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.hot,
          arguments: { limit: 3 },
        },
        id: 101,
      },
    });

    assert.equal(pubRes.statusCode, 200);
    const pubData = parseMcpPayload(pubRes.payload);
    assert.ok(pubData.result, "Public tool call should return result");

    // 3.2 Commercial tool without API Key: should return graceful upgrade guidance
    const unauthRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: MCP_HEADERS,
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.proInsight,
          arguments: { format: "summary" },
        },
        id: 102,
      },
    });

    assert.equal(unauthRes.statusCode, 200);
    const unauthData = parseMcpPayload(unauthRes.payload);
    assert.equal(unauthData.result?.isError, true);
    assert.equal(unauthData.result?.structuredContent?.error?.code, "plan_upgrade_required");

    // 3.3 Commercial tool WITH valid Developer API Key: should succeed
    const authRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: {
        ...MCP_HEADERS,
        authorization: `Bearer ${testRawKey}`,
      },
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.proInsight,
          arguments: { format: "summary" },
        },
        id: 103,
      },
    });

    assert.equal(authRes.statusCode, 200);
    const authData = parseMcpPayload(authRes.payload);
    assert.ok(authData.result, "Authenticated call should return result");
    assert.notEqual(authData.result?.structuredContent?.error?.code, "plan_upgrade_required");

    // 3.4 Query benchmark matrix tool WITH Team API Key: should succeed
    const benchRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: {
        ...MCP_HEADERS,
        authorization: `Bearer ${teamRawKey}`,
      },
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.benchmark,
          arguments: { board: "overall", limit: 3 },
        },
        id: 104,
      },
    });

    assert.equal(benchRes.statusCode, 200);
    const benchData = parseMcpPayload(benchRes.payload);
    assert.ok(benchData.result, "Team key benchmark query should return result");

    // 3.5 Query interview tool WITH Developer API Key: should succeed
    const interviewRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: {
        ...MCP_HEADERS,
        authorization: `Bearer ${testRawKey}`,
      },
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.interview,
          arguments: { limit: 2 },
        },
        id: 105,
      },
    });

    assert.equal(interviewRes.statusCode, 200);
    const interviewData = parseMcpPayload(interviewRes.payload);
    assert.ok(interviewData.result, "Developer key interview query should return result");

    // 3.6 Query radar signals tool WITH Developer API Key: should succeed
    const radarRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: {
        ...MCP_HEADERS,
        authorization: `Bearer ${testRawKey}`,
      },
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.radar,
          arguments: { window: "7d", limit: 3 },
        },
        id: 106,
      },
    });

    assert.equal(radarRes.statusCode, 200);
    const radarData = parseMcpPayload(radarRes.payload);
    assert.ok(radarData.result, "Developer key radar query should return result");
  });

  await t.test("4. Developer Playground and Quota endpoints", async () => {
    const app = await buildApp();

    // 4.1 Check Quota endpoint
    const quotaRes = await app.inject({
      method: "GET",
      url: `/api/site/developer/quota?key_id=${testKeyId}`,
    });
    assert.equal(quotaRes.statusCode, 200);
    const quotaJson = JSON.parse(quotaRes.payload);
    assert.equal(quotaJson.plan.tier, "developer");
    assert.equal(quotaJson.dailyQuota, 5000);
    assert.ok(quotaJson.remainingQuota <= 5000);

    // 4.2 Test Online Playground
    const playRes = await app.inject({
      method: "POST",
      url: "/api/site/developer/playground",
      payload: {
        tool: MCP_TOOL_NAMES.latest,
        args: { window: "24h", limit: 2 },
      },
    });
    assert.equal(playRes.statusCode, 200);
    const playJson = JSON.parse(playRes.payload);
    assert.equal(playJson.success, true);
    assert.ok(playJson.data);

    // 4.3 Revoke API Key
    const revokeRes = await app.inject({
      method: "DELETE",
      url: `/api/site/developer/keys/${testKeyId}`,
    });
    assert.equal(revokeRes.statusCode, 200);

    // 4.4 Subsequent call with revoked key should be rejected with 401
    const revokedRes = await app.inject({
      method: "POST",
      url: "/api/mcp",
      headers: {
        ...MCP_HEADERS,
        authorization: `Bearer ${testRawKey}`,
      },
      payload: {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: MCP_TOOL_NAMES.hot,
          arguments: {},
        },
        id: 107,
      },
    });
    assert.equal(revokedRes.statusCode, 401, "Revoked key must receive 401 Unauthorized");
  });
});
