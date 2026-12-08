-- Frontier Research 4-Layer Pre-Screening Funnel & Curated Issue System
-- Keeps Frontier Research completely isolated from historical /all articles & publications.

CREATE TABLE IF NOT EXISTS frontier_issues (
  issue_date        date PRIMARY KEY,
  issue_number      integer UNIQUE,
  status            text NOT NULL DEFAULT 'collecting'
                    CHECK (status IN ('collecting', 'screened', 'ready_for_review', 'published')),
  headline_paper_id bigint,
  candidate_count   integer NOT NULL DEFAULT 0,
  top15_count       integer NOT NULL DEFAULT 0,
  shortlist_count   integer NOT NULL DEFAULT 0,
  published_count   integer NOT NULL DEFAULT 0,
  run_meta          jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS frontier_candidates (
  id                bigserial PRIMARY KEY,
  canonical_key     text NOT NULL UNIQUE,
  arxiv_id          text UNIQUE,
  issue_date        date NOT NULL,
  title             text NOT NULL,
  authors           text,
  affiliations      text,
  published_at      timestamptz,
  arxiv_url         text,
  pdf_url           text,
  github_url        text,
  abstract          text,
  intro_text        text,
  fulltext_source   text NOT NULL DEFAULT 'abstract_only'
                    CHECK (fulltext_source IN ('arxiv_html', 'ar5iv', 'arxiv_api', 'abstract_only')),

  -- Layer 1 orthogonal signals
  source_tags       text[] NOT NULL DEFAULT '{}',
  hf_upvotes        integer NOT NULL DEFAULT 0,
  hf_comments       integer NOT NULL DEFAULT 0,
  alphaxiv_score    integer NOT NULL DEFAULT 0,
  x_mentions        integer NOT NULL DEFAULT 0,
  x_handles         text[] NOT NULL DEFAULT '{}',
  x_tweets          jsonb NOT NULL DEFAULT '[]'::jsonb,
  github_stars      integer NOT NULL DEFAULT 0,
  has_code          boolean NOT NULL DEFAULT false,
  is_top_lab        boolean NOT NULL DEFAULT false,
  matched_labs      text[] NOT NULL DEFAULT '{}',
  signal_payload    jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Layer 2 deterministic rules & co-occurrence score
  layer2_status     text NOT NULL DEFAULT 'pending'
                    CHECK (layer2_status IN ('pending', 'dropped_rule', 'scored', 'top_cut')),
  drop_reason       text,
  signal_score      numeric(8, 2) NOT NULL DEFAULT 0,

  -- Layer 3 LLM red-line fast screen + same-topic listwise tournament
  topic_id          text,
  reading_list_ids  text[] NOT NULL DEFAULT '{}',
  layer3_status     text NOT NULL DEFAULT 'pending'
                    CHECK (layer3_status IN ('pending', 'rejected_redline', 'redline_pass', 'eliminated_tournament', 'shortlisted')),
  redline_flags     text[] NOT NULL DEFAULT '{}',
  redline_reason    text,
  tournament_rank   integer,
  tournament_reason text,
  eliminated_flaw   text,
  draft_payload     jsonb,

  -- Layer 4 Human Final Review & Few-Shot Calibration
  review_status     text NOT NULL DEFAULT 'pending'
                    CHECK (review_status IN ('pending', 'approved', 'rejected')),
  review_tags       text[] NOT NULL DEFAULT '{}',
  review_note       text,
  reviewed_by       text,
  reviewed_at       timestamptz,

  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS frontier_candidates_issue_score_idx
  ON frontier_candidates (issue_date DESC, signal_score DESC);
CREATE INDEX IF NOT EXISTS frontier_candidates_layer_status_idx
  ON frontier_candidates (issue_date DESC, layer2_status, layer3_status, review_status);
CREATE INDEX IF NOT EXISTS frontier_candidates_review_idx
  ON frontier_candidates (review_status, reviewed_at DESC);

CREATE TABLE IF NOT EXISTS frontier_papers (
  id                bigserial PRIMARY KEY,
  slug              text NOT NULL UNIQUE,
  candidate_id      bigint UNIQUE REFERENCES frontier_candidates (id) ON DELETE SET NULL,
  issue_date        date NOT NULL REFERENCES frontier_issues (issue_date) ON DELETE CASCADE,
  issue_order       text NOT NULL DEFAULT '01',
  featured          boolean NOT NULL DEFAULT false,
  topic_id          text NOT NULL,
  topic_label_en    text NOT NULL,
  topic_label_zh    text NOT NULL,
  reading_list_ids  text[] NOT NULL DEFAULT '{}',
  title_en          text NOT NULL,
  title_zh          text NOT NULL,
  authors           text NOT NULL,
  affiliations      text NOT NULL DEFAULT '',
  published_en      text NOT NULL,
  published_zh      text NOT NULL,
  venue_label       text NOT NULL DEFAULT 'arXiv Preprint',
  arxiv_id          text NOT NULL,
  arxiv_url         text NOT NULL,
  pdf_url           text NOT NULL,
  github_url        text,
  summary_en        text NOT NULL,
  summary_zh        text NOT NULL,
  curator_take_en   text NOT NULL,
  curator_take_zh   text NOT NULL,
  key_points        jsonb NOT NULL DEFAULT '[]'::jsonb,
  abstract_en       text NOT NULL,
  abstract_zh       text NOT NULL,
  intro_snippet_en  text NOT NULL DEFAULT '',
  signal_score      numeric(8, 2) NOT NULL DEFAULT 0,
  status            text NOT NULL DEFAULT 'published'
                    CHECK (status IN ('draft', 'published', 'archived')),
  published_at      timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS frontier_papers_status_issue_idx
  ON frontier_papers (status, issue_date DESC, featured DESC, issue_order ASC);
CREATE INDEX IF NOT EXISTS frontier_papers_topic_idx
  ON frontier_papers (topic_id) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS frontier_scholar_watchlist (
  handle            text PRIMARY KEY,
  display_name      text NOT NULL,
  affiliation       text,
  category          text NOT NULL DEFAULT 'researcher'
                    CHECK (category IN ('researcher', 'lab', 'curator')),
  weight            numeric(4, 2) NOT NULL DEFAULT 1.0,
  enabled           boolean NOT NULL DEFAULT true,
  last_checked_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
