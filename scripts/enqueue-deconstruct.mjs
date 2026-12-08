import { deconstructInterview } from '@aihot/backend/agent/interviews/runner';
import { sql } from '@aihot/backend/db';

console.log('Running deconstructInterview for rrnc3fis6hu1tb71ywzodi90y...');
const res = await deconstructInterview('rrnc3fis6hu1tb71ywzodi90y');
console.log('Deconstruction result:', res ? {
  annotations: res.savedAnnotationIds?.length,
  leads: res.savedLeadIds?.length
} : null);

const anns = await sql`
  SELECT claim_text, verification_status, curator_note, status
  FROM interview_annotations
  WHERE interview_id = 'rrnc3fis6hu1tb71ywzodi90y'
`;
console.log('Annotations in DB:', anns);

process.exit(0);
