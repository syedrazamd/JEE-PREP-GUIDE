const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EXP = path.join(DIST, '_exp');
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
const SRC = path.join(DIST, 'jee', 'maths', 'limits.html');
const KATEX = path.join(ROOT, 'node_modules', 'katex', 'dist');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}
function blockOnly(h) {
  return h.replace(/<link\b([^>]*rel="preload"[^>]*katex\.min\.css[^>]*)>/i, (m, attrs) =>
    '<link' + attrs.replace(/rel="preload"/, 'rel="stylesheet"').replace(/as="style"/, '').replace(/onload="[^"]*"/, '') + '>');
}
function localCss(h) {
  h = h.replace(/<style>[^<]*KaTeX_AMS[\s\S]*?<\/style>/i, '');
  h = h.replace(/<link\b[^>]*rel="preload"[^>]*katex\.min\.css[^>]*>/i,
    '<link rel="stylesheet" href="/_exp/katex.min.css">');
  const pre = ['KaTeX_Main-Regular', 'KaTeX_Math-Italic', 'KaTeX_AMS-Regular', 'KaTeX_Size1-Regular']
    .map(f => '<link rel="preload" as="font" type="font/woff2" href="/_exp/fonts/' + f + '.woff2" crossorigin>').join('\n');
  return h.replace('</head>', pre + '\n</head>');
}
function addCV(h) {
  return h.replace('</head>', '<style>main>section{content-visibility:auto;contain-intrinsic-size:auto 800px}</style>\n</head>');
}
function stripAds(h) {
  h = h.replace(/<script\b[^>]*src=["'][^"']*googlesyndication[^"']*["'][^>]*>\s*<\/script>/gi, '');
  h = h.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, m => /adsbygoogle|loadAdsense/.test(m) ? '' : m);
  return h;
}

(async () => {
  const orig = fs.readFileSync(SRC, 'utf8');
  fs.mkdirSync(EXP, { recursive: true });
  fs.copyFileSync(path.join(KATEX, 'katex.min.css'), path.join(EXP, 'katex.min.css'));
  copyDir(path.join(KATEX, 'fonts'), path.join(EXP, 'fonts'));
  const local = localCss(orig);
  const cv = addCV(local);
  fs.writeFileSync(path.join(EXP, 'blockcss.html'), blockOnly(orig));
  fs.writeFileSync(path.join(EXP, 'localcss.html'), local);
  fs.writeFileSync(path.join(EXP, 'localcv.html'), cv);
  fs.writeFileSync(path.join(EXP, 'localcvnoads.html'), stripAds(cv));

  const cases = [
    ['ORIGINAL', '/jee/maths/limits'],
    ['BLOCK CSS CDN', '/_exp/blockcss.html'],
    ['LOCAL CSS+FONTS', '/_exp/localcss.html'],
    ['LOCAL + CV', '/_exp/localcv.html'],
    ['LOCAL + CV + NO ADS', '/_exp/localcvnoads.html']
  ];

  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const out = [];
  out.push('variant,score,tbt_ms,style_layout_ms,script_eval_ms,lcp_ms,cls,bytes');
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
      a['cumulative-layout-shift'].numericValue.toFixed(3),
      Math.round(a['total-byte-weight'].numericValue)];
    out.push(row.join(','));
    console.log(row.join(','));
  }
  await chrome.kill();
  fs.rmSync(EXP, { recursive: true, force: true });
  const dir = path.join(ROOT, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'experiment-css.csv'), out.join('\n') + '\n');
  console.log('temp variants removed: ' + (!fs.existsSync(EXP)));
})();
