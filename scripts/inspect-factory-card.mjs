import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  const targetLink = $('a[href*="frontier-harness"]').first();
  console.log('Target link parent HTML:');
  const parent = targetLink.closest('article, li, div[class*="card"], div[class*="item"], div:has(h2, h3)');
  console.log(parent.length ? parent.html()?.slice(0, 800) : targetLink.parent().html());
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
