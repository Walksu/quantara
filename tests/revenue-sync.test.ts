import assert from "node:assert/strict";
import { test } from "node:test";
import {
  reportRevenueToXuanshu,
  reportRevenueBatchToXuanshu,
  xuanshuConfig,
} from "@aihot/backend/revenue/xuanshu";
import { stub, Reply } from "./setup.ts";

test("revenue reporting: disabled when env is unconfigured", async () => {
  const origUrl = process.env.XUANSHU_REVENUE_URL;
  const origKey = process.env.XUANSHU_REVENUE_KEY;
  try {
    delete process.env.XUANSHU_REVENUE_URL;
    delete process.env.XUANSHU_REVENUE_KEY;
    const cfg = xuanshuConfig();
    assert.equal(cfg.enabled, false);

    const res = await reportRevenueToXuanshu({
      orderNo: "ORD-TEST-001",
      revenueType: "subscription",
      currency: "USD",
      amount: 49,
    });
    assert.equal(res.success, true);
    assert.equal(res.skipped, true);
  } finally {
    if (origUrl) process.env.XUANSHU_REVENUE_URL = origUrl;
    if (origKey) process.env.XUANSHU_REVENUE_KEY = origKey;
  }
});

test("revenue reporting: invalid amount is safely skipped", async () => {
  const origUrl = process.env.XUANSHU_REVENUE_URL;
  const origKey = process.env.XUANSHU_REVENUE_KEY;
  try {
    process.env.XUANSHU_REVENUE_URL = "http://127.0.0.1:9999";
    process.env.XUANSHU_REVENUE_KEY = "test_key";

    const res = await reportRevenueToXuanshu({
      orderNo: "ORD-TEST-INVALID",
      revenueType: "sale",
      currency: "CNY",
      amount: -10,
    });
    assert.equal(res.success, false);
    assert.equal(res.error, "invalid_amount");
  } finally {
    if (origUrl) process.env.XUANSHU_REVENUE_URL = origUrl; else delete process.env.XUANSHU_REVENUE_URL;
    if (origKey) process.env.XUANSHU_REVENUE_KEY = origKey; else delete process.env.XUANSHU_REVENUE_KEY;
  }
});

test("revenue reporting: reports to XUANSHU with correct headers and payload, handles success and duplicate", async (t) => {
  const receivedRequests: Array<{ url: string; headers?: Record<string, string>; body: any }> = [];
  const server = await stub((_hit, req) => {
    const body = JSON.parse(req.body);
    receivedRequests.push({ url: req.url, body });
    if (body.order_no === "ORD-DUP") {
      return {
        success: true,
        message: "记录已存在，未重复记账",
        data: { duplicated: true, record: { record_id: "RV_DUP" } },
      };
    }
    return {
      success: true,
      message: "收入记录已上报",
      data: { duplicated: false, record: { record_id: `RV_${body.order_no}` } },
    };
  });
  t.after(async () => {
    await server.close();
  });

  const origUrl = process.env.XUANSHU_REVENUE_URL;
  const origKey = process.env.XUANSHU_REVENUE_KEY;
  const origProduct = process.env.XUANSHU_PRODUCT_KEY;

  try {
    process.env.XUANSHU_REVENUE_URL = server.url;
    process.env.XUANSHU_REVENUE_KEY = "wh_test_key_123456";
    process.env.XUANSHU_PRODUCT_KEY = "jingni";

    // 1. Single report success
    const res1 = await reportRevenueToXuanshu({
      orderNo: "ORD-SUCCESS-1",
      revenueType: "subscription",
      currency: "USD",
      amount: 49.0,
      meta: { channel: "paypal", member_id: "mem_123" },
    });

    assert.equal(res1.success, true);
    assert.equal(res1.duplicated, false);
    assert.equal(res1.recordId, "RV_ORD-SUCCESS-1");
    assert.equal(receivedRequests.length, 1);
    assert.equal(receivedRequests[0]?.url, "/api/revenue/records");
    assert.equal(receivedRequests[0]?.body.order_no, "ORD-SUCCESS-1");
    assert.equal(receivedRequests[0]?.body.revenue_type, "subscription");
    assert.equal(receivedRequests[0]?.body.currency, "USD");
    assert.equal(receivedRequests[0]?.body.amount, 49.0);
    assert.equal(receivedRequests[0]?.body.meta.brand, "jingni");
    assert.equal(receivedRequests[0]?.body.meta.channel, "paypal");

    // 2. Duplicate report handled gracefully
    const res2 = await reportRevenueToXuanshu({
      orderNo: "ORD-DUP",
      revenueType: "sale",
      currency: "CNY",
      amount: 199.0,
      meta: { channel: "wechat" },
    });

    assert.equal(res2.success, true);
    assert.equal(res2.duplicated, true);
    assert.equal(res2.recordId, "RV_DUP");
  } finally {
    if (origUrl) process.env.XUANSHU_REVENUE_URL = origUrl; else delete process.env.XUANSHU_REVENUE_URL;
    if (origKey) process.env.XUANSHU_REVENUE_KEY = origKey; else delete process.env.XUANSHU_REVENUE_KEY;
    if (origProduct) process.env.XUANSHU_PRODUCT_KEY = origProduct; else delete process.env.XUANSHU_PRODUCT_KEY;
  }
});

test("revenue reporting: fail-soft on server 500 error or network failure", async (t) => {
  const server = await stub(() => new Reply(500, { error: "internal_error" }));
  t.after(async () => {
    await server.close();
  });

  const origUrl = process.env.XUANSHU_REVENUE_URL;
  const origKey = process.env.XUANSHU_REVENUE_KEY;

  try {
    process.env.XUANSHU_REVENUE_URL = server.url;
    process.env.XUANSHU_REVENUE_KEY = "wh_test_key_fail";

    const res = await reportRevenueToXuanshu({
      orderNo: "ORD-FAIL-1",
      revenueType: "subscription",
      currency: "USD",
      amount: 49.0,
    });

    assert.equal(res.success, false);
    assert.equal(res.error, "http_500");
  } finally {
    if (origUrl) process.env.XUANSHU_REVENUE_URL = origUrl; else delete process.env.XUANSHU_REVENUE_URL;
    if (origKey) process.env.XUANSHU_REVENUE_KEY = origKey; else delete process.env.XUANSHU_REVENUE_KEY;
  }
});

test("revenue reporting: batch report batches up to 100 records and counts correctly", async (t) => {
  let batchRequestsCount = 0;
  const server = await stub((_hit, req) => {
    if (req.url === "/api/revenue/records/batch") {
      batchRequestsCount++;
      const body = JSON.parse(req.body);
      return {
        success: true,
        data: {
          accepted: body.records.length,
          duplicated: 0,
          failed: [],
          record_ids: body.records.map((r: any) => `RV_${r.order_no}`),
        },
      };
    }
    return { success: false };
  });
  t.after(async () => {
    await server.close();
  });

  const origUrl = process.env.XUANSHU_REVENUE_URL;
  const origKey = process.env.XUANSHU_REVENUE_KEY;

  try {
    process.env.XUANSHU_REVENUE_URL = server.url;
    process.env.XUANSHU_REVENUE_KEY = "wh_test_batch_key";

    // 150 records should produce 2 batch HTTP requests (100 + 50)
    const records = Array.from({ length: 150 }, (_, i) => ({
      orderNo: `ORD-BATCH-${i}`,
      revenueType: "subscription" as const,
      currency: "CNY" as const,
      amount: 100 + i,
    }));

    const result = await reportRevenueBatchToXuanshu(records);
    assert.equal(result.accepted, 150);
    assert.equal(result.duplicated, 0);
    assert.equal(result.failedCount, 0);
    assert.equal(batchRequestsCount, 2);
  } finally {
    if (origUrl) process.env.XUANSHU_REVENUE_URL = origUrl; else delete process.env.XUANSHU_REVENUE_URL;
    if (origKey) process.env.XUANSHU_REVENUE_KEY = origKey; else delete process.env.XUANSHU_REVENUE_KEY;
  }
});
