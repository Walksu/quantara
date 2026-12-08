import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL || 'postgres://user:password@127.0.0.1:5432/aihot');

async function main() {
  const annCols = await sql`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'interview_annotations' ORDER BY ordinal_position;`;
  console.log('--- interview_annotations columns ---');
  for (const c of annCols) {
    console.log(`  ${c.column_name}: ${c.data_type}`);
  }

  const interviewCols = await sql`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'interviews' ORDER BY ordinal_position;`;
  console.log('--- interviews columns ---');
  for (const c of interviewCols) {
    console.log(`  ${c.column_name}: ${c.data_type}`);
  }

  const [target] = await sql`SELECT id, title, title_zh, description_zh, guest_lineage_json, transcript_segments FROM interviews WHERE id = 'rrnc3fis6hu1tb71ywzodi90y'`;
  console.log('--- target interview sample ---');
  console.log('id:', target?.id);
  console.log('title:', target?.title);
  console.log('title_zh:', target?.title_zh);
  console.log('description_zh length:', target?.description_zh?.length);
  console.log('guest_lineage_json:', JSON.stringify(target?.guest_lineage_json, null, 2));
  
  const sampleSegments = Array.isArray(target?.transcript_segments) ? target.transcript_segments.slice(0, 3) : target?.transcript_segments;
  console.log('transcript_segments (first 3):', JSON.stringify(sampleSegments, null, 2));

  const annotations = await sql`SELECT id, claim_text, curator_note, status FROM interview_annotations WHERE interview_id = 'rrnc3fis6hu1tb71ywzodi90y'`;
  console.log('--- annotations count:', annotations.length);
  if (annotations.length > 0) {
    console.log('sample annotation:', JSON.stringify(annotations[0], null, 2));
  }

  await sql.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
