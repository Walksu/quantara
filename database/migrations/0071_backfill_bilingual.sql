-- Backfill English titles and abstracts for existing content
UPDATE interviews SET title_en = title WHERE title_en IS NULL;
UPDATE interviews SET interviewee_title_en = interviewee_title WHERE interviewee_title_en IS NULL;

UPDATE digital_products SET
  title_en = '2026 Global Code Agent Architecture Panorama & Production Selection Playbook',
  abstract_en = 'A systematic architectural review covering 12 tier-1 LLM code agents, evaluating context compression, tool orchestration, and enterprise production pitfalls.'
WHERE id = 'dp_whitepaper_2026_agent';

UPDATE digital_products SET
  title_en = 'Enterprise Production Multi-Agent Workflow Pack (Dify / LangGraph Source Verified)',
  abstract_en = 'Production-ready templates, sub-agent topologies, guardrail pipelines, and deployment scripts tested against high-concurrency environments.'
WHERE id = 'dp_workflow_pack_dify_langgraph';

UPDATE digital_products SET
  title_en = '2026 Global LLM Complex Engineering Code Benchmark Dataset (Hard-SWE-Bench)',
  abstract_en = '1,200 real-world repository issue-to-PR benchmarks, measuring reasoning depth, multi-file code editing accuracy, and unit test pass rates.'
WHERE id = 'dp_benchmark_swe_hard';
