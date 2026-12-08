async function main() {
  const res = await fetch('https://casp.ac/assets/index-DfacBZyo.js');
  const text = await res.text();
  const marker = 'id:"9",title:"What if automating AI R&D triggers an intelligence explosion?"';
  const idx = text.indexOf(marker);
  console.log(text.slice(idx - 100, idx + 2500));
}

main().catch(console.error);
