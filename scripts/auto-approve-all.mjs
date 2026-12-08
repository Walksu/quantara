import { sql } from '@aihot/backend/db';

console.log('--- AUTO APPROVING ALL INTERVIEWS AND AGENT ANNOTATIONS ---');

const annUpdate = await sql`
  UPDATE interview_annotations
  SET status = 'approved'
  WHERE status != 'rejected'
`;
console.log(`Updated annotations to approved: ${annUpdate.count}`);

const interviewUpdate = await sql`
  UPDATE interviews
  SET status = 'approved'
  WHERE status != 'rejected'
`;
console.log(`Updated interviews to approved: ${interviewUpdate.count}`);

const [stats] = await sql`
  SELECT 
    (SELECT count(*)::int FROM interviews WHERE status = 'approved') as approved_interviews,
    (SELECT count(*)::int FROM interview_annotations WHERE status = 'approved') as approved_annotations,
    (SELECT count(*)::int FROM interview_annotations) as total_annotations
`;
console.log('Current DB Stats:', stats);

process.exit(0);
