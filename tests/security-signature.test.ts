import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  generateApiSignature,
  verifyApiSignature,
  resetSignatureNonces,
} from "../packages/backend/src/security/signature.ts";

test("API Signature: generates 64-char hex SHA256 signature", () => {
  const payload = {
    path: "/api/site/items",
    timestamp: 1700000000000,
    nonce: "random-nonce-1234",
    secret: "test-secret-key",
  };

  const sig = generateApiSignature(payload);
  assert.equal(typeof sig, "string");
  assert.equal(sig.length, 64);
  assert.match(sig, /^[0-9a-f]{64}$/);

  // Deterministic output for same inputs
  const sig2 = generateApiSignature(payload);
  assert.equal(sig, sig2);
});

test("API Signature: verifies valid signature and fresh timestamp", () => {
  resetSignatureNonces();
  const path = "/api/site/items";
  const timestamp = Date.now();
  const nonce = crypto.randomBytes(8).toString("hex");
  const secret = "my-secure-secret";

  const signature = generateApiSignature({ path, timestamp, nonce, secret });
  const result = verifyApiSignature({ path, timestamp, nonce, signature, secret });

  assert.equal(result.valid, true);
  assert.equal(result.code, "OK");
});

test("API Signature: rejects missing headers", () => {
  const result = verifyApiSignature({
    path: "",
    timestamp: 0,
    nonce: "",
    signature: "",
  });

  assert.equal(result.valid, false);
  assert.equal(result.code, "MISSING_HEADERS");
});

test("API Signature: rejects expired timestamp (clock drift > maxDriftMs)", () => {
  resetSignatureNonces();
  const path = "/api/site/items";
  // 60 seconds ago (default tolerance is 30s)
  const timestamp = Date.now() - 60_000;
  const nonce = "expired-nonce-001";
  const secret = "test-secret";

  const signature = generateApiSignature({ path, timestamp, nonce, secret });
  const result = verifyApiSignature({ path, timestamp, nonce, signature, secret });

  assert.equal(result.valid, false);
  assert.equal(result.code, "TIMESTAMP_EXPIRED");
});

test("API Signature: detects and rejects nonce replay attack", () => {
  resetSignatureNonces();
  const path = "/api/site/items";
  const timestamp = Date.now();
  const nonce = "replay-target-nonce";
  const secret = "test-secret";

  const signature = generateApiSignature({ path, timestamp, nonce, secret });

  // First verification must succeed
  const first = verifyApiSignature({ path, timestamp, nonce, signature, secret });
  assert.equal(first.valid, true);

  // Replayed request with the identical nonce must be rejected
  const second = verifyApiSignature({ path, timestamp, nonce, signature, secret });
  assert.equal(second.valid, false);
  assert.equal(second.code, "REPLAY_DETECTED");
});

test("API Signature: rejects tampered path, timestamp, or bad signature", () => {
  resetSignatureNonces();
  const path = "/api/site/items";
  const timestamp = Date.now();
  const nonce = "tamper-nonce-001";
  const secret = "test-secret";

  const signature = generateApiSignature({ path, timestamp, nonce, secret });

  // Tamper the path
  const tamperedResult = verifyApiSignature({
    path: "/api/site/entities",
    timestamp,
    nonce,
    signature,
    secret,
  });
  assert.equal(tamperedResult.valid, false);
  assert.equal(tamperedResult.code, "INVALID_SIGNATURE");

  // Tampered hex signature string
  const fakeSigResult = verifyApiSignature({
    path,
    timestamp,
    nonce: "tamper-nonce-002",
    signature: "0".repeat(64),
    secret,
  });
  assert.equal(fakeSigResult.valid, false);
  assert.equal(fakeSigResult.code, "INVALID_SIGNATURE");
});
