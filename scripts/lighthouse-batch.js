const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'reports');
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
const ALL = process.argv.includes('--all');

const chapters = require('../data/chapters.json');
const blog = require('../data/blog.json');

const allUrls = ['/'];
['about-us','contact-us','privacy-policy','terms-and-conditions'].forEach(s => allUrls.push('/' + s));
allUrls.push('/blog');
blog.posts.forEach(p => allUrls.push('/blog/' + p.slug));
Object.keys(chapters).forEach(sub => {
  allUrls.push('/jee/' + sub);
  chapters[sub].forEach(c => allUrls.push('/jee/' + sub + '/' + c.slug));
});

const SAMPLE = ['/', '/jee/physics', '/jee/chemistry', '/jee/maths', '/blog',
  '/blog/icai-results-2026', '/about-us', '/jee/physics/kinematics',
  '/jee/physics/wave-optics', '/jee/chemistry/surface-chemistry',
  '/jee/chemistry/chemical-kinetics', '/jee/maths/limits'];

const urls = ALL ? allUrls : SAMPLE.filter(u => allUrls.includes(u));

function ping() {
  return new Promise(r => {
    http.get(BASE + '/', res => { res.resume(); r(res.statusCode === 200); })
      .on('error', () => r(false));
  });
}
const num = (a, k) => (a[k] && typeof a[k].numericValue === 'number') ? a[k].numericValue : 0;
const r2 = n => Math.round(n * 100) / 100;

(async () => {
  if (!await ping()) { console.error('Local server not running. Start: node scripts/serve-local.js'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const rows = [['url','score','lcp_ms','cls','tbt_ms','fcp_ms','speed_index_ms','tti_ms','bytes']];
  const opps = [];
  let i = 0;
  for (const u of urls) {
    i++;
    try {
      const res = await lighthouse(BASE + u, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
      const lhr = res.lhr, a = lhr.audits;
      const score = Math.round((lhr.categories.performance.score || 0) * 100);
      rows.push([u, score, Math.round(num(a,'largest-contentful-paint')), r2(num(a,'cumulative-layout-shift')),
        Math.round(num(a,'total-blocking-time')), Math.round(num(a,'first-contentful-paint')),
        Math.round(num(a,'speed-index')), Math.round(num(a,'interactive')), Math.round(num(a,'total-byte-weight'))]);
      const cand = ['render-blocking-resources','unused-javascript','modern-image-formats','uses-responsive-images','offscreen-images','unminified-javascript','uses-text-compression','uses-long-cache-ttl','duplicated-javascript','legacy-javascript'];
      const top = cand.map(k => a[k]).filter(x => x && x.details && typeof x.details.overallSavingsMs === 'number' && x.details.overallSavingsMs > 50)
        .sort((x,y) => y.details.overallSavingsMs - x.details.overallSavingsMs).slice(0,3)
        .map(x => x.id + '(' + Math.round(x.details.overallSavingsMs) + 'ms)');
      opps.push({ url: u, score, top });
      console.log('[' + i + '/' + urls.length + '] ' + score + '  ' + u);
    } catch (e) {
      rows.push([u, 'ERROR', 0, 0, 0, 0, 0, 0, 0]);
      console.log('[' + i + '/' + urls.length + '] ERROR ' + u + ' :: ' + e.message);
    }
  }
  await chrome.kill();
  fs.writeFileSync(path.join(OUT, 'lighthouse.csv'), rows.map(r => r.join(',')).join('\n') + '\n');
  const scored = rows.slice(1).filter(r => typeof r[1] === 'number');
  scored.sort((x,y) => x[1] - y[1]);
  const lines = [];
  lines.push('Pages measured: ' + scored.length + ' / ' + urls.length);
  if (scored.length) {
    lines.push('Average score: ' + Math.round(scored.reduce((s,r) => s + r[1], 0) / scored.length));
    lines.push('Median score: ' + scored[Math.floor(scored.length/2)][1]);
    lines.push('Below 90: ' + scored.filter(r => r[1] < 90).length);
    lines.push('LCP > 2500ms: ' + scored.filter(r => r[2] > 2500).length);
    lines.push('CLS > 0.1: ' + scored.filter(r => r[3] > 0.1).length);
    lines.push('TBT > 200ms: ' + scored.filter(r => r[4] > 200).length);
    lines.push('=== WORST 10 ===');
    scored.slice(0,10).forEach(r => lines.push('  ' + r[1] + '  LCP ' + r[2] + 'ms  CLS ' + r[3] + '  TBT ' + r[4] + 'ms  ' + (r[8]/1e6).toFixed(2) + 'MB  ' + r[0]));
    lines.push('=== TOP OPPORTUNITIES ===');
    opps.sort((x,y) => x.score - y.score).slice(0,10).forEach(o => lines.push('  ' + o.url + ' -> ' + (o.top.join(', ') || 'none')));
  }
  fs.writeFileSync(path.join(OUT, 'lighthouse-summary.txt'), lines.join('\n') + '\n');
  console.log('\n' + lines.join('\n'));
})();
