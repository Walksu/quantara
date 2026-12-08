-- Migration 0072: Bilingual independent publishing and translation peer linking for library articles & whitepapers
-- Allows manual articles, whitepapers and dossiers to be authored and published separately in Chinese and English,
-- while maintaining optional bidirectional links between peer versions.

ALTER TABLE library_articles
ADD COLUMN IF NOT EXISTS locale VARCHAR(10) NOT NULL DEFAULT 'zh' CHECK (locale IN ('zh', 'en'));

ALTER TABLE library_articles
ADD COLUMN IF NOT EXISTS translation_id TEXT REFERENCES library_articles(id) ON DELETE SET NULL;

-- High performance index for locale-filtered reader feed
CREATE INDEX IF NOT EXISTS idx_library_articles_locale_published
ON library_articles (locale, published_at DESC, id)
WHERE status = 'published';

-- Index for fast lookup of translation counterparts
CREATE INDEX IF NOT EXISTS idx_library_articles_translation_id
ON library_articles (translation_id);
