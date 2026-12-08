SELECT id, name, kind, tier, interval_minutes, tags, enabled, created_at 
FROM sources 
WHERE id IN (
  'rss-marktechpost',
  'rss-vllm-blog',
  'web-lmsys-blog',
  'rss-wiz-research',
  'rss-pydantic-ai',
  'rss-redwood-research',
  'web-uk-aisi',
  'rss-oreilly-radar',
  'rss-exponential-view',
  'rss-understanding-ai',
  'rss-browser-use',
  'rss-n8n-blog',
  'web-llamaindex-blog'
)
ORDER BY tier ASC, name ASC;
