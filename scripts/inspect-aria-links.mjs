import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  $('a[href*="/news/"][aria-label]').each((i, el) => {
    const a = $(el);
    const href = a.attr('href');
    const aria = a.attr('aria-label');
    const title = aria.replace(/\s+post$/i, '').trim();
    console.log(`[${i}] ${title} -> ${href}`);
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
