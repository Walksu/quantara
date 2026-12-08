-- Identities of collected news removed after six months from ingestion (articles.discovered_at).
-- A later listing of the same material must not create a new article or a new model call.
-- Library pieces, interviews, reports and radar drafts are not written here.

CREATE TABLE article_tombstones (
  identity_key   text PRIMARY KEY,
  article_id     text NOT NULL,
  source_id      text NOT NULL,
  discovered_at  timestamptz NOT NULL,
  deleted_at     timestamptz NOT NULL DEFAULT now()
);
