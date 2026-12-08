import fs from 'node:fs';

const list = JSON.parse(fs.readFileSync('quantara/industry/sources.json', 'utf8'));

const newSources = [
  {
    id: 'rss-marktechpost',
    name: 'MarkTechPost',
    kind: 'rss',
    config: { feedUrl: 'https://www.marktechpost.com/feed/', _aihot: { initialBackfillLimit: 20 } },
    tier: 'T1',
    interval_minutes: 30,
    tags: ['AI', '开源模型', '技术评测', '海外媒体'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-vllm-blog',
    name: 'vLLM 官方博客',
    kind: 'rss',
    config: { feedUrl: 'https://vllm.ai/blog/rss.xml', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '推理加速', 'vLLM', '开源框架'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'web-lmsys-blog',
    name: 'LMSYS Blog',
    kind: 'web_list',
    config: {
      url: 'https://www.lmsys.org/blog/',
      baseUrl: 'https://www.lmsys.org',
      itemSelector: 'a[href*="/blog/"]',
      titleSelector: 'h3, h2, a',
      allowUrlPrefixes: ['https://www.lmsys.org/blog/'],
      _aihot: { initialBackfillLimit: 10 }
    },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '竞技场', '大模型评测', '分布式推理'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-wiz-research',
    name: 'Wiz：Research',
    kind: 'rss',
    config: { feedUrl: 'https://www.wiz.io/blog/rss.xml', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '安全研究', '云安全', '智能体防御'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-pydantic-ai',
    name: 'Pydantic AI 官方文章',
    kind: 'rss',
    config: { feedUrl: 'https://pydantic.dev/feed.xml', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', 'Agent', 'Pydantic', 'Python框架'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-redwood-research',
    name: 'Redwood Research：Blog',
    kind: 'rss',
    config: { feedUrl: 'https://blog.redwoodresearch.org/feed', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '对齐安全', '模型监控', '前沿研究'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'web-uk-aisi',
    name: '英国 AI 安全研究所 (AISI)',
    kind: 'web_list',
    config: {
      url: 'https://www.aisi.gov.uk/blog',
      baseUrl: 'https://www.aisi.gov.uk',
      itemSelector: 'a[href*="/blog/"]',
      titleSelector: 'h2, h3, a',
      denyUrlPrefixes: ['https://www.aisi.gov.uk/blog#'],
      allowUrlPrefixes: ['https://www.aisi.gov.uk/blog/'],
      _aihot: { initialBackfillLimit: 10 }
    },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '安全评测', '政府智库', '前沿治理'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-oreilly-radar',
    name: "O'Reilly Radar",
    kind: 'rss',
    config: { feedUrl: 'https://www.oreilly.com/radar/feed/', _aihot: { initialBackfillLimit: 15 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '技术趋势', '分布式计算', '行业观察'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-exponential-view',
    name: 'Azeem Azhar (Exponential View)',
    kind: 'rss',
    config: { feedUrl: 'https://www.exponentialview.co/feed', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '商业趋势', '组织变革', '生产力'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-understanding-ai',
    name: 'Timothy B. Lee (Understanding AI)',
    kind: 'rss',
    config: { feedUrl: 'https://www.understandingai.org/feed', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T1',
    interval_minutes: 60,
    tags: ['AI', '深度解析', '算力成本', '财务拆解'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-browser-use',
    name: 'Browser Use',
    kind: 'rss',
    config: { feedUrl: 'https://browser-use.com/feed.xml', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T2',
    interval_minutes: 60,
    tags: ['AI', '浏览器Agent', '自动化', '开源工具'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'rss-n8n-blog',
    name: 'n8n Blog',
    kind: 'rss',
    config: { feedUrl: 'https://blog.n8n.io/rss/', _aihot: { initialBackfillLimit: 10 } },
    tier: 'T2',
    interval_minutes: 60,
    tags: ['AI', '自动化工作流', 'Agent编排', '开源工程'],
    enabled: true,
    participation_mode: 'editorial'
  },
  {
    id: 'web-llamaindex-blog',
    name: 'LlamaIndex 官方产品工程博客',
    kind: 'web_list',
    config: {
      url: 'https://www.llamaindex.ai/blog',
      baseUrl: 'https://www.llamaindex.ai',
      itemSelector: 'a[href*="/blog/"]',
      titleSelector: 'h3, h2, a',
      denyUrlPrefixes: ['https://www.llamaindex.ai/blog/category/', 'https://www.llamaindex.ai/blog/author/'],
      allowUrlPrefixes: ['https://www.llamaindex.ai/blog/'],
      _aihot: { initialBackfillLimit: 10 }
    },
    tier: 'T2',
    interval_minutes: 60,
    tags: ['AI', 'RAG', 'Agent架构', '企业落地'],
    enabled: true,
    participation_mode: 'editorial'
  }
];

let added = 0;
let updated = 0;
for (const s of newSources) {
  const existingIdx = list.findIndex(x => x.id === s.id);
  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], ...s };
    updated++;
  } else {
    list.push(s);
    added++;
  }
}

fs.writeFileSync('quantara/industry/sources.json', JSON.stringify(list, null, 2), 'utf8');
console.log('Successfully updated quantara/industry/sources.json: added', added, ', updated', updated, ', total:', list.length);
