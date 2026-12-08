import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

const candidates = [
  { id: 'rss-antirez', name: 'Salvatore Sanfilippo (antirez)', urls: ['http://antirez.com/rss', 'https://antirez.com/rss'] },
  { id: 'rss-gwern', name: 'Gwern Branwen', urls: ['https://gwern.substack.com/feed'] },
  { id: 'rss-karpathy-bear', name: 'Karpathy Bear Blog', urls: ['https://karpathy.bearblog.dev/feed/'] },
  { id: 'rss-csphd', name: '博士栈', urls: ['https://csphd.org/feed/', 'https://csphd.org/rss/'] },
  { id: 'web-xai-news', name: 'xAI News', urls: ['https://x.ai/news'] },
  { id: 'web-meta-research', name: 'Meta AI Research', urls: ['https://research.meta.ai/blog/', 'https://research.meta.ai/'] },
  { id: 'rss-podcast-42zhangjing', name: '42章经 (曲凯)', urls: ['https://feed.xyzfm.space/42zhangjing', 'https://feed.firstory.me/rss/user/ckr1k0kvi03b90870s6k8oew1', 'https://api.podcast.xyz/feed/42zhangjing'] },
  { id: 'rss-podcast-zhangxiaojun', name: '张小珺商业访谈录', urls: ['https://feed.xyzfm.space/zhangxiaojun', 'https://feed.firstory.me/rss/user/zhangxiaojun'] },
  { id: 'rss-podcast-latetalk', name: '晚点聊 LateTalk', urls: ['https://feed.xyzfm.space/latetalk', 'https://feed.firstory.me/rss/user/latetalk'] },
  { id: 'rss-all-in-podcast', name: 'All-In Podcast', urls: ['https://feeds.megaphone.fm/allinpodcast'] },
  { id: 'rss-grant-slatton', name: 'Grant Slatton', urls: ['https://grantslatton.com/rss.xml'] },
  { id: 'rss-martin-alderson', name: 'Martin Alderson', urls: ['https://martinalderson.com/feed.xml'] }
];

async function checkOne(item) {
  for (const url of item.urls) {
    try {
      const resp = await undiciFetch(url, {
        dispatcher: proxy,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(6000)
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
    } catch (e) {
      // try next
    }
  }
  return { item, failed: true };
}

async function main() {
  console.log(`Checking ${candidates.length} candidates with ProxyAgent...`);
  const promises = candidates.map(c => checkOne(c));
  const results = await Promise.all(promises);

  console.log('\n=== PROXY PROBE RESULTS ===');
  for (const r of results) {
    if (r.failed) {
      console.log(`FAIL | ${r.item.id} | ${r.item.name}`);
    } else {
      console.log(`OK   | ${r.item.id} | ${r.item.name} | ${r.isXml ? 'XML' : 'HTML'} | ${r.url}`);
    }
  }
}

main().catch(console.error);
