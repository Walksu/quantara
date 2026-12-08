import fs from 'fs';

const existing = JSON.parse(fs.readFileSync('quantara/scripts/db_sources_summary.json', 'utf8'));

// Target list of "强烈推荐加" sources
const targets = [
  // 1. Labs
  { key: 'anthropic-engineering', name: 'Anthropic Engineering', pattern: /anthropic/i },
  { key: 'openai-developers', name: 'OpenAI Developers & Blog', pattern: /openai/i },
  { key: 'google-deepmind', name: 'Google DeepMind & Research', pattern: /deepmind|research\.google/i },
  { key: 'meta-research', name: 'Meta AI Research', pattern: /research\.meta|meta ai/i },
  { key: 'epoch-ai', name: 'Epoch AI', pattern: /epoch/i },
  { key: 'uk-aisi', name: 'UK AISI', pattern: /aisi/i },
  { key: 'nous-research', name: 'Nous Research', pattern: /nous/i },
  { key: 'thinking-machines', name: 'Thinking Machines', pattern: /thinkingmachines/i },
  { key: 'fs-data-lab', name: 'FS Data Lab', pattern: /fsdatalab/i },
  { key: 'induction-labs', name: 'Induction Labs', pattern: /inductionlabs/i },
  { key: 'kimi-blog', name: 'Kimi (Moonshot)', pattern: /kimi|moonshot/i },
  { key: 'xai-news', name: 'xAI News', pattern: /x\.ai/i },

  // 2. Solo AI & Systems Blogs
  { key: 'lilian-weng', name: "Lil'Log (Lilian Weng)", pattern: /lilianweng/i },
  { key: 'eugene-yan', name: 'Eugene Yan', pattern: /eugeneyan/i },
  { key: 'hamel-husain', name: 'Hamel Husain', pattern: /hamel/i },
  { key: 'simon-willison', name: 'Simon Willison', pattern: /simonwillison/i },
  { key: 'philipp-schmid', name: 'Philipp Schmid', pattern: /philschmid/i },
  { key: 'armin-ronacher', name: 'Armin Ronacher (lucumr)', pattern: /lucumr/i },
  { key: 'kexue-fm', name: '科学空间 (苏剑林)', pattern: /kexue\.fm|苏剑林/i },
  { key: 'csphd', name: '博士栈', pattern: /csphd/i },
  { key: 'geoffrey-litt', name: 'Geoffrey Litt', pattern: /geoffreylitt/i },
  { key: 'chip-huyen', name: 'Chip Huyen', pattern: /huyenchip/i },
  { key: 'karpathy-bear', name: 'Karpathy Bear Blog', pattern: /karpathy\.bear/i },
  { key: 'paul-graham', name: 'Paul Graham', pattern: /paulgraham/i },
  { key: 'drew-breunig', name: 'Drew Breunig', pattern: /dbreunig/i },

  // 3. Papers, Evals & Benchmarks
  { key: 'hf-daily-papers', name: 'Hugging Face Daily Papers', pattern: /huggingface\.co\/papers/i },
  { key: 'alphaxiv', name: 'alphaXiv', pattern: /alphaxiv/i },
  { key: 'papers-with-code', name: 'Papers with Code', pattern: /paperswithcode/i },
  { key: 'artificial-analysis', name: 'Artificial Analysis', pattern: /artificialanalysis/i },

  // 4. Newsletters
  { key: 'semianalysis', name: 'SemiAnalysis', pattern: /semianalysis/i },
  { key: 'interconnects', name: 'Interconnects (Nathan Lambert)', pattern: /interconnects/i },
  { key: 'the-batch', name: 'The Batch (Andrew Ng)', pattern: /the-batch|deeplearning\.ai/i },
  { key: 'import-ai', name: 'Import AI (Jack Clark)', pattern: /importai/i },
  { key: 'every-to', name: 'Every.to', pattern: /every\.to/i },
  { key: 'works-in-progress', name: 'The Works in Progress', pattern: /worksinprogress/i },
  { key: 'lennys-newsletter', name: "Lenny's Newsletter", pattern: /lennysnewsletter/i },

  // 5. Podcasts & Video
  { key: 'dwarkesh-podcast', name: 'Dwarkesh Podcast', pattern: /dwarkesh/i },
  { key: 'latent-space', name: 'Latent Space', pattern: /latent\.space/i },
  { key: '42zhangjing', name: '42章经', pattern: /42章经|42zhangjing/i },
  { key: 'zhangxiaojun', name: '张小珺商业访谈录', pattern: /张小珺|zhangxiaojun/i },
  { key: 'all-in-podcast', name: 'All-In Podcast', pattern: /all-in|allin/i },
  { key: 'lex-fridman', name: 'Lex Fridman', pattern: /lexfridman/i },
  { key: 'crossing-pod', name: '十字路口', pattern: /十字路口|crossing\.qiaomu/i },
  { key: 'late-talk', name: '晚点聊 LateTalk', pattern: /晚点聊|latetalk/i },

  // 6. News & Media
  { key: 'latepost', name: '晚点 LatePost', pattern: /latepost/i },
  { key: 'the-decoder', name: 'The Decoder', pattern: /the-decoder/i },
  { key: '404-media', name: '404 Media', pattern: /404media/i },

  // 7. Karpathy 92 Hardcore Blogs
  { key: 'antirez', name: 'Salvatore Sanfilippo (antirez)', pattern: /antirez/i },
  { key: 'mitchellh', name: 'Mitchell Hashimoto', pattern: /mitchellh/i },
  { key: 'gwern', name: 'Gwern Branwen', pattern: /gwern/i },
  { key: 'geohot', name: 'George Hotz (geohot)', pattern: /geohot/i },
  { key: 'eli-bendersky', name: 'Eli Bendersky', pattern: /eli\.thegreenplace/i },
  { key: 'matklad', name: 'Aleksey Kladov (matklad)', pattern: /matklad/i },
  { key: 'matt-godbolt', name: 'Matt Godbolt (xania)', pattern: /xania\.org/i },
  { key: 'hillel-wayne', name: 'Hillel Wayne', pattern: /hillelwayne/i },
  { key: 'minimaxir', name: 'Max Woolf (minimaxir)', pattern: /minimaxir/i },
  { key: 'grant-slatton', name: 'Grant Slatton', pattern: /grantslatton/i },
  { key: 'martin-alderson', name: 'Martin Alderson', pattern: /martinalderson/i }
];

console.log('=== MATCHING TARGETS AGAINST EXISTING SOURCES ===\n');

const alreadyIn = [];
const missing = [];

for (const t of targets) {
  const matches = existing.filter(s => 
    t.pattern.test(s.id) || t.pattern.test(s.name) || t.pattern.test(s.url)
  );

  if (matches.length > 0) {
    alreadyIn.push({ target: t, matches });
  } else {
    missing.push(t);
  }
}

console.log(`ALREADY IN DATABASE (${alreadyIn.length}):`);
for (const a of alreadyIn) {
  console.log(`✅ ${a.target.name} (${a.target.key}):`);
  for (const m of a.matches) {
    console.log(`    -> [${m.id}] (${m.kind}) ${m.name} | ${m.url} (enabled: ${m.enabled})`);
  }
}

console.log(`\n========================================\n`);
console.log(`MISSING / NOT YET ADDED (${missing.length}):`);
for (const m of missing) {
  console.log(`❌ ${m.name} (${m.key})`);
}
