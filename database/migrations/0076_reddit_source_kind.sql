ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_kind_check;
ALTER TABLE sources ADD CONSTRAINT sources_kind_check CHECK (
  kind = ANY (ARRAY[
    'rss'::text,
    'web_list'::text,
    'json_list'::text,
    'x_search'::text,
    'mp_account'::text,
    'external'::text,
    'youtube_channel'::text,
    'radar_scout'::text,
    'reddit_sub'::text
  ])
);
