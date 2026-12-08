import fs from 'fs';

const existing = JSON.parse(fs.readFileSync('quantara/scripts/db_sources_summary.json', 'utf8'));

const keywords = ['42', 'zhang', 'xiao', 'all', 'lex', 'papers', 'alpha', 'graham', 'meta', 'epoch', 'aisi', 'nous', 'xai', 'lucumr', 'ronacher', 'csphd', 'litt', 'karpathy', 'breunig', 'works', 'lenny', 'antirez', 'gwern', 'geohot', 'eli', 'matklad', 'godbolt', 'hillel', 'minimaxir', 'slatton', 'alderson'];

for (const kw of keywords) {
  const re = new RegExp(kw, 'i');
  const found = existing.filter(s => re.test(s.id) || re.test(s.name) || re.test(s.url));
  if (found.length > 0) {
    console.log(`\nKW "${kw}":`);
    for (const f of found) {
      console.log(`  [${f.id}] ${f.name} (${f.url})`);
    }
  }
}
