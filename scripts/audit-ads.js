// scripts/audit-ads.js — L7a: inventory ad slots and GA presence across all 88 pages. MEASUREMENT ONLY.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p = path.join(d,e.name); e.isDirectory()?walk(p):files.push(p); } })(DIST);
const htmls = files.filter(f=>f.endsWith('.html'));
const rows = [['page','ins_adsbygoogle_count','data_ad_slot_count','adsense_script_present','gtag_id']];
let pagesWithSlots = 0, pagesWithGA = 0, totalIns = 0, totalSlots = 0;
for (const f of htmls) {
  const h = fs.readFileSync(f,'utf8');
  const rel = '/'+path.relative(DIST,f).replace(/\\/g,'/').replace(/\.html$/,'') || '/';
  const insCount = (h.match(/<ins\b[^>]*class=["'][^"']*adsbygoogle[^"']*["'][^>]*>/gi)||[]).length;
  const adSlotAttrs = (h.match(/data-ad-slot=/gi)||[]).length;
  const adsenseScript = /<script[^>]*src=["'][^"']*googlesyndication[^"']*["'][^>]*>/i.test(h);
  const gtagMatch = (h.match(/G-[A-Z0-9]{10}/g)||[])[0] || '';
  rows.push([rel, insCount, adSlotAttrs, adsenseScript?'yes':'no', gtagMatch]);
  if (adSlotAttrs > 0) pagesWithSlots++;
  if (gtagMatch === 'G-FX8E0XX3KV') pagesWithGA++;
  totalIns += insCount;
  totalSlots += adSlotAttrs;
}
fs.mkdirSync(path.join(ROOT,'reports'),{recursive:true});
fs.writeFileSync(path.join(ROOT,'reports','ads-inventory.csv'), rows.map(r=>r.join(',')).join('\n')+'\n');
console.log('=== AD SLOTS & GA INVENTORY (page,ins_count,slot_count,adsense_script,gtag_id) ===');
rows.slice(1).forEach(r=>console.log(r.join(',')));
console.log('=== SUMMARY ===');
console.log('HTML pages scanned: ' + htmls.length);
console.log('pages with manual ad slots (data-ad-slot): ' + pagesWithSlots);
console.log('pages with GA G-FX8E0XX3KV: ' + pagesWithGA + ' / ' + htmls.length);
console.log('pages with adsense script present: ' + rows.slice(1).filter(r=>r[3]==='yes').length);
console.log('total <ins adsbygoogle> elements: ' + totalIns);
console.log('total data-ad-slot attributes: ' + totalSlots);
