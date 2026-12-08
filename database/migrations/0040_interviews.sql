-- YouTube-collected interview videos and sources kind expansion.

ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_kind_check;
ALTER TABLE sources ADD CONSTRAINT sources_kind_check
  CHECK (kind = ANY (ARRAY['rss'::text, 'web_list'::text, 'json_list'::text, 'x_search'::text, 'mp_account'::text, 'external'::text, 'youtube_channel'::text]));

CREATE TABLE IF NOT EXISTS interviews (
  id                  text PRIMARY KEY,
  source_id           text NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  video_id            text NOT NULL,
  title               text NOT NULL CHECK (char_length(title) > 0),
  channel_name        text NOT NULL DEFAULT '',
  interviewee         text,
  interviewee_title   text,
  topic               text,
  description         text NOT NULL DEFAULT '',
  thumbnail_url       text NOT NULL DEFAULT '',
  published_at        timestamptz NOT NULL,
  status              text NOT NULL DEFAULT 'approved'
                        CHECK (status IN ('approved', 'pending', 'rejected')),
  model_confidence    text CHECK (model_confidence IN ('high', 'medium', 'low')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, video_id)
);

CREATE INDEX IF NOT EXISTS interviews_approved_idx
  ON interviews (published_at DESC, id)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS interviews_admin_idx
  ON interviews (created_at DESC, id);
