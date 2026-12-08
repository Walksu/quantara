import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  $('article').slice(0, 7).each((i, el) => {
    const art = $(el);
    console.log(`[Article ${i}] links:`);
    art.find('a').each((_, a) => {
      console.log('   a href:', $(a).attr('href'), 'text:', $(a).text(), 'aria-label:', $(a).attr('aria-label'));
    });
    console.log('   text snippet:', art.text().slice(0, 100));
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
