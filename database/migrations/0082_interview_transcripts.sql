-- Migration 0082: Video Interview Transcript Pipeline Support

-- 1. 扩充 interviews 表字幕状态与存储字段
ALTER TABLE interviews
ADD COLUMN IF NOT EXISTS transcript_status TEXT NOT NULL DEFAULT 'none'
  CHECK (transcript_status IN ('none', 'fetching', 'ready', 'failed', 'no_transcript')),
ADD COLUMN IF NOT EXISTS transcript_language TEXT,
ADD COLUMN IF NOT EXISTS transcript_is_asr BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS transcript_text TEXT,
ADD COLUMN IF NOT EXISTS transcript_segments JSONB,
ADD COLUMN IF NOT EXISTS transcript_fetched_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS transcript_error TEXT;

-- 2. 为字幕就绪状态建立部分索引
CREATE INDEX IF NOT EXISTS idx_interviews_transcript_status 
  ON interviews (transcript_status) 
  WHERE transcript_status = 'ready';

-- 3. 全文检索倒排索引 (支持全文检索访谈原话)
CREATE INDEX IF NOT EXISTS idx_interviews_transcript_tsv 
  ON interviews USING GIN (to_tsvector('simple', coalesce(transcript_text, '')));
