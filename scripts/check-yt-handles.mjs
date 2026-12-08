import { ProxyAgent, fetch as undiciFetch } from "undici";

const dispatcher = new ProxyAgent("http://proxy:7890");

async function checkChannel(handle) {
  try {
    const res = await undiciFetch(`https://www.youtube.com/${handle}`, {
      dispatcher,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const html = await res.text();
    // YouTube embeds channelId in meta tags or ytInitialData:
    // <meta itemprop="channelId" content="UC..."> or "channelId":"UC..."
    const match = html.match(/itemprop="channelId"\s+content="([^"]+)"/) || html.match(/"channelId":"([^"]+)"/);
    console.log(`[${handle}] Channel ID found:`, match ? match[1] : "NOT FOUND", `Status: ${res.status}`);
    if (match) {
      // test the feed url
      const feedRes = await undiciFetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${match[1]}`, { dispatcher });
      console.log(`  Feed Status: ${feedRes.status} for ${match[1]}`);
    }
  } catch (err) {
    console.error(`[${handle}] Error:`, err.message);
  }
}

await checkChannel("@OpenAI");
await checkChannel("@karpathy");
await checkChannel("@a16z");
await checkChannel("@DwarkeshPatel");
