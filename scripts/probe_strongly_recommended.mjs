const candidates = [
  // Labs
  { id: 'rss-epoch-ai', name: 'Epoch AI', urls: ['https://epoch.ai/feed.xml', 'https://epoch.ai/blog/rss.xml', 'https://epoch.ai/rss.xml', 'https://epoch.ai/blog'] },
  { id: 'rss-nous-research', name: 'Nous Research', urls: ['https://nousresearch.com/feed/', 'https://nousresearch.com/blog/feed/', 'https://nousresearch.com/blog'] },
  { id: 'web-uk-aisi', name: 'UK AISI', urls: ['https://www.aisi.gov.uk/work', 'https://www.aisi.gov.uk'] },
  { id: 'web-fs-data-lab', name: 'FS Data Lab', urls: ['https://fsdatalab.github.io'] },
  { id: 'web-induction-labs', name: 'Induction Labs', urls: ['https://www.inductionlabs.com'] },
  { id: 'web-xai-news', name: 'xAI News', urls: ['https://x.ai/news'] },
  { id: 'web-meta-research', name: 'Meta AI Research', urls: ['https://research.meta.ai/blog/', 'https://research.meta.ai/'] },

  // Solo Tech Blogs
  { id: 'rss-armin-ronacher', name: 'Armin Ronacher (lucumr)', urls: ['https://lucumr.pocoo.org/feed.atom'] },
  { id: 'rss-csphd', name: '博士栈', urls: ['https://csphd.org/feed/', 'https://csphd.org/rss/'] },
  { id: 'rss-geoffrey-litt', name: 'Geoffrey Litt', urls: ['https://www.geoffreylitt.com/feed.xml'] },
  { id: 'rss-karpathy-bear', name: 'Karpathy Bear Blog', urls: ['https://karpathy.bearblog.dev/feed/'] },
  { id: 'rss-paul-graham', name: 'Paul Graham Essays', urls: ['http://www.aaronsw.com/2002/feeds/pgessays.rss', 'https://paulgraham.com/rss.html'] },
  { id: 'rss-drew-breunig', name: 'Drew Breunig', urls: ['https://dbreunig.com/feed.xml'] },

  // Evals & Aggregators
  { id: 'web-alphaxiv', name: 'alphaXiv', urls: ['https://alphaxiv.org'] },
  { id: 'rss-papers-with-code', name: 'Papers with Code', urls: ['https://paperswithcode.com/latest.atom', 'https://paperswithcode.com/feed/'] },
  { id: 'web-artificial-analysis', name: 'Artificial Analysis', urls: ['https://artificialanalysis.ai'] },

  // Newsletters
  { id: 'rss-works-in-progress', name: 'The Works in Progress', urls: ['https://www.worksinprogress.news/feed'] },
  { id: 'rss-lennys-newsletter', name: "Lenny's Newsletter", urls: ['https://www.lennysnewsletter.com/feed'] },

  // Podcasts
  { id: 'rss-podcast-42zhangjing', name: '42章经 (曲凯)', urls: ['https://feed.xyzfm.space/42zhangjing', 'https://feed.firstory.me/rss/user/ckr1k0kvi03b90870s6k8oew1'] },
  { id: 'rss-podcast-zhangxiaojun', name: '张小珺商业访谈录', urls: ['https://feed.xyzfm.space/zhangxiaojun', 'https://feed.firstory.me/rss/user/zhangxiaojun'] },
  { id: 'rss-podcast-latetalk', name: '晚点聊 LateTalk', urls: ['https://feed.xyzfm.space/latetalk', 'https://feed.firstory.me/rss/user/latetalk'] },
  { id: 'rss-all-in-podcast', name: 'All-In Podcast', urls: ['https://feeds.megaphone.fm/allinpodcast'] },

  // Karpathy 92 Blogs
  { id: 'rss-antirez', name: 'Salvatore Sanfilippo (antirez)', urls: ['http://antirez.com/rss'] },
  { id: 'rss-gwern', name: 'Gwern Branwen', urls: ['https://gwern.substack.com/feed'] },
  { id: 'rss-geohot', name: 'George Hotz (geohot)', urls: ['https://geohot.github.io/blog/feed.xml'] },
  { id: 'rss-eli-bendersky', name: 'Eli Bendersky', urls: ['https://eli.thegreenplace.net/feeds/all.atom.xml'] },
  { id: 'rss-matklad', name: 'Aleksey Kladov (matklad)', urls: ['https://matklad.github.io/feed.xml'] },
  { id: 'rss-matt-godbolt', name: 'Matt Godbolt (xania)', urls: ['https://xania.org/feed'] },
  { id: 'rss-hillel-wayne', name: 'Hillel Wayne', urls: ['https://buttondown.com/hillelwayne/rss'] },
  { id: 'rss-minimaxir', name: 'Max Woolf (minimaxir)', urls: ['https://minimaxir.com/index.xml'] },
  { id: 'rss-grant-slatton', name: 'Grant Slatton', urls: ['https://grantslatton.com/rss.xml'] },
  { id: 'rss-martin-alderson', name: 'Martin Alderson', urls: ['https://martinalderson.com/feed.xml'] }
];

async function checkOne(item) {
  for (const url of item.urls) {
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(4000)
      });
      const ctype = resp.headers.get('content-type') || '';
      const status = resp.status;
      if (status >= 200 && status < 400) {
        const text = await resp.text();
        const isXml = text.slice(0, 1000).toLowerCase().includes('<rss') || 
                      text.slice(0, 1000).toLowerCase().includes('<feed') || 
                      text.slice(0, 1000).toLowerCase().includes('<?xml') ||
                      ctype.includes('xml');
        return { item, url, status, isXml, length: text.length };
      }
    } catch {
      // try next
    }
  }
  return { item, failed: true };
}

async function main() {
  console.log(`Checking ${candidates.length} candidates in parallel...`);
  const promises = candidates.map(c => checkOne(c));
  const results = await Promise.all(promises);

  console.log('\n=== PROBE RESULTS ===');
  for (const r of results) {
    if (r.failed) {
      console.log(`FAIL | ${r.item.id} | ${r.item.name}`);
    } else {
      console.log(`OK   | ${r.item.id} | ${r.item.name} | ${r.isXml ? 'XML' : 'HTML'} | ${r.url}`);
    }
  }
}

main().catch(console.error);
