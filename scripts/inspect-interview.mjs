import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  const [row] = await sql`
    SELECT id, title, title_zh, topic, topic_zh, description, description_zh, guest_lineage_json, transcript_segments
    FROM interviews
    WHERE id = 'rrnc3fis6hu1tb71ywzodi90y'
  `;

  console.log('=== Interview ===');
  console.log('ID:', row.id);
  console.log('Title:', row.title);
  console.log('Title ZH:', row.title_zh);
  console.log('Topic:', row.topic);
  console.log('Topic ZH:', row.topic_zh);
  console.log('Description:', row.description);
  console.log('Description ZH:', row.description_zh);
  console.log('Guest Lineage:', JSON.stringify(row.guest_lineage_json, null, 2));
  
  const segments = row.transcript_segments;
  console.log('Segments count:', Array.isArray(segments) ? segments.length : 'not array');
  if (Array.isArray(segments)) {
    console.log('First 3 segments:', JSON.stringify(segments.slice(0, 3), null, 2));
  }

  const annotations = await sql`
    SELECT id, timestamp_seconds, timestamp_label, claim_text, verification_status, curator_note, status
    FROM interview_annotations
    WHERE interview_id = 'rrnc3fis6hu1tb71ywzodi90y'
    ORDER BY timestamp_seconds ASC
  `;
  console.log('=== Annotations count:', annotations.length);
  for (const ann of annotations) {
    console.log(`[${ann.timestamp_label || ann.timestamp_seconds}s] [${ann.verification_status}] ${ann.claim_text}`);
    console.log(`   Note: ${ann.curator_note}`);
  }

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
