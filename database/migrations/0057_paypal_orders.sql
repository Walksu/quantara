-- PayPal checkout for personal PRO (one year) and one digital product.
-- Team seats stay on license keys. A row is created before PayPal is contacted
-- and is marked captured only after PayPal confirms the captured amount.

ALTER TABLE digital_product_entitlements
  DROP CONSTRAINT IF EXISTS digital_product_entitlements_purchase_type_check;

ALTER TABLE digital_product_entitlements
  ADD CONSTRAINT digital_product_entitlements_purchase_type_check
  CHECK (purchase_type IN ('direct_purchase', 'pro_benefit', 'license_key', 'paypal'));

CREATE TABLE IF NOT EXISTS paypal_orders (
  id                text PRIMARY KEY,
  member_id         text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  sku               text NOT NULL CHECK (sku IN ('pro_personal', 'product')),
  product_id        text REFERENCES digital_products (id) ON DELETE RESTRICT,
  description       text NOT NULL,
  amount_usd        numeric(10, 2) NOT NULL CHECK (amount_usd > 0),
  amount_cny        integer NOT NULL CHECK (amount_cny > 0),
  paypal_order_id   text UNIQUE,
  capture_id        text UNIQUE,
  status            text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'captured', 'refunded', 'failed')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  captured_at       timestamptz,
  refunded_at       timestamptz,
  CHECK (
    (sku = 'pro_personal' AND product_id IS NULL)
    OR (sku = 'product' AND product_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS paypal_orders_member_idx ON paypal_orders (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS paypal_orders_capture_idx ON paypal_orders (capture_id);
