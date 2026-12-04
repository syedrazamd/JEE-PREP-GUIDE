const http = require('http');
const PORT = process.env.PORT || 8888;
const cases = [
  ['/', 200, null],
  ['/index.html', 301, '/'],
  ['/jee/physics/kinematics', 200, null],
  ['/jee/physics/kinematics.html', 301, '/jee/physics/kinematics'],
  ['/jee/physics/kinematics/', 301, '/jee/physics/kinematics'],
  ['/JEE/PHYSICS/kinematics.html', 301, '/jee/physics/kinematics'],
  ['/JEE/PHYSICS/kinematics', 301, '/jee/physics/kinematics'],
  ['/blog', 200, null],
  ['/blog/', 301, '/blog'],
  ['/blog.html', 301, '/blog'],
  ['/blog/index.html', 301, '/blog'],
  ['/jee', 301, '/'],
  ['/jee/', 301, '/'],
  ['/jee/physics', 200, null],
  ['/jee/physics/', 301, '/jee/physics'],
  ['/jee/physics/index.html', 301, '/jee/physics'],
  ['/about-us', 200, null],
  ['/about-us.html', 301, '/about-us'],
  ['/ads.txt', 200, null],
  ['/robots.txt', 200, null],
  ['/sitemap.xml', 200, null],
  ['/jee/assets/css/notes-physics.css', 200, null],
  ['/this-page-does-not-exist', 404, null]
];

function check(p) {
  return new Promise(resolve => {
    http.get({ host: 'localhost', port: PORT, path: p }, res => {
      res.resume();
      resolve({ status: res.statusCode, location: res.headers.location || null });
    }).on('error', e => resolve({ status: 'ERR', location: e.message }));
  });
}

(async () => {
  let fail = 0;
  for (const [p, wantStatus, wantLoc] of cases) {
    const r = await check(p);
    let ok = r.status === wantStatus;
    if (ok && wantLoc !== null) ok = r.location === wantLoc;
    if (!ok) fail++;
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + p + '  -> ' + r.status +
      (r.location ? '  Location: ' + r.location : '') +
      (ok ? '' : '   EXPECTED ' + wantStatus + (wantLoc ? ' ' + wantLoc : '')));
  }
  console.log('\n' + (cases.length - fail) + '/' + cases.length + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
