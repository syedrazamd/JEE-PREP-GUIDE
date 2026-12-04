// scripts/strip-math-js.js — one-shot (L5): remove client-side KaTeX JS from head.ejs.
// Keeps KaTeX CSS, @font-face block, preconnect, noscript. Only JS is removed.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'views', 'partials', 'head.ejs');
let h = fs.readFileSync(FILE, 'utf8');
let ext = 0, inline = 0;
h = h.replace(/<script\b[^>]*src=["'][^"']*katex[^"']*\.js[^"']*["'][^>]*>\s*<\/script>/gi, () => { ext++; return ''; });
h = h.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, m => {
  if (/renderMathInElement/.test(m)) { inline++; return ''; }
  return m;
});
fs.writeFileSync(FILE, h);
console.log('external math scripts removed: ' + ext + ' (expected 2)');
console.log('inline math scripts removed: ' + inline + ' (expected 1)');
if (ext !== 2 || inline !== 1) { console.log('UNEXPECTED COUNTS — STOP AND REPORT'); process.exit(1); }
