-- Frontier Research v2.0 Upgrade:
-- Strict affiliation extraction, HF rank, PDF page 1 WebP asset, structured 4-section slices,
-- Fast-Track bypass, 6-boolean atomic Checklist, S/A/B tier buckets, Fact-Check, and calibration log.

ALTER TABLE frontier_candidates
  ADD COLUMN IF NOT EXISTS primary_category text,
  ADD COLUMN IF NOT EXISTS hf_rank integer,
  ADD COLUMN IF NOT EXISTS first_page_image_url text,
  ADD COLUMN IF NOT EXISTS code_url text,
  ADD COLUMN IF NOT EXISTS hf_model_url text,
  ADD COLUMN IF NOT EXISTS project_url text,
  ADD COLUMN IF NOT EXISTS extracted_sections jsonb,
  ADD COLUMN IF NOT EXISTS rubric_checks jsonb,
  ADD COLUMN IF NOT EXISTS rubric_score numeric(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS track_bonus numeric(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_score numeric(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_fast_track boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fast_track_reason text,
  ADD COLUMN IF NOT EXISTS has_model_disagreement boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tier_bucket text NOT NULL DEFAULT 'reserve'
    CHECK (tier_bucket IN ('fast_track', 'shortlist', 'reserve', 'rejected')),
  ADD COLUMN IF NOT EXISTS fact_check_status text NOT NULL DEFAULT 'pending'
    CHECK (fact_check_status IN ('pending', 'passed', 'flagged')),
  ADD COLUMN IF NOT EXISTS fact_check_notes jsonb;

CREATE INDEX IF NOT EXISTS frontier_candidates_tier_score_idx
  ON frontier_candidates (issue_date DESC, tier_bucket, final_score DESC);

ALTER TABLE frontier_papers
  ADD COLUMN IF NOT EXISTS primary_category text,
  ADD COLUMN IF NOT EXISTS first_page_image_url text,
  ADD COLUMN IF NOT EXISTS hf_model_url text,
  ADD COLUMN IF NOT EXISTS project_url text,
  ADD COLUMN IF NOT EXISTS extracted_sections jsonb,
  ADD COLUMN IF NOT EXISTS rubric_checks jsonb,
  ADD COLUMN IF NOT EXISTS fact_check_status text NOT NULL DEFAULT 'pending'
    CHECK (fact_check_status IN ('pending', 'passed', 'flagged')),
  ADD COLUMN IF NOT EXISTS fact_check_notes jsonb;

CREATE TABLE IF NOT EXISTS frontier_calibration_feedback (
  id           bigserial PRIMARY KEY,
  candidate_id bigint REFERENCES frontier_candidates (id) ON DELETE CASCADE,
  arxiv_id     text NOT NULL,
  decision     text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason_tags  text[] NOT NULL DEFAULT '{}',
  editor_note  text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS frontier_calibration_feedback_idx
  ON frontier_calibration_feedback (decision, created_at DESC);
