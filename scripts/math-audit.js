const fs = require('fs'), path = require('path');
const APPLY = process.argv.includes('--apply');
const SUBJ = ['physics', 'chemistry', 'maths'];
const looksMath = s => /\\[a-zA-Z]+|[\^_]/.test(s) && !/[.!?]\s+[A-Z]/.test(s);
let leaks = [], wraps = [], dollars = [], manual = [];

for (const s of SUBJ) {
  const dir = `data/${s}`;
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
    const p = path.join(dir, f), raw = fs.readFileSync(p, 'utf8');

    const re = /(^|[^\\])u([0-9a-f]{4})/g; let m;
    while ((m = re.exec(raw))) leaks.push({ p, at: m.index, frag: raw.slice(Math.max(0, m.index - 25), m.index + 30) });

    let j; try { j = JSON.parse(raw); } catch { console.log('PARSE FAIL', p); continue; }
    let dirty = false;

    (j.sections || []).forEach((sec, si) => (sec.formulas || []).forEach((x, fi) => {
      if (/^\$.*\$$/.test(x)) return;
      if (x.includes('$')) { manual.push([p, `sections[${si}].formulas[${fi}]`, x]); return; }
      if (looksMath(x)) { wraps.push([p, `sections[${si}].formulas[${fi}]`, x, `$${x}$`]); sec.formulas[fi] = `$${x}$`; dirty = true; }
      else manual.push([p, `sections[${si}].formulas[${fi}]`, x]);
    }));

    (j.questions || []).forEach((q, qi) => (q.options || []).forEach((o, oi) => {
      const n = (o.match(/\$/g) || []).length;
      if (n === 0 || n === 2) return;
      let fixed = null;
      if (n === 1) fixed = o.startsWith('$') ? o + '$' : '$' + o;
      if (fixed && /^\$[^$]*\$$/.test(fixed)) { dollars.push([p, `${q.id} opt[${oi}]`, o, fixed]); q.options[oi] = fixed; dirty = true; }
      else manual.push([p, `${q.id} opt[${oi}]`, o]);
    }));

    if (dirty && APPLY) { fs.copyFileSync(p, p + '.bak'); fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); }
  }
}

const dump = (t, rows) => { console.log(`\n=== ${t} (${rows.length}) ===`); rows.forEach(r => console.log(Array.isArray(r) ? r.join('\n  ') : `${r.p}\n  …${r.frag}…`)); };
dump('REAL ESCAPE LEAKS (manual: replace with the literal character)', leaks);
dump('WRAP IN $...$  [auto]', wraps.map(([p, k, a, b]) => [p, k, a, '→ ' + b]));
dump('FIX SINGLE $  [auto]', dollars.map(([p, k, a, b]) => [p, k, a, '→ ' + b]));
dump('NEEDS MANUAL REVIEW (prose mixed with math)', manual);
console.log(`\n${APPLY ? 'APPLIED' : 'DRY RUN'} — auto-fixable: ${wraps.length + dollars.length}, manual: ${leaks.length + manual.length}`);
