async function main() {
  const res = await fetch("http://127.0.0.1:3001/api/site/items/f26tnxn7cy7ai8tzf5yutf6pc");
  console.log("STATUS:", res.status);
  const json = await res.json();
  console.log("ITEM ID:", json.id);
  console.log("ITEM TITLE:", json.title);
  console.log("PRIMARY SOURCE:", JSON.stringify(json.primarySource, null, 2));

  // Also test web SSR
  const webRes = await fetch("http://127.0.0.1:3000/items/f26tnxn7cy7ai8tzf5yutf6pc");
  console.log("WEB SSR STATUS:", webRes.status);
  const html = await webRes.text();
  console.log("WEB CONTAINS PRIMARY TITLE:", html.includes("Scaling Long-Horizon"));
  console.log("WEB CONTAINS ARXIV LINK:", html.includes("2610.18868"));
  console.log("WEB CONTAINS 一手信源深挖:", html.includes("一手信源深挖"));
}

main().catch(console.error);
