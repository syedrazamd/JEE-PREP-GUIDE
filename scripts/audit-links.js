const fs = require('fs');
const path = require('path');

function walk(d) {
  let r = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (!/node_modules|\.git/.test(e.name)) r = r.concat(walk(p));
    } else if (e.name.endsWith('.html')) r.push(p);
  }
  return r;
}

const files = walk('.');
for (const f of files) {
  const h = fs.readFileSync(f, 'utf8');
  const links = [...h.matchAll(/<link[^>]*href="([^"]*\.css)"/g)]
    .map(m => m[1])
    .filter(u => !u.startsWith('http'));
  const unique = [...new Set(links)];
  if (unique.length) console.log(f.split(path.sep).join('/') + '  ->  ' + unique.join(', '));
}
