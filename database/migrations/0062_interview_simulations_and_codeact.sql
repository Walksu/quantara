-- Migration 0062: Interview Algorithm Simulations and CodeAct Sandbox Schema
-- Allows linking deep conversational intuition to runnable algorithm simulations and formal proofs.

CREATE TABLE IF NOT EXISTS interview_simulations (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  annotation_id TEXT REFERENCES interview_annotations(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) > 0),
  intuition_zh TEXT NOT NULL CHECK (char_length(intuition_zh) > 0),
  theory_breakdown_zh TEXT NOT NULL CHECK (char_length(theory_breakdown_zh) > 0),
  language TEXT NOT NULL DEFAULT 'javascript' CHECK (language IN ('javascript', 'python')),
  code_snippet TEXT NOT NULL CHECK (char_length(code_snippet) > 0),
  default_parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  parameter_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  benchmark_conclusion TEXT NOT NULL CHECK (char_length(benchmark_conclusion) > 0),
  executed_output JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_simulations_interview 
  ON interview_simulations(interview_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_interview_simulations_annotation 
  ON interview_simulations(annotation_id);
