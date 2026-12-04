const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const targets = [
  'data/home.json',
  'data/physics/index.json',
  'data/chemistry/index.json',
  'data/maths/index.json',
  'data/blog.json'
];
let total = 0;
for (const rel of targets) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) { console.log('skip (missing): ' + rel); continue; }
  const before = fs.readFileSync(f, 'utf8');
  let txt = before;
  const counts = {};
  const sub = (name, re, rep) => {
    const n = (txt.match(re) || []).length;
    if (n) { txt = txt.replace(re, rep); counts[name] = n; total += n; }
  };
  sub('subject-index', /\/jee\/(physics|chemistry|maths)\/index(?=[\\"'#?])/g, '/jee/$1');
  sub('blog-index', /\/blog\/index(?=[\\"'#?])/g, '/blog');
  sub('relations-functions', /relations-functions/g, 'relations-and-functions');
  sub('dead-ugee-anchors', /<a\b[^>]*?\/blog\/ugee-[^>]*?>([\s\S]*?)<\/a>/gi, '$1');
  if (txt !== before) {
    JSON.parse(txt); // safety: abort if the edit broke JSON
    fs.writeFileSync(f, txt);
    console.log(rel + ' -> ' + JSON.stringify(counts));
  } else {
    console.log(rel + ' -> no change');
  }
}
console.log('total replacements: ' + total);
