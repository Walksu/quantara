-- Migration 0088: Interview Categories (Taxonomy support for Interviews)

-- 1. 扩充 interviews 表分类字段
ALTER TABLE interviews
ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'tech'
  CHECK (category IN ('luminaries', 'business', 'tech', 'product', 'embodied'));

-- 2. 为分类与发布时间建立高效索引
CREATE INDEX IF NOT EXISTS idx_interviews_category_published
  ON interviews (category, published_at DESC)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_interviews_status_category_published
  ON interviews (status, category, published_at DESC);
