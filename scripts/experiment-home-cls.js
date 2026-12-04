const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EXP = path.join(DIST, '_exp');
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
const SRC = path.join(DIST, 'index.html');

function stripClass(h, cls) {
  return h.replace(/<body\b([^>]*)\bclass=["']([^"']*)["']([^>]*)>/i, (m, a, c, b) => {
    const nc = c.split(/\s+/).filter(x => x && x !== cls).join(' ');
    return '<body' + a + (nc ? ' class="' + nc + '"' : '') + b + '>';
  });
}
function removeTicker(h) {
  return h.replace(/<div class="ticker-wrap[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/i, '');
}
function pauseTicker(h) {
  return h.replace('</head>', '<style>.ticker-track{animation:none !important;transform:none !important}</style>\n</head>');
}
function removeAnchorAd(h) {
  return h.replace(/<div id="anchor-ad"[\s\S]*?<\/div>\s*<\/div>/i, '');
}

(async () => {
  const orig = fs.readFileSync(SRC, 'utf8');
  fs.mkdirSync(EXP, { recursive: true });
  fs.writeFileSync(path.join(EXP, 'noanchor.html'), stripClass(orig, 'has-anchor-ad'));
  fs.writeFileSync(path.join(EXP, 'noticker.html'), removeTicker(orig));
  fs.writeFileSync(path.join(EXP, 'paused.html'), pauseTicker(orig));
  fs.writeFileSync(path.join(EXP, 'noad.html'), removeAnchorAd(orig));

  const cases = [
    ['ORIGINAL', '/'],
    ['NO has-anchor-ad CLASS', '/_exp/noanchor.html'],
    ['TICKER REMOVED', '/_exp/noticker.html'],
    ['TICKER PAUSED', '/_exp/paused.html'],
    ['ANCHOR AD REMOVED', '/_exp/noad.html']
  ];

  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const out = [];
  out.push('variant,score,cls,lcp_ms,tbt_ms,bytes');
  for (const [label, u] of cases) {
    const r = await lighthouse(BASE + u, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
    const a = r.lhr.audits;
    const row = [label,
      Math.round(r.lhr.categories.performance.score * 100),
      a['cumulative-layout-shift'].numericValue.toFixed(3),
      Math.round(a['largest-contentful-paint'].numericValue),
      Math.round(a['total-blocking-time'].numericValue),
      Math.round(a['total-byte-weight'].numericValue)];
    out.push(row.join(','));
    console.log(row.join(','));
  }
  await chrome.kill();
  fs.rmSync(EXP, { recursive: true, force: true });
  const dir = path.join(ROOT, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'experiment-home-cls.csv'), out.join('\n') + '\n');
  console.log('temp variants removed: ' + (!fs.existsSync(EXP)));
})();
