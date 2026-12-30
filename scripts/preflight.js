// scripts/preflight.js — read-only. node scripts/preflight.js
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const sh = c => { try { return execSync(c, { encoding: 'utf8', maxBuffer: 256e6, stdio: ['pipe','pipe','pipe'] }); } catch { return ''; } };
const D = 'dist';
if (!fs.existsSync(D)) { console.log('FATAL: dist/ absent. Run npm run build.'); process.exit(1); }

const walk = d => fs.readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const all = walk(D);
const pages = all.filter(f => f.endsWith('.html') && !/google.*\.html$/i.test(f));
const rel = f => '/' + path.relative(D, f).replace(/\\/g, '/').replace(/index\.html$/, '').replace(/\.html$/, '');
const read = f => fs.readFileSync(f, 'utf8');
const one = (h, re) => (h.match(re) || [])[1] || '';
const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const FAIL = [], WARN = [], OK = [];
const fail = (t, d) => FAIL.push([t, d]);
const warn = (t, d) => WARN.push([t, d]);
const ok = (t, d) => OK.push([t, d]);

console.log(`\nPRE-FLIGHT — ${pages.length} pages in dist/\n${'='.repeat(72)}`);

// ---------- A. SEO metadata ----------
const titles = new Map(), descs = new Map(), canons = new Map();
const noindex = [], noTitle = [], noDesc = [], noCanon = [], noH1 = [], multiH1 = [],
      noOg = [], noLd = [], badLd = [], noViewport = [], noLang = [], thin = [];

for (const f of pages) {
  const h = read(f), u = rel(f);
  const t = strip(one(h, /<title[^>]*>([\s\S]*?)<\/title>/i));
  const d = one(h, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
         || one(h, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const c = one(h, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
  const h1 = (h.match(/<h1[\s>]/gi) || []).length;
  const body = strip(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''));

  if (!t) noTitle.push(u); else { if (titles.has(t)) titles.get(t).push(u); else titles.set(t, [u]); }
  if (!d) noDesc.push(u); else { if (descs.has(d)) descs.get(d).push(u); else descs.set(d, [u]); }
  if (!c) noCanon.push(u); else { if (canons.has(c)) canons.get(c).push(u); else canons.set(c, [u]); }
  if (h1 === 0) noH1.push(u); if (h1 > 1) multiH1.push(`${u} (${h1})`);
  if (!/property=["']og:title["']/i.test(h)) noOg.push(u);
  if (!/name=["']viewport["']/i.test(h)) noViewport.push(u);
  if (!/<html[^>]+lang=/i.test(h)) noLang.push(u);
  if (/name=["']robots["'][^>]+noindex/i.test(h)) noindex.push(u);
  if (body.length < 600) thin.push(`${u} (${body.length} chars)`);

  const lds = [...h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  if (!lds.length) noLd.push(u);
  lds.forEach(s => { try { const j = JSON.parse(s); if (!j['@type'] && !j['@graph']) badLd.push(u); } catch { badLd.push(u); } });
}
const dupOf = m => [...m.entries()].filter(([, v]) => v.length > 1);

noindex.length ? fail('NOINDEX', noindex) : ok('NOINDEX', 'none — all pages indexable');
noTitle.length ? fail('MISSING TITLE', noTitle) : ok('TITLE', `all ${pages.length} present`);
noDesc.length ? fail('MISSING META DESCRIPTION', noDesc) : ok('META DESCRIPTION', `all ${pages.length} present`);
noCanon.length ? fail('MISSING CANONICAL', noCanon) : ok('CANONICAL', `all ${pages.length} present`);
dupOf(titles).length ? fail('DUPLICATE TITLES', dupOf(titles).map(([t, v]) => `${v.length}× "${t.slice(0,50)}" → ${v.slice(0,3).join(', ')}`)) : ok('TITLE UNIQUENESS', 'no duplicates');
dupOf(descs).length ? warn('DUPLICATE DESCRIPTIONS', dupOf(descs).map(([t, v]) => `${v.length}× "${t.slice(0,45)}"`)) : ok('DESC UNIQUENESS', 'no duplicates');
dupOf(canons).length ? fail('DUPLICATE CANONICALS', dupOf(canons).map(([t, v]) => `${v.length}× ${t}`)) : ok('CANONICAL UNIQUENESS', 'no duplicates');
noH1.length ? fail('MISSING H1', noH1) : ok('H1', 'exactly one per page');
multiH1.length && warn('MULTIPLE H1', multiH1);
noOg.length ? warn('MISSING OG:TITLE', noOg) : ok('OPEN GRAPH', `all ${pages.length}`);
noLd.length ? fail('MISSING JSON-LD', noLd) : ok('JSON-LD', `all ${pages.length} have structured data`);
badLd.length && fail('INVALID JSON-LD', [...new Set(badLd)]);
noViewport.length ? fail('MISSING VIEWPORT', noViewport) : ok('VIEWPORT', 'mobile-ready');
noLang.length && warn('MISSING lang', noLang);
thin.length && warn('THIN CONTENT (<600 chars)', thin);

// ---------- B. Sitemap / robots / redirects ----------
const smPath = path.join(D, 'sitemap.xml');
if (!fs.existsSync(smPath)) fail('SITEMAP', 'dist/sitemap.xml absent');
else {
  const locs = [...read(smPath).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
  const paths = new Set(locs.map(l => l.replace(/^https?:\/\/[^/]+/, '').replace(/\/$/, '') || '/'));
  const built = new Set(pages.map(rel).map(p => p.replace(/\/$/, '') || '/'));
  const orphan = [...built].filter(p => !paths.has(p));
  const ghost = [...paths].filter(p => !built.has(p));
  orphan.length ? fail('PAGES MISSING FROM SITEMAP', orphan) : ok('SITEMAP COVERAGE', `all ${built.size} pages listed`);
  ghost.length ? fail('SITEMAP POINTS AT NON-EXISTENT PAGES', ghost) : ok('SITEMAP ACCURACY', 'no dead URLs');
  ok('SITEMAP SIZE', `${locs.length} URLs`);
}
fs.existsSync(path.join(D, 'robots.txt')) ? ok('ROBOTS.TXT', read(path.join(D,'robots.txt')).replace(/\n/g,' | ').slice(0,90)) : fail('ROBOTS.TXT', 'absent');
const rp = path.join(D, '_redirects');
if (!fs.existsSync(rp)) fail('_REDIRECTS', 'absent — clean URLs will 404 on Netlify');
else {
  const rules = read(rp).split('\n').filter(l => l.trim() && !l.startsWith('#'));
  ok('_REDIRECTS', `${rules.length} rules, ${rules.filter(r=>/301!?/.test(r)).length} permanent`);
  rules.filter(r => !/\s(301|302|200|404)!?\s*$/.test(r.trim())).length && warn('_REDIRECTS MALFORMED', rules.filter(r => !/\s(301|302|200|404)!?\s*$/.test(r.trim())).slice(0,5));
}

// ---------- C. Ads ----------
const adPages = pages.filter(f => /adsbygoogle|ca-pub-|data-ad-slot|googlesyndication/i.test(read(f)));
adPages.length ? ok('ADSENSE', `${adPages.length}/${pages.length} pages carry ad code`) : fail('ADSENSE', 'no ad code found on any page');
const content = pages.filter(f => /\/(formula-sheet|short-notes|pyq)$/.test(rel(f)));
const contentNoAds = content.filter(f => !/adsbygoogle|data-ad-slot/i.test(read(f)));
contentNoAds.length && warn('CONTENT PAGES WITHOUT ADS', contentNoAds.map(rel));
fs.existsSync(path.join(D, 'ads.txt')) ? ok('ADS.TXT', read(path.join(D,'ads.txt')).trim().slice(0,80)) : fail('ADS.TXT', 'absent at dist root — AdSense revenue at risk');

// ---------- D. Rendering & links ----------
const rawMath = pages.filter(f => /\$[^\$\n\d\s][^\$\n]*\$/.test(read(f).replace(/<script[\s\S]*?<\/script>/gi,'')));
rawMath.length ? fail('RAW $ MATH IN OUTPUT', rawMath.map(rel)) : ok('KATEX', 'no unrendered $ delimiters');
const noCss = pages.filter(f => !/katex[^"']*\.css/i.test(read(f)) && /class="katex/.test(read(f)));
noCss.length ? fail('KATEX CSS NOT LINKED', noCss.map(rel)) : ok('KATEX CSS', 'linked wherever math renders');

const exists = u => {
  const p = u.replace(/^\//, '').replace(/\/$/, '');
  return fs.existsSync(path.join(D, p)) || fs.existsSync(path.join(D, p + '.html')) || fs.existsSync(path.join(D, p, 'index.html'));
};
const broken = new Map();
for (const f of pages) {
  const h = read(f);
  for (const m of h.matchAll(/href=["'](\/[^"'#?]*)["']/g)) {
    const u = m[1];
    if (/\.(css|js|png|jpg|jpeg|svg|webp|woff2?|ico|xml|txt)$/i.test(u)) continue;
    if (!exists(u)) { if (!broken.has(u)) broken.set(u, []); broken.get(u).push(rel(f)); }
  }
}
broken.size ? fail('BROKEN INTERNAL LINKS', [...broken.entries()].map(([u, v]) => `${u} ← ${v.length} pages, e.g. ${v[0]}`)) : ok('INTERNAL LINKS', 'all resolve');

const noAlt = pages.filter(f => /<img(?![^>]*\balt=)[^>]*>/i.test(read(f)));
noAlt.length && warn('IMAGES WITHOUT ALT', noAlt.map(rel));

// ---------- E. Launch readiness ----------
const y2026 = pages.filter(f => /\b2026\b/.test(strip(read(f).replace(/<(script|style)[\s\S]*?<\/\1>/gi,''))));
y2026.length ? warn('PAGES STILL SAYING 2026', [`${y2026.length} pages`, ...y2026.slice(0,8).map(rel)]) : ok('YEAR', 'no stale 2026 references');
const ph = pages.filter(f => /lorem ipsum|TODO|FIXME|placeholder text|coming soon/i.test(read(f)));
ph.length ? fail('PLACEHOLDER CONTENT', ph.map(rel)) : ok('PLACEHOLDERS', 'none');

// ---------- F. SEO parity: backend vs main templates ----------
console.log(`\n${'='.repeat(72)}\nSEO PARITY — backend templates vs main`);
sh('git fetch origin --quiet');
const sig = t => ({
  ld: (t.match(/application\/ld\+json/gi) || []).length,
  meta: (t.match(/<meta[^>]+(name|property)=/gi) || []).length,
  canon: (t.match(/rel=["']canonical["']/gi) || []).length,
  og: (t.match(/property=["']og:/gi) || []).length
});
const bt = sh('git ls-tree -r --name-only origin/backend -- views/').trim().split('\n').filter(Boolean);
const mt = new Set(sh('git ls-tree -r --name-only origin/main -- views/').trim().split('\n').filter(Boolean));
let parityLoss = [];
for (const f of bt) {
  const b = sig(sh(`git show origin/backend:${f}`));
  const m = mt.has(f) ? sig(sh(`git show origin/main:${f}`)) : null;
  if (!m) { if (b.ld || b.og) parityLoss.push(`${f} — ABSENT on main (backend had ld:${b.ld} og:${b.og})`); continue; }
  if (m.ld < b.ld || m.og < b.og || m.canon < b.canon) parityLoss.push(`${f} — ld ${b.ld}→${m.ld}, og ${b.og}→${m.og}, canonical ${b.canon}→${m.canon}`);
}
parityLoss.length ? fail('SEO REGRESSION vs BACKEND', parityLoss) : ok('SEO PARITY', 'main templates carry backend\'s metadata/JSON-LD density');

// ---------- verdict ----------
console.log(`\n${'='.repeat(72)}\nPASSED (${OK.length})`);
OK.forEach(([t, d]) => console.log(`  ✓ ${t.padEnd(26)} ${d}`));
if (WARN.length) { console.log(`\nWARNINGS (${WARN.length})`); WARN.forEach(([t, d]) => { console.log(`  ! ${t}`); (Array.isArray(d)?d:[d]).slice(0,10).forEach(x => console.log(`      ${x}`)); if (Array.isArray(d)&&d.length>10) console.log(`      … +${d.length-10} more`); }); }
if (FAIL.length) { console.log(`\nBLOCKERS (${FAIL.length})`); FAIL.forEach(([t, d]) => { console.log(`  ✗ ${t}`); (Array.isArray(d)?d:[d]).slice(0,12).forEach(x => console.log(`      ${x}`)); if (Array.isArray(d)&&d.length>12) console.log(`      … +${d.length-12} more`); }); }
console.log(`\n${'='.repeat(72)}`);
console.log(FAIL.length ? `VERDICT: DO NOT FLIP PRODUCTION — ${FAIL.length} blocker(s).` : `VERDICT: CLEAR TO FLIP — 0 blockers, ${WARN.length} warning(s).`);
console.log('='.repeat(72));
