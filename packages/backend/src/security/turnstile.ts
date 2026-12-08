// packages/backend/src/security/turnstile.ts
// Cloudflare Turnstile privacy-preserving bot challenge verification.

export interface TurnstileVerifyOptions {
  token: string;
  secretKey?: string;
  remoteIp?: string;
}

export interface TurnstileVerifyResult {
  success: boolean;
  hostname?: string;
  challengeTs?: string;
  errorCodes?: string[];
  skipped?: boolean;
}

const TURNSTILE_VERIFY_ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Verify a Turnstile response token against Cloudflare's verification API.
 * If secretKey is empty or 'disabled', gracefully passes through (for local dev / test).
 */
export async function verifyTurnstileToken(
  options: TurnstileVerifyOptions
): Promise<TurnstileVerifyResult> {
  const secret = options.secretKey || process.env.TURNSTILE_SECRET_KEY;

  if (!secret || secret === "disabled" || secret === "dev") {
    // Graceful bypass in development or when unconfigured
    return {
      success: true,
      skipped: true,
    };
  }

  if (!options.token || typeof options.token !== "string") {
    return {
      success: false,
      errorCodes: ["missing-input-response"],
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secret);
    formData.append("response", options.token);
    if (options.remoteIp) {
      formData.append("remoteip", options.remoteIp);
    }

    const res = await fetch(TURNSTILE_VERIFY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Quantara-Security-Verifier/1.0",
      },
      body: formData,
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return {
        success: false,
        errorCodes: [`http-${res.status}`],
      };
    }

    const data = (await res.json()) as {
      success: boolean;
      hostname?: string;
      challenge_ts?: string;
      "error-codes"?: string[];
    };

    return {
      success: Boolean(data.success),
      hostname: data.hostname,
      challengeTs: data.challenge_ts,
      errorCodes: data["error-codes"],
    };
  } catch (err: any) {
    return {
      success: false,
      errorCodes: [err.message || "network-error"],
    };
  }
}
