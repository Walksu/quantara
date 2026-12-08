import { sql } from '@aihot/backend/db';

const rows = await sql`
  SELECT id, video_id, title, transcript_status,
         (guest_lineage_json IS NOT NULL) as has_lineage,
         (SELECT count(*)::int FROM interview_annotations WHERE interview_id = interviews.id) as ann_count,
         (SELECT count(*)::int FROM interview_annotations WHERE interview_id = interviews.id AND status = 'approved') as approved_ann_count
  FROM interviews
  LIMIT 10
`;
console.log('Interviews in DB:', JSON.stringify(rows, null, 2));
process.exit(0);
