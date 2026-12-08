import { ProxyAgent, fetch as undiciFetch } from 'undici';

const proxy = new ProxyAgent('http://proxy:7890');

async function testUrl(label, url) {
  try {
    const r = await undiciFetch(url, { dispatcher: proxy, signal: AbortSignal.timeout(10000) });
    const t = await r.text();
    const isXml = t.slice(0, 500).includes('<rss') || t.slice(0, 500).includes('<feed') || t.slice(0, 500).includes('<?xml');
    console.log(`${label} -> ${url}: status=${r.status}, isXml=${isXml}, len=${t.length}`);
  } catch (e) {
    console.log(`${label} -> ${url}: ERR ${e.message}`);
  }
}

async function main() {
  await testUrl('Works in Progress Substack', 'https://worksinprogress.substack.com/feed');
  await testUrl('Epoch AI feed', 'https://epoch.ai/feed');
  await testUrl('Epoch AI rss', 'https://epoch.ai/rss.xml');
  await testUrl('Epoch AI atom', 'https://epoch.ai/atom.xml');
  await testUrl('Nous Research Substack', 'https://nousresearch.substack.com/feed');
  await testUrl('All-In Youtube Channel', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCESLZhusAkFfsNsApnjF_Cg');
}

main().catch(console.error);
