// scripts/diagnose-home-cls.js — L7a: capture homepage CLS culprit elements. MEASUREMENT ONLY.
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
(async () => {
  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
  const r = await lighthouse(BASE + '/', { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
  await chrome.kill();
  const a = r.lhr.audits;
  console.log('homepage score: ' + Math.round(r.lhr.categories.performance.score * 100));
  console.log('homepage cls: ' + a['cumulative-layout-shift'].numericValue.toFixed(3));
  console.log('homepage lcp_ms: ' + Math.round(a['largest-contentful-paint'].numericValue));
  console.log('homepage tbt_ms: ' + Math.round(a['total-blocking-time'].numericValue));
  const ls = (a['layout-shifts'] && a['layout-shifts'].details && a['layout-shifts'].details.items) || [];
  console.log('=== LAYOUT SHIFTS (total ' + ls.length + ') ===');
  ls.forEach((it, i) => {
    const n = it.node || {};
    console.log('['+i+'] score=' + (it.score || 0).toFixed(4) + '  start=' + (it.startTime || 0) + '  snippet=' + String(n.snippet || n.nodeLabel || '(no node)').slice(0, 400));
  });
  const mw = (a['mainthread-work-breakdown'] && a['mainthread-work-breakdown'].details && a['mainthread-work-breakdown'].details.items) || [];
  console.log('=== MAIN-THREAD WORK ===');
  mw.slice(0, 6).forEach(w => console.log('  ' + Math.round(w.duration) + 'ms  ' + (w.groupLabel || '')));
})();
