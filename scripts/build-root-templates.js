// Extract homepage + legal page content into data templates ready for EJS
const fs = require('fs');
const path = require('path');

function cut(h, startMarkIsAfterHeader, endMark) {
  const start = h.indexOf('</header>');
  const end = h.indexOf(endMark, start);
  return h.slice(start + '</header>'.length, end).trim();
}

// ---- homepage ----
{
  const h = fs.readFileSync('index.html', 'utf8');
  const content = cut(h, true, '<!-- Footer -->');
  const json = {
    title: (h.match(/<title>([^<]*)<\/title>/) || [])[1],
    metaDescription: (h.match(/<meta name="description" content="([^"]*)"/) || [])[1],
    keywords: 'JEE notes, JEE Main 2026, JEE Advanced, chapter-wise notes, formula sheets, PYQs',
    content: content
  };
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/home.json', JSON.stringify(json, null, 2));
  console.log('data/home.json written, content', content.length);
}

// ---- legal pages ----
const LEGAL = ['about-us', 'contact-us', 'privacy-policy', 'terms-and-conditions'];
fs.mkdirSync('data/legal', { recursive: true });
for (const slug of LEGAL) {
  const h = fs.readFileSync(slug + '.html', 'utf8');
  const start = h.indexOf('</header>') + '</header>'.length;
  let end = h.indexOf('<!-- Footer -->', start);
  if (end === -1) end = h.indexOf('<footer', start);
  const content = h.slice(start, end).trim();

  // last-updated line stays inside content; grab title/desc for SEO fields
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const kw = (h.match(/<meta name="keywords" content="([^"]*)"/) || [])[1] || '';
  fs.writeFileSync('data/legal/' + slug + '.json', JSON.stringify({
    title: title,
    metaDescription: desc,
    keywords: kw,
    content: content
  }, null, 2));
  console.log('data/legal/' + slug + '.json', content.length);
}
