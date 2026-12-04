// scripts/exclude-verification-from-audit.js — L8: skip verification files in audit. ONE-SHOT.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'scripts', 'audit-urls.js');
let h = fs.readFileSync(FILE, 'utf8');
const before = h;
const insert = "files.filter(f => f.endsWith('.html')).forEach(f => {";
const replacement = "files.filter(f => f.endsWith('.html')).filter(f => !/google.*\\.html$|.*verification.*\\.html$/i.test(path.relative(DIST,f))).forEach(f => {";
h = h.replace(insert, replacement);
if (h === before) { console.log('NO CHANGE - pattern not found or already modified'); process.exit(1); }
fs.writeFileSync(FILE, h);
console.log('added verification file exclusion to audit-urls.js');
