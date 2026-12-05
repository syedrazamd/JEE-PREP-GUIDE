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

app.use(express.static(__dirname, { index: 'index.html' }));

app.use(function (req, res) {
  res.status(404).send('Page not found');
});

app.listen(port, function () {
  console.log('Server running on http://localhost:' + port);
});
