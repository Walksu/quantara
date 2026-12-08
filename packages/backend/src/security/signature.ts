// packages/backend/src/security/signature.ts
// Request signing (HMAC-SHA256) and anti-replay verification for critical endpoints.
import crypto from "node:crypto";

export interface SignaturePayload {
  path: string; // e.g. "/api/site/items"
  timestamp: number; // Unix ms
  nonce: string; // 16-character random hex or uuid
  secret?: string;
}

export interface VerifySignatureOptions extends SignaturePayload {
  signature: string;
  maxDriftMs?: number; // Allowed clock drift in ms, default 30s
}

export interface VerifySignatureResult {
  valid: boolean;
  code: "OK" | "MISSING_HEADERS" | "TIMESTAMP_EXPIRED" | "REPLAY_DETECTED" | "INVALID_SIGNATURE";
  message: string;
}

const DEFAULT_SECRET = process.env.API_SIGNATURE_SECRET || "quantara-signature-default-key";
const DEFAULT_DRIFT_MS = 30 * 1000; // 30 seconds

// In-memory sliding nonce cache for anti-replay protection
const seenNonces = new Map<string, number>();

// Clean up expired nonces every 60 seconds
const NONCE_SWEEP_INTERVAL = 60 * 1000;
let nonceTimer: NodeJS.Timeout | null = null;

function ensureNonceSweeper() {
  if (!nonceTimer) {
    nonceTimer = setInterval(() => {
      const cutoff = Date.now() - DEFAULT_DRIFT_MS * 2;
      for (const [nonce, ts] of seenNonces.entries()) {
        if (ts < cutoff) {
          seenNonces.delete(nonce);
        }
      }
    }, NONCE_SWEEP_INTERVAL);
    if (nonceTimer.unref) nonceTimer.unref();
  }
}

/** Compute HMAC-SHA256 signature for path + timestamp + nonce */
export function generateApiSignature(payload: SignaturePayload): string {
  const secret = payload.secret || DEFAULT_SECRET;
  const canonicalData = `${payload.path}\n${payload.timestamp}\n${payload.nonce}`;
  return crypto.createHmac("sha256", secret).update(canonicalData).digest("hex");
}

/** Verify signature, timestamp drift, and nonce uniqueness */
export function verifyApiSignature(options: VerifySignatureOptions): VerifySignatureResult {
  ensureNonceSweeper();
  const { path, timestamp, nonce, signature, secret = DEFAULT_SECRET, maxDriftMs = DEFAULT_DRIFT_MS } = options;

  if (!path || !timestamp || !nonce || !signature) {
    return {
      valid: false,
      code: "MISSING_HEADERS",
      message: "缺少必要的数据验签安全头 (Path / Timestamp / Nonce / Signature)",
    };
  }

  const now = Date.now();

  // 1. Check timestamp freshness
  if (isNaN(timestamp) || Math.abs(now - timestamp) > maxDriftMs) {
    return {
      valid: false,
      code: "TIMESTAMP_EXPIRED",
      message: "安全时间戳已过期或与服务器时钟偏移过大",
    };
  }

  // 2. Check nonce replay
  if (seenNonces.has(nonce)) {
    return {
      valid: false,
      code: "REPLAY_DETECTED",
      message: "检测到重复提交的安全令牌 (Anti-Replay Attack)",
    };
  }

  // 3. Verify HMAC signature
  const expectedSig = generateApiSignature({ path, timestamp, nonce, secret });
  if (typeof signature !== "string" || signature.length !== 64) {
    return {
      valid: false,
      code: "INVALID_SIGNATURE",
      message: "数据验签不匹配，拒绝非法脱机调用",
    };
  }

  try {
    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expectedSig, "hex");
    if (sigBuf.length !== 32 || expBuf.length !== 32 || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return {
        valid: false,
        code: "INVALID_SIGNATURE",
        message: "数据验签不匹配，拒绝非法脱机调用",
      };
    }
  } catch {
    return {
      valid: false,
      code: "INVALID_SIGNATURE",
      message: "数据验签不匹配，拒绝非法脱机调用",
    };
  }

  // Record valid nonce
  seenNonces.set(nonce, now);

  return {
    valid: true,
    code: "OK",
    message: "签名校验成功",
  };
}

/** Reset seen nonces (useful for testing) */
export function resetSignatureNonces() {
  seenNonces.clear();
}
