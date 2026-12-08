-- Add inspiring reaction count to product_insights for lightweight reader engagement

ALTER TABLE product_insights
  ADD COLUMN IF NOT EXISTS inspiring_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS product_insights_inspiring_idx
  ON product_insights (inspiring_count DESC, published_at DESC)
  WHERE status = 'published';
