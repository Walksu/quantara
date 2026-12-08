import fs from 'fs';

let buf = fs.readFileSync('quantara/scripts/all_db_sources.json');
let raw;
if (buf[0] === 0xff && buf[1] === 0xfe) {
  raw = buf.toString('utf16le');
} else if (buf[0] === 0xfe && buf[1] === 0xff) {
  raw = buf.toString('utf16be');
} else {
  raw = buf.toString('utf8');
}
// Remove possible BOM character
raw = raw.replace(/^\uFEFF/, '').trim();

const sources = JSON.parse(raw);
console.log(`Loaded ${sources.length} sources from DB.`);

const allNames = [];
for (const s of sources) {
  const url = (s.config?.url || s.config?.feedUrl || s.config?.channelId || '').toLowerCase().trim();
  allNames.push({ id: s.id, name: s.name, kind: s.kind, tier: s.tier, enabled: s.enabled, url });
}

fs.writeFileSync('quantara/scripts/db_sources_summary.json', JSON.stringify(allNames, null, 2), 'utf8');
console.log('Saved summary to quantara/scripts/db_sources_summary.json');
