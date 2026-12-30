const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const site = require('../data/site.json');
const chapters = require('../data/chapters.json');
const blog = require('../data/blog.json');
const contentGate = require('./validate-content');
const BASE = site.url.replace(/\/$/, '');
const LEGAL = ['about-us','contact-us','privacy-policy','terms-and-conditions'];

const expected = new Set(['/']);
LEGAL.forEach(s => expected.add('/' + s));
expected.add('/blog');
blog.posts.forEach(p => expected.add('/blog/' + p.slug));
Object.keys(chapters).forEach(sub => {
  expected.add('/jee/' + sub);
  chapters[sub].forEach(c => expected.add('/jee/' + sub + '/' + c.slug));
});
// phase-1 content pages (formula-sheet / short-notes / pyq), data-driven.
const CONTENT_SUFFIX = { formulas: 'formula-sheet', shortnotes: 'short-notes', pyq: 'pyq' };
for (const cf of contentGate.findContentFiles()) {
  if (cf.invalid) continue;
  expected.add('/jee/' + cf.subject + '/' + cf.slug + '/' + CONTENT_SUFFIX[cf.type]);
}
// phase-1 hub pages (must mirror build-ssg.js generation).
const HUB_SUFFIX = { formulas: 'formula-sheets', shortnotes: 'short-notes', pyq: 'pyq' };
const contentFiles = contentGate.findContentFiles().filter(function (cf) { return !cf.invalid; });
for (const [type, suffix] of Object.entries(HUB_SUFFIX)) {
  if (contentFiles.some(function (cf) { return cf.type === type; })) expected.add('/' + suffix);
  for (const subject of Object.keys(chapters)) {
    if (contentFiles.some(function (cf) { return cf.subject === subject && cf.type === type; })) expected.add('/jee/' + subject + '/' + suffix);
  }
}

const errors = [];
const err = m => errors.push(m);
const isCanonical = p => p === '/' ||
  (p === p.toLowerCase() && !p.endsWith('.html') && !p.endsWith('/') && !p.includes('index.html'));

const sm = fs.readFileSync(path.join(ROOT,'sitemap.xml'),'utf8');
const locs = [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const smPaths = locs.map(u => u.replace(BASE,'') || '/');
smPaths.forEach(p => {
  if (!isCanonical(p)) err('SITEMAP non-canonical form: ' + p);
  if (!expected.has(p)) err('SITEMAP url has no page: ' + p);
});
expected.forEach(p => { if (!smPaths.includes(p)) err('SITEMAP missing: ' + p); });

Object.keys(chapters).forEach(sub => {
  chapters[sub].forEach(c => {
    const f = path.join(ROOT,'data',sub,c.slug + '.json');
    if (!fs.existsSync(f)) { err('DATA missing: data/' + sub + '/' + c.slug + '.json'); return; }
    const d = JSON.parse(fs.readFileSync(f,'utf8'));
    const want = BASE + '/jee/' + sub + '/' + c.slug;
    if (d.canonical !== want) err('CANONICAL field wrong: data/' + sub + '/' + c.slug + '.json | has "' + d.canonical + '" | want "' + want + '"');
  });
});

if (!fs.existsSync(DIST)) {
  err('dist/ missing - run: npm run build');
} else {
  const files = [];
  (function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const q = path.join(d,e.name); e.isDirectory() ? walk(q) : files.push(q); } })(DIST);
  const servedUrl = f => {
    const rel = path.relative(DIST,f).replace(/\\/g,'/');
    return rel === 'index.html' ? '/' : '/' + rel.replace(/\.html$/,'');
  };
  const assetExists = p => fs.existsSync(path.join(DIST, p.replace(/^\//,'')));
  // 404.html is a special noindex utility page (Netlify serves it for unmatched
  // routes); like verification files it is not indexed content, so it is exempt
  // from the canonical/self-link content audit.
  files.filter(f => f.endsWith('.html')).filter(f => !/google.*\.html$|.*verification.*\.html$|^404\.html$/i.test(path.relative(DIST,f))).forEach(f => {
    const html = fs.readFileSync(f,'utf8');
    const url = servedUrl(f);
    const tags = html.match(/<link\b[^>]*>/gi) || [];
    const ct = tags.find(t => /rel=["']canonical["']/i.test(t));
    const m = ct && ct.match(/href=["']([^"']+)["']/i);
    if (!m) err('NO canonical tag: ' + url);
    else if (m[1] !== BASE + url) err('CANONICAL tag mismatch: ' + url + ' | has "' + m[1] + '" | want "' + BASE + url + '"');
    [...html.matchAll(/href=["']([^"']+)["']/g)].map(x => x[1]).forEach(h => {
      if (/^(mailto:|tel:|#|data:|javascript:)/.test(h)) return;
      if (/^https?:/.test(h)) {
        if (!h.startsWith(BASE)) return;
        const p = h.slice(BASE.length) || '/';
        if (!isCanonical(p)) err('LINK non-canonical: ' + url + ' -> ' + h);
        else if (!expected.has(p) && !assetExists(p)) err('LINK broken: ' + url + ' -> ' + h);
        return;
      }
      const p = h.split('#')[0].split('?')[0];
      if (!p) return;
      if (!p.startsWith('/')) { err('LINK not root-relative: ' + url + ' -> ' + h); return; }
      if (/\.(webp|png|jpe?g|gif|svg|avif|css|js|woff2|txt|xml|json|ico)$/i.test(p)) {
        if (!assetExists(p)) err('ASSET missing: ' + url + ' -> ' + p);
        return;
      }
      if (!isCanonical(p)) err('LINK non-canonical: ' + url + ' -> ' + p);
      else if (!expected.has(p)) err('LINK broken: ' + url + ' -> ' + p);
    });
  });
  const rf = path.join(DIST,'_redirects');
  if (!fs.existsSync(rf)) err('_redirects missing');
  else {
    const txt = fs.readFileSync(rf,'utf8');
    expected.forEach(p => {
      if (p === '/') return;
      if (!txt.includes(p + '.html  ' + p + '  301')) err('REDIRECT missing: ' + p + '.html -> ' + p);
    });
  }
}

console.log('Expected canonical pages: ' + expected.size);
console.log('Sitemap URLs: ' + locs.length);
console.log('=== ERRORS (' + errors.length + ') ===');
errors.forEach(e => console.log(' - ' + e));
process.exit(errors.length ? 1 : 0);
