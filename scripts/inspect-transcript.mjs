import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const [row] = await sql`
    SELECT id, transcript_status, transcript_language, transcript_is_asr,
           length(transcript_text) as text_len,
           pg_typeof(transcript_segments) as seg_type,
           transcript_segments
    FROM interviews
    WHERE id = 'rrnc3fis6hu1tb71ywzodi90y'
  `;

  console.log('transcript_status:', row.transcript_status);
  console.log('transcript_language:', row.transcript_language);
  console.log('text_len:', row.text_len);
  console.log('seg_type:', row.seg_type);
  console.log('segments preview:', typeof row.transcript_segments === 'string' ? row.transcript_segments.slice(0, 300) : JSON.stringify(row.transcript_segments)?.slice(0, 300));

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
