-- Stripe (Link / Card / Wallet) orders for personal PRO and one digital product.
-- A row is created before Stripe PaymentIntent is requested and is marked paid only
-- after Stripe confirms the succeeded USD cents amount.

ALTER TABLE digital_product_entitlements
  DROP CONSTRAINT IF EXISTS digital_product_entitlements_purchase_type_check;

ALTER TABLE digital_product_entitlements
  ADD CONSTRAINT digital_product_entitlements_purchase_type_check
  CHECK (purchase_type IN ('direct_purchase', 'pro_benefit', 'license_key', 'paypal', 'wechat', 'alipay', 'stripe'));

CREATE TABLE IF NOT EXISTS stripe_orders (
  id                    text PRIMARY KEY,
  member_id             text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  sku                   text NOT NULL CHECK (sku IN ('pro_personal', 'product')),
  product_id            text REFERENCES digital_products (id) ON DELETE RESTRICT,
  description           text NOT NULL,
  amount_usd            numeric(10, 2) NOT NULL CHECK (amount_usd > 0),
  amount_cents          integer NOT NULL CHECK (amount_cents > 0),
  amount_cny            integer NOT NULL CHECK (amount_cny > 0),
  payment_intent_id     text UNIQUE,
  charge_id             text,
  payment_method_type   text,
  status                text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'refunded', 'failed')),
  created_at            timestamptz NOT NULL DEFAULT now(),
  paid_at               timestamptz,
  refunded_at           timestamptz,
  CHECK (
    (sku = 'pro_personal' AND product_id IS NULL)
    OR (sku = 'product' AND product_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS stripe_orders_member_idx ON stripe_orders (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stripe_orders_charge_idx ON stripe_orders (charge_id);
