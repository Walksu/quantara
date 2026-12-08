-- Migration 0064: eBook and Structured Multi-Chapter Publication Engine
-- Adds support for multi-volume, multi-chapter long-form whitepapers, eBooks, and reader checkpoints.

CREATE TABLE IF NOT EXISTS ebook_chapters (
  id                  TEXT PRIMARY KEY,
  book_id             TEXT NOT NULL,
  volume_title        TEXT NOT NULL DEFAULT '正文',
  chapter_index       INTEGER NOT NULL DEFAULT 1,
  title               TEXT NOT NULL,
  summary             TEXT,
  markdown            TEXT NOT NULL,
  html                TEXT NOT NULL,
  estimated_read_min  INTEGER NOT NULL DEFAULT 5,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ebook_chapters_book_order 
  ON ebook_chapters(book_id, chapter_index ASC);

-- Add bookmark & reader progress cache table (optional persistent cloud sync alongside localStorage)
CREATE TABLE IF NOT EXISTS ebook_reading_progress (
  id                  TEXT PRIMARY KEY,
  member_id           TEXT REFERENCES members(id) ON DELETE CASCADE,
  book_id             TEXT NOT NULL,
  chapter_id          TEXT NOT NULL REFERENCES ebook_chapters(id) ON DELETE CASCADE,
  scroll_percentage   NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_member_book_progress UNIQUE (member_id, book_id)
);
