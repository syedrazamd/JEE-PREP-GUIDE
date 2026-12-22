// scripts/build-ssg.js — renders views/ + data/ into flat dist/*.html for Netlify
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const { renderMath, mathTotal } = require('./render-math');
const { extractHeroMedia, getChapterRelations, DEFAULT_BLOG_LINKS } = require('./seo-helpers');
// phase-1 content gate: validates data/*/*.formulas.json, *.shortnotes.json,
// *.pyq.json on require; exits(1) with [CONTENT-ERROR] lines on any problem.
require('./validate-content');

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
    writePage('/jee/' + subject, render('subject', {
      subject, chapters: chapters[subject], indexData, site, currentPath: '/jee/' + subject
    }));
    addRedirect('/jee/' + subject + '/index.html', '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase(), '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase() + '/index.html', '/jee/' + subject);
    addRedirect('/JEE/' + subject.toUpperCase() + '/', '/jee/' + subject);
    for (const c of chapters[subject]) {
      const data = require(`../data/${subject}/${c.slug}.json`);
      data.sections.forEach(s => { s.html = renderMath(s.html); });
      const heroMedia = extractHeroMedia(data.sections, c.slug, subject);
      const relations = getChapterRelations(subject, c.slug, chapters);
      const p = '/jee/' + subject + '/' + c.slug;
      writePage(p, render('chapter', {
        data, site, heroMedia, relations, blogLinks: DEFAULT_BLOG_LINKS, currentPath: p
      }));
      const UP = subject.toUpperCase();
      addRedirect(`/JEE/${UP}/${c.slug}.html`, p);
      addRedirect(`/JEE/${UP}/${c.slug}`, p);
    }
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

[['/blog.html', '/blog'], ['/blog/index.html', '/blog'],
 ['/jee', '/'], ['/jee/', '/'], ['/JEE', '/'], ['/JEE/', '/']
].forEach(([f, t]) => addRedirect(f, t));

fs.writeFileSync(path.join(DIST, '_redirects'), [...redirects, ...rewrites].join('\n') + '\n');
console.log(`built ${pages.length} pages, ${redirects.size} redirects -> dist/`);
console.log('[math] build-time KaTeX expressions rendered: ' + mathTotal());
