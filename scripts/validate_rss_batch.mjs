import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

async function testFeed(id, name, url) {
  try {
    const isLocalCn = url.includes('.qiaomu.ai') || url.includes('.cn');
    const opts = {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
      },
      signal: AbortSignal.timeout(6000)
    };
    if (!isLocalCn) opts.dispatcher = proxy;
    const resp = await undiciFetch(url, opts);
    const text = await resp.text();
    const isXml = text.slice(0, 1000).toLowerCase().includes('<rss') || 
                  text.slice(0, 1000).toLowerCase().includes('<feed') || 
                  text.slice(0, 1000).toLowerCase().includes('<?xml');
    console.log(`[${resp.status}] ${id} (${name}) -> ${url}: ${isXml ? 'VALID XML' : 'HTML'} (${text.length}b)`);
    return { id, ok: resp.status === 200, isXml };
  } catch (e) {
    console.log(`[ERR] ${id} (${name}) -> ${url}: ${e.message}`);
    return { id, ok: false, error: e.message };
  }
}

async function main() {
  const list = [
    ['rss-42zhangjing', '42章经 (曲凯)', 'https://42zhangjing.qiaomu.ai/feed.xml'],
    ['rss-zhangxiaojun', '张小珺商业访谈录', 'https://zhangxiaojun.qiaomu.ai/feed.xml'],
    ['rss-latetalk', '晚点聊 LateTalk', 'https://latetalk.qiaomu.ai/feed.xml'],
    ['rss-lucumr', 'Armin Ronacher (lucumr)', 'https://lucumr.pocoo.org/feed.atom'],
    ['rss-geoffrey-litt', 'Geoffrey Litt', 'https://www.geoffreylitt.com/feed.xml'],
    ['rss-karpathy-bear', 'Karpathy Bear Blog', 'https://karpathy.bearblog.dev/feed/'],
    ['rss-paul-graham', 'Paul Graham Essays', 'http://www.aaronsw.com/2002/feeds/pgessays.rss'],
    ['rss-drew-breunig', 'Drew Breunig', 'https://dbreunig.com/feed.xml'],
    ['rss-works-in-progress', 'The Works in Progress', 'https://www.worksinprogress.news/feed'],
    ['rss-lennys-newsletter', "Lenny's Newsletter", 'https://www.lennysnewsletter.com/feed'],
    ['rss-antirez', 'Salvatore Sanfilippo (antirez)', 'http://antirez.com/rss'],
    ['rss-gwern', 'Gwern Branwen', 'https://gwern.substack.com/feed'],
    ['rss-geohot', 'George Hotz (geohot)', 'https://geohot.github.io/blog/feed.xml'],
    ['rss-eli-bendersky', 'Eli Bendersky', 'https://eli.thegreenplace.net/feeds/all.atom.xml'],
    ['rss-matklad', 'Aleksey Kladov (matklad)', 'https://matklad.github.io/feed.xml'],
    ['rss-matt-godbolt', 'Matt Godbolt (xania)', 'https://xania.org/feed'],
    ['rss-hillel-wayne', 'Hillel Wayne', 'https://buttondown.com/hillelwayne/rss'],
    ['rss-minimaxir', 'Max Woolf (minimaxir)', 'https://minimaxir.com/index.xml'],
    ['rss-grant-slatton', 'Grant Slatton', 'https://grantslatton.com/rss.xml'],
    ['rss-martin-alderson', 'Martin Alderson', 'https://martinalderson.com/feed.xml']
  ];

  for (const [id, name, url] of list) {
    await testFeed(id, name, url);
  }
}

main().catch(console.error);
