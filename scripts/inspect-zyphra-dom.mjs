import * as cheerio from 'cheerio';

async function main() {
  const res = await fetch('https://zyphra.com/our-work', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  const sample = $('a[href="/our-work/expert-coupling-in-moe-pretraining"]').first();
  console.log('Sample children:');
  sample.children().each((_, el) => {
    console.log('tag:', el.tagName, 'class:', $(el).attr('class'));
    $(el).find('*').each((_, child) => {
      console.log('  subtag:', child.tagName, 'class:', $(child).attr('class'), 'text:', $(child).text().slice(0, 80));
    });
  });
}

main().catch(console.error);
