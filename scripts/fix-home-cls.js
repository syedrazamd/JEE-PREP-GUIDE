// scripts/fix-home-cls.js — L7b: remove has-anchor-ad class from homepage body. ONE-SHOT.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'views', 'home.ejs');
let h = fs.readFileSync(FILE, 'utf8');
const before = h;
h = h.replace(/<body\b([^>]*\bclass=["'])([^"']*)(["'][^>]*>)/i, (m, a, c, b) => {
  const nc = c.split(/\s+/).filter(x => x && x !== 'has-anchor-ad').join(' ');
  return '<body' + a + (nc ? nc : '') + b;
});
if (h === before) { console.log('NO CHANGE - has-anchor-ad class not found'); process.exit(1); }
fs.writeFileSync(FILE, h);
console.log('removed has-anchor-ad from views/home.ejs');
