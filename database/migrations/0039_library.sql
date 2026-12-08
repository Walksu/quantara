-- Hand-uploaded library pieces (Markdown and PDF). Not the collected articles table.
-- display_on is the Beijing calendar day the editor chose. published_at stays null on a draft,
-- and becomes that day's 00:00 +08:00 when the piece is published (or the publish time, if none was chosen).
CREATE TABLE IF NOT EXISTS library_articles (
  id                 text PRIMARY KEY,
  slug               text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80),
  kind               text NOT NULL CHECK (kind IN ('markdown', 'pdf')),
  status             text NOT NULL CHECK (status IN ('draft', 'published', 'withdrawn')),
  title              text NOT NULL CHECK (char_length(title) > 0),
  summary            text NOT NULL DEFAULT '',
  author             text,
  markdown           text,
  html               text,
  outline            jsonb NOT NULL DEFAULT '[]',
  published_at       timestamptz,
  display_on         date,
  content_sha        text NOT NULL,
  pdf_original_name  text,
  pdf_bytes          integer,
  created_by         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'draft' AND published_at IS NULL)
    OR (status <> 'draft' AND published_at IS NOT NULL)
  ),
  CHECK (
    (kind = 'markdown' AND markdown IS NOT NULL AND html IS NOT NULL AND pdf_original_name IS NULL AND pdf_bytes IS NULL)
    OR (kind = 'pdf' AND markdown IS NULL AND html IS NULL AND pdf_original_name IS NOT NULL AND pdf_bytes IS NOT NULL AND pdf_bytes > 0)
  )
);

CREATE INDEX IF NOT EXISTS library_articles_published_idx
  ON library_articles (published_at DESC, id)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS library_images (
  article_id     text NOT NULL REFERENCES library_articles (id) ON DELETE CASCADE,
  original_name  text NOT NULL CHECK (char_length(original_name) BETWEEN 1 AND 180 AND position('/' in original_name) = 0 AND strpos(original_name, chr(92)) = 0),
  stored_name    text NOT NULL CHECK (stored_name ~ '^[a-f0-9]{16}\.(png|jpg|webp)$'),
  content_type   text NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  bytes          integer NOT NULL CHECK (bytes > 0 AND bytes <= 8388608),
  width          integer NOT NULL CHECK (width > 0 AND width <= 2400),
  height         integer NOT NULL CHECK (height > 0 AND height <= 2400),
  sha256         text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (article_id, original_name)
);
