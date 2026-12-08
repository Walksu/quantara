// Shared grant for PayPal, WeChat Pay, and Alipay. A channel only revokes the entitlement it wrote.
import { randomBytes } from "node:crypto";
import { PRO_PERSONAL_VALID_DAYS } from "@aihot/contracts/pricing";
import type { Tx } from "../db.ts";
import { PaymentError } from "./errors.ts";

export type PaidChannel = "paypal" | "wechat" | "alipay" | "stripe";
export type PaidSku = "pro_personal" | "product";

const CHANNEL_LABEL: Record<PaidChannel, string> = {
  paypal: "PayPal",
  wechat: "微信",
  alipay: "支付宝",
  stripe: "Stripe Link",
};

export async function grantPaidAccess(tx: Tx, input: {
  memberId: string;
  sku: PaidSku;
  productId: string | null;
  amountCny: number;
  channel: PaidChannel;
}): Promise<void> {
  if (input.sku === "pro_personal") {
    await tx`
      UPDATE members
      SET tier = CASE WHEN tier = 'pro_team' THEN 'pro_team' ELSE 'pro_personal' END,
          valid_until = CASE
            WHEN valid_until > now() THEN valid_until + make_interval(days => ${PRO_PERSONAL_VALID_DAYS})
            ELSE now() + make_interval(days => ${PRO_PERSONAL_VALID_DAYS})
          END,
          updated_at = now()
      WHERE id = ${input.memberId}`;
    return;
  }
  if (!input.productId) throw new PaymentError(500, "invalid_order", "报告订单缺少商品");
  const [member] = await tx<{ nickname: string }[]>`SELECT nickname FROM members WHERE id = ${input.memberId} LIMIT 1`;
  const nickname = member?.nickname ?? "reader";
  const watermark = `Quantara ${CHANNEL_LABEL[input.channel]} · ${nickname} (${input.memberId.slice(-6)}) · ${new Date().toISOString().slice(0, 10)}`;
  const entitlementId = `dpur_${randomBytes(8).toString("hex")}`;
  const inserted = await tx`
    INSERT INTO digital_product_entitlements (
      id, product_id, member_id, purchase_type, amount_cny, watermark_text
    ) VALUES (
      ${entitlementId}, ${input.productId}, ${input.memberId}, ${input.channel}, ${input.amountCny}, ${watermark}
    )
    ON CONFLICT (product_id, member_id) DO NOTHING`;
  if (inserted.count === 1) {
    await tx`UPDATE digital_products SET sales_count = sales_count + 1 WHERE id = ${input.productId}`;
  }
}

export async function revokePaidAccess(tx: Tx, input: {
  memberId: string;
  sku: PaidSku;
  productId: string | null;
  channel: PaidChannel;
}): Promise<void> {
  if (input.sku === "pro_personal") {
    const [member] = await tx<{ tier: string; valid_until: Date | null }[]>`
      SELECT tier, valid_until FROM members WHERE id = ${input.memberId} FOR UPDATE`;
    if (!member) return;
    const base = member.valid_until ? new Date(member.valid_until).getTime() : Date.now();
    const next = new Date(base - PRO_PERSONAL_VALID_DAYS * 86400 * 1000);
    if (member.tier === "pro_team") {
      await tx`UPDATE members SET valid_until = ${next}, updated_at = now() WHERE id = ${input.memberId}`;
      return;
    }
    if (next.getTime() <= Date.now()) {
      await tx`UPDATE members SET tier = 'free', valid_until = NULL, updated_at = now() WHERE id = ${input.memberId}`;
      return;
    }
    await tx`UPDATE members SET tier = 'pro_personal', valid_until = ${next}, updated_at = now() WHERE id = ${input.memberId}`;
    return;
  }
  if (!input.productId) return;
  const removed = await tx`
    DELETE FROM digital_product_entitlements
    WHERE product_id = ${input.productId} AND member_id = ${input.memberId} AND purchase_type = ${input.channel}`;
  if (removed.count === 1) {
    await tx`
      UPDATE digital_products
      SET sales_count = GREATEST(sales_count - 1, 0)
      WHERE id = ${input.productId}`;
  }
}
