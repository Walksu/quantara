import * as cheerio from 'cheerio';

async function main() {
  console.log('--- Sitemap check ---');
  const sitemapRes = await fetch('https://zyphra.com/sitemap.xml');
  const sitemapXml = await sitemapRes.text();
  const $s = cheerio.load(sitemapXml, { xmlMode: true });
  const urls = [];
  $s('loc').each((_, el) => {
    urls.push($s(el).text().trim());
  });
  console.log(`Sitemap has ${urls.length} urls:`);
  for (const u of urls) {
    console.log(' -', u);
  }

  console.log('\n--- /our-work page check ---');
  const pageRes = await fetch('https://zyphra.com/our-work', {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  console.log('Status:', pageRes.status);
  const html = await pageRes.text();
  const $ = cheerio.load(html);

  console.log('Title:', $('title').text());
  console.log('Found links on /our-work:');
  const seen = new Set();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !href.startsWith('#') && !seen.has(href)) {
      seen.add(href);
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      console.log(` - ${text} -> ${href}`);
    }
  });
}

main().catch(console.error);
