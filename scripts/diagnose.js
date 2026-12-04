const fs = require('fs');
const path = require('path');
const PORT = process.env.PORT || 8888;
const BASE = 'http://localhost:' + PORT;
const URLS = ['/jee/maths/limits', '/jee/physics/wave-optics', '/jee/physics/kinematics', '/'];

(async () => {
  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const out = [];
  for (const u of URLS) {
    const r = await lighthouse(BASE + u, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
    const a = r.lhr.audits;
    out.push('===== ' + u + ' =====');
    out.push('score ' + Math.round(r.lhr.categories.performance.score * 100) + '  TBT ' + Math.round(a['total-blocking-time'].numericValue) + 'ms');
    const bt = a['bootup-time'];
    if (bt && bt.details && bt.details.items) {
      out.push('-- JS CPU by script --');
      bt.details.items.slice(0, 12).forEach(it => out.push('  total ' + Math.round(it.total) + 'ms  scripting ' + Math.round(it.scripting) + 'ms  ' + it.url));
    }
    const mw = a['mainthread-work-breakdown'];
    if (mw && mw.details && mw.details.items) {
      out.push('-- main thread by category --');
      mw.details.items.forEach(it => out.push('  ' + Math.round(it.duration) + 'ms  ' + it.groupLabel));
    }
    const ls = a['layout-shifts'] || a['cumulative-layout-shift'];
    if (ls && ls.details && ls.details.items && ls.details.items.length) {
      out.push('-- layout shifts --');
      ls.details.items.slice(0, 6).forEach(it => out.push('  ' + JSON.stringify(it).slice(0, 300)));
    }
    const rb = a['render-blocking-resources'];
    if (rb && rb.details && rb.details.items && rb.details.items.length) {
      out.push('-- render blocking --');
      rb.details.items.forEach(it => out.push('  ' + Math.round(it.wastedMs || 0) + 'ms  ' + it.url));
    }
    const net = a['network-requests'];
    if (net && net.details && net.details.items) {
      const big = net.details.items.slice().sort((x, y) => (y.transferSize || 0) - (x.transferSize || 0)).slice(0, 6);
      out.push('-- 6 largest requests --');
      big.forEach(it => out.push('  ' + ((it.transferSize || 0) / 1024).toFixed(0) + 'KB  ' + it.url));
    }
    out.push('END');
  }
  await chrome.kill();
  const dir = path.join(__dirname, '..', 'reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'diagnose.txt'), out.join('\n') + '\n');
  console.log(out.join('\n'));
})();
