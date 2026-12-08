import * as cheerio from 'cheerio';

async function main() {
  const res = await fetch('https://zyphra.com/our-work', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  const seen = new Set();
  const list = [];
  $('a[href*="/our-work/"]').each((i, el) => {
    const a = $(el);
    const href = a.attr('href');
    if (!href || href === '/our-work' || href === '/our-work/' || href.includes('#')) return;
    const url = href.startsWith('http') ? href : `https://zyphra.com${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    // Find title: heading inside a, or first line of text, or h1..h4
    const h = a.find('h1, h2, h3, h4, [class*="title"]').text().trim();
    const rawText = a.text().replace(/\s+/g, ' ').trim();
    const title = h || rawText.split('[')[0].trim() || rawText;

    list.push({ url, title, rawText: rawText.slice(0, 100) });
  });

  console.log(`Found ${list.length} articles on /our-work:`);
  for (const item of list.slice(0, 15)) {
    console.log(` - Title: ${item.title}`);
    console.log(`   URL:   ${item.url}`);
    console.log(`   Raw:   ${item.rawText}`);
  }
}

main().catch(console.error);
