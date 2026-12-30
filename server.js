const express = require('express');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const { extractHeroMedia, getChapterRelations, DEFAULT_BLOG_LINKS } = require('./scripts/seo-helpers');

const app = express();
const port = process.env.PORT || 3000;
const site = require('./data/site.json');
let chaptersIndex = {};
try { chaptersIndex = require('./data/chapters.json'); } catch (e) { chaptersIndex = {}; }

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(compression());

const BLOCKED = ['/server.js', '/data', '/views', '/scripts', '/node_modules', '/package.json', '/package-lock.json', '/.env', '/.git', '/render.yaml'];
app.use(function (req, res, next) {
  if (BLOCKED.some(p => req.path === p || req.path.startsWith(p + '/'))) {
    return res.status(404).send('Not found');
  }
  next();
});

function loadChapter(subject, chapter) {
  const file = path.join(__dirname, 'data', subject, chapter + '.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error('Bad chapter JSON:', file, e.message);
    return null;
  }
}

let blogData = { posts: [] };
try { blogData = require('./data/blog.json'); } catch (e) { blogData = { posts: [] }; }

function findPost(slug) {
  return blogData.posts.find(p => p.slug === slug) || null;
}

let homeData = {};
try { homeData = require('./data/home.json'); } catch (e) { homeData = {}; }

const LEGAL_SLUGS = ['about-us', 'contact-us', 'privacy-policy', 'terms-and-conditions'];
let legalData = {};
for (const slug of LEGAL_SLUGS) {
  try { legalData[slug] = require('./data/legal/' + slug + '.json'); } catch (e) { legalData[slug] = null; }
}

app.get('/', function (req, res) {
  if (homeData && homeData.title) {
    return res.render('home', { site, home: homeData, currentPath: '/' });
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

for (const slug of LEGAL_SLUGS) {
  app.get('/' + slug + '.html', function (req, res) {
    return res.redirect(301, '/' + slug);
  });
  app.get('/' + slug, function (req, res, next) {
    const page = legalData[slug];
    if (!page) return next();
    res.render('legal', { site, page, pageSlug: slug, currentPath: '/' + slug });
  });
}

app.get(['/blog', '/blog/'], function (req, res) {
  const posts = blogData.posts.map(p => {
    const c = Object.assign({}, p);
    delete c.content;
    return c;
  });
  const categories = [...new Set(posts.map(p => p.category))];
  res.render('blog', { site, posts, categories, currentPath: '/blog' });
});

app.get('/blog/:slug', function (req, res, next) {
  let slug = req.params.slug;
  if (slug === 'index' || slug === 'index.html' || slug === 'blog') {
    return res.redirect(301, '/blog/');
  }
  if (slug.endsWith('.html')) {
    const clean = slug.replace(/\.html$/, '');
    if (findPost(clean)) {
      return res.redirect(301, '/blog/' + clean);
    }
  }
  const post = findPost(slug);
  if (!post) return next();
  if (slug.endsWith('.html')) {
    return res.redirect(301, '/blog/' + slug.replace(/\.html$/, ''));
  }
  // hero heading split at ':' or '|' like "COMEDK 2026 Registration: Exam Date…"
  let main = post.title, accent = '';
  const cut = post.title.search(/[:|]/);
  if (cut > 8) {
    main = post.title.slice(0, cut).trim().replace(/,$/, '');
    accent = post.title.slice(cut + 1).trim();
  }
  const related = blogData.posts
    .filter(p => p.slug !== post.slug)
    .slice(0, 4)
    .map(p => { const c = Object.assign({}, p); delete c.content; return c; });
  const heroMedia = extractHeroMedia(post.content, post.slug, 'blog');
  res.render('post', {
    site, post, related, heading: { main: main, accent: accent }, heroMedia,
    currentPath: '/blog/' + post.slug
  });
});

app.get('/jee/:subject', function (req, res) {
  const subject = req.params.subject;
  let indexData = null;
  try { indexData = require('./data/' + subject + '/index.json'); } catch (e) {}
  res.render('subject', {
    site: site,
    subject: subject,
    chapters: chaptersIndex[subject] || [],
    indexData: indexData,
    currentPath: '/jee/' + subject
  });
});

app.get('/jee/:subject/index', function (req, res) {
  res.redirect(301, '/jee/' + req.params.subject);
});

app.get('/jee/:subject/:chapter', function (req, res, next) {
  const subject = req.params.subject;
  let chapter = req.params.chapter;
  if (chapter.endsWith('.html')) {
    const clean = chapter.replace(/\.html$/, '');
    if (fs.existsSync(path.join(__dirname, 'data', subject, clean + '.json'))) {
      return res.redirect(301, '/jee/' + subject + '/' + clean);
    }
  }
  const data = loadChapter(subject, chapter);
  if (data) {
    const renderMathInline = require('./scripts/render-math').renderMath;
    if (data.hero && data.hero.subheading) data.hero.subheading = renderMathInline(data.hero.subheading);
    if (data.toc) data.toc.forEach(t => { if (t.label) t.label = renderMathInline(t.label); });
    const heroMedia = extractHeroMedia(data.sections, chapter, subject);
    const relations = getChapterRelations(subject, chapter, chaptersIndex);
    return res.render('chapter', {
      site: site,
      subject: subject,
      chapter: chapter,
      data: data,
      heroMedia: heroMedia,
      relations: relations,
      blogLinks: DEFAULT_BLOG_LINKS,
      currentPath: '/jee/' + subject + '/' + chapter
    });
  }
  const legacy = path.join(__dirname, 'jee', subject, chapter + '.html');
  if (fs.existsSync(legacy)) {
    return res.sendFile(legacy);
  }
  next();
});

const PAGE_TO_TYPE = { 'formula-sheet': 'formulas', 'short-notes': 'shortnotes', pyq: 'pyq' };
const PAGE_TO_VIEW = { 'formula-sheet': 'formula-sheet', 'short-notes': 'short-notes', pyq: 'pyq' };
const PAGE_TO_KIND = { 'formula-sheet': 'formula', 'short-notes': 'shortnotes', pyq: 'pyq' };

function stripToPlain(html) {
  if (!html) return '';
  return String(html)
    .replace(/\\\(|\\\)|\\\[|\\\]|\\\$/g, '').replace(/\$/g, '')
    .replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function loadContent(subject, chapter, type) {
  const file = path.join(__dirname, 'data', subject, chapter + '.' + type + '.json');
  if (!fs.existsSync(file)) return null;
  try {
    const cdata = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (type === 'pyq' && cdata.questions) {
      const { renderMath: renderMathInline, renderMathProse: renderMathProseInline } = require('./scripts/render-math');
      cdata.questions.forEach(function (q) {
        q.plainQuestion = stripToPlain(q.question);
        q.plainOptions = (q.options || []).map(stripToPlain);
        q.plainSolution = stripToPlain(q.solution);
        q.rQuestion = renderMathInline(q.question);
        q.rOptions = (q.options || []).map(renderMathInline);
        q.rSolution = renderMathInline(q.solution);
      });
    }
    if (type === 'formulas' && cdata.groups) {
      const { renderMath: renderMathInline, renderMathProse: renderMathProseInline } = require('./scripts/render-math');
      cdata.groups.forEach(function (g) {
        g.formulas.forEach(function (f) {
          f.rendered = renderMathInline('\\[' + f.latex + '\\]');
          if (f.useWhen) f.renderedUseWhen = renderMathProseInline(f.useWhen);
        });
      });
    }
    if (type === 'shortnotes' && cdata.sections) {
      const { renderMath: renderMathInline, renderMathProse: renderMathProseInline } = require('./scripts/render-math');
      cdata.sections.forEach(function (s) {
        if (s.points) s.renderedPoints = s.points.map(function (p) { return renderMathProseInline(p); });
      });
    }
    if (cdata.faqs) {
      const { renderMathProse: renderMathProseInline } = require('./scripts/render-math');
      cdata.faqs.forEach(function (f) { if (f.a) f.renderedA = renderMathProseInline(f.a); });
    }
    return cdata;
  } catch (e) { return null; }
}

function hubItemsFor(type, subjectFilter) {
  const items = [];
  for (const sub of Object.keys(chaptersIndex)) {
    if (subjectFilter && sub !== subjectFilter) continue;
    for (const c of chaptersIndex[sub]) {
      if (loadContent(sub, c.slug, type)) {
        items.push({ subject: sub, slug: c.slug, title: c.title, url: '/jee/' + sub + '/' + c.slug + '/' + ({ formulas: 'formula-sheet', shortnotes: 'short-notes', pyq: 'pyq' })[type] });
      }
    }
  }
  return items;
}

app.get('/jee/:subject/:chapter/:page', function (req, res, next) {
  const subject = req.params.subject;
  const chapter = req.params.chapter;
  const page = req.params.page;
  const type = PAGE_TO_TYPE[page];
  if (!type) return next();
  const cdata = loadContent(subject, chapter, type);
  if (!cdata) return next();
  const chapterData = loadChapter(subject, chapter);
  const heroMedia = chapterData ? extractHeroMedia(chapterData.sections, chapter, subject) : null;
  const relations = chapterData ? getChapterRelations(subject, chapter, chaptersIndex) : null;
  const ct = chapterData ? ((chapterData.hero && chapterData.hero.heading) || c.title) : chapter;
  const iso = (cdata.updated || '') + 'T00:00:00+05:30';
  const subjLabel = subject === 'maths' ? 'Mathematics' : (subject.charAt(0).toUpperCase() + subject.slice(1));
  return res.render(PAGE_TO_VIEW[page], {
    site: site, data: cdata, heroMedia: heroMedia, relations: relations,
    currentPath: '/jee/' + subject + '/' + chapter + '/' + page, subject: subject, chapter: chapter,
    chapterTitle: ct, pageKind: PAGE_TO_KIND[page],
    title: ct + ' ' + page.replace('-', ' ') + ' — ' + subjLabel + ' | JEE Prep Guide',
    metaDescription: 'Free ' + ct + ' ' + page.replace('-', ' ') + ' for JEE — ' + subjLabel + '.',
    keywords: '', canonical: '/jee/' + subject + '/' + chapter + '/' + page,
    faqs: cdata.faqs || [], publishedTime: iso, modifiedTime: iso,
    chapterTabs: { base: '/jee/' + subject + '/' + chapter, available: {} }
  });
});

app.get(['/formula-sheets', '/short-notes', '/pyq'], function (req, res) {
  const suffix = req.path.slice(1);
  const type = { 'formula-sheets': 'formulas', 'short-notes': 'shortnotes', pyq: 'pyq' }[suffix];
  const label = { 'formula-sheets': 'Formula Sheets', 'short-notes': 'Short Notes', pyq: 'PYQs' }[suffix];
  const items = hubItemsFor(type, null);
  const subjLabel = function (s) { return s === 'maths' ? 'Mathematics' : (s.charAt(0).toUpperCase() + s.slice(1)); };
  return res.render('hub', {
    site: site, subject: '', chapter: '', pageKind: 'hub',
    title: 'JEE ' + label + ' — All Chapters | Physics, Chemistry, Maths',
    metaDescription: items.length + ' JEE Physics, Chemistry and Maths ' + label.toLowerCase() + ' — free chapter-wise ' + label.toLowerCase() + ' for JEE Main & Advanced.',
    keywords: 'JEE, ' + label + ', all chapters',
    canonical: req.path, currentPath: req.path,
    hubItems: items, hubLabel: label, hubSubject: null, data: { sections: [], faqs: [] }, faqs: [],
    publishedTime: '', modifiedTime: ''
  });
});

app.get('/jee/:subject/:suffix', function (req, res, next) {
  const subject = req.params.subject;
  const suffix = req.params.suffix;
  const type = { 'formula-sheets': 'formulas', 'short-notes': 'shortnotes', pyq: 'pyq' }[suffix];
  if (!type) return next();
  const items = hubItemsFor(type, subject);
  if (items.length === 0) return next();
  const label = { 'formula-sheets': 'Formula Sheets', 'short-notes': 'Short Notes', pyq: 'PYQs' }[suffix];
  const subjLabel = function (s) { return s === 'maths' ? 'Mathematics' : (s.charAt(0).toUpperCase() + s.slice(1)); };
  let hubData = { sections: [], faqs: [] };
  try { hubData = require('./data/' + subject + '/index.json'); } catch (e) {}
  return res.render('hub', {
    site: site, subject: subject, chapter: '', pageKind: 'hub',
    title: 'JEE ' + subjLabel(subject) + ' ' + label,
    metaDescription: items.length + ' JEE ' + subjLabel(subject) + ' chapters ' + label.toLowerCase() + ' — free chapter-wise ' + label.toLowerCase() + ' for JEE Main & Advanced.',
    keywords: 'JEE, ' + subjLabel(subject) + ', ' + label,
    canonical: req.path, currentPath: req.path,
    hubItems: items, hubLabel: label, hubSubject: subject, data: hubData, faqs: hubData.faqs || [],
    publishedTime: '', modifiedTime: ''
  });
});

app.use(express.static(__dirname, { index: 'index.html' }));

app.use(function (req, res) {
  res.status(404).send('Page not found');
});

app.listen(port, function () {
  console.log('Server running on http://localhost:' + port);
});
