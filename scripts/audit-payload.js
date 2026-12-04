// scripts/audit-payload.js — L6a-2: find where the ~8MB chemistry payload lives. MEASUREMENT ONLY.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p = path.join(d,e.name); e.isDirectory()?walk(p):files.push(p); } })(DIST);
const htmls = files.filter(f=>f.endsWith('.html'));
const rel = f => '/'+path.relative(DIST,f).replace(/\\/g,'/').replace(/\.html$/,'');

const gz = htmls.map(f => { const b = fs.readFileSync(f); return [rel(f), b.length, zlib.gzipSync(b).length]; });
gz.sort((a,b)=>b[2]-a[2]);
console.log('=== TOP 12 PAGES BY GZIP HTML BYTES (page,raw,gzip) ===');
gz.slice(0,12).forEach(r=>console.log(r.join(',')));

console.log('=== DATA-URI IMAGES PER PAGE (page,count,decodedMB,mimes) ===');
let dc=0, db=0;
for (const f of htmls) {
  const h = fs.readFileSync(f,'utf8');
  const ms = [...h.matchAll(/data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+\/=]+)/gi)];
  if (!ms.length) continue;
  const bytes = ms.reduce((s,m)=>s+Math.floor(m[2].length*0.75),0);
  const mimes = [...new Set(ms.map(m=>m[1]))].join('|');
  console.log(rel(f)+','+ms.length+','+(bytes/1e6).toFixed(2)+','+mimes);
  dc+=ms.length; db+=bytes;
}
console.log('TOTAL data-URIs: '+dc+' | decoded MB: '+(db/1e6).toFixed(2));

console.log('=== EXTERNAL IMAGES (page,src) ===');
for (const f of htmls) {
  const h = fs.readFileSync(f,'utf8');
  for (const tag of (h.match(/<img\b[^>]*>/gi)||[])) {
    const src=(tag.match(/\bsrc=["']([^"']+)["']/i)||[])[1]||'';
    if (/^https?:/i.test(src)) console.log(rel(f)+','+src);
  }
}

console.log('=== MISSING LOCAL IMAGES (src | pages) ===');
const miss = new Map();
for (const f of htmls) {
  const h = fs.readFileSync(f,'utf8');
  for (const tag of (h.match(/<img\b[^>]*>/gi)||[])) {
    const src=(tag.match(/\bsrc=["']([^"']+)["']/i)||[])[1]||'';
    if (!src || /^(data:|https?:)/i.test(src)) continue;
    const fp = path.join(DIST, src.replace(/^\//,'').split('?')[0]);
    if (!fs.existsSync(fp)) { const a=miss.get(src)||[]; a.push(rel(f)); miss.set(src,a); }
  }
}
[...miss.entries()].forEach(([s,ps])=>console.log(s+' | '+ps.join(' ')));
console.log('missing unique: '+miss.size);
