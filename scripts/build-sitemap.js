// Regenerate sitemap.xml from data/site.json + data/chapters.json + data/blog.json
const fs = require('fs');
const site = require('../data/site.json');
const chapters = require('../data/chapters.json');
const blog = require('../data/blog.json');

const base = (site.url || 'https://jeeprepguide.netlify.app').replace(/\/$/, '');
const today = new Date().toISOString().slice(0, 10);

function entry(loc, opts) {
  opts = opts || {};
  let x = '  <url>\n    <loc>' + base + loc + '</loc>\n';
  x += '    <lastmod>' + (opts.mod || today) + '</lastmod>\n';
  if (opts.freq) x += '    <changefreq>' + opts.freq + '</changefreq>\n';
  if (opts.pri) x += '    <priority>' + opts.pri + '</priority>\n';
  return x + '  </url>\n';
}

let out = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

out += entry('/', { freq: 'daily', pri: '1.0' });
for (const slug of ['about-us', 'contact-us', 'privacy-policy', 'terms-and-conditions']) {
  out += entry('/' + slug, { freq: 'yearly', pri: '0.3' });
}
for (const subject of Object.keys(chapters)) {
  out += entry('/jee/' + subject, { freq: 'weekly', pri: '0.8' });
  for (const c of chapters[subject]) {
    const json = require('../data/' + subject + '/' + c.slug + '.json');
    const mod = json.dates && json.dates.modified ? String(json.dates.modified).slice(0, 10) : today;
    out += entry('/jee/' + subject + '/' + c.slug, { mod: mod, freq: 'monthly', pri: '0.7' });
  }
}
// phase-1 content pages: lastmod = the JSON "updated" date (never a hardcoded today).
const contentGate = require('./validate-content');
const CONTENT_SUFFIX = { formulas: 'formula-sheet', shortnotes: 'short-notes', pyq: 'pyq' };
for (const cf of contentGate.findContentFiles()) {
  if (cf.invalid) continue;
  const json = require('../data/' + cf.subject + '/' + cf.slug + '.' + cf.type + '.json');
  const mod = json.updated ? String(json.updated).slice(0, 10) : today;
  out += entry('/jee/' + cf.subject + '/' + cf.slug + '/' + CONTENT_SUFFIX[cf.type], { mod: mod, freq: 'monthly', pri: '0.7' });
}
out += entry('/blog', { freq: 'weekly', pri: '0.8' });
for (const p of blog.posts) {
  const mod = (p.modified || p.date || today).slice(0, 10);
  out += entry('/blog/' + p.slug, { mod: mod, freq: 'monthly', pri: '0.6' });
}
// phase-1 hubs: lastmod = max of children's "updated" dates (never hardcoded today).
const HUB_SUFFIX = { formulas: 'formula-sheets', shortnotes: 'short-notes', pyq: 'pyq' };
for (const [type, suffix] of Object.entries(HUB_SUFFIX)) {
  // master hub
  const masterItems = [];
  for (const subject of Object.keys(chapters)) {
    for (const c of chapters[subject]) {
      try {
        const json = require('../data/' + subject + '/' + c.slug + '.' + type + '.json');
        if (json.updated) masterItems.push(String(json.updated).slice(0, 10));
      } catch (e) {}
    }
  }
  if (masterItems.length) {
    masterItems.sort();
    out += entry('/' + suffix, { mod: masterItems[masterItems.length - 1], freq: 'monthly', pri: '0.8' });
  }
  // per-subject hubs
  for (const subject of Object.keys(chapters)) {
    const subjItems = [];
    for (const c of chapters[subject]) {
      try {
        const json = require('../data/' + subject + '/' + c.slug + '.' + type + '.json');
        if (json.updated) subjItems.push(String(json.updated).slice(0, 10));
      } catch (e) {}
    }
    if (subjItems.length) {
      subjItems.sort();
      out += entry('/jee/' + subject + '/' + suffix, { mod: subjItems[subjItems.length - 1], freq: 'monthly', pri: '0.7' });
    }
  }
}
out += '</urlset>\n';

fs.writeFileSync('sitemap.xml', out);
const count = (out.match(/<url>/g) || []).length;
console.log('sitemap.xml written:', count, 'urls,', base);
