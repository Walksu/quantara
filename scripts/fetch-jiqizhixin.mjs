async function main() {
  const res = await fetch("https://www.jiqizhixin.com/articles/a4855462-dfe7-4a57-8dec-e8eaec5cf342", {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
  });
  const html = await res.text();
  console.log("HTML length:", html.length);
  console.log("HTML SAMPLE:\n", html.slice(0, 1500));
  const links = [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map(m => m[1]);
  console.log("Total links:", links.length);
  const relevant = links.filter(l => /arxiv|github|openreview|huggingface|pdf|ucla|adobe/i.test(l));
  console.log("Relevant links:", relevant);
  // Also look for arXiv patterns in raw text
  const arxivMatches = html.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arXiv:\s*)([0-9]{4}\.[0-9]{4,5})/gi);
  console.log("Arxiv matches:", arxivMatches);
}

main().catch(console.error);
