const fs = require('fs');

const sources = {
  tw: fs.readFileSync('tmp-tw.css', 'utf8'),
  chem: fs.readFileSync('jee/assets/css/notes-chemistry.css', 'utf8'),
  maths: fs.readFileSync('jee/assets/css/notes-maths.css', 'utf8'),
  notes: fs.readFileSync('jee/assets/css/notes-physics.css', 'utf8')
};
function esc(t) { return t.replace(/[:/.[\]%]/g, function (m) { return '\\' + m; }); }
function inAny(t) {
  for (const k of Object.keys(sources)) {
    try { if (sources[k].indexOf('.' + esc(t)) > -1) return k; } catch (e) {}
  }
  return null;
}

const subjects = ['physics', 'chemistry', 'maths'];
const uncovered = {};
for (const subject of subjects) {
  const files = fs.readdirSync('jee/' + subject).filter(f => f.endsWith('.html') && f !== 'index.html');
  const set = new Set();
  for (const f of files) {
    const h = fs.readFileSync('jee/' + subject + '/' + f, 'utf8');
    for (const m of h.matchAll(/class="([^"]*)"/g)) m[1].split(/\s+/).forEach(c => c && set.add(c));
  }
  for (const c of set) if (!inAny(c)) (uncovered[subject] = uncovered[subject] || []).push(c);
}
for (const s of subjects) console.log(s + ' uncovered: ' + (uncovered[s] || []).join(', '));
