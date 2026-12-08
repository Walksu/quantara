import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const [row] = await sql`
    SELECT transcript_segments
    FROM interviews
    WHERE id = 'rrnc3fis6hu1tb71ywzodi90y'
  `;

  const segs = Array.isArray(row.transcript_segments)
    ? row.transcript_segments
    : (typeof row.transcript_segments === 'string' ? JSON.parse(row.transcript_segments) : row.transcript_segments);

  console.log('Total segments count:', segs.length);
  segs.forEach((s, idx) => {
    console.log(`[${idx}] ${s.label || s.start}: ${s.text}`);
  });

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
