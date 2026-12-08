async function main() {
  const res = await fetch('https://casp.ac/assets/index-DfacBZyo.js');
  const text = await res.text();
  const marker = 'id:"9",title:"What if automating AI R&D triggers an intelligence explosion?"';
  const idx = text.indexOf(marker);
  const start = text.lastIndexOf('[', idx);
  // Scan forward for the matching closing bracket
  let depth = 1;
  let end = start + 1;
  while (end < text.length && depth > 0) {
    if (text[end] === '[') depth++;
    else if (text[end] === ']') depth--;
    end++;
  }
  console.log('Start:', start, 'End:', end, 'Length:', end - start);
  const snippet = text.slice(start, end);
  
  // Find all items by matching {id:"..."
  const regex = /\{id:"([^"]+)",title:"([^"]+)"[\s\S]*?(?:landingUrl:"([^"]+)"|href:"([^"]+)")[\s\S]*?abstract:"([^"]+)"/g;
  let m;
  const items = [];
  while ((m = regex.exec(snippet)) !== null) {
    items.push({
      id: m[1],
      title: m[2],
      url: m[3] ? `https://casp.ac${m[3]}` : m[4],
      abstract: m[5].slice(0, 150) + '...',
    });
  }
  console.log(`Matched ${items.length} items:`, items);
}

main().catch(console.error);
