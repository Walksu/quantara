import { scheduleDueYouTubeChannels } from './packages/backend/src/interviews/collect.ts';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

async function main() {
  console.log('Running scheduleDueYouTubeChannels...');
  await scheduleDueYouTubeChannels();
  console.log('Done scheduling due channels.');
  await sql.end();
  process.exit(0);
}

main().catch(console.error);
