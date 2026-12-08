import { sql } from '@aihot/backend/db';

const [row] = await sql`
  SELECT id, video_id, transcript_status, transcript_language, transcript_is_asr, transcript_fetched_at,
         length(transcript_text) as full_len,
         transcript_error
  FROM interviews
  WHERE id = 'rrnc3fis6hu1tb71ywzodi90y'
`;
console.log('DB Row:', row);
process.exit(0);
