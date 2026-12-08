-- Migration 0050: Article Audios & Edge-TTS Speech Synthesis
-- Open access: all visitors (guests, free, pro) have full audio listening access.

ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_duration_seconds integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS audio_voice text NOT NULL DEFAULT 'zh-CN-YunxiNeural',
  ADD COLUMN IF NOT EXISTS audio_status text NOT NULL DEFAULT 'none' CHECK (audio_status IN ('none', 'pending', 'ready', 'failed')),
  ADD COLUMN IF NOT EXISTS audio_transcript text,
  ADD COLUMN IF NOT EXISTS audio_generated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_articles_audio_status ON articles(audio_status) WHERE audio_status = 'ready';
CREATE INDEX IF NOT EXISTS idx_articles_audio_generated_at ON articles(audio_generated_at DESC) WHERE audio_status = 'ready';
