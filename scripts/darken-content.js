const fs = require('fs');
const path = require('path');
const { transformDeep } = require('./darken');

const ROOT = path.join(__dirname, '..');
const subjects = ['physics', 'chemistry', 'maths'];
for (const s of subjects) {
  const dir = path.join(ROOT, 'data', s);
  if (!fs.existsSync(dir)) continue;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const p = path.join(dir, f);
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    const out = transformDeep(data);
    fs.writeFileSync(p, JSON.stringify(out, null, 2));
    n++;
  }
  console.log(s + ': transformed ' + n + ' files');
}
