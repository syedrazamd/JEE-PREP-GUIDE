// scripts/audit-images.js — L6a: inventory every image referenced by built pages. MEASUREMENT ONLY.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p = path.join(d,e.name); e.isDirectory()?walk(p):files.push(p); } })(DIST);
const htmls = files.filter(f=>f.endsWith('.html'));
const csss = files.filter(f=>f.endsWith('.css'));
const size = p => { try { return fs.statSync(path.join(DIST, p.replace(/^\//,'').split('?')[0])).size; } catch(e){ return -1; } };
const rows = [['page','src','bytes','loading','WxH','srcset']];
const uniq = new Map();
const pageBytes = {};
let external = 0, missing = 0;
for (const f of htmls) {
  const h = fs.readFileSync(f,'utf8');
  const page = '/'+path.relative(DIST,f).replace(/\\/g,'/').replace(/\.html$/,'');
  for (const tag of (h.match(/<img\b[^>]*>/gi)||[])) {
    const src = (tag.match(/\bsrc=["']([^"']+)["']/i)||[])[1]||'';
    if (!src || src.startsWith('data:')) continue;
    if (/^https?:/i.test(src)) { external++; rows.push([page,src,'EXTERNAL','','','']); continue; }
    const b = size(src);
    if (b < 0) missing++;
    const loading = (tag.match(/loading=["']([^"']+)["']/i)||[])[1]||'eager(default)';
    const w = (tag.match(/\bwidth=["']([^"']+)["']/i)||[])[1]||'-';
    const ht = (tag.match(/\bheight=["']([^"']+)["']/i)||[])[1]||'-';
    const ss = /srcset=/i.test(tag)?'yes':'no';
    rows.push([page,src,b,loading,w+'x'+ht,ss]);
    pageBytes[page]=(pageBytes[page]||0)+Math.max(b,0);
    const u = uniq.get(src)||{bytes:b,pages:0}; u.pages++; uniq.set(src,u);
  }
}
for (const f of csss) {
  const c = fs.readFileSync(f,'utf8');
  for (const m of c.matchAll(/url\(["']?([^"')]+)["']?\)/gi)) {
    const u = m[1];
    if (!/\.(png|jpe?g|gif)$/i.test(u)) continue;
    const abs = u.startsWith('/') ? u : path.posix.normalize(path.posix.join('/'+path.relative(DIST,f).replace(/\\/g,'/'),'..',u));
    rows.push(['CSS:'+path.relative(DIST,f).replace(/\\/g,'/'),u,size(abs),'','','']);
  }
}
fs.mkdirSync(path.join(ROOT,'reports'),{recursive:true});
fs.writeFileSync(path.join(ROOT,'reports','images.csv'), rows.map(r=>r.join(',')).join('\n')+'\n');
const big=[...uniq.entries()].sort((a,b)=>b[1].bytes-a[1].bytes);
console.log('img tags inventoried: '+(rows.length-1));
console.log('unique local images: '+uniq.size+' | external: '+external+' | missing files: '+missing);
console.log('=== TOP 20 LARGEST IMAGES ===');
big.slice(0,20).forEach(([s,u])=>console.log((u.bytes/1e6).toFixed(2)+'MB  x'+u.pages+' pages  '+s));
console.log('=== TOP 10 PAGES BY IMAGE BYTES ===');
Object.entries(pageBytes).sort((a,b)=>b[1]-a[1]).slice(0,10).forEach(([p,b])=>console.log((b/1e6).toFixed(2)+'MB  '+p));
const pngs=big.filter(([s])=>/\.png$/i.test(s));
console.log('PNG files referenced: '+pngs.length+' | total PNG bytes: '+(pngs.reduce((s,[,u])=>s+Math.max(u.bytes,0),0)/1e6).toFixed(2)+'MB');
const noDim = rows.slice(1).filter(r=>r[4]==='-x-'&&r[2]!=='EXTERNAL').length;
const noSS = rows.slice(1).filter(r=>r[5]==='no').length;
console.log('imgs missing width+height: '+noDim+' | imgs missing srcset: '+noSS);
console.log('=== ALL IMAGES > 200KB (page,src,bytes,loading,WxH,srcset) ===');
rows.slice(1).filter(r=>typeof r[2]==='number'&&r[2]>200000).forEach(r=>console.log(r.join(',')));
