async function main() {
  const res = await fetch('https://casp.ac/assets/index-DfacBZyo.js');
  const text = await res.text();
  
  // Find array of publications or reports in the bundle
  const regex = /\{id:[^}]*title:[^}]*\}/g;
  const matches = text.match(regex);
  console.log('Count of items with id and title:', matches?.length);
  if (matches) {
    for (const m of matches.slice(0, 10)) {
      console.log('Item:', m.slice(0, 200));
    }
  }
}

main().catch(console.error);
