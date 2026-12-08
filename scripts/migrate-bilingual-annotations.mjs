import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('Migrating interview_annotations schema for bilingual support...');
  
  await sql`
    ALTER TABLE interview_annotations
    ADD COLUMN IF NOT EXISTS claim_text_zh TEXT,
    ADD COLUMN IF NOT EXISTS claim_text_en TEXT,
    ADD COLUMN IF NOT EXISTS curator_note_zh TEXT,
    ADD COLUMN IF NOT EXISTS curator_note_en TEXT;
  `;

  console.log('Columns added successfully.');

  const cols = await sql`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_name = 'interview_annotations'
    ORDER BY ordinal_position;
  `;
  console.log('Current columns in interview_annotations:');
  for (const c of cols) {
    console.log(` - ${c.column_name}: ${c.data_type}`);
  }

  await sql.end();
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
