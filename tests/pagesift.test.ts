import test from "node:test";
import assert from "node:assert/strict";
import { isPageSiftEnabled, getPageSiftBaseUrl, pageSiftScrape } from "../packages/backend/src/providers/pagesift.ts";
import { jinaRead } from "../packages/backend/src/providers/jina.ts";

test("PageSift provider configuration & availability check", () => {
  assert.equal(isPageSiftEnabled(), true);
  process.env.PAGESIFT_DISABLED = "true";
  assert.equal(isPageSiftEnabled(), false);
  delete process.env.PAGESIFT_DISABLED;

  const url = getPageSiftBaseUrl();
  assert.ok(url.startsWith("http://") || url.startsWith("https://"));
});

test("pageSiftScrape gracefully returns null on unreachable endpoint without throwing", async () => {
  const orig = process.env.PAGESIFT_BASE_URL;
  // Point to a non-existent port to test error handling
  process.env.PAGESIFT_BASE_URL = "http://127.0.0.1:59999";

  const res = await pageSiftScrape("https://example.com", { timeoutMs: 1000 });
  assert.equal(res, null, "unreachable endpoint must return null");

  if (orig) process.env.PAGESIFT_BASE_URL = orig;
  else delete process.env.PAGESIFT_BASE_URL;
});
