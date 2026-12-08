import * as cheerio from 'cheerio';

async function main() {
  const url = 'https://factory.com/news';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  const link = $('a[href="/news/frontier-harness"]').first();
  console.log('link tag:', link[0]?.tagName);
  console.log('parent tag:', link.parent()[0]?.tagName, 'class:', link.parent().attr('class'));
  console.log('grandparent tag:', link.parent().parent()[0]?.tagName, 'class:', link.parent().parent().attr('class'));
  console.log('parent children:');
  link.parent().children().each((_, el) => {
    console.log(' - child tag:', el.tagName, 'class:', $(el).attr('class')?.slice(0, 50));
    console.log('   text:', $(el).text().slice(0, 80));
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
