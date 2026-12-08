import { sql } from '@aihot/backend/db';
import { QUEUES, getBoss } from '@aihot/backend/jobs/queue';

const [interview] = await sql`
  SELECT id, video_id, title FROM interviews WHERE id = 'rrnc3fis6hu1tb71ywzodi90y' LIMIT 1
`;
console.log('Sending job for:', interview?.id, interview?.video_id, interview?.title);

const boss = await getBoss();
const jobId = await boss.send(QUEUES.fetchInterviewTranscript, {
  interviewId: interview.id,
  force: true
});
console.log('Job enqueued with ID:', jobId);
process.exit(0);
