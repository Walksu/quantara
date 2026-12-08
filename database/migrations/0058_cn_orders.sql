-- WeChat Pay and Alipay orders for personal PRO and one digital product.
-- The amount is stored in fen. A row is marked paid only after the provider confirms that amount.

ALTER TABLE digital_product_entitlements
  DROP CONSTRAINT IF EXISTS digital_product_entitlements_purchase_type_check;

ALTER TABLE digital_product_entitlements
  ADD CONSTRAINT digital_product_entitlements_purchase_type_check
  CHECK (purchase_type IN ('direct_purchase', 'pro_benefit', 'license_key', 'paypal', 'wechat', 'alipay'));

CREATE TABLE IF NOT EXISTS cn_orders (
  id                  text PRIMARY KEY,
  member_id           text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  provider            text NOT NULL CHECK (provider IN ('wechat', 'alipay')),
  sku                 text NOT NULL CHECK (sku IN ('pro_personal', 'product')),
  product_id          text REFERENCES digital_products (id) ON DELETE RESTRICT,
  description         text NOT NULL,
  amount_fen          integer NOT NULL CHECK (amount_fen > 0),
  amount_cny          integer NOT NULL CHECK (amount_cny > 0),
  provider_trade_no   text,
  code_url            text,
  status              text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'refunded', 'failed', 'closed')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  paid_at             timestamptz,
  refunded_at         timestamptz,
  CHECK (
    (sku = 'pro_personal' AND product_id IS NULL)
    OR (sku = 'product' AND product_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS cn_orders_member_idx ON cn_orders (member_id, created_at DESC);
