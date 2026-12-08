import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import { PRO_PERSONAL_PRICE_USD, usdShelfPrice } from "@aihot/contracts/pricing";
import { captureCheckout, createCheckout, handlePaypalWebhook } from "@aihot/backend/payments/orders";
import { buildApp } from "../apps/api/src/app.ts";
import { stub, tag } from "./setup.ts";

test("usd shelf prices sit on the standard digital-goods rungs", () => {
  assert.equal(usdShelfPrice(299), 49);
  assert.equal(usdShelfPrice(199), 29);
  assert.equal(usdShelfPrice(99), 19);
  assert.equal(usdShelfPrice(0), 0);
  assert.equal(PRO_PERSONAL_PRICE_USD, 49);
});

test("PayPal checkout grants once, rejects a mismatched amount, and a full refund takes the grant back", async (t) => {
  const name = tag();
  const memberId = `mem_pp_${name}`;
  const token = `qtr_pp_${name}`;
  const productId = `dp_pp_${name}`;
  const quoted = new Map<string, string>();
  const provider = await stub((_hit, req) => {
    if (req.url.startsWith("/v1/oauth2/token")) return { access_token: "tok", expires_in: 3200 };
    if (req.url === "/v2/checkout/orders") {
      const body = JSON.parse(req.body) as { purchase_units: Array<{ custom_id: string; amount: { value: string } }> };
      const unit = body.purchase_units[0]!;
      quoted.set(unit.custom_id, unit.amount.value);
      return { id: `ORDER-${unit.custom_id}`, status: "CREATED" };
    }
    if (req.url.includes("/capture")) {
      const orderId = req.url.split("/")[4] ?? "";
      const paymentId = orderId.slice("ORDER-".length);
      const value = paymentId.endsWith("-bad") ? "1.00" : quoted.get(paymentId) ?? "0.00";
      return {
        id: orderId,
        status: "COMPLETED",
        purchase_units: [
          {
            custom_id: paymentId,
            payments: {
              captures: [
                {
                  id: `CAP-${paymentId}`,
                  status: "COMPLETED",
                  custom_id: paymentId,
                  amount: { currency_code: "USD", value },
                },
              ],
            },
          },
        ],
      };
    }
    if (req.url.startsWith("/v1/notifications/verify-webhook-signature")) return { verification_status: "SUCCESS" };
    return { ok: true };
  });

  process.env.PAYPAL_CLIENT_ID = "test-client";
  process.env.PAYPAL_CLIENT_SECRET = "test-secret";
  process.env.PAYPAL_MODE = "sandbox";
  process.env.PAYPAL_API_BASE = provider.url;
  process.env.PAYPAL_WEBHOOK_ID = "wh_test";

  t.after(async () => {
    await sql`DELETE FROM paypal_orders WHERE member_id = ${memberId}`;
    await sql`DELETE FROM digital_product_entitlements WHERE member_id = ${memberId} OR product_id = ${productId}`;
    await sql`DELETE FROM digital_products WHERE id = ${productId}`;
    await sql`DELETE FROM members WHERE id = ${memberId}`;
    await provider.close();
    await sql.end({ timeout: 2 });
  });

  await sql`
    INSERT INTO members (id, nickname, tier, valid_until, session_token)
    VALUES (${memberId}, 'PayPal 测试', 'free', null, ${token})`;
  await sql`
    INSERT INTO digital_products (id, slug, title, cover_url, abstract, sample_markdown, full_markdown, price_cny, status)
    VALUES (
      ${productId}, ${`paypal-${name}`}, '测试报告', '/cover.png', '摘要', '样章', '正文', 199, 'published'
    )`;

  await t.test("anonymous checkout and the old free purchase are refused", async () => {
    const app = await buildApp();
    t.after(() => app.close());
    const order = await app.inject({ method: "POST", url: "/api/site/paypal/orders", payload: { sku: "pro_personal" } });
    assert.equal(order.statusCode, 401);
    const purchase = await app.inject({ method: "POST", url: `/api/site/digital-products/${productId}/purchase`, payload: { amountCny: 1 } });
    assert.equal(purchase.statusCode, 409);
  });

  await t.test("personal PRO captures the shelf price once", async () => {
    const created = await createCheckout({ memberId, sku: "pro_personal" });
    assert.equal(created.amountUsd, 49);
    const captured = await captureCheckout({ memberId, paymentId: created.id, paypalOrderId: created.paypalOrderId });
    assert.equal(captured.status, "captured");
    const again = await captureCheckout({ memberId, paymentId: created.id, paypalOrderId: created.paypalOrderId });
    assert.equal(again.status, "captured");
    const [member] = await sql<{ tier: string; days: number }[]>`
      SELECT tier, EXTRACT(DAY FROM (valid_until - now()))::int AS days FROM members WHERE id = ${memberId}`;
    assert.equal(member?.tier, "pro_personal");
    assert.ok((member?.days ?? 0) > 360 && (member?.days ?? 0) < 370, `expected about 365 days, got ${member?.days}`);
  });

  await t.test("a capture whose amount is not the shelf price does not grant", async () => {
    const [before] = await sql<{ valid_until: Date | null }[]>`SELECT valid_until FROM members WHERE id = ${memberId}`;
    const created = await createCheckout({ memberId, sku: "pro_personal" });
    const badId = `${created.id}-bad`;
    await sql`
      UPDATE paypal_orders
      SET id = ${badId}, paypal_order_id = ${`ORDER-${badId}`}
      WHERE id = ${created.id}`;
    await assert.rejects(
      () => captureCheckout({ memberId, paymentId: badId, paypalOrderId: `ORDER-${badId}` }),
      /标价不一致/,
    );
    const [after] = await sql<{ valid_until: Date | null }[]>`SELECT valid_until FROM members WHERE id = ${memberId}`;
    assert.equal(after?.valid_until?.toISOString(), before?.valid_until?.toISOString());
    const [order] = await sql<{ status: string }[]>`SELECT status FROM paypal_orders WHERE id = ${badId}`;
    assert.equal(order?.status, "created");
  });

  await t.test("a report is granted on capture and removed on a full refund", async () => {
    const created = await createCheckout({ memberId, sku: "product", productId });
    assert.equal(created.amountUsd, 29);
    await captureCheckout({ memberId, paymentId: created.id, paypalOrderId: created.paypalOrderId });
    const [owned] = await sql<{ purchase_type: string }[]>`
      SELECT purchase_type FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(owned?.purchase_type, "paypal");
    const refunded = await handlePaypalWebhook(
      {
        "paypal-auth-algo": "SHA256withRSA",
        "paypal-cert-url": "https://api.sandbox.paypal.com/cert.pem",
        "paypal-transmission-id": "tx",
        "paypal-transmission-sig": "sig",
        "paypal-transmission-time": "2026-10-12T00:00:00Z",
      },
      {
        event_type: "PAYMENT.CAPTURE.REFUNDED",
        resource: {
          id: "REFUND1",
          status: "COMPLETED",
          amount: { currency_code: "USD", value: "29.00" },
          links: [{ rel: "up", href: `https://api.sandbox.paypal.com/v2/payments/captures/CAP-${created.id}` }],
        },
      },
    );
    assert.equal(refunded, "refunded");
    const [gone] = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(gone?.n, 0);
    const [order] = await sql<{ status: string }[]>`SELECT status FROM paypal_orders WHERE id = ${created.id}`;
    assert.equal(order?.status, "refunded");
  });
});
