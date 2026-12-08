import { ProxyAgent, fetch as undiciFetch } from "undici";

const dispatcher = new ProxyAgent("http://proxy:7890");
const res = await undiciFetch("https://www.youtube.com/feeds/videos.xml?channel_id=UCXZCJLdBC09xxGZ6gcdrc6A", {
  dispatcher,
  headers: {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  },
});
console.log("Status:", res.status);
console.log("Headers:", Object.fromEntries(res.headers.entries()));
console.log("Body:\n", await res.text());
