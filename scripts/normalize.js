// Normalises every chapter <section> to the units-and-dimensions layout:
//   - outer class becomes "py-16" (alternating "py-16 bg-surface-1")
//   - an immediate inner <div class="max-w-7xl …"> wrapper is unwrapped
// This removes the legacy card/gradient wrappers so all pages look identical.

function normalizeSections(sections) {
  let n = 0;
  for (const s of sections) {
    const m = /^<section\b([^>]*)>/.exec(s.html);
    if (!m) continue; // e.g. intro fragment
    const end = s.html.lastIndexOf('</section>');
    if (end === -1) continue;
    const idm = /id="([^"]*)"/.exec(m[1]);
    const id = idm ? idm[1] : s.id;
    let inner = s.html.slice(m[0].length, end);
    const w = /^\s*<div class="[^"]*max-w-7xl[^"]*">([\s\S]*)<\/div>\s*$/.exec(inner);
    if (w) inner = w[1];
    const cls = (n % 2 === 0) ? 'py-16' : 'py-16 bg-surface-1';
    n++;
    s.html = '<section id="' + id + '" class="' + cls + '">' + inner + '</section>';
  }
  return sections;
}

module.exports = { normalizeSections: normalizeSections };
