// Domestic checkout for personal PRO and one report. The browser cannot name the price.
// A paid notification and a successful query both grant once. A full refund takes that grant back.
import { randomBytes } from "node:crypto";
import { toDataURL } from "qrcode";
import { PRO_PERSONAL_PRICE_CNY, type CnOrderResponse, type CnPayPublicConfig } from "@aihot/contracts/pricing";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import { createAlipayCashierUrl, createAlipayQr, queryAlipayTrade, readAlipayNotification, alipaySettings } from "./alipay.ts";
import { PaymentError } from "./errors.ts";
import { grantPaidAccess, revokePaidAccess } from "./fulfill.ts";
import { reportRevenueToXuanshu } from "../revenue/xuanshu.ts";
import { createWechatNative, queryWechatTrade, readWechatNotification, wechatSettings } from "./wechat.ts";

export type CnPayConfig = CnPayPublicConfig;
export type CnOrderView = CnOrderResponse;

interface OrderRow {
  id: string;
  member_id: string;
  provider: "wechat" | "alipay";
  sku: "pro_personal" | "product";
  product_id: string | null;
  description: string;
  amount_fen: number;
  amount_cny: number;
  provider_trade_no: string | null;
  status: CnOrderView["status"];
}

export function cnPayConfig(): CnPayConfig {
  return {
    wechat: wechatSettings().enabled,
    alipay: alipaySettings().enabled,
    proPersonalCny: PRO_PERSONAL_PRICE_CNY,
  };
}

function cleanTitle(value: string): string {
  return value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

function yuan(fen: number): string {
  return (fen / 100).toFixed(2);
}

function allowedOrigin(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (loopback && (url.protocol === "http:" || url.protocol === "https:")) return url.origin;
  let site: URL;
  try {
    site = new URL(config.siteUrl);
  } catch {
    return null;
  }
  if (url.origin === site.origin) return url.origin;
  return null;
}

/** Where Alipay may send the browser back. A foreign Origin is ignored. Missing path means no return URL. */
export function publicReturnUrl(originHeader: string | undefined, returnPath: unknown): string | null {
  if (typeof returnPath !== "string" || returnPath.length === 0 || returnPath.length > 240) return null;
  if (!returnPath.startsWith("/") || returnPath.startsWith("//") || returnPath.includes("\\") || returnPath.includes("..")) return null;
  if (/[\u0000-\u001f\s]/.test(returnPath)) return null;
  const origin = (originHeader ? allowedOrigin(originHeader) : null) ?? allowedOrigin(config.siteUrl);
  return origin ? `${origin}${returnPath}` : null;
}

async function quote(input: { sku: "pro_personal" | "product"; productId?: string }): Promise<{
  amountCny: number;
  amountFen: number;
  description: string;
  productId: string | null;
}> {
  if (input.sku === "pro_personal") {
    return {
      amountCny: PRO_PERSONAL_PRICE_CNY,
      amountFen: PRO_PERSONAL_PRICE_CNY * 100,
      description: "量子基态 PRO 个人版 1 年",
      productId: null,
    };
  }
  if (!input.productId) throw new PaymentError(400, "invalid_product", "缺少报告");
  const [product] = await sql<{ id: string; title: string; price_cny: number; status: string }[]>`
    SELECT id, title, price_cny, status FROM digital_products WHERE id = ${input.productId} LIMIT 1`;
  if (!product || product.status !== "published") throw new PaymentError(404, "product_not_found", "报告不存在或未上架");
  const amountCny = Number(product.price_cny);
  if (!Number.isInteger(amountCny) || amountCny <= 0) throw new PaymentError(400, "invalid_price", "这份报告没有可支付的价格");
  return {
    amountCny,
    amountFen: amountCny * 100,
    description: cleanTitle(product.title) || "量子基态报告",
    productId: product.id,
  };
}

export async function createCnCheckout(input: {
  memberId: string;
  provider: "wechat" | "alipay";
  sku: "pro_personal" | "product";
  productId?: string;
  surface?: "qr" | "cashier";
  returnPath?: string;
  origin?: string;
}): Promise<CnOrderView> {
  if (input.provider !== "wechat" && input.provider !== "alipay") {
    throw new PaymentError(400, "invalid_provider", "这个支付方式不可用");
  }
  if (input.sku !== "pro_personal" && input.sku !== "product") {
    throw new PaymentError(400, "invalid_sku", "这个商品不能在这里购买");
  }
  const price = await quote(input);
  const id = `cn_${randomBytes(8).toString("hex")}`;
  await sql`
    INSERT INTO cn_orders (id, member_id, provider, sku, product_id, description, amount_fen, amount_cny)
    VALUES (
      ${id}, ${input.memberId}, ${input.provider}, ${input.sku}, ${price.productId},
      ${price.description}, ${price.amountFen}, ${price.amountCny}
    )`;
  const cashier = input.provider === "alipay" && input.surface === "cashier";
  try {
    const codeUrl = input.provider === "wechat"
      ? await createWechatNative({ outTradeNo: id, description: price.description, amountFen: price.amountFen })
      : cashier
        ? createAlipayCashierUrl({
            outTradeNo: id,
            subject: price.description,
            amountYuan: yuan(price.amountFen),
            returnUrl: publicReturnUrl(input.origin, input.returnPath),
          })
        : await createAlipayQr({ outTradeNo: id, subject: price.description, amountYuan: yuan(price.amountFen) });
    await sql`UPDATE cn_orders SET code_url = ${codeUrl} WHERE id = ${id}`;
    return {
      id,
      provider: input.provider,
      status: "created",
      amountCny: price.amountCny,
      qrDataUrl: cashier ? null : await toDataURL(codeUrl, { margin: 1, width: 240 }),
      payUrl: cashier ? codeUrl : null,
    };
  } catch (error) {
    await sql`UPDATE cn_orders SET status = 'failed' WHERE id = ${id} AND status = 'created'`;
    throw error;
  }
}

async function markPaid(row: OrderRow, providerTradeNo: string | null): Promise<void> {
  const paidRow: OrderRow | null = await sql.begin(async (tx) => {
    const [locked] = await tx<OrderRow[]>`
      SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
      FROM cn_orders WHERE id = ${row.id} FOR UPDATE`;
    if (!locked || locked.status === "paid" || locked.status === "refunded") return null;
    if (locked.status !== "created") throw new PaymentError(409, "order_not_payable", "这笔订单不能支付");
    const updated = await tx`
      UPDATE cn_orders
      SET status = 'paid', provider_trade_no = ${providerTradeNo}, paid_at = now()
      WHERE id = ${locked.id} AND status = 'created'`;
    if (updated.count !== 1) return null;
    await grantPaidAccess(tx, {
      memberId: locked.member_id,
      sku: locked.sku,
      productId: locked.product_id,
      amountCny: locked.amount_cny,
      channel: locked.provider,
    });
    return locked;
  });

  if (paidRow) {
    void reportRevenueToXuanshu({
      orderNo: paidRow.id,
      revenueType: paidRow.sku === "pro_personal" ? "subscription" : "sale",
      currency: "CNY",
      amount: paidRow.amount_cny,
      occurredAt: new Date(),
      meta: {
        channel: paidRow.provider,
        sku: paidRow.sku,
        member_id: paidRow.member_id,
        product_id: paidRow.product_id,
        description: paidRow.description,
        provider_trade_no: providerTradeNo,
      },
    });
  }
}

export async function syncCnCheckout(input: { memberId: string; paymentId: string }): Promise<CnOrderView> {
  const [row] = await sql<OrderRow[]>`
    SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
    FROM cn_orders WHERE id = ${input.paymentId} LIMIT 1`;
  if (!row || row.member_id !== input.memberId) throw new PaymentError(404, "order_not_found", "订单不存在");
  if (row.status === "created") {
    if (row.provider === "wechat") {
      const trade = await queryWechatTrade(row.id);
      if (trade.tradeState === "SUCCESS") {
        if (trade.currency !== "CNY" || trade.amountFen !== row.amount_fen) {
          throw new PaymentError(409, "amount_mismatch", "扣款金额和标价不一致");
        }
        await markPaid(row, trade.transactionId);
      } else if (trade.tradeState === "CLOSED") {
        await sql`UPDATE cn_orders SET status = 'closed' WHERE id = ${row.id} AND status = 'created'`;
      }
    } else {
      const trade = await queryAlipayTrade(row.id);
      if (trade.status === "TRADE_SUCCESS" || trade.status === "TRADE_FINISHED") {
        const fen = Math.round(Number(trade.totalAmount) * 100);
        if (fen !== row.amount_fen) throw new PaymentError(409, "amount_mismatch", "扣款金额和标价不一致");
        await markPaid(row, trade.tradeNo);
      } else if (trade.status === "TRADE_CLOSED") {
        await sql`UPDATE cn_orders SET status = 'closed' WHERE id = ${row.id} AND status = 'created'`;
      }
    }
  }
  const [fresh] = await sql<OrderRow[]>`
    SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
    FROM cn_orders WHERE id = ${row.id} LIMIT 1`;
  return {
    id: row.id,
    provider: row.provider,
    status: fresh?.status ?? row.status,
    amountCny: row.amount_cny,
    qrDataUrl: null,
    payUrl: null,
  };
}

async function refundOrder(orderId: string, refundFen: number): Promise<boolean> {
  const refundedInfo: { order: OrderRow; amountCny: number } | null = await sql.begin(async (tx) => {
    const [locked] = await tx<OrderRow[]>`
      SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
      FROM cn_orders WHERE id = ${orderId} FOR UPDATE`;
    if (!locked || locked.status !== "paid") return null;
    if (refundFen < locked.amount_fen) return null;
    const updated = await tx`
      UPDATE cn_orders SET status = 'refunded', refunded_at = now()
      WHERE id = ${locked.id} AND status = 'paid'`;
    if (updated.count !== 1) return null;
    await revokePaidAccess(tx, {
      memberId: locked.member_id,
      sku: locked.sku,
      productId: locked.product_id,
      channel: locked.provider,
    });
    return { order: locked, amountCny: refundFen / 100 };
  });

  if (refundedInfo) {
    void reportRevenueToXuanshu({
      orderNo: `${refundedInfo.order.id}-refund`,
      revenueType: "refund",
      currency: "CNY",
      amount: refundedInfo.amountCny,
      occurredAt: new Date(),
      meta: {
        channel: refundedInfo.order.provider,
        sku: refundedInfo.order.sku,
        member_id: refundedInfo.order.member_id,
        original_order_no: refundedInfo.order.id,
        provider_trade_no: refundedInfo.order.provider_trade_no,
      },
    });
    return true;
  }
  return false;
}

export async function handleWechatNotify(headers: Record<string, string | undefined>, rawBody: string): Promise<"paid" | "refunded" | "ignored"> {
  const note = readWechatNotification(headers, rawBody);
  const outTradeNo = typeof note.resource.out_trade_no === "string" ? note.resource.out_trade_no : "";
  if (!outTradeNo) return "ignored";
  if (note.eventType === "TRANSACTION.SUCCESS") {
    const amount = note.resource.amount as { total?: number; currency?: string } | undefined;
    const [row] = await sql<OrderRow[]>`
      SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
      FROM cn_orders WHERE id = ${outTradeNo} AND provider = 'wechat' LIMIT 1`;
    if (!row || row.status !== "created") return "ignored";
    if (amount?.currency !== "CNY" || amount.total !== row.amount_fen) {
      throw new PaymentError(409, "amount_mismatch", "扣款金额和标价不一致");
    }
    const tradeNo = typeof note.resource.transaction_id === "string" ? note.resource.transaction_id : null;
    await markPaid(row, tradeNo);
    return "paid";
  }
  if (note.eventType === "REFUND.SUCCESS") {
    const amount = note.resource.amount as { refund?: number; currency?: string } | undefined;
    if (amount?.currency !== "CNY" || typeof amount.refund !== "number") return "ignored";
    return (await refundOrder(outTradeNo, amount.refund)) ? "refunded" : "ignored";
  }
  return "ignored";
}

export async function handleAlipayNotify(params: Record<string, string>): Promise<"paid" | "refunded" | "ignored"> {
  const note = readAlipayNotification(params);
  const outTradeNo = note.out_trade_no ?? "";
  if (!outTradeNo) return "ignored";
  const [row] = await sql<OrderRow[]>`
    SELECT id, member_id, provider, sku, product_id, description, amount_fen, amount_cny, provider_trade_no, status
    FROM cn_orders WHERE id = ${outTradeNo} AND provider = 'alipay' LIMIT 1`;
  if (!row) return "ignored";
  if (note.gmt_refund && note.refund_fee) {
    const refundFen = Math.round(Number(note.refund_fee) * 100);
    return (await refundOrder(outTradeNo, refundFen)) ? "refunded" : "ignored";
  }
  if ((note.trade_status === "TRADE_SUCCESS" || note.trade_status === "TRADE_FINISHED") && row.status === "created") {
    const fen = Math.round(Number(note.total_amount) * 100);
    if (fen !== row.amount_fen) throw new PaymentError(409, "amount_mismatch", "扣款金额和标价不一致");
    await markPaid(row, note.trade_no || null);
    return "paid";
  }
  return "ignored";
}
