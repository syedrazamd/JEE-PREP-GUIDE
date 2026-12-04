// scripts/migrate-chapter-images.js — L6b: legacy chapter hero PNG -> local responsive WebP. ONE-SHOT.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..');
const SIZES = '(max-width: 640px) calc(100vw - 32px), (max-width: 1024px) calc(100vw - 48px), 1280px';
const textOf = h => String(h).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

const index = new Map();
(function walk(d){
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(png|jpe?g)$/i.test(e.name)) {
      const k = e.name.toLowerCase();
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(p);
    }
  }
})(path.join(ROOT, 'JEE'));

function findSource(subject, basename){
  const cands = index.get(String(basename).toLowerCase()) || [];
  if (!cands.length) return null;
  const hint = subject === 'physics' ? 'PHYSICS' : subject;
  return cands.find(p => p.includes(path.sep + hint + path.sep)) || cands[0];
}
function rewriteTag(tag, newSrc, w, h){
  let t = tag;
  t = t.replace(/\bsrc=["'][^"']*["']/i, 'src="' + newSrc + '"');
  t = t.replace(/\bsrcset=["'][^"']*["']/i, '');
  t = t.replace(/\bsizes=["'][^"']*["']/i, '');
  t = t.replace(/\bwidth=["'][^"']*["']/i, '');
  t = t.replace(/\bheight=["'][^"']*["']/i, '');
  const attrs = ' srcset="' + newSrc.replace(/\.webp$/, '-mobile.webp') + ' 800w, ' + newSrc + ' ' + w + 'w" sizes="' + SIZES + '" width="' + w + '" height="' + h + '" decoding="async"';
  return t.replace(/\s*\/?>$/, attrs + '>');
}

(async () => {
  const rows = [['file','old_src','new_src','old_bytes','new_bytes_full_plus_mobile']];
  const unresolved = [];
  let converted = 0;
  for (const subject of ['physics','chemistry','maths']) {
    const dir = path.join(ROOT, 'data', subject);
    const outDir = path.join(ROOT, 'JEE', subject === 'physics' ? 'PHYSICS' : subject);
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const fp = path.join(dir, f);
      const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
      let changed = false, textChanged = false;
      for (const s of (data.sections || [])) {
        if (!s.html) continue;
        const before = textOf(s.html);
        for (const tag of (s.html.match(/<img\b[^>]*>/gi) || [])) {
          const src = (tag.match(/\bsrc=["']([^"']+)["']/i) || [])[1] || '';
          let basename = null;
          if (/^https?:\/\/jeeprepguide\.netlify\.app\/.*\.png$/i.test(src)) basename = src.split('/').pop();
          else if (/^\/jee\/.*\.webp$/i.test(src)) {
            const local = path.join(outDir, src.split('/').pop());
            if (!fs.existsSync(local)) basename = src.split('/').pop().replace(/\.webp$/i, '.png');
          }
          if (!basename) continue;
          let srcFile = findSource(subject, basename);
          if (!srcFile && /work-energy-power\.png$/i.test(basename)) srcFile = findSource(subject, 'work-energy-and-power.png');
          if (!srcFile) { unresolved.push(subject + '/' + f + ' : ' + src); continue; }
          const clean = path.basename(srcFile).replace(/\.(png|jpe?g)$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase();
          const meta = await sharp(srcFile).metadata();
          const fullW = Math.min(meta.width || 1424, 1424);
          const full = await sharp(srcFile).resize({ width: fullW, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(outDir, clean + '.webp'));
          const mob = await sharp(srcFile).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(outDir, clean + '-mobile.webp'));
          const newSrc = '/jee/' + subject + '/' + clean + '.webp';
          s.html = s.html.replace(tag, rewriteTag(tag, newSrc, full.width, full.height));
          rows.push([subject + '/' + f, src, newSrc, fs.statSync(srcFile).size, full.size + mob.size]);
          converted++; changed = true;
        }
        if (textOf(s.html) !== before) textChanged = true;
      }
      if (textChanged) { console.log('ABORT text changed in ' + subject + '/' + f + ' — NOT written'); continue; }
      if (changed) fs.writeFileSync(fp, JSON.stringify(data, null, 2) + '\n');
    }
  }
  fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'reports', 'image-migration.csv'), rows.map(r => r.join(',')).join('\n') + '\n');
  const oldB = rows.slice(1).reduce((s, r) => s + r[3], 0);
  const newB = rows.slice(1).reduce((s, r) => s + r[4], 0);
  console.log('images converted: ' + converted);
  console.log('old total MB: ' + (oldB / 1e6).toFixed(2) + ' -> new total MB (full+mobile): ' + (newB / 1e6).toFixed(2));
  console.log('unresolved: ' + unresolved.length);
  unresolved.forEach(u => console.log('  UNRESOLVED ' + u));
})();
