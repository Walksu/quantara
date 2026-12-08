-- Migration 0055: Link radar investigations to library_articles for unified draft management
ALTER TABLE radar_investigations 
ADD COLUMN IF NOT EXISTS library_article_id TEXT REFERENCES library_articles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_radar_investigations_library_id ON radar_investigations(library_article_id);
