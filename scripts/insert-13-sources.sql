-- Insert the 13 approved missing sources into Quantara
BEGIN;

INSERT INTO sources (
  id, name, kind, config, tier, interval_minutes, tags, enabled, participation_mode, site_fulltext, syndicate_fulltext
) VALUES
(
  'rss-marktechpost',
  'MarkTechPost',
  'rss',
  '{"feedUrl": "https://www.marktechpost.com/feed/", "_aihot": {"initialBackfillLimit": 20}}'::jsonb,
  'T1',
  30,
  ARRAY['AI', '开源模型', '技术评测', '海外媒体'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-vllm-blog',
  'vLLM 官方博客',
  'rss',
  '{"feedUrl": "https://vllm.ai/blog/rss.xml", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '推理加速', 'vLLM', '开源框架'],
  true,
  'editorial',
  false,
  false
),
(
  'web-lmsys-blog',
  'LMSYS Blog',
  'web_list',
  '{"url": "https://www.lmsys.org/blog/", "baseUrl": "https://www.lmsys.org", "itemSelector": "a[href*=\"/blog/\"]", "titleSelector": "h3, h2, a", "allowUrlPrefixes": ["https://www.lmsys.org/blog/"], "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '竞技场', '大模型评测', '分布式推理'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-wiz-research',
  'Wiz：Research',
  'rss',
  '{"feedUrl": "https://www.wiz.io/blog/rss.xml", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '安全研究', '云安全', '智能体防御'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-pydantic-ai',
  'Pydantic AI 官方文章',
  'rss',
  '{"feedUrl": "https://pydantic.dev/feed.xml", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', 'Agent', 'Pydantic', 'Python框架'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-redwood-research',
  'Redwood Research：Blog',
  'rss',
  '{"feedUrl": "https://blog.redwoodresearch.org/feed", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '对齐安全', '模型监控', '前沿研究'],
  true,
  'editorial',
  false,
  false
),
(
  'web-uk-aisi',
  '英国 AI 安全研究所 (AISI)',
  'web_list',
  '{"url": "https://www.aisi.gov.uk/blog", "baseUrl": "https://www.aisi.gov.uk", "itemSelector": "a[href*=\"/blog/\"]", "titleSelector": "h2, h3, a", "denyUrlPrefixes": ["https://www.aisi.gov.uk/blog#"], "allowUrlPrefixes": ["https://www.aisi.gov.uk/blog/"], "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '安全评测', '政府智库', '前沿治理'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-oreilly-radar',
  'O''Reilly Radar',
  'rss',
  '{"feedUrl": "https://www.oreilly.com/radar/feed/", "_aihot": {"initialBackfillLimit": 15}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '技术趋势', '分布式计算', '行业观察'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-exponential-view',
  'Azeem Azhar (Exponential View)',
  'rss',
  '{"feedUrl": "https://www.exponentialview.co/feed", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '商业趋势', '组织变革', '生产力'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-understanding-ai',
  'Timothy B. Lee (Understanding AI)',
  'rss',
  '{"feedUrl": "https://www.understandingai.org/feed", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T1',
  60,
  ARRAY['AI', '深度解析', '算力成本', '财务拆解'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-browser-use',
  'Browser Use',
  'rss',
  '{"feedUrl": "https://browser-use.com/feed.xml", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T2',
  60,
  ARRAY['AI', '浏览器Agent', '自动化', '开源工具'],
  true,
  'editorial',
  false,
  false
),
(
  'rss-n8n-blog',
  'n8n Blog',
  'rss',
  '{"feedUrl": "https://blog.n8n.io/rss/", "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T2',
  60,
  ARRAY['AI', '自动化工作流', 'Agent编排', '开源工程'],
  true,
  'editorial',
  false,
  false
),
(
  'web-llamaindex-blog',
  'LlamaIndex 官方产品工程博客',
  'web_list',
  '{"url": "https://www.llamaindex.ai/blog", "baseUrl": "https://www.llamaindex.ai", "itemSelector": "a[href*=\"/blog/\"]", "titleSelector": "h3, h2, a", "denyUrlPrefixes": ["https://www.llamaindex.ai/blog/category/", "https://www.llamaindex.ai/blog/author/"], "allowUrlPrefixes": ["https://www.llamaindex.ai/blog/"], "_aihot": {"initialBackfillLimit": 10}}'::jsonb,
  'T2',
  60,
  ARRAY['AI', 'RAG', 'Agent架构', '企业落地'],
  true,
  'editorial',
  false,
  false
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  kind = EXCLUDED.kind,
  config = EXCLUDED.config,
  tier = EXCLUDED.tier,
  interval_minutes = EXCLUDED.interval_minutes,
  tags = EXCLUDED.tags,
  enabled = EXCLUDED.enabled,
  participation_mode = EXCLUDED.participation_mode,
  updated_at = NOW();

COMMIT;
