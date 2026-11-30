// Build data/blog.json from the (darkened) legacy blog post pages
const fs = require('fs');
const path = require('path');

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const CATEGORY = {
  'icai-results-2026': 'Results',
  'wbjee-2026-registration-date-exam-date-application-form': 'Notifications',
  'comedk-2026-registration-exam-date-application-form-fees': 'Notifications',
  'iiith-ugee-2026-registration-date-eligibility-and-application-process': 'Notifications',
  'jee-main-2026-do-or-die-chapters-to-score-200-marks': 'Exam Strategy'
};

// fallbacks for posts without schema dates
const DATE_FALLBACK = {
  'wbjee-2026-registration-date-exam-date-application-form': { date: '', display: '6 March 2026' },
  'comedk-2026-registration-exam-date-application-form-fees': { date: '', display: '4 March 2026' },
  'iiith-ugee-2026-registration-date-eligibility-and-application-process': { date: '', display: '15 January 2026' },
  'jee-main-2026-do-or-die-chapters-to-score-200-marks': { date: '2026-01-19', display: '19 January 2026' }
};

const TAG_FALLBACK = {
  'jee-main-2026-do-or-die-chapters-to-score-200-marks': ['Exam Strategy', 'High Weightage', 'Free PDF']
};

function attr(html, name) {
  const m = html.match(new RegExp(name + '="([^"]*)"'));
  return m ? m[1] : '';
}

const files = fs.readdirSync('blog').filter(f => f.endsWith('.html') && f !== 'index.html');
const posts = files.map(f => {
  const slug = f.replace('.html', '');
  const h = fs.readFileSync(path.join('blog', f), 'utf8');

  const titleFull = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || slug;
  const title = titleFull.split(' | ')[0].split(' - JEE Prep Guide')[0].trim();

  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const date = (h.match(/itemprop="datePublished" content="([^"]*)"/) || [])[1] ||
    (DATE_FALLBACK[slug] && DATE_FALLBACK[slug].date) || '';
  const modified = (h.match(/itemprop="dateModified" content="([^"]*)"/) || [])[1] || date;

  const upd = h.match(/Updated: ([A-Z][a-z]+ [0-9]{1,2}, [0-9]{4})/);
  let d = upd ? new Date(upd[1]) : new Date(date);
  let displayDate = (DATE_FALLBACK[slug] && DATE_FALLBACK[slug].display) ||
    (isNaN(d) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear());

  const read = (h.match(/([0-9]+) min read/) || [])[1] || '10';

  // tags from the article header chip row
  const tags = TAG_FALLBACK[slug] ? TAG_FALLBACK[slug].slice() : [];
  if (!tags.length) {
    const tagBlock = h.slice(h.indexOf('<article'), h.indexOf('</article>'));
    const tagSpanRe = /<span class="bg-surface-2 text-ink px-3 py-1 rounded-full[^"]*">([^<]*)<\/span>/g;
    let tm;
    while ((tm = tagSpanRe.exec(tagBlock))) tags.push(tm[1].trim());
  }

  // live banner text (if present)
  let banner = '';
  const bIdx = h.indexOf('LIVE UPDATES');
  if (bIdx > -1) {
    const line = h.slice(bIdx, bIdx + 400);
    const bt = line.match(/LIVE UPDATES:?[\s\S]{0,40}?<\/span>\s*<\/span>\s*<span class="text-sm md:text-base([^"]*)">([^<]*)<\/span>/);
    banner = bt ? (bt[2] || '').trim() : '';
    if (!banner) banner = 'Live updates for ' + title;
  }

  // extract article content: prefer first id'd section, else Introduction comment, else whole article
  const artStart = h.indexOf('<article');
  const artEnd = h.indexOf('</article>', artStart);
  const art = h.slice(artStart, artEnd + '</article>'.length);
  let contentStart = art.indexOf('<section id=');
  if (contentStart === -1) contentStart = art.indexOf('<!-- Introduction Section -->');
  if (contentStart === -1) contentStart = 0;
  let content = art.slice(contentStart).trim();
  content = content.replace(/<\/article>\s*$/, '');

  // point internal links at clean urls
  content = content.split('/blog/').join('/blog/');
  content = content
    .split('/blog/').join('/blog/')
    .replace(/https:\/\/jeeprepguide\.netlify\.app/g, '');

  const post = {
    slug: slug,
    category: CATEGORY[slug] || 'Updates',
    title: title,
    metaDescription: desc,
    excerpt: (h.match(/property="og:description" content="([^"]*)"/) || [])[1] || desc,
    date: date,
    modified: modified,
    displayDate: displayDate,
    readTime: read + ' min',
    tags: tags,
    banner: banner,
    featured: false,
    content: content
  };
  return post;
});

// mark featured = the one the old index showcased (UGEE 2026)
for (const p of posts) {
  if (p.slug.startsWith('iiith-ugee')) p.featured = true;
}

fs.writeFileSync('data/blog.json', JSON.stringify({ posts: posts }, null, 2));
console.log('posts:', posts.map(p => p.slug + ' [' + p.category + '] ' + (p.banner ? 'banner' : '')).join('\n'));
