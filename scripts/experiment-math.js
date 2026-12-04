const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EXP = path.join(DIST, '_exp');
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
const SRC = path.join(DIST, 'jee', 'maths', 'limits.html');

function stripMath(h) {
  h = h.replace(/<script\b[^>]*src=["'][^"']*katex[^"']*["'][^>]*>\s*<\/script>/gi, '');
  h = h.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, m => /renderMathInElement/.test(m) ? '' : m);
  return h;
}
function stripAds(h) {
  h = h.replace(/<script\b[^>]*src=["'][^"']*googlesyndication[^"']*["'][^>]*>\s*<\/script>/gi, '');
  h = h.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, m => /adsbygoogle|loadAdsense/.test(m) ? '' : m);
  return h;
}

(async () => {
  const orig = fs.readFileSync(SRC, 'utf8');
  fs.mkdirSync(EXP, { recursive: true });
  fs.writeFileSync(path.join(EXP, 'nomath.html'), stripMath(orig));
  fs.writeFileSync(path.join(EXP, 'noads.html'), stripAds(orig));
  fs.writeFileSync(path.join(EXP, 'neither.html'), stripAds(stripMath(orig)));

  const cases = [
    ['ORIGINAL', '/jee/maths/limits'],
    ['NO MATH JS', '/_exp/nomath.html'],
    ['NO ADS', '/_exp/noads.html'],
    ['NEITHER', '/_exp/neither.html']
  ];

  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const out = [];
  out.push('variant,score,tbt_ms,style_layout_ms,script_eval_ms,lcp_ms,bytes');
  for (const [label, u] of cases) {
    const r = await lighthouse(BASE + u, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
    const a = r.lhr.audits;
    const mw = (a['mainthread-work-breakdown'] && a['mainthread-work-breakdown'].details && a['mainthread-work-breakdown'].details.items) || [];
    const get = name => { const it = mw.find(x => String(x.groupLabel).toLowerCase().indexOf(name) !== -1); return it ? Math.round(it.duration) : 0; };
    const row = [label,
      Math.round(r.lhr.categories.performance.score * 100),
      Math.round(a['total-blocking-time'].numericValue),
      get('style'), get('script evaluation'),
      Math.round(a['largest-contentful-paint'].numericValue),
      Math.round(a['total-byte-weight'].numericValue)];
    out.push(row.join(','));
    console.log(row.join(','));
  }
  await chrome.kill();
  fs.rmSync(EXP, { recursive: true, force: true });
  const dir = path.join(ROOT, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'experiment.csv'), out.join('\n') + '\n');
  console.log('temp variants removed: ' + (!fs.existsSync(EXP)));
})();
