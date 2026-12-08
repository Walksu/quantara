import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  console.log(`Found ${$('article').length} <article> elements:`);
  $('article').each((i, el) => {
    const art = $(el);
    const link = art.find('a[href^="/news/"]').first().attr('href');
    const heading = art.find('h1, h2, h3, h4, h5, [class*="title"], [class*="heading"]').first().text().trim();
    const time = art.find('time, [class*="date"]').text().trim();
    console.log(`[${i}] link: ${link}`);
    console.log(`    heading: ${heading}`);
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
