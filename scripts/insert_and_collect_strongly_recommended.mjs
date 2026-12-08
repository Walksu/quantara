import postgres from 'postgres';
import { collectSource } from './packages/backend/src/sources/collect.ts';

const sql = postgres(process.env.DATABASE_URL);

const NEW_SOURCES = [
  // 1. Labs & Research
  {
    id: 'rss-epoch-ai',
    name: 'Epoch AI (Scaling Laws & Benchmark Intelligence)',
    kind: 'rss',
    config: { feedUrl: 'https://epoch.ai/atom.xml' },
    tags: ['Epoch AI', 'Scaling Laws', '基准评测', '算力模型', '前沿研究'],
    tier: 'T1'
  },
  {
    id: 'rss-nous-research',
    name: 'Nous Research (Hermes & Open Foundation Models)',
    kind: 'rss',
    config: { feedUrl: 'https://nousresearch.substack.com/feed' },
    tags: ['Nous Research', 'Hermes', '开源大模型', '推理模型', 'Agent'],
    tier: 'T1'
  },

  // 2. Solo Tech Blogs
  {
    id: 'rss-lucumr',
    name: 'Armin Ronacher (The Coming Loop / Sentry)',
    kind: 'rss',
    config: { feedUrl: 'https://lucumr.pocoo.org/feed.atom' },
    tags: ['Armin Ronacher', 'Sentry', 'Agent架构', 'Rust', '系统工程'],
    tier: 'T1'
  },
  {
    id: 'rss-geoffrey-litt',
    name: 'Geoffrey Litt (Malleable Software & AI UI)',
    kind: 'rss',
    config: { feedUrl: 'https://www.geoffreylitt.com/feed.xml' },
    tags: ['Geoffrey Litt', '可塑软件', 'AI交互', '动态界面', '软件工程'],
    tier: 'T1'
  },
  {
    id: 'rss-karpathy-bear',
    name: 'Andrej Karpathy Bear Blog (Digital Hygiene & Notes)',
    kind: 'rss',
    config: { feedUrl: 'https://karpathy.bearblog.dev/feed/' },
    tags: ['Karpathy', '极简博客', 'AI随笔', '个人工作流'],
    tier: 'T1'
  },
  {
    id: 'rss-paul-graham',
    name: 'Paul Graham (YC Founder Essays)',
    kind: 'rss',
    config: { feedUrl: 'http://www.aaronsw.com/2002/feeds/pgessays.rss' },
    tags: ['Paul Graham', 'YC', '创业思考', '技术趋势', '思维模型'],
    tier: 'T1'
  },
  {
    id: 'rss-drew-breunig',
    name: 'Drew Breunig (Spatial AI & Data Systems)',
    kind: 'rss',
    config: { feedUrl: 'https://dbreunig.com/feed.xml' },
    tags: ['Drew Breunig', '数据科学', '系统工程', 'AI应用'],
    tier: 'T1'
  },

  // 3. Newsletters
  {
    id: 'rss-lennys-newsletter',
    name: "Lenny's Newsletter (Product & AI Growth)",
    kind: 'rss',
    config: { feedUrl: 'https://www.lennysnewsletter.com/feed' },
    tags: ['Lenny', '产品策略', 'AI增长', '商业化', '硅谷产品'],
    tier: 'T1'
  },
  {
    id: 'rss-works-in-progress',
    name: 'The Works in Progress (Hard Tech & Innovation)',
    kind: 'rss',
    config: { feedUrl: 'https://worksinprogress.substack.com/feed' },
    tags: ['Works in Progress', '硬科技', '科技基建', '长期主义', '创新史'],
    tier: 'T1'
  },

  // 4. Podcasts & Media
  {
    id: 'rss-podcast-42zhangjing',
    name: '42章经 (曲凯 · 中文顶级AI创业与商业对谈)',
    kind: 'rss',
    config: { feedUrl: 'https://42zhangjing.qiaomu.ai/feed.xml' },
    tags: ['42章经', '曲凯', 'AI创业', '商业访谈', '播客'],
    tier: 'T1'
  },
  {
    id: 'rss-podcast-zhangxiaojun',
    name: '张小珺商业访谈录 (大模型创业领袖深度对谈)',
    kind: 'rss',
    config: { feedUrl: 'https://zhangxiaojun.qiaomu.ai/feed.xml' },
    tags: ['张小珺', '商业访谈', '大模型创始人', '深度对谈', '播客'],
    tier: 'T1'
  },
  {
    id: 'rss-podcast-latetalk',
    name: '晚点聊 LateTalk (晚点团队科技大厂深度访谈)',
    kind: 'rss',
    config: { feedUrl: 'https://latetalk.qiaomu.ai/feed.xml' },
    tags: ['晚点聊', '晚点LatePost', '商业战略', '大厂洞察', '播客'],
    tier: 'T1'
  },
  {
    id: 'yt-allin-podcast',
    name: 'All-In Podcast (Silicon Valley VC & Macro Tech)',
    kind: 'youtube_channel',
    config: {
      channelId: 'UCESLZhusAkFfsNsApnjF_Cg',
      url: 'https://www.youtube.com/@allin'
    },
    tags: ['All-In', '硅谷创投', '风险投资', '科技资本', '播客'],
    tier: 'T1'
  },

  // 5. Karpathy 92 Top Solo Blogs
  {
    id: 'rss-antirez',
    name: 'Salvatore Sanfilippo (antirez · Redis Author)',
    kind: 'rss',
    config: { feedUrl: 'http://antirez.com/rss' },
    tags: ['antirez', 'Redis作者', '系统编程', 'LLM实战', '极客博客'],
    tier: 'T1'
  },
  {
    id: 'rss-gwern',
    name: 'Gwern Branwen (AI Scaling & Deep Empiricism)',
    kind: 'rss',
    config: { feedUrl: 'https://gwern.substack.com/feed' },
    tags: ['Gwern', 'Scaling Laws', '长期实证', '认知科学', '深度长文'],
    tier: 'T1'
  },
  {
    id: 'rss-geohot',
    name: 'George Hotz (geohot · tinygrad & Compute Infra)',
    kind: 'rss',
    config: { feedUrl: 'https://geohot.github.io/blog/feed.xml' },
    tags: ['geohot', 'tinygrad', '底层计算', 'AI芯片', '硬件加速'],
    tier: 'T1'
  },
  {
    id: 'rss-eli-bendersky',
    name: 'Eli Bendersky (Google Senior Staff · Compilers & LLMs)',
    kind: 'rss',
    config: { feedUrl: 'https://eli.thegreenplace.net/feeds/all.atom.xml' },
    tags: ['Eli Bendersky', 'Google工程', '编译器', 'LLM系统', 'Python/Go'],
    tier: 'T1'
  },
  {
    id: 'rss-matklad',
    name: 'Aleksey Kladov (matklad · rust-analyzer Author)',
    kind: 'rss',
    config: { feedUrl: 'https://matklad.github.io/feed.xml' },
    tags: ['matklad', 'rust-analyzer', '编译器', '代码分析', '系统架构'],
    tier: 'T1'
  },
  {
    id: 'rss-matt-godbolt',
    name: 'Matt Godbolt (xania · Compiler Explorer Author)',
    kind: 'rss',
    config: { feedUrl: 'https://xania.org/feed' },
    tags: ['Matt Godbolt', 'Compiler Explorer', '机器码优化', 'C++', '底层性能'],
    tier: 'T1'
  },
  {
    id: 'rss-hillel-wayne',
    name: 'Hillel Wayne (Formal Methods & System Correctness)',
    kind: 'rss',
    config: { feedUrl: 'https://buttondown.com/hillelwayne/rss' },
    tags: ['Hillel Wayne', '形式化验证', '软件正确性', '系统规范', '测试'],
    tier: 'T1'
  },
  {
    id: 'rss-minimaxir',
    name: 'Max Woolf (minimaxir · LLM Fine-Tuning & Prompts)',
    kind: 'rss',
    config: { feedUrl: 'https://minimaxir.com/index.xml' },
    tags: ['Max Woolf', 'minimaxir', '模型微调', 'Prompt实战', '开源大模型'],
    tier: 'T1'
  },
  {
    id: 'rss-grant-slatton',
    name: 'Grant Slatton (Distributed Systems & AI Economics)',
    kind: 'rss',
    config: { feedUrl: 'https://grantslatton.com/rss.xml' },
    tags: ['Grant Slatton', '分布式系统', '数据库', 'AI基建', '算力经济'],
    tier: 'T1'
  },
  {
    id: 'rss-martin-alderson',
    name: 'Martin Alderson (LLMs & Enterprise Architecture)',
    kind: 'rss',
    config: { feedUrl: 'https://martinalderson.com/feed.xml' },
    tags: ['Martin Alderson', '企业级LLM', 'AI架构', '生产实践'],
    tier: 'T1'
  }
];

async function main() {
  console.log(`Starting registration for ${NEW_SOURCES.length} strongly recommended sources...`);

  for (const src of NEW_SOURCES) {
    console.log(`Inserting/Updating [${src.id}] ${src.name}...`);
    await sql`
      INSERT INTO sources (
        id, name, kind, config, tags, tier, participation_mode, interval_minutes,
        enabled, health, first_party, created_at, updated_at
      ) VALUES (
        ${src.id},
        ${src.name},
        ${src.kind},
        ${sql.json(src.config)},
        ${src.tags},
        ${src.tier},
        'editorial',
        60,
        true,
        'ok',
        false,
        now(),
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        kind = EXCLUDED.kind,
        config = EXCLUDED.config,
        tags = EXCLUDED.tags,
        tier = EXCLUDED.tier,
        enabled = true,
        health = 'ok',
        updated_at = now();
    `;
  }

  console.log(`\nAll ${NEW_SOURCES.length} sources registered successfully in database.`);
  console.log(`Triggering immediate collection for each source...\n`);

  const summary = [];
  for (const src of NEW_SOURCES) {
    try {
      console.log(`--> Collecting: [${src.id}] ${src.name}...`);
      const result = await collectSource(src.id, { force: true });
      const [countRow] = await sql`SELECT count(*)::int as cnt FROM articles WHERE source_id = ${src.id}`;
      console.log(`    Result: new=${result.newArticles}, updated=${result.updatedArticles}, total_in_db=${countRow.cnt}`);
      summary.push({ id: src.id, name: src.name, status: 'ok', count: countRow.cnt, newArticles: result.newArticles });
    } catch (err) {
      console.error(`    Collection failed for ${src.id}: ${err.message}`);
      summary.push({ id: src.id, name: src.name, status: 'failed', error: err.message });
    }
  }

  console.log('\n================ COLLECTION SUMMARY ================');
  for (const s of summary) {
    if (s.status === 'ok') {
      console.log(`✅ [${s.id}] ${s.name}: ${s.newArticles} new articles (Total in DB: ${s.count})`);
    } else {
      console.log(`❌ [${s.id}] ${s.name}: FAILED (${s.error})`);
    }
  }

  await sql.end();
  process.exit(0);
}

main().catch(err => {
  console.error('Fatal error during ingestion:', err);
  process.exit(1);
});
