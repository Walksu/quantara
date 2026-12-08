import assert from "node:assert/strict";
import { test, after } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  getGoogleAuthUrl,
  authenticateWithGoogle,
  getMemberByToken,
} from "@aihot/backend/members/index";

test("Google OAuth authentication lifecycle", async (t) => {
  await t.test("generates valid Google OAuth 2.0 authorization URL", () => {
    const authUrl = getGoogleAuthUrl("/custom-page");
    assert.ok(authUrl.startsWith("https://accounts.google.com/o/oauth2/v2/auth"));
    const parsed = new URL(authUrl);
    assert.equal(parsed.searchParams.get("response_type"), "code");
    assert.equal(parsed.searchParams.get("scope"), "openid email profile");
    assert.equal(parsed.searchParams.get("redirect_uri"), "http://localhost:3000/auth/callback/google");
    assert.equal(parsed.searchParams.get("state"), "/custom-page");
  });

  await t.test("authenticates and creates/retrieves Google member profile", async () => {
    const testGoogleId = `test_gid_${Date.now()}`;
    const testEmail = `test_developer_${Date.now()}@gmail.com`;

    const result = await authenticateWithGoogle({
      sub: testGoogleId,
      email: testEmail,
      name: "Quantara Tester",
      picture: "https://example.com/avatar.png",
    });

    assert.ok(result.sessionToken);
    assert.ok(result.member);
    assert.equal(result.member.email, testEmail);
    assert.equal(result.member.hasGoogleBound, true);

    // Verify session retrieval
    const retrieved = await getMemberByToken(result.sessionToken);
    assert.ok(retrieved);
    assert.equal(retrieved.id, result.member.id);
    assert.equal(retrieved.email, testEmail);
    assert.equal(retrieved.hasGoogleBound, true);

    // Clean up test record
    await sql`DELETE FROM members WHERE id = ${result.member.id}`;
  });
});

after(async () => {
  await sql.end();
});
