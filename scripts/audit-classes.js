const fs = require('fs');
const path = require('path');
const notes = fs.readFileSync('jee/assets/css/notes-physics.css', 'utf8');
const idx = fs.readFileSync('css/index.css', 'utf8');

function esc(t) {
  return t.replace(/[:/.[\]%]/g, function (m) { return '\\' + m; });
}
function has(css, t) { return css.indexOf('.' + esc(t)) > -1; }

const subject = process.argv[2] || 'chemistry';
const files = fs.readdirSync('jee/' + subject).filter(f => f.endsWith('.html') && f !== 'index.html');
const missing = {};
for (const f of files) {
  const h = fs.readFileSync('jee/' + subject + '/' + f, 'utf8');
  const classes = new Set();
  for (const m of h.matchAll(/class="([^"]*)"/g)) m[1].split(/\s+/).forEach(c => c && classes.add(c));
  for (const c of classes) if (!has(notes, c)) missing[c] = (missing[c] || 0) + 1;
}
const arr = Object.entries(missing).sort((a, b) => b[1] - a[1]);
console.log(subject + ': ' + files.length + ' pages, missing tokens: ' + arr.length);
arr.forEach(([k, v]) => console.log('  ' + k + ': ' + v + (has(idx, k) ? '  [in index.css]' : '  [NOT in index.css]')));
