import * as cheerio from 'cheerio';

async function main() {
  const res = await fetch('https://zyphra.com/our-work', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await res.text();
  const $ = cheerio.load(html);

  const sample = $('a[href="/our-work/expert-coupling-in-moe-pretraining"]').first();
  console.log('Sample HTML:');
  console.log(sample.html()?.slice(0, 600));
}

main().catch(console.error);
