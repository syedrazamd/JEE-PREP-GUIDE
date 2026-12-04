// scripts/migrate-blog-images.js — L6c: blog PNG -> local responsive WebP + repair refs. ONE-SHOT.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..');
const BLOG = path.join(ROOT, 'blog');
const SIZES = '(max-width: 640px) calc(100vw - 32px), (max-width: 1024px) calc(100vw - 48px), 1280px';
const textOf = h => String(h).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const MISMATCH = {
  'comedk-2026-important-dates.png': 'comedk-2026-registration.png',
  'jee-main-2026-chemistry-high-weightage-chapters-chart.png': 'jee-main-2026-Chemistry-high-weightage-chapters-chart (2).png'
};
const index = new Map();
for (const f of fs.readdirSync(BLOG)) if (/\.png$/i.test(f)) index.set(f.toLowerCase(), path.join(BLOG, f));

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
  const fp = path.join(ROOT, 'data', 'blog.json');
  const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const rows = [['old_src','new_src','old_bytes','new_bytes_full_plus_mobile']];
  const unresolved = [];
  let converted = 0, textChanged = false;
  for (const post of (data.posts || [])) {
    if (!post.content) continue;
    const before = textOf(post.content);
    for (const tag of (post.content.match(/<img\b[^>]*>/gi) || [])) {
      const src = (tag.match(/\bsrc=["']([^"']+)["']/i) || [])[1] || '';
      if (!/\.png$/i.test(src)) continue;
      const base = src.split('/').pop();
      let srcFile = index.get(base.toLowerCase());
      if (!srcFile && MISMATCH[base.toLowerCase()]) srcFile = index.get(MISMATCH[base.toLowerCase()].toLowerCase());
      if (!srcFile) { unresolved.push(post.slug + ' : ' + src); continue; }
      const clean = path.basename(srcFile).replace(/\.png$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase();
      const meta = await sharp(srcFile).metadata();
      const fullW = Math.min(meta.width || 1424, 1424);
      const full = await sharp(srcFile).resize({ width: fullW, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(BLOG, clean + '.webp'));
      const mob = await sharp(srcFile).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(BLOG, clean + '-mobile.webp'));
      const newSrc = '/blog/' + clean + '.webp';
      let nt = rewriteTag(tag, newSrc, full.width, full.height);
      if (!/loading=/i.test(nt)) nt = nt.replace(/>$/, ' loading="lazy">');
      post.content = post.content.replace(tag, nt);
      rows.push([src, newSrc, fs.statSync(srcFile).size, full.size + mob.size]);
      converted++;
    }
    if (textOf(post.content) !== before) textChanged = true;
  }
  if (textChanged) { console.log('ABORT: teaching text changed — blog.json NOT written'); process.exit(1); }
  fs.writeFileSync(fp, JSON.stringify(data, null, 2) + '\n');
  fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'reports', 'blog-image-migration.csv'), rows.map(r => r.join(',')).join('\n') + '\n');
  const oldB = rows.slice(1).reduce((s, r) => s + r[2], 0);
  const newB = rows.slice(1).reduce((s, r) => s + r[3], 0);
  console.log('blog images converted: ' + converted);
  console.log('old MB: ' + (oldB / 1e6).toFixed(2) + ' -> new MB (full+mobile): ' + (newB / 1e6).toFixed(2));
  console.log('unresolved: ' + unresolved.length);
  unresolved.forEach(u => console.log('  UNRESOLVED ' + u));
})();
