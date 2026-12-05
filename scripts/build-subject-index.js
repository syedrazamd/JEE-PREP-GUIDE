// Extract subject index page content into data/{subject}/index.json
const fs = require('fs');
const path = require('path');

const SUBJECTS = [
  { subject: 'physics', dir: 'jee/physics' },
  { subject: 'chemistry', dir: 'jee/CHEMISTRY' },
  { subject: 'maths', dir: 'jee/MATHS' }
];

function cleanLinks(html, subject) {
  // ./chapter.html -> /jee/{subject}/chapter
  html = html.replace(/href="\.\/([a-z0-9-]+)\.html"/g,
    'href="/jee/' + subject + '/$1"');
  // ./chapter (no ext) -> /jee/{subject}/chapter
  html = html.replace(/href="\.\/([a-z0-9-]+)"/g, 'href="/jee/' + subject + '/$1"');
  // ../other/index.html -> /jee/other
  html = html.replace(/href="\.\.\/([a-z]+)\/index\.html"/g, 'href="/jee/$1"');
  // ../index.html -> /jee
  html = html.replace(/href="\.\.\/index\.html"/g, 'href="/jee"');
  // ../other/chapter.html -> /jee/other/chapter
  html = html.replace(/href="\.\.\/([a-z]+)\/([a-z0-9-]+)\.html"/g, 'href="/jee/$1/$2"');
  // absolute .html leftovers /jee/... .html -> clean
  html = html.replace(/href="(\/jee\/[a-z]+\/[a-z0-9-]+)\.html"/g, 'href="$1"');
  return html;
}

for (const s of SUBJECTS) {
  const file = path.join(s.dir, 'index.html');
  const h = fs.readFileSync(file, 'utf8');
  const hEnd = h.indexOf('</header>') + '</header>'.length;
  let end = h.indexOf('<!-- Footer -->', hEnd);
  if (end === -1) end = h.indexOf('<footer', hEnd);
  let content = h.slice(hEnd, end).trim();

  content = cleanLinks(content, s.subject);

  // pull FAQ q/a for JSON-LD
  const faqs = [];
  const faqRe = /<details[^>]*>[\s\S]*?<summary[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<div[^>]*>([\s\S]*?)<\/div>\s*<\/details>/g;
  let m;
  while ((m = faqRe.exec(content))) {
    const q = m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const a = m[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (q) faqs.push({ q: q, a: a });
  }

  const sections = [];
  // split into top-level sections (and anything before/after as its own chunk)
  const re = /<section[\s\S]*?<\/section>/g;
  let lastIndex = 0;
  while ((m = re.exec(content))) {
    if (m.index > lastIndex) {
      const gap = content.slice(lastIndex, m.index).trim();
      if (gap) sections.push(gap);
    }
    sections.push(m[0]);
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < content.length) {
    const tail = content.slice(lastIndex).trim();
    if (tail) sections.push(tail);
  }

  const json = {
    title: (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '',
    metaDescription: (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '',
    keywords: (h.match(/<meta name="keywords" content="([^"]*)"/) || [])[1] || '',
    sections: sections,
    faqs: faqs
  };
  fs.writeFileSync('data/' + s.subject + '/index.json', JSON.stringify(json, null, 2));
  console.log(s.subject, '-> sections:', sections.length, 'faqs:', faqs.length, 'chars:', content.length);
}
