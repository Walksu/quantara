import assert from "node:assert/strict";
import { createCipheriv, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import { verifyAlipay, alipaySignContent } from "@aihot/backend/payments/alipay";
import { cnPayConfig, createCnCheckout, publicReturnUrl, syncCnCheckout } from "@aihot/backend/payments/cn-orders";
import { PRO_PERSONAL_PRICE_CNY } from "@aihot/contracts/pricing";
import { buildApp } from "../apps/api/src/app.ts";
import { stub, tag } from "./setup.ts";

const API_V3_KEY = "0123456789abcdef0123456789abcdef";
const PUBLIC_KEY_ID = "PUB_KEY_ID_TEST";
const APP_ID = "2021000000000000";
const ENV_KEYS = [
  "WECHAT_PAY_APP_ID", "WECHAT_PAY_MCH_ID", "WECHAT_PAY_SERIAL", "WECHAT_PAY_API_V3_KEY",
  "WECHAT_PAY_PRIVATE_KEY", "WECHAT_PAY_PRIVATE_KEY_PATH", "WECHAT_PAY_PUBLIC_KEY", "WECHAT_PAY_PUBLIC_KEY_PATH",
  "WECHAT_PAY_PUBLIC_KEY_ID", "WECHAT_PAY_NOTIFY_URL", "WECHAT_PAY_API_BASE",
  "ALIPAY_APP_ID", "ALIPAY_PRIVATE_KEY", "ALIPAY_PRIVATE_KEY_PATH", "ALIPAY_PUBLIC_KEY", "ALIPAY_PUBLIC_KEY_PATH",
  "ALIPAY_NOTIFY_URL", "ALIPAY_GATEWAY",
] as const;

test("WeChat Pay and Alipay grant once, reject a mismatched amount, and a full refund takes the grant back", async (t) => {
  const name = tag();
  const memberId = `mem_cn_${name}`;
  const token = `qtr_cn_${name}`;
  const productId = `dp_cn_${name}`;
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const previous = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));
  const wechatFen = new Map<string, number>();
  const alipayYuan = new Map<string, string>();
  const provider = await stub((_hit, req) => {
    if (req.url.startsWith("/v3/pay/transactions/native")) {
      const body = JSON.parse(req.body) as { out_trade_no: string; amount: { total: number } };
      wechatFen.set(body.out_trade_no, body.amount.total);
      return { code_url: "weixin://wxpay/bizpayurl?pr=test" };
    }
    if (req.url.startsWith("/v3/pay/transactions/out-trade-no/")) {
      const id = decodeURIComponent((req.url.split("?")[0] ?? "").split("/").pop() ?? "");
      const total = id.endsWith("-bad") ? 1 : wechatFen.get(id);
      return { trade_state: "SUCCESS", transaction_id: `wx_${id}`, amount: { total, currency: "CNY" } };
    }
    if (req.url.startsWith("/gateway.do")) {
      const params = new URLSearchParams(req.body);
      const method = params.get("method");
      const biz = JSON.parse(params.get("biz_content") ?? "{}") as { out_trade_no?: string; total_amount?: string };
      const id = biz.out_trade_no ?? "";
      if (method === "alipay.trade.precreate") {
        alipayYuan.set(id, biz.total_amount ?? "");
        return { alipay_trade_precreate_response: { code: "10000", qr_code: "https://qr.alipay.com/test" } };
      }
      if (method === "alipay.trade.query") {
        const total = id.endsWith("-bad") ? "1.00" : alipayYuan.get(id) ?? "0.00";
        return { alipay_trade_query_response: { code: "10000", trade_status: "TRADE_SUCCESS", trade_no: "ali-1", total_amount: total } };
      }
    }
    return { ok: true };
  });

  for (const key of ENV_KEYS) delete process.env[key];
  process.env.WECHAT_PAY_APP_ID = "wx_test";
  process.env.WECHAT_PAY_MCH_ID = "1900000001";
  process.env.WECHAT_PAY_SERIAL = "SERIALTEST";
  process.env.WECHAT_PAY_API_V3_KEY = API_V3_KEY;
  process.env.WECHAT_PAY_PRIVATE_KEY = keys.privateKey;
  process.env.WECHAT_PAY_PUBLIC_KEY = keys.publicKey;
  process.env.WECHAT_PAY_PUBLIC_KEY_ID = PUBLIC_KEY_ID;
  process.env.WECHAT_PAY_API_BASE = provider.url;
  process.env.ALIPAY_APP_ID = APP_ID;
  process.env.ALIPAY_PRIVATE_KEY = keys.privateKey;
  process.env.ALIPAY_PUBLIC_KEY = keys.publicKey;
  process.env.ALIPAY_GATEWAY = `${provider.url}/gateway.do`;

  const app = await buildApp();
  t.after(async () => {
    await sql`DELETE FROM cn_orders WHERE member_id = ${memberId}`;
    await sql`DELETE FROM digital_product_entitlements WHERE member_id = ${memberId} OR product_id = ${productId}`;
    await sql`DELETE FROM digital_products WHERE id = ${productId}`;
    await sql`DELETE FROM members WHERE id = ${memberId}`;
    await app.close();
    await provider.close();
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await sql.end({ timeout: 2 });
  });

  function wechatNotice(eventType: string, resource: Record<string, unknown>) {
    const nonce = randomBytes(12).toString("hex").slice(0, 12);
    const associated = "transaction";
    const cipher = createCipheriv("aes-256-gcm", Buffer.from(API_V3_KEY), Buffer.from(nonce));
    cipher.setAAD(Buffer.from(associated));
    const enc = Buffer.concat([cipher.update(JSON.stringify(resource), "utf8"), cipher.final()]);
    const raw = JSON.stringify({
      event_type: eventType,
      resource: {
        algorithm: "AEAD_AES_256_GCM",
        ciphertext: Buffer.concat([enc, cipher.getAuthTag()]).toString("base64"),
        nonce,
        associated_data: associated,
      },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headerNonce = randomBytes(8).toString("hex");
    const signature = createSign("RSA-SHA256").update(`${timestamp}\n${headerNonce}\n${raw}\n`).sign(keys.privateKey, "base64");
    return {
      raw,
      headers: {
        "content-type": "application/json",
        "wechatpay-timestamp": timestamp,
        "wechatpay-nonce": headerNonce,
        "wechatpay-signature": signature,
        "wechatpay-serial": PUBLIC_KEY_ID,
      },
    };
  }

  function signedAlipay(fields: Record<string, string>): string {
    const signature = createSign("RSA-SHA256").update(alipaySignContent(fields), "utf8").sign(keys.privateKey, "base64");
    return new URLSearchParams({ ...fields, sign: signature }).toString();
  }

  async function until(): Promise<string | null> {
    const [row] = await sql<{ valid_until: Date | null }[]>`SELECT valid_until FROM members WHERE id = ${memberId}`;
    return row?.valid_until ? new Date(row.valid_until).toISOString() : null;
  }

  await sql`
    INSERT INTO members (id, nickname, tier, valid_until, session_token)
    VALUES (${memberId}, '国内支付测试', 'free', null, ${token})`;
  await sql`
    INSERT INTO digital_products (id, slug, title, cover_url, abstract, sample_markdown, full_markdown, price_cny, status)
    VALUES (
      ${productId}, ${`cn-${name}`}, '测试报告', '/cover.png', '摘要', '样章', '正文', 199, 'published'
    )`;

  await t.test("anonymous checkout is refused and the direct claim stays closed", async () => {
    const config = await app.inject({ method: "GET", url: "/api/site/pay/config" });
    assert.equal(config.statusCode, 200);
    assert.deepEqual(config.json(), { wechat: true, alipay: true, proPersonalCny: PRO_PERSONAL_PRICE_CNY });
    const order = await app.inject({ method: "POST", url: "/api/site/pay/orders", payload: { provider: "wechat", sku: "pro_personal" } });
    assert.equal(order.statusCode, 401);
    const purchase = await app.inject({
      method: "POST",
      url: `/api/site/digital-products/${productId}/purchase`,
      payload: { amountCny: 1 },
    });
    assert.equal(purchase.statusCode, 409);
  });

  await t.test("WeChat QR checkout grants one personal year and a second query does not add another", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/site/pay/orders",
      headers: { cookie: `quantara_member_token=${encodeURIComponent(token)}` },
      payload: { provider: "wechat", sku: "pro_personal", surface: "cashier" },
    });
    assert.equal(created.statusCode, 200);
    const body = created.json() as { id: string; amountCny: number; qrDataUrl: string | null; payUrl: string | null };
    assert.equal(body.amountCny, 299);
    assert.equal(body.payUrl, null);
    assert.match(body.qrDataUrl ?? "", /^data:image\/png;base64,/);
    assert.equal(wechatFen.get(body.id), 29900);
    const paid = await syncCnCheckout({ memberId, paymentId: body.id });
    assert.equal(paid.status, "paid");
    const again = await syncCnCheckout({ memberId, paymentId: body.id });
    assert.equal(again.status, "paid");
    const [member] = await sql<{ tier: string; days: number }[]>`
      SELECT tier, EXTRACT(DAY FROM (valid_until - now()))::int AS days FROM members WHERE id = ${memberId}`;
    assert.equal(member?.tier, "pro_personal");
    assert.ok((member?.days ?? 0) > 360 && (member?.days ?? 0) < 370, `expected about 365 days, got ${member?.days}`);
  });

  await t.test("a query whose amount is not the yuan price does not grant", async () => {
    const before = await until();
    const created = await createCnCheckout({ memberId, provider: "wechat", sku: "pro_personal" });
    const badId = `${created.id}-bad`;
    await sql`UPDATE cn_orders SET id = ${badId} WHERE id = ${created.id}`;
    await assert.rejects(() => syncCnCheckout({ memberId, paymentId: badId }), /标价不一致/);
    assert.equal(await until(), before);
    const [order] = await sql<{ status: string }[]>`SELECT status FROM cn_orders WHERE id = ${badId}`;
    assert.equal(order?.status, "created");
  });

  await t.test("a signed WeChat notice grants once and a mismatched notice does not", async () => {
    const created = await createCnCheckout({ memberId, provider: "wechat", sku: "pro_personal" });
    const before = await until();
    const bad = wechatNotice("TRANSACTION.SUCCESS", {
      out_trade_no: created.id,
      transaction_id: "wx-bad",
      amount: { total: 1, currency: "CNY" },
    });
    const rejected = await app.inject({ method: "POST", url: "/api/site/pay/wechat/notify", headers: bad.headers, payload: bad.raw });
    assert.equal(rejected.statusCode, 409);
    assert.equal(rejected.json().code, "FAIL");
    assert.equal(await until(), before);
    const [stillCreated] = await sql<{ status: string }[]>`SELECT status FROM cn_orders WHERE id = ${created.id}`;
    assert.equal(stillCreated?.status, "created");

    const good = wechatNotice("TRANSACTION.SUCCESS", {
      out_trade_no: created.id,
      transaction_id: "wx-ok",
      amount: { total: PRO_PERSONAL_PRICE_CNY * 100, currency: "CNY" },
    });
    const accepted = await app.inject({ method: "POST", url: "/api/site/pay/wechat/notify", headers: good.headers, payload: good.raw });
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.json().code, "SUCCESS");
    const paidUntil = await until();
    const [added] = await sql<{ days: number }[]>`
      SELECT EXTRACT(DAY FROM (valid_until - ${before}))::int AS days FROM members WHERE id = ${memberId}`;
    assert.ok((added?.days ?? 0) > 360 && (added?.days ?? 0) < 370, `expected one more year, got ${added?.days}`);
    const replay = await app.inject({ method: "POST", url: "/api/site/pay/wechat/notify", headers: good.headers, payload: good.raw });
    assert.equal(replay.statusCode, 200);
    assert.equal(await until(), paidUntil);
  });

  await t.test("Alipay grants a report, ignores a partial refund, and removes it on a full refund", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/site/pay/orders",
      headers: { cookie: `quantara_member_token=${encodeURIComponent(token)}` },
      payload: { provider: "alipay", sku: "product", productId },
    });
    assert.equal(created.statusCode, 200);
    const body = created.json() as { id: string; amountCny: number; qrDataUrl: string | null };
    assert.equal(body.amountCny, 199);
    assert.match(body.qrDataUrl ?? "", /^data:image\/png;base64,/);
    assert.equal(alipayYuan.get(body.id), "199.00");
    const paid = await syncCnCheckout({ memberId, paymentId: body.id });
    assert.equal(paid.status, "paid");
    const [owned] = await sql<{ purchase_type: string; watermark_text: string }[]>`
      SELECT purchase_type, watermark_text FROM digital_product_entitlements
      WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(owned?.purchase_type, "alipay");
    assert.match(owned?.watermark_text ?? "", /支付宝/);
    const [sales] = await sql<{ sales_count: number }[]>`SELECT sales_count FROM digital_products WHERE id = ${productId}`;
    assert.equal(Number(sales?.sales_count), 1);

    const forged = await app.inject({
      method: "POST",
      url: "/api/site/pay/alipay/notify",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "out_trade_no=cn_forged&sign=bad&sign_type=RSA2",
    });
    assert.equal(forged.statusCode, 401);
    assert.equal(forged.body, "fail");

    const partial = await app.inject({
      method: "POST",
      url: "/api/site/pay/alipay/notify",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: signedAlipay({
        app_id: APP_ID,
        out_trade_no: body.id,
        trade_no: "ali-1",
        trade_status: "TRADE_SUCCESS",
        total_amount: "199.00",
        refund_fee: "1.00",
        gmt_refund: "2026-10-12 18:00:00",
        charset: "utf-8",
        sign_type: "RSA2",
      }),
    });
    assert.equal(partial.statusCode, 200);
    assert.equal(partial.body, "success");
    const [kept] = await sql<{ n: number; status: string }[]>`
      SELECT
        (SELECT count(*)::int FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}) AS n,
        status FROM cn_orders WHERE id = ${body.id}`;
    assert.equal(kept?.n, 1);
    assert.equal(kept?.status, "paid");

    const closed = await app.inject({
      method: "POST",
      url: "/api/site/pay/alipay/notify",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: signedAlipay({
        app_id: APP_ID,
        out_trade_no: body.id,
        trade_no: "ali-1",
        trade_status: "TRADE_CLOSED",
        total_amount: "199.00",
        charset: "utf-8",
        sign_type: "RSA2",
      }),
    });
    assert.equal(closed.statusCode, 200);
    assert.equal((await sql<{ status: string }[]>`SELECT status FROM cn_orders WHERE id = ${body.id}`)[0]?.status, "paid");

    const refunded = await app.inject({
      method: "POST",
      url: "/api/site/pay/alipay/notify",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: signedAlipay({
        app_id: APP_ID,
        out_trade_no: body.id,
        trade_no: "ali-1",
        trade_status: "TRADE_SUCCESS",
        total_amount: "199.00",
        refund_fee: "199.00",
        gmt_refund: "2026-10-12 18:05:00",
        charset: "utf-8",
        sign_type: "RSA2",
      }),
    });
    assert.equal(refunded.statusCode, 200);
    assert.equal(refunded.body, "success");
    const [gone] = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM digital_product_entitlements WHERE product_id = ${productId} AND member_id = ${memberId}`;
    assert.equal(gone?.n, 0);
    const [order] = await sql<{ status: string }[]>`SELECT status FROM cn_orders WHERE id = ${body.id}`;
    assert.equal(order?.status, "refunded");
    const [afterSales] = await sql<{ sales_count: number }[]>`SELECT sales_count FROM digital_products WHERE id = ${productId}`;
    assert.equal(Number(afterSales?.sales_count), 0);
  });

  await t.test("a phone Alipay checkout is a signed cashier URL and ignores a foreign return origin", async () => {
    assert.equal(publicReturnUrl("http://127.0.0.1:3000", "/pro?tab=1"), "http://127.0.0.1:3000/pro?tab=1");
    assert.equal(publicReturnUrl("http://127.0.0.1:3000", "//evil.example"), null);
    const created = await createCnCheckout({
      memberId,
      provider: "alipay",
      sku: "pro_personal",
      surface: "cashier",
      returnPath: "/pro",
      origin: "https://evil.example",
    });
    assert.equal(created.qrDataUrl, null);
    assert.equal(created.amountCny, 299);
    const payUrl = created.payUrl ?? "";
    const params = Object.fromEntries(new URL(payUrl).searchParams);
    assert.equal(params.method, "alipay.trade.wap.pay");
    assert.match(params.biz_content ?? "", /QUICK_WAP_WAY/);
    assert.match(params.biz_content ?? "", /299\.00/);
    assert.equal(params.return_url?.includes("evil.example"), false);
    assert.equal(verifyAlipay(keys.publicKey, params), true);
    await assert.rejects(
      () => createCnCheckout({ memberId, provider: "wechat", sku: "pro_team" as "product" }),
      /不能在这里购买/,
    );
  });

  await t.test("missing merchant keys leave both rails disabled", async () => {
    delete process.env.WECHAT_PAY_APP_ID;
    delete process.env.ALIPAY_APP_ID;
    assert.deepEqual(
      { wechat: cnPayConfig().wechat, alipay: cnPayConfig().alipay },
      { wechat: false, alipay: false },
    );
    await assert.rejects(
      () => createCnCheckout({ memberId, provider: "alipay", sku: "pro_personal" }),
      /尚未配置/,
    );
  });
});
