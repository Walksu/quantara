import { extractInterviewTranscript } from '../packages/backend/src/interviews/transcript.ts';
import { saveInterviewTranscript, getInterviewTranscript } from '../packages/backend/src/interviews/store.ts';
import { sql } from '../packages/backend/src/db.ts';

async function main() {
  const [interview] = await sql<Array<{ id: string; video_id: string; title: string }>>`
    SELECT id, video_id, title FROM interviews WHERE video_id = 'XYNP_3ms0Ig' LIMIT 1
  `;
  console.log('Target interview:', interview?.id, interview?.title);

  if (interview) {
    console.log('Starting extractInterviewTranscript for:', interview.video_id);
    const res = await extractInterviewTranscript(interview.video_id);
    console.log('Result ok:', res.ok, 'lang:', res.language, 'segments:', res.segments.length, 'text len:', res.text.length, 'err:', res.error);
    if (res.ok) {
      await saveInterviewTranscript(interview.id, {
        status: 'ready',
        language: res.language,
        isAsr: res.isAsr,
        text: res.text,
        segments: res.segments,
        error: null
      });
      console.log('Saved to DB successfully!');
      const check = await getInterviewTranscript(interview.id);
      console.log('DB check status:', check?.status, 'segments in DB:', check?.segments?.length);
    }
  }
  process.exit(0);
}

main().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
