import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import { PRO_PERSONAL_PRICE_USD, usdShelfPrice } from "@aihot/contracts/pricing";
import {
  confirmStripeCheckout,
  createStripeCheckout,
  handleStripeWebhook,
  stripePublicConfig,
} from "@aihot/backend/payments/stripe-orders";
import { buildApp } from "../apps/api/src/app.ts";
import { stub, tag } from "./setup.ts";

function signStripeWebhook(rawBody: string, secret: string, tsSec = Math.floor(Date.now() / 1000)): string {
  const digest = createHmac("sha256", secret).update(`${tsSec}.${rawBody}`, "utf8").digest("hex");
  return `t=${tsSec},v1=${digest}`;
}

test("Stripe / Link returns disabled config when keys are blank", async () => {
  const prevPk = process.env.STRIPE_PUBLISHABLE_KEY;
  const prevSk = process.env.STRIPE_SECRET_KEY;
  try {
    process.env.STRIPE_PUBLISHABLE_KEY = "";
    process.env.STRIPE_SECRET_KEY = "   ";
    const cfg = stripePublicConfig();
    assert.equal(cfg.enabled, false);
    assert.equal(cfg.publishableKey, null);
    assert.equal(cfg.proPersonal.priceUsd, PRO_PERSONAL_PRICE_USD);

    const app = await buildApp();
    try {
      const res = await app.inject({ method: "GET", url: "/api/site/stripe/config" });
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().enabled, false);
      assert.equal(res.json().publishableKey, null);
    } finally {
      await app.close();
    }
  } finally {
    if (prevPk === undefined) delete process.env.STRIPE_PUBLISHABLE_KEY;
    else process.env.STRIPE_PUBLISHABLE_KEY = prevPk;
    if (prevSk === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevSk;
  }
});

test("Stripe Link checkout grants once, rejects mismatched amounts, verifies webhook HMAC, and revokes on refund", async (t) => {
  const name = tag();
  const memberId = `mem_st_${name}`;
  const token = `qtr_st_${name}`;
  const productId = `dp_st_${name}`;
  const webhookSecret = `whsec_test_${name}`;

  const intents = new Map<string, { amount: number; paymentId: string; methodType: string }>();

  const provider = await stub((_hit, req) => {
    if (req.url === "/v1/payment_intents") {
      const form = new URLSearchParams(req.body);
      const amount = Number(form.get("amount") ?? 0);
      const paymentId = form.get("metadata[payment_id]") ?? "";
      const piId = `pi_${paymentId}`;
      intents.set(piId, { amount, paymentId, methodType: "link" });
      return {
        id: piId,
        client_secret: `${piId}_secret_test`,
        status: "requires_payment_method",
      };
    }

    if (req.url.startsWith("/v1/payment_intents/")) {
      const piPath = req.url.split("?")[0] ?? "";
      const piId = decodeURIComponent(piPath.slice("/v1/payment_intents/".length));
      const stored = intents.get(piId);
      const isBadAmount = piId.endsWith("-bad");
      const amount = stored?.amount ?? 0;
      const received = isBadAmount ? 100 : amount;
      return {
        id: piId,
        status: "succeeded",
        currency: "usd",
        amount,
        amount_received: received,
        metadata: stored ? { payment_id: stored.paymentId } : {},
        payment_method_types: ["link", "card"],
        latest_charge: {
          id: `ch_${piId}`,
          payment_method_details: { type: stored?.methodType ?? "link" },
        },
      };
    }

    return { ok: true };
  });

  const prevEnv = {
    STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_API_BASE: process.env.STRIPE_API_BASE,
  };

  process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_stub";
  process.env.STRIPE_SECRET_KEY = "sk_test_stub";
  process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
  process.env.STRIPE_API_BASE = provider.url;

  t.after(async () => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await sql`DELETE FROM stripe_orders WHERE member_id = ${memberId}`;
    await sql`DELETE FROM digital_product_entitlements WHERE member_id = ${memberId} OR product_id = ${productId}`;
    await sql`DELETE FROM digital_products WHERE id = ${productId}`;
    await sql`DELETE FROM members WHERE id = ${memberId}`;
    await provider.close();
    await sql.end({ timeout: 2 });
  });

  await sql`
    INSERT INTO members (id, nickname, email, tier, valid_until, session_token)
    VALUES (${memberId}, 'Stripe Link 测试', 'link-test@example.com', 'free', null, ${token})`;
  await sql`
    INSERT INTO digital_products (id, slug, title, cover_url, abstract, sample_markdown, full_markdown, price_cny, status)
    VALUES (
      ${productId}, ${`stripe-${name}`}, 'Stripe 测试报告', '/cover.png', '摘要', '样章', '正文', 199, 'published'
    )`;

  await t.test("anonymous checkout is refused with 401", async () => {
    const app = await buildApp();
    t.after(() => app.close());
    const res = await app.inject({
      method: "POST",
      url: "/api/site/stripe/orders",
      payload: { sku: "pro_personal" },
    });
    assert.equal(res.statusCode, 401);
  });

  await t.test("personal PRO confirms via Link once idempotently", async () => {
    const created = await createStripeCheckout({ memberId, sku: "pro_personal" });
    assert.equal(created.amountUsd, PRO_PERSONAL_PRICE_USD);
    assert.ok(created.clientSecret.includes(created.paymentIntentId));

    const confirmed = await confirmStripeCheckout({
      memberId,
      paymentId: created.id,
      paymentIntentId: created.paymentIntentId,
    });
    assert.equal(confirmed.status, "paid");
    assert.equal(confirmed.paymentMethodType, "link");

    const again = await confirmStripeCheckout({
      memberId,
      paymentId: created.id,
      paymentIntentId: created.paymentIntentId,
    });
    assert.equal(again.status, "paid");

    const [member] = await sql<{ tier: string; days: number }[]>`
      SELECT tier, EXTRACT(DAY FROM (valid_until - now()))::int AS days FROM members WHERE id = ${memberId}`;
    assert.equal(member?.tier, "pro_personal");
    assert.ok((member?.days ?? 0) > 360 && (member?.days ?? 0) < 370, `expected ~365 days, got ${member?.days}`);
  });

  await t.test("mismatched received amount does not grant PRO", async () => {
    const [before] = await sql<{ valid_until: Date | null }[]>`SELECT valid_until FROM members WHERE id = ${memberId}`;
    const created = await createStripeCheckout({ memberId, sku: "pro_personal" });
    const badPi = `${created.paymentIntentId}-bad`;
    const stored = intents.get(created.paymentIntentId)!;
    intents.set(badPi, stored);

    await sql`UPDATE stripe_orders SET payment_intent_id = ${badPi} WHERE id = ${created.id}`;
    await assert.rejects(
      () => confirmStripeCheckout({ memberId, paymentId: created.id, paymentIntentId: badPi }),
      /标价不一致/,
    );
    const [after] = await sql<{ valid_until: Date | null }[]>`SELECT valid_until FROM members WHERE id = ${memberId}`;
    assert.equal(after?.valid_until?.toISOString(), before?.valid_until?.toISOString());
    const [order] = await sql<{ status: string }[]>`SELECT status FROM stripe_orders WHERE id = ${created.id}`;
    assert.equal(order?.status, "created");
  });

  await t.test("webhook verifies HMAC signature, fulfills digital product, and revokes on full refund", async () => {
    const created = await createStripeCheckout({ memberId, sku: "product", productId });
    const expectedUsd = usdShelfPrice(199);
    assert.equal(created.amountUsd, expectedUsd);

    const paidPayload = JSON.stringify({
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: created.paymentIntentId,
          status: "succeeded",
          currency: "usd",
          amount: expectedUsd * 100,
          amount_received: expectedUsd * 100,
          metadata: { payment_id: created.id },
          payment_method_types: ["link"],
          latest_charge: {
            id: `ch_${created.id}`,
            payment_method_details: { type: "link" },
          },
        },
      },
    });

    // Invalid signature must be rejected via route (HTTP 400)
    const app = await buildApp();
    try {
      const badRes = await app.inject({
        method: "POST",
        url: "/api/site/stripe/webhook",
        headers: {
          "content-type": "application/json",
          "stripe-signature": "t=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000",
        },
        payload: paidPayload,
      });
      assert.equal(badRes.statusCode, 400);
      assert.equal(badRes.json().received, false);

      const goodSig = signStripeWebhook(paidPayload, webhookSecret);
      const okRes = await app.inject({
        method: "POST",
        url: "/api/site/stripe/webhook",
        headers: {
          "content-type": "application/json",
          "stripe-signature": goodSig,
        },
        payload: paidPayload,
      });
      assert.equal(okRes.statusCode, 200);
      assert.equal(okRes.json().received, true);
    } finally {
      await app.close();
    }

    const [owned] = await sql<{ purchase_type: string }[]>`
      SELECT purchase_type FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(owned?.purchase_type, "stripe");

    const refundPayload = JSON.stringify({
      type: "charge.refunded",
      data: {
        object: {
          id: `ch_${created.id}`,
          payment_intent: created.paymentIntentId,
          currency: "usd",
          amount_refunded: expectedUsd * 100,
        },
      },
    });
    const refundOutcome = await handleStripeWebhook(refundPayload, signStripeWebhook(refundPayload, webhookSecret));
    assert.equal(refundOutcome, "refunded");

    const [gone] = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(gone?.n, 0);

    const [order] = await sql<{ status: string }[]>`SELECT status FROM stripe_orders WHERE id = ${created.id}`;
    assert.equal(order?.status, "refunded");
  });
});
