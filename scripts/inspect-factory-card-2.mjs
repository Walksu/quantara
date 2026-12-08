import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  $('a[href*="/news/"]').each((i, el) => {
    const aria = $(el).attr('aria-label');
    const href = $(el).attr('href');
    const text = $(el).text().trim();
    const title = $(el).attr('title');
    const imgAlt = $(el).find('img').attr('alt') || $(el).parent().find('img').attr('alt');
    const heading = $(el).parent().find('h1, h2, h3, h4').text().trim();
    console.log(`[${i}] href: ${href}`);
    console.log(`     aria-label: ${aria}`);
    console.log(`     text: ${text}`);
    console.log(`     imgAlt: ${imgAlt}`);
    console.log(`     heading: ${heading}`);
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
