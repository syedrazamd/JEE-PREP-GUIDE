const fs = require('fs');
const path = require('path');
const { extract } = require('./extract-chapter');

const ROOT = path.join(__dirname, '..');
const SUBJECTS = ['physics', 'chemistry', 'maths'];
const args = process.argv.slice(2);
const write = args.includes('--write');

let ok = 0, skipped = 0;

for (const subject of SUBJECTS) {
  const dir = path.join(ROOT, 'jee', subject);
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html') && f !== 'index.html').sort();
  for (const f of files) {
    const slug = f.replace(/\.html$/, '');
    let data;
    try {
      data = extract(path.join(dir, f), subject, slug);
    } catch (e) {
      console.log('ERROR ' + subject + '/' + slug + ': ' + e.message);
      skipped++;
      continue;
    }
    const textLen = data.sections.reduce((a, s) => a + s.html.length, 0);
    const healthy = data.hero.heading && data.sections.length >= 1 && textLen >= 1500;
    if (!healthy) {
      console.log('SKIP  ' + subject + '/' + slug + ' (hero="' + (data.hero.heading || '') + '", sections=' + data.sections.length + ', len=' + textLen + ')');
      skipped++;
      continue;
    }
    ok++;
    if (write) {
      const out = path.join(ROOT, 'data', subject, slug + '.json');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(data, null, 2));
    }
  }
}

console.log('\n' + (write ? 'WROTE' : 'DRY RUN') + ': ' + ok + ' healthy, ' + skipped + ' skipped');
if (!write) console.log('Re-run with --write to generate JSON files.');
