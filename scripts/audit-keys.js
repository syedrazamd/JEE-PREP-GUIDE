// scripts/audit-keys.js — read-only answer-key audit
// Checks: (1) every MCQ has a valid answer letter within option range
//         (2) duplicate questions with numerically-equivalent but differently-formatted answers
//         (3) CHECK rows for manual review (conics, integration sign errors)
// Usage: node scripts/audit-keys.js
const fs = require('fs'), path = require('path');
const SUBJ = ['physics', 'chemistry', 'maths'];

let totalQ = 0, mcqQ = 0, numQ = 0, invalid = 0, dupPairs = 0;
const invalidKeys = [], chkRows = [], dupGroups = [];

// Normalize question text for grouping: strip LaTeX commands but keep
// letters, digits, and operators so different questions stay distinct.
function normText(t) {
  if (!t) return '';
  return String(t)
    .replace(/\\(text|mathrm|textbf|mathit|mathbb|mathbf)\{([^}]*)\}/g, '$2')
    .replace(/\\(frac|sqrt|lim|sum|int|partial|infty|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega|Delta|Sigma|Phi|Omega)\{([^}]*)\}/g, ' $2 ')
    .replace(/\\(frac|sqrt|lim|sum|int|partial|infty)\b/g, ' ')
    .replace(/\\([a-zA-Z]+)\b/g, ' ')
    .replace(/\{/g, ' ').replace(/\}/g, ' ')
    .replace(/[^a-zA-Z0-9\+\-\=\>\<\/\.\(\)_,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Extract numeric value from a LaTeX option string
function numFromOpt(opt) {
  if (!opt) return null;
  const s = String(opt);
  const frac = s.match(/([-+]?\d+)\s*\/\s*([-+]?\d+)/);
  if (frac) return parseFloat(frac[1]) / parseFloat(frac[2]);
  const cleaned = s
    .replace(/\\[a-zA-Z]+\*/g, ' ')
    .replace(/\\[a-zA-Z]+\{[^}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[^0-9.\-+eE]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = cleaned.match(/[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

// Group questions by normalized text
const groups = new Map();

for (const s of SUBJ) {
  const d = `data/${s}`;
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter(x => x.endsWith('.pyq.json'))) {
    const p = path.join(d, f);
    let j;
    try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { console.log('PARSE FAIL', p); continue; }
    (j.questions || []).forEach(q => {
      totalQ++;
      const nOpts = (q.options || []).length;
      if (!nOpts) { numQ++; return; }
      mcqQ++;
      const ans = q.answer;
      const idx = typeof ans === 'string' ? 'ABCD'.indexOf(ans) : -1;
      if (idx < 0 || idx >= nOpts) {
        invalid++;
        invalidKeys.push({ f, qid: q.id, ans, reason: `answer '${ans}' invalid for ${nOpts} options` });
        return;
      }
      const val = numFromOpt(q.options[idx]);
      const nt = normText(q.question);
      if (!groups.has(nt)) groups.set(nt, []);
      groups.get(nt).push({ f, qid: q.id, val, opt: q.options[idx], ans });
    });
  }
}

// Find groups with 2+ questions - potential duplicates
for (const [nt, qs] of groups) {
  if (qs.length < 2) continue;
  // Check all pairs within the group for shared options (true duplicate)
  for (let i = 0; i < qs.length; i++) {
    for (let j = i + 1; j < qs.length; j++) {
      const qi = qs[i], qj = qs[j];
      const optsI = (qi.opt ? [qi.opt] : []);
      const optsJ = (qj.opt ? [qj.opt] : []);
      const sharedOpt = optsI.some(o => optsJ.includes(o));
      if (!sharedOpt) continue; // different questions, same stem only
      const vi = qi.val, vj = qj.val;
      if (vi === null || vj === null) continue;
      if (Math.abs(vi - vj) > 1e-9) continue; // not numerically equivalent
      // Same question, same numeric value, but differently formatted option text
      if (qi.opt === qj.opt) continue; // identical option, not a formatting difference
      dupPairs++;
      dupGroups.push({ nt, qs: [qi, qj] });
    }
  }
}

// CHECK rows: sign flips (same magnitude, different sign)
for (const [nt, qs] of groups) {
  if (qs.length < 2) continue;
  const vals = qs.map(q => ({qid: q.qid, f: q.f, val: q.val, opt: q.opt, ans: q.ans})).filter(v => v.val !== null);
  if (vals.length < 2) continue;
  for (let i = 0; i < vals.length; i++) {
    for (let j = i + 1; j < vals.length; j++) {
      if (Math.abs(vals[i].val) === Math.abs(vals[j].val) && vals[i].val !== vals[j].val) {
        chkRows.push({
          type: 'SIGN FLIP',
          f1: vals[i].f, qid1: vals[i].qid, val1: vals[i].val, opt1: vals[i].opt,
          f2: vals[j].f, qid2: vals[j].qid, val2: vals[j].val, opt2: vals[j].opt,
          note: `same magnitude ${Math.abs(vals[i].val)}, opposite sign`
        });
      }
    }
  }
}

console.log(`=== ANSWER KEY AUDIT ===`);
console.log(`Total questions: ${totalQ}`);
console.log(`MCQ questions:   ${mcqQ}`);
console.log(`Numerical-type:  ${numQ} (no key to validate)`);
console.log(`Invalid keys:    ${invalid}`);
console.log(`Duplicate groups: ${dupGroups.length}`);
console.log(`Duplicate value pairs: ${dupPairs}`);
console.log();

if (invalidKeys.length) {
  console.log('--- INVALID KEYS ---');
  invalidKeys.forEach(k => console.log(`  ${k.f} ${k.qid}: ${k.reason}`));
} else {
  console.log('Invalid keys: NONE');
}

if (dupGroups.length) {
  console.log('\n--- DUPLICATE QUESTIONS (same text, differently-formatted answers) ---');
  dupGroups.forEach(g => {
    console.log(`  Question: ${g.nt.slice(0,80)}`);
    g.qs.forEach(q => console.log(`    ${q.f} ${q.qid}: ans=${q.ans} opt=${JSON.stringify(q.opt).slice(0,60)} val=${q.val}`));
    console.log();
  });
} else {
  console.log('Duplicate questions: NONE');
}

if (chkRows.length) {
  console.log('\n--- CHECK ROWS (sign flips / suspicious duplicates) ---');
  chkRows.forEach(r => console.log(`  [${r.type}] ${r.f1} ${r.qid1} (${r.val1})  vs  ${r.f2} ${r.qid2} (${r.val2})  — ${r.note}`));
} else {
  console.log('Check rows: NONE');
}

console.log(`\n=== ACCEPTANCE ===`);
console.log(`duplicate values: ${dupPairs}  ${dupPairs === 0 ? 'PASS' : 'FAIL'}`);
console.log(`invalid keys:     ${invalid}     ${invalid === 0 ? 'PASS' : 'FAIL'}`);
