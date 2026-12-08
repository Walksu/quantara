import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

async function testUrl(label, url, useProxy = true) {
  try {
    const opts = {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
      },
      signal: AbortSignal.timeout(5000)
    };
    if (useProxy) opts.dispatcher = proxy;
    const resp = await undiciFetch(url, opts);
    const text = await resp.text();
    console.log(`${label} -> ${url}: status=${resp.status}, len=${text.length}, preview=${text.slice(0, 150).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`${label} -> ${url}: ERROR ${e.message}`);
  }
}

async function main() {
  console.log('Testing specific targets...');
  // 博士栈
  await testUrl('csphd direct', 'https://csphd.org', false);
  await testUrl('csphd proxy', 'https://csphd.org', true);
  await testUrl('csphd feed direct', 'https://csphd.org/feed', false);
  await testUrl('csphd rss direct', 'https://csphd.org/rss', false);

  // xAI
  await testUrl('xAI proxy', 'https://x.ai/news', true);

  // All-In Podcast
  await testUrl('All-In Megaphone', 'https://feeds.megaphone.fm/allinpodcast', true);
  await testUrl('All-In Apple / Youtube', 'https://www.youtube.com/@allin', true);

  // Chinese Podcasts (Xiaoyuzhou / xyzfm)
  await testUrl('42zhangjing xyzfm', 'https://feed.xyzfm.space/42zhangjing', false);
  await testUrl('42zhangjing xyzfm proxy', 'https://feed.xyzfm.space/42zhangjing', true);
  await testUrl('crossing pod in db', 'https://feed.xyzfm.space/68fyjknth9hj', false);
}

main().catch(console.error);
