-- Industry products / Product insights module: original deep dives, curated reads/videos, and product dynamics.

CREATE TABLE IF NOT EXISTS product_insights (
  id                text PRIMARY KEY,
  slug              text UNIQUE NOT NULL,
  title             text NOT NULL CHECK (char_length(title) > 0),
  source_type       text NOT NULL CHECK (source_type IN ('original', 'curated', 'dynamic')),
  media_type        text NOT NULL CHECK (media_type IN ('article', 'video', 'brief')),
  author            text NOT NULL DEFAULT '主理人',
  author_title      text,
  source_name       text,
  original_url      text,
  video_platform    text CHECK (video_platform IS NULL OR video_platform IN ('bilibili', 'youtube', 'local', 'other')),
  video_id          text,
  video_embed_url   text,
  video_duration    text,
  cover_url         text,
  summary           text NOT NULL DEFAULT '',
  curator_comment   text,
  content_markdown  text NOT NULL DEFAULT '',
  content_html      text NOT NULL DEFAULT '',
  reading_minutes   integer NOT NULL DEFAULT 5,
  product_tags      jsonb NOT NULL DEFAULT '[]'::jsonb,
  category          text NOT NULL DEFAULT 'AI应用',
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_featured       boolean NOT NULL DEFAULT false,
  featured_order    integer NOT NULL DEFAULT 0,
  view_count        integer NOT NULL DEFAULT 0,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_insights_pub_idx
  ON product_insights (published_at DESC, id)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_source_type_idx
  ON product_insights (source_type, published_at DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_media_type_idx
  ON product_insights (media_type, published_at DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_featured_idx
  ON product_insights (featured_order DESC, published_at DESC)
  WHERE is_featured = true AND status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_tags_idx
  ON product_insights USING gin (product_tags);
