// scripts/build-ssg.js — renders views/ + data/ into flat dist/*.html for Netlify
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const { renderMath, renderMathProse, mathTotal } = require('./render-math');
const { extractHeroMedia, getChapterRelations, DEFAULT_BLOG_LINKS } = require('./seo-helpers');
// phase-1 content gate: validates data/*/*.formulas.json, *.shortnotes.json,
// *.pyq.json on require; exits(1) with [CONTENT-ERROR] lines on any problem.
const contentGate = require('./validate-content');

// phase-1: map of "subject/slug" -> { formulas, shortnotes, pyq } for the
// content JSON files that exist on disk (drives tabs, pages, sitemap, hubs).
const contentMap = {};
for (const cf of contentGate.findContentFiles()) {
  if (cf.invalid) continue; // never render .INVALID.json test fixtures
  const key = cf.subject + '/' + cf.slug;
  if (!contentMap[key]) contentMap[key] = {};
  contentMap[key][cf.type] = true;
}

// phase-1: evergreen titles, meta descriptions and keywords for the content pages.
// Titles/meta carry NO year (evergreen). Meta is one sentence, 140-160 chars.
const CONTENT_TYPES = {
  formulas: { view: 'formula-sheet', suffix: 'formula-sheet', pageKind: 'formula' },
  shortnotes: { view: 'short-notes', suffix: 'short-notes', pageKind: 'shortnotes' },
  pyq: { view: 'pyq', suffix: 'pyq', pageKind: 'pyq' }
};
function contentTitle(type, ct, subject) {
  const subj = subject === 'maths' ? 'Mathematics' : (subject.charAt(0).toUpperCase() + subject.slice(1));
  if (type === 'formulas') return ct + ' Formula Sheet — ' + subj + ' | JEE Prep Guide';
  if (type === 'shortnotes') return ct + ' Short Notes — ' + subj + ' | JEE Prep Guide';
  return ct + ' PYQs — ' + subj + ' | JEE Prep Guide';
}
function contentMeta(type, ct, subject) {
  const subj = subject === 'maths' ? 'Mathematics' : (subject.charAt(0).toUpperCase() + subject.slice(1));
  if (type === 'formulas') return 'Free ' + ct + ' formula sheet for JEE — ' + subj + '.';
  if (type === 'shortnotes') return 'Free ' + ct + ' short notes for JEE — ' + subj + '.';
  return 'Free ' + ct + ' PYQs for JEE — ' + subj + '.';
}
function contentKeywords(type, ct, chapterData) {
  const base = String((chapterData && chapterData.keywords) || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5);
  let prefix;
  if (type === 'formulas') prefix = [ct + ' formula sheet', ct + ' formulas JEE', ct + ' formula list'];
  else if (type === 'shortnotes') prefix = [ct + ' short notes', ct + ' revision notes JEE', ct + ' quick revision'];
  else prefix = [ct + ' PYQs', ct + ' practice questions', ct + ' questions with solutions'];
  return prefix.concat(base).join(', ');
}
// Strip KaTeX/HTML to plain text for Quiz schema (schema.org requires plain strings).
function stripToPlain(html) {
  if (!html) return '';
  return String(html)
    .replace(/\\\(|\\\)|\\\[|\\\]|\\\$/g, '')
    .replace(/\$/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

// phase-1 hub types: type -> { suffix (URL segment), label (display) }
const HUB_TYPES = [
  { type: 'formulas', suffix: 'formula-sheets', label: 'Formula Sheets' },
  { type: 'shortnotes', suffix: 'short-notes', label: 'Short Notes' },
  { type: 'pyq', suffix: 'pyq', label: 'PYQs' }
];
function subjLabel(s) { if (!s) return ''; return s === 'maths' ? 'Mathematics' : (s.charAt(0).toUpperCase() + s.slice(1)); }
function hubTitle(ht, subject) {
  const all = ' — All Chapters | Physics, Chemistry, Maths';
  if (!subject) return 'JEE ' + ht.label + all;
  return 'JEE ' + subjLabel(subject) + ' ' + ht.label;
}
function hubMeta(ht, subject, count) {
  const what = ht.label.toLowerCase();
  const who = subject ? subjLabel(subject) + ' chapters' : 'Physics, Chemistry and Maths';
  return count + ' JEE ' + who + ' ' + what + ' — free chapter-wise ' + what + ' for JEE Main & Advanced.';
}
function hubKeywords(ht, subject) {
  const base = ['JEE', ht.label, subjLabel(subject || 'all'), 'jee ' + (subject || 'all chapters')];
  return base.join(', ');
}
// Render the LaTeX fields of a content JSON in place (build-time KaTeX only).
function renderContentMath(d, type) {
  if (type === 'formulas') {
    (d.groups || []).forEach(g => (g.formulas || []).forEach(f => { 
      f.rendered = renderMath('\\[' + f.latex + '\\]');
      if (f.useWhen) f.renderedUseWhen = renderMathProse(f.useWhen);
    }));
  } else if (type === 'shortnotes') {
    (d.sections || []).forEach(s => { 
      s.renderedFormulas = (s.formulas || []).map(x => renderMath(x));
      if (s.points) s.renderedPoints = s.points.map(p => renderMathProse(p));
    });
  } else if (type === 'pyq') {
    (d.questions || []).forEach(q => {
      q.rQuestion = renderMath(q.question);
      q.rOptions = (q.options || []).map(o => renderMath(o));
      q.rSolution = renderMath(q.solution);
      q.plainQuestion = stripToPlain(q.question);
      q.plainOptions = (q.options || []).map(stripToPlain);
      q.plainSolution = stripToPlain(q.solution);
    });
  }
}

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const VIEWS = path.join(ROOT, 'views');

const site = require('../data/site.json');
const chapters = require('../data/chapters.json');
const blog = require('../data/blog.json');
const home = require('../data/home.json');

const DEFAULTS = {
  siteUrl: site.url, canonical: '/', title: '', metaDescription: '', keywords: '',
  subject: '', chapter: '', faqs: [], related: [], pageKind: '', currentPath: '/',
  publishedTime: '', modifiedTime: '', heroMobileImage: '', heroDesktopImage: '', light: false
};

const redirects = new Set();
const pages = [];
const rewrites = [];
// Netlify normalizes trailing slashes before matching rules, so a rule like
// "/foo/ -> /foo" would match a request for "/foo" and redirect it to itself
// forever. Treat such rules as no-ops to prevent redirect loops.
function addRedirect(from, to) {
  const norm = s => (s === '/' ? '/' : s.replace(/\/+$/, ''));
  if (norm(from) === norm(to)) return;
  redirects.add(`${from}  ${to}  301!`);
}

function render(view, locals) {
  const file = path.join(VIEWS, view + '.ejs');
  const tpl = fs.readFileSync(file, 'utf8');
  const data = Object.assign({}, DEFAULTS, locals);
  const autoFilled = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const html = ejs.render(tpl, data, { filename: file });
      if (autoFilled.length) console.warn('[AUTO-DEFAULT] ' + view + ' -> ' + autoFilled.join(', '));
      return html;
    } catch (e) {
      const msg = String(e && e.message || '');
      const m = /([A-Za-z_$][\w$]*) is not defined/.exec(msg);
      if (m && !Object.prototype.hasOwnProperty.call(data, m[1])) {
        data[m[1]] = [];
        autoFilled.push(m[1]);
        continue;
      }
      throw e;
    }
  }
  throw new Error('Too many missing locals in ' + view);
}

function writePage(urlPath, html) {
  const rel = urlPath === '/' ? 'index.html' : urlPath.slice(1) + '.html';
  const dest = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  pages.push(urlPath);
  if (urlPath !== '/') rewrites.push(`${urlPath}  ${urlPath}.html  200`);
  if (urlPath === '/') addRedirect('/index.html', '/');
  // Note: do NOT add "urlPath + '/'" -> urlPath here. Netlify normalizes
  // trailing slashes, so that rule self-redirects and causes an infinite loop.
  // Netlify's pretty-URL handling already 301s "/foo/" to "/foo".
  else addRedirect(urlPath + '.html', urlPath);
}

function buildPages() {
  writePage('/', render('home', { home, site, currentPath: '/' }));

  for (const slug of ['about-us', 'contact-us', 'privacy-policy', 'terms-and-conditions']) {
    const page = require(`../data/legal/${slug}.json`);
    writePage('/' + slug, render('legal', { page, pageSlug: slug, site, currentPath: '/' + slug }));
  }

  const posts = blog.posts;
  const categories = [...new Set(posts.map(p => p.category).filter(Boolean))];
  writePage('/blog', render('blog', { posts, categories, site, currentPath: '/blog' }));
  for (const post of posts) {
    let main = post.title, accent = '';
    const cut = post.title.search(/[:|]/);
    if (cut > 8) {
      main = post.title.slice(0, cut).trim().replace(/,$/, '');
      accent = post.title.slice(cut + 1).trim();
    }
    const related = posts
      .filter(p => p.slug !== post.slug)
      .slice(0, 4)
      .map(p => { const c = Object.assign({}, p); delete c.content; return c; });
    post.content = renderMath(post.content);
    const heroMedia = extractHeroMedia(post.content, post.slug, 'blog');
    writePage('/blog/' + post.slug, render('post', {
      post, related, heading: { main: main, accent: accent }, site,
      heroMedia, currentPath: '/blog/' + post.slug
    }));
  }

  for (const subject of Object.keys(chapters)) {
    const idx = path.join(ROOT, 'data', subject, 'index.json');
    const indexData = fs.existsSync(idx) ? require(idx) : null;
    // phase-1: pre-compute which content pages exist for each chapter (single
    // source of truth — same map that drives pages, tabs and hubs).
    // phase-1: attach content availability to each chapter (single source of
    // truth — same map that drives pages, tabs and hubs).
    const chaptersWithContent = chapters[subject].map(function (c) {
      return Object.assign({}, c, { contentAvail: contentMap[subject + '/' + c.slug] || {} });
    });
    writePage('/jee/' + subject, render('subject', {
      subject, chapters: chaptersWithContent, indexData, site, currentPath: '/jee/' + subject
    }));
    addRedirect('/jee/' + subject + '/index.html', '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase(), '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase() + '/index.html', '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase() + '/', '/jee/' + subject);
    for (const c of chapters[subject]) {
      const data = require(`../data/${subject}/${c.slug}.json`);
      data.sections.forEach(s => { s.html = renderMath(s.html); });
      if (data.hero && data.hero.subheading) data.hero.subheading = renderMathProse(data.hero.subheading);
      if (data.toc) data.toc.forEach(t => { if (t.label) t.label = renderMathProse(t.label); });
      const heroMedia = extractHeroMedia(data.sections, c.slug, subject);
      const relations = getChapterRelations(subject, c.slug, chapters);
      const p = '/jee/' + subject + '/' + c.slug;
      const contentAvail = contentMap[subject + '/' + c.slug] || {};
      writePage(p, render('chapter', {
        data, site, heroMedia, relations, blogLinks: DEFAULT_BLOG_LINKS, currentPath: p,
        chapterTabs: { base: p, available: contentAvail }
      }));
      // phase-1 content pages: formula-sheet / short-notes / pyq (only if the
      // JSON file exists and passed validation).
      const ct = (data.hero && data.hero.heading) || c.title;
      for (const type of ['formulas', 'shortnotes', 'pyq']) {
        if (!contentAvail[type]) continue;
        const meta = CONTENT_TYPES[type];
        const cdata = require(`../data/${subject}/${c.slug}.${type}.json`);
        renderContentMath(cdata, type);
        if (cdata.faqs) cdata.faqs.forEach(f => { if (f.a) f.renderedA = renderMathProse(f.a); });
        const url = p + '/' + meta.suffix;
        const iso = (cdata.updated || '') + 'T00:00:00+05:30';
        writePage(url, render(meta.view, {
          data: cdata, site, heroMedia, relations, blogLinks: DEFAULT_BLOG_LINKS,
          currentPath: url, subject, chapter: c.slug, chapterTitle: ct,
          pageKind: meta.pageKind,
          title: contentTitle(type, ct, subject),
          metaDescription: contentMeta(type, ct, subject),
          keywords: contentKeywords(type, ct, data),
          canonical: url,
          faqs: cdata.faqs || [],
          publishedTime: iso, modifiedTime: iso,
          chapterTabs: { base: p, available: contentAvail }
        }));
      }
      const UP = subject.toUpperCase();
      addRedirect(`/JEE/${UP}/${c.slug}.html`, p);
      addRedirect(`/JEE/${UP}/${c.slug}`, p);
    }
  }

  // phase-1 hubs: master + per-subject, only when >=1 item exists.
  for (const ht of HUB_TYPES) {
    // per-subject hubs
    for (const subject of Object.keys(chapters)) {
      const items = chapters[subject]
        .filter(function (c) { return contentMap[subject + '/' + c.slug] && contentMap[subject + '/' + c.slug][ht.type]; })
        .map(function (c) { return { subject: subject, slug: c.slug, title: c.title, url: '/jee/' + subject + '/' + c.slug + '/' + CONTENT_TYPES[ht.type].suffix }; });
      if (items.length === 0) continue;
      const hubUrl = '/jee/' + subject + '/' + ht.suffix;
      let hubData = { sections: [], faqs: [] };
      try { hubData = require(path.join(ROOT, 'data', subject, 'index.json')); } catch (e) {}
      writePage(hubUrl, render('hub', {
        data: hubData, site, subject: subject, chapter: '',
        pageKind: 'hub',
        title: hubTitle(ht, subject),
        metaDescription: hubMeta(ht, subject, items.length),
        keywords: hubKeywords(ht, subject),
        canonical: hubUrl,
        currentPath: hubUrl,
        hubItems: items, hubLabel: ht.label, hubSubject: subject,
        faqs: hubData.faqs || [], publishedTime: '', modifiedTime: ''
      }));
    }
    // master hub (all subjects)
    const allItems = [];
    for (const subject of Object.keys(chapters)) {
      for (const c of chapters[subject]) {
        if (contentMap[subject + '/' + c.slug] && contentMap[subject + '/' + c.slug][ht.type]) {
          allItems.push({ subject: subject, slug: c.slug, title: c.title, url: '/jee/' + subject + '/' + c.slug + '/' + CONTENT_TYPES[ht.type].suffix });
        }
      }
    }
    if (allItems.length === 0) continue;
    const hubUrl = '/' + ht.suffix;
    writePage(hubUrl, render('hub', {
      data: { sections: [], faqs: [] }, site, subject: '', chapter: '',
      pageKind: 'hub',
      title: hubTitle(ht, null),
      metaDescription: hubMeta(ht, null, allItems.length),
      keywords: hubKeywords(ht, null),
      canonical: hubUrl,
      currentPath: hubUrl,
      hubItems: allItems, hubLabel: ht.label, hubSubject: null,
      faqs: [], publishedTime: '', modifiedTime: ''
    }));
  }
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

function copyAssets() {
  copyDir(path.join(ROOT, 'css'), path.join(DIST, 'css'));
  copyDir(path.join(ROOT, 'assets'), path.join(DIST, 'assets'));
  copyDir(path.join(ROOT, 'jee', 'assets'), path.join(DIST, 'jee', 'assets'));
  fs.mkdirSync(path.join(DIST, 'assets', 'katex'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'node_modules', 'katex', 'dist', 'katex.min.css'), path.join(DIST, 'assets', 'katex', 'katex.min.css'));
  copyDir(path.join(ROOT, 'node_modules', 'katex', 'dist', 'fonts'), path.join(DIST, 'assets', 'katex', 'fonts'));

  const imgExt = /\.(webp|png|jpe?g|gif|svg|avif)$/i;
  for (const [srcName, destName] of Object.entries({ physics: 'physics', chemistry: 'chemistry', maths: 'maths' })) {
    const srcDir = path.join(ROOT, 'jee', srcName);
    if (!fs.existsSync(srcDir)) continue;
    const destDir = path.join(DIST, 'jee', destName);
    fs.mkdirSync(destDir, { recursive: true });
    for (const f of fs.readdirSync(srcDir)) {
      if (imgExt.test(f)) fs.copyFileSync(path.join(srcDir, f), path.join(destDir, f));
    }
  }

  const blogSrc = path.join(ROOT, 'blog');
  const blogOut = path.join(DIST, 'blog');
  if (fs.existsSync(blogSrc)) {
    fs.mkdirSync(blogOut, { recursive: true });
    for (const f of fs.readdirSync(blogSrc)) {
      if (/\.(webp|png|jpe?g|gif|svg|avif)$/i.test(f)) fs.copyFileSync(path.join(blogSrc, f), path.join(blogOut, f));
    }
  }

  for (const f of ['logo-header.webp', 'favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png', 'robots.txt', 'sitemap.xml', 'ads.txt', 'manifest.json', 'googlefb6ec2aca01096ba.html',
    'humans.txt', 'security.txt', 'ai.txt', 'llms.txt', 'llms-full.txt', 'opensearch.xml',
    'eab785214b5a4325b57cccb043bfecd2.txt']) {
    const s = path.join(ROOT, f);
    if (fs.existsSync(s)) fs.copyFileSync(s, path.join(DIST, f));
  }
}

require('./build-sitemap.js');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
buildPages();
copyAssets();

// Custom 404 — Netlify serves dist/404.html for unmatched routes. Written
// directly (NOT via writePage) so it stays out of the sitemap and _redirects.
fs.writeFileSync(path.join(DIST, '404.html'), render('404', {
  site,
  title: '404 — Page Not Found | JEE Prep Guide',
  metaDescription: 'This page does not exist or has been moved. Browse free JEE notes, formula sheets, short notes and PYQs for Physics, Chemistry and Maths.',
  canonical: '/404',
  siteUrl: site.url,
  pageKind: '404',
  noindex: true,
  currentPath: '/404'
}));

[['/blog.html', '/blog'], ['/blog/index.html', '/blog'],
 ['/jee', '/'], ['/jee/', '/'], ['/JEE', '/'], ['/JEE/', '/']
].forEach(([f, t]) => addRedirect(f, t));

fs.writeFileSync(path.join(DIST, '_redirects'), [...redirects, ...rewrites].join('\n') + '\n');
console.log(`built ${pages.length} pages, ${redirects.size} redirects -> dist/`);
console.log('[math] build-time KaTeX expressions rendered: ' + mathTotal());
