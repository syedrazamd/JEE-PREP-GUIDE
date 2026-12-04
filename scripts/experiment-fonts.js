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
function localCss(h) {
  h = h.replace(/<style>[^<]*KaTeX_AMS[\s\S]*?<\/style>/i, '');
  h = h.replace(/<link\b[^>]*rel="preload"[^>]*katex\.min\.css[^>]*>/i,
    '<link rel="stylesheet" href="/_exp/katex.min.css">');
  const pre = ['KaTeX_Main-Regular', 'KaTeX_Math-Italic', 'KaTeX_AMS-Regular', 'KaTeX_Size1-Regular']
    .map(f => '<link rel="preload" as="font" type="font/woff2" href="/_exp/fonts/' + f + '.woff2" crossorigin>').join('\n');
  return h.replace('</head>', pre + '\n</head>');
}
function localInter(h) {
  h = h.replace(/<link\b[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>/gi, '');
  const css = "<style>@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url(/assets/fonts/inter-latin.woff2) format('woff2')}@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:100 800;font-display:swap;src:url(/assets/fonts/jetbrains-latin.woff2) format('woff2')}</style>";
  const pre = '<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/inter-latin.woff2" crossorigin>';
  return h.replace('</head>', css + '\n' + pre + '\n</head>');
}
function addCV(h) {
  return h.replace('</head>', '<style>main>section{content-visibility:auto;contain-intrinsic-size:auto 800px}</style>\n</head>');
}
function deferAds(h) {
  h = h.replace(/<script\b[^>]*src=["'][^"']*googlesyndication[^"']*["'][^>]*>\s*<\/script>/gi, '');
  const loader = `<script>
(function () {
  function loadAdsense() {
    if (window.__adsLoaded) return;
    window.__adsLoaded = true;
    var s = document.createElement('script');
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6638196555392555';
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = function() {
      document.querySelectorAll('ins.adsbygoogle').forEach(function(ins) {
        if (!ins.dataset.adsbygoogleStatus) {
          try { (adsbygoogle = window.adsbygoogle || []).push({}); } catch(e) {}
        }
      });
    };
    document.head.appendChild(s);
  }
  ['scroll','mousemove','touchstart','keydown'].forEach(function (evt) {
    window.addEventListener(evt, loadAdsense, { once: true, passive: true });
  });
  window.addEventListener('load', function () { setTimeout(loadAdsense, 8000); });
})();
</script>`;
  return h.replace('</body>', loader + '\n</body>');
}

(async () => {
  const orig = fs.readFileSync(SRC, 'utf8');
  fs.mkdirSync(EXP, { recursive: true });
  fs.copyFileSync(path.join(KATEX, 'katex.min.css'), path.join(EXP, 'katex.min.css'));
  copyDir(path.join(KATEX, 'fonts'), path.join(EXP, 'fonts'));
  const local = localCss(orig);
  const li = localInter(local);
  const licv = addCV(li);
  fs.writeFileSync(path.join(EXP, 'local.html'), local);
  fs.writeFileSync(path.join(EXP, 'localinter.html'), li);
  fs.writeFileSync(path.join(EXP, 'localintercv.html'), licv);
  fs.writeFileSync(path.join(EXP, 'localintercvdefer.html'), deferAds(licv));

  const cases = [
    ['LOCAL', '/_exp/local.html'],
    ['LOCAL + INTER', '/_exp/localinter.html'],
    ['LOCAL + INTER + CV', '/_exp/localintercv.html'],
    ['LOCAL + INTER + CV + DEFER ADS', '/_exp/localintercvdefer.html']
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
    if (a['cumulative-layout-shift'].numericValue > 0.005) {
      const ls = (a['layout-shifts'] && a['layout-shifts'].details && a['layout-shifts'].details.items) || [];
      ls.slice(0, 2).forEach(it => {
        const n = it.node || {};
        console.log('  SHIFT ' + (it.score || 0).toFixed(3) + '  ' + String(n.snippet || n.nodeLabel || '').slice(0, 140));
      });
    }
  }
  await chrome.kill();
  fs.rmSync(EXP, { recursive: true, force: true });
  const dir = path.join(ROOT, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'experiment-fonts.csv'), out.join('\n') + '\n');
  console.log('temp variants removed: ' + (!fs.existsSync(EXP)));
})();
