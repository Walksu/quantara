import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

async function inspectHtml(url) {
  try {
    const resp = await undiciFetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'
      },
      signal: AbortSignal.timeout(6000)
    });
    const html = await resp.text();
    console.log(`\n=== Links on ${url} ===`);
    const links = [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    console.log(`Total links: ${links.length}`);
    for (const l of links.slice(0, 10)) {
      const href = l[1];
      const text = l[2].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');
      if (text && !href.startsWith('#')) {
        console.log(` - [${text}] -> ${href}`);
      }
    }
  } catch (e) {
    console.log(`Error on ${url}: ${e.message}`);
  }
}

async function main() {
  await inspectHtml('https://42zhangjing.qiaomu.ai/');
  await inspectHtml('https://csphd.org/');
}

main().catch(console.error);
