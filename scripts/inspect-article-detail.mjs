import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const [a] = await sql`
    SELECT id, title, url, body_status, length(body_text) as text_len,
           substring(body_text from 1 for 300) as snippet,
           created_at, updated_at
    FROM articles
    WHERE id = 'd1hqthkweva81unopakzszp05'
  `;
  console.log('Article details:');
  console.log('ID:', a.id);
  console.log('Title:', a.title);
  console.log('URL:', a.url);
  console.log('Body Status:', a.body_status);
  console.log('Text Length:', a.text_len);
  console.log('Snippet:', a.snippet);

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
