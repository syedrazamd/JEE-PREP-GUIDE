const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SUBJECTS = ['physics', 'chemistry', 'maths'];

function stripTags(s) {
  return String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function decodeEntities(s) {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function titleFromSlug(slug) {
  return slug.split('-').map(function (w) {
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
}

function extractCard(html, slug) {
  let title = '';
  const heroH1 = /<section id="hero"[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  if (heroH1) {
    title = stripTags(heroH1[1].replace(/<span[\s\S]*?<\/span>/g, ''));
  }
  if (!title) {
    const t = stripTags((/<title>([\s\S]*?)<\/title>/.exec(html) || [, ''])[1]);
    title = t.split('|')[0].replace(/\s+for\s+JEE[\s\S]*$/i, '').replace(/\s+JEE\s+Notes\s*$/i, '').replace(/\s+Class\s+\d+[\s\S]*$/i, '').trim();
  }
  if (!title || title === 'JEE Prep Guide' || title.length > 60) title = titleFromSlug(slug);
  const metaDescription = decodeEntities((/<meta name="description" content="([\s\S]*?)"/.exec(html) || [, ''])[1]);
  return { slug: slug, title: decodeEntities(title), blurb: metaDescription };
}

function parseIndexCards(indexHtml) {
  const cards = [];
  const re = /<a href="\.\/([a-z0-9-]+)\.html" class="card p-5 group">([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(indexHtml))) {
    const slug = m[1];
    const inner = m[2];
    const num = stripTags((/<span class="ch-rail">([\s\S]*?)<\/span>/.exec(inner) || [, ''])[1]);
    const readTime = stripTags((/<span class="ch-rail text-ink-muted">([\s\S]*?)<\/span>/.exec(inner) || [, ''])[1]);
    const title = decodeEntities(stripTags((/<p class="text-lg font-bold[^"]*">([\s\S]*?)<\/p>/.exec(inner) || [, ''])[1]));
    const blurb = decodeEntities(stripTags((/<p class="text-sm text-ink-muted flex-1">([\s\S]*?)<\/p>/.exec(inner) || [, ''])[1]));
    if (!slug) continue;
    cards.push({ slug: slug, title: title || titleFromSlug(slug), blurb: blurb, metaDescription: blurb, num: num, readTime: readTime });
  }
  return cards;
}

const out = {};
for (const subject of SUBJECTS) {
  const dir = path.join(ROOT, 'jee', subject);
  let chapters = [];
  const indexPath = path.join(dir, 'index.html');
  if (fs.existsSync(indexPath)) {
    chapters = parseIndexCards(fs.readFileSync(indexPath, 'utf8'));
  }
  if (!chapters.length && fs.existsSync(dir)) {
    const files = fs.readdirSync(dir).filter(function (f) {
      return f.endsWith('.html') && f !== 'index.html';
    }).sort();
    for (const f of files) {
      const slug = f.replace(/\.html$/, '');
      chapters.push(extractCard(fs.readFileSync(path.join(dir, f), 'utf8'), slug));
    }
  }
  out[subject] = chapters;
}

const outputPath = path.join(ROOT, 'data', 'chapters.json');
fs.writeFileSync(outputPath, JSON.stringify(out, null, 2));
console.log('Wrote ' + outputPath);
SUBJECTS.forEach(function (s) {
  console.log('  ' + s + ': ' + out[s].length + ' chapters');
});
