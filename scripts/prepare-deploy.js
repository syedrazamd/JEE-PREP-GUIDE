// scripts/prepare-deploy.js — L8: add GSC verification file to copyAssets whitelist. ONE-SHOT.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'scripts', 'build-ssg.js');
let h = fs.readFileSync(FILE, 'utf8');
const before = h;
const insert = "  for (const f of ['logo-header.webp', 'robots.txt', 'sitemap.xml', 'ads.txt', 'manifest.json',";
const replacement = "  for (const f of ['logo-header.webp', 'robots.txt', 'sitemap.xml', 'ads.txt', 'manifest.json', 'googlefb6ec2aca01096ba.html',";
h = h.replace(insert, replacement);
if (h === before) { console.log('NO CHANGE - googlefb6ec2aca01096ba.html already in whitelist or pattern not found'); process.exit(1); }
fs.writeFileSync(FILE, h);
console.log('added googlefb6ec2aca01096ba.html to copyAssets whitelist');
