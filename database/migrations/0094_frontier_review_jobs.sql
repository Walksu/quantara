-- Persistent review/rescue queue tracking for non-blocking Frontier Admin operations.
CREATE TABLE IF NOT EXISTS frontier_review_jobs (
  id           bigserial PRIMARY KEY,
  candidate_id bigint REFERENCES frontier_candidates (id) ON DELETE CASCADE,
  issue_date   date,
  action       text NOT NULL CHECK (action IN ('approve', 'batch_approve', 'reject', 'feature', 'rescue', 'labels')),
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  actor        text NOT NULL DEFAULT 'admin',
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  boss_job_id  text,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  started_at   timestamptz,
  finished_at  timestamptz
);

CREATE INDEX IF NOT EXISTS frontier_review_jobs_active_idx
  ON frontier_review_jobs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS frontier_review_jobs_candidate_idx
  ON frontier_review_jobs (candidate_id, created_at DESC);
