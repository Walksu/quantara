import { sql } from "../packages/backend/src/db.ts";

async function main() {
  const [row] = await sql`
    SELECT id, title, body_text, body_html, url FROM articles WHERE id = 'f26tnxn7cy7ai8tzf5yutf6pc'
  `;
  console.log("TITLE:", row.title);
  console.log("URL:", row.url);
  console.log("BODY_LEN:", row.body_text?.length);
  // Look for any links or keywords in body_text / body_html
  const text = (row.body_text || "") + " " + (row.body_html || "");
  const allUrls = text.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  console.log("URLS FOUND:", allUrls);
  const arxivs = text.match(/(?:arxiv|openreview|github|huggingface)[^\s"'<>]*/gi) || [];
  console.log("KEYWORDS FOUND:", arxivs);
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
