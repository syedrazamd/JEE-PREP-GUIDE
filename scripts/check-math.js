// scripts/check-math.js — L5 gate: zero client math JS, KaTeX markup present in dist.
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : files.push(p); } })(DIST);
const html = files.filter(f => f.endsWith('.html'));
let errors = 0, totalKatex = 0, pagesWithMath = 0;
for (const f of html) {
  const h = fs.readFileSync(f, 'utf8');
  const rel = '/' + path.relative(DIST, f).replace(/\\/g, '/').replace(/\.html$/, '');
  const katex = (h.match(/class="katex"/g) || []).length;
  totalKatex += katex;
  if (katex > 0) pagesWithMath++;
  if (/<script[^>]*src=["'][^"']*katex[^"']*\.js/i.test(h)) { console.log('ERROR math JS src still present: ' + rel); errors++; }
  if (/renderMathInElement/.test(h)) { console.log('ERROR inline renderMathInElement still present: ' + rel); errors++; }
  if (katex > 0 && !/katex[^"']*\.css/.test(h)) { console.log('ERROR rendered math but no KaTeX CSS: ' + rel); errors++; }
}
const limits = fs.readFileSync(path.join(DIST, 'jee', 'maths', 'limits.html'), 'utf8');
const limitsKatex = (limits.match(/class="katex"/g) || []).length;
console.log('HTML pages scanned: ' + html.length);
console.log('Pages with rendered KaTeX: ' + pagesWithMath);
console.log('Total KaTeX expressions: ' + totalKatex);
console.log('limits.html KaTeX expressions: ' + limitsKatex);
if (limitsKatex < 20) { console.log('ERROR: limits.html has too few rendered expressions (<20)'); errors++; }
if (totalKatex === 0) { console.log('ERROR: no rendered math anywhere'); errors++; }
console.log('=== MATH ERRORS (' + errors + ') ===');
process.exit(errors ? 1 : 0);
