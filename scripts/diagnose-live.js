// scripts/diagnose-live.js — L10: real-browser diagnosis of live + local. DIAGNOSIS ONLY.
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'reports', 'live');
const BASE = (process.argv[2] || 'https://jeeprepguide.netlify.app').replace(/\/$/, '');
const PAGES = ['/', '/jee/physics', '/jee/chemistry', '/jee/maths', '/jee/physics/kinematics'];
const ASSETS = ['/favicon.ico', '/logo-header.webp', '/css/index.css', '/jee/assets/css/notes-physics.css', '/ads.txt', '/robots.txt', '/sitemap.xml', '/googlefb6ec2aca01096ba.html'];
const UTILS = ['hidden','grid','flex','max-w-7xl','text-4xl','font-extrabold','rounded-2xl','bg-surface-1','text-ink-muted','gap-6','py-16','px-4','border-hairline','md:grid-cols-3','lg:grid-cols-3'];

function getJSON(port, p) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port, path: p }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(new Error(d.slice(0, 200))); } });
    }).on('error', rej);
  });
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
      else if (m.method) this.handlers.forEach(h => h(m));
    });
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  on(fn) { this.handlers.push(fn); }
}
const PROBE = `(() => {
  const cs = getComputedStyle(document.body);
  const h1 = document.querySelector('h1');
  const sheets = [...document.styleSheets].map(s => { try { return (s.href||'inline') + ' rules=' + (s.cssRules ? s.cssRules.length : -1); } catch(e) { return (s.href||'inline') + ' rules=CORS'; } });
  const icons = [...document.querySelectorAll('link[rel*=icon]')].map(l => l.getAttribute('rel') + ' href=' + l.getAttribute('href') + ' type=' + (l.getAttribute('type')||'(none)'));
  const utils = ${JSON.stringify(UTILS)}.map(c => { const d = document.createElement('div'); d.className = c; document.body.appendChild(d); const s = getComputedStyle(d); const out = c + ' -> display:' + s.display + ' maxW:' + s.maxWidth + ' font:' + s.fontSize + '/' + s.fontWeight + ' bg:' + s.backgroundColor + ' color:' + s.color + ' padT:' + s.paddingTop + ' gap:' + s.gap + ' radius:' + s.borderRadius; d.remove(); return out; });
  return {
    title: document.title,
    bodyBg: cs.backgroundColor, bodyColor: cs.color, bodyFont: cs.fontFamily,
    h1FontSize: h1 ? getComputedStyle(h1).fontSize : null,
    h1Text: h1 ? h1.textContent.trim().slice(0, 70) : null,
    textLength: document.body.innerText.length,
    looks404: /page not found|404|cannot get/i.test(document.body.innerText.slice(0, 400)),
    sheets, icons, utils,
    adsIns: document.querySelectorAll('ins.adsbygoogle').length,
    adSlots: [...document.querySelectorAll('ins.adsbygoogle')].map(i => (i.getAttribute('data-ad-slot')||'?') + ':' + (i.dataset.adsbygoogleStatus || 'unfilled'))
  };
})()`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const report = { base: BASE, assets: [], pages: [] };

  console.log('=== ASSET STATUS: ' + BASE + ' ===');
  for (const a of ASSETS) {
    try {
      const r = await fetch(BASE + a, { redirect: 'manual' });
      const len = r.headers.get('content-length') || '?';
      const ct = r.headers.get('content-type') || '?';
      const line = a + ' -> ' + r.status + '  type=' + ct + '  bytes=' + len;
      console.log(line); report.assets.push(line);
    } catch (e) { const line = a + ' -> FETCH ERROR ' + e.message; console.log(line); report.assets.push(line); }
  }

  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  const list = await getJSON(chrome.port, '/json/list');
  const target = list.find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  const cdp = new CDP(ws);

  let reqs = new Map(), responses = [], failed = [], consoleErrors = [];
  let loadResolve = null;
  cdp.on(m => {
    const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent') reqs.set(p.requestId, p.request.url);
    if (m.method === 'Network.responseReceived') responses.push({ url: p.response.url, status: p.response.status, type: p.type, mime: p.response.mimeType });
    if (m.method === 'Network.loadingFailed') failed.push((reqs.get(p.requestId) || p.requestId) + ' :: ' + p.errorText);
    if (m.method === 'Runtime.exceptionThrown') consoleErrors.push('EXCEPTION ' + ((p.exceptionDetails && (p.exceptionDetails.text + ' ' + JSON.stringify(p.exceptionDetails.exception && p.exceptionDetails.exception.description || ''))) || '').slice(0, 300));
    if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') consoleErrors.push('CONSOLE ' + (p.args || []).map(a => a.value || a.description || a.type).join(' ').slice(0, 300));
    if (m.method === 'Log.entryAdded' && p.entry && p.entry.level === 'error') consoleErrors.push('LOG ' + (p.entry.text || '').slice(0, 300) + ' ' + (p.entry.url || ''));
    if (m.method === 'Page.loadEventFired' && loadResolve) { const r = loadResolve; loadResolve = null; r(); }
  });
  await cdp.send('Page.enable'); await cdp.send('Network.enable'); await cdp.send('Runtime.enable'); await cdp.send('Log.enable');

  for (const u of PAGES) {
    reqs = new Map(); responses = []; failed = []; consoleErrors = [];
    const loaded = new Promise(res => { loadResolve = res; setTimeout(res, 20000); });
    await cdp.send('Page.navigate', { url: BASE + u });
    await loaded;
    await new Promise(r => setTimeout(r, 3500));
    const ev = await cdp.send('Runtime.evaluate', { expression: PROBE, returnByValue: true });
    const probe = ev.result && ev.result.value || { error: JSON.stringify(ev).slice(0, 300) };
    const bad = responses.filter(r => r.status >= 400);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(OUT, u.replace(/\//g, '_').replace(/^_/, 'root_') + '.png');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));

    console.log('\n=== PAGE ' + u + ' ===');
    console.log('title: ' + probe.title);
    console.log('looks404: ' + probe.looks404 + ' | textLength: ' + probe.textLength);
    console.log('body bg: ' + probe.bodyBg + ' | color: ' + probe.bodyColor + ' | font: ' + probe.bodyFont);
    console.log('h1 fontSize: ' + probe.h1FontSize + ' | h1: ' + probe.h1Text);
    console.log('stylesheets: ' + JSON.stringify(probe.sheets));
    console.log('favicon links: ' + JSON.stringify(probe.icons));
    console.log('ads ins: ' + probe.adsIns + ' | slots: ' + JSON.stringify(probe.adSlots));
    console.log('-- HTTP >=400 (' + bad.length + ') --'); bad.forEach(b => console.log('  ' + b.status + ' ' + b.url));
    console.log('-- FAILED REQUESTS (' + failed.length + ') --'); failed.forEach(f => console.log('  ' + f));
    console.log('-- CONSOLE/PAGE ERRORS (' + consoleErrors.length + ') --'); consoleErrors.slice(0, 12).forEach(e => console.log('  ' + e));
    console.log('-- UTILITY CSS RESOLUTION --'); (probe.utils || []).forEach(x => console.log('  ' + x));
    console.log('screenshot: ' + path.relative(ROOT, file));
    report.pages.push({ url: u, probe, bad, failed, consoleErrors });
  }

  fs.writeFileSync(path.join(OUT, 'diagnosis-' + (BASE.includes('localhost') ? 'local' : 'live') + '.json'), JSON.stringify(report, null, 2));
  ws.close(); await chrome.kill();
  console.log('\nreport written to reports/live/');
  process.exit(0);
})().catch(e => { console.error('FATAL ' + e.stack); process.exit(1); });
