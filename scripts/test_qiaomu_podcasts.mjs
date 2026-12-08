import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

async function testUrl(url) {
  try {
    const resp = await undiciFetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
      },
      signal: AbortSignal.timeout(6000)
    });
    const text = await resp.text();
    console.log(`${url}: status=${resp.status}, len=${text.length}, preview=${text.slice(0, 100).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`${url}: ERROR ${e.message}`);
  }
}

async function main() {
  await testUrl('https://42zhangjing.qiaomu.ai/');
  await testUrl('https://zhangxiaojun.qiaomu.ai/');
  await testUrl('https://latetalk.qiaomu.ai/');
  await testUrl('https://42zhangjing.qiaomu.ai/feed');
  await testUrl('https://42zhangjing.qiaomu.ai/rss.xml');
}

main().catch(console.error);
