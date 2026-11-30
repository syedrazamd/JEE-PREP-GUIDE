const fs = require('fs');
const path = require('path');

function stripTags(s) {
  return s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function decode(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

function titleFromSlug(slug) {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function attr(tag, name) {
  const m = new RegExp(name + '="([^"]*)"').exec(tag);
  return m ? m[1] : '';
}

// Build outer section ranges with correct end positions via depth counting
function sectionRanges(html) {
  const tagRe = /<section\b[^>]*>|<\/section>/g;
  const stack = [];
  const ranges = [];
  let t;
  while ((t = tagRe.exec(html))) {
    if (t[0] === '</section>') {
      const open = stack.pop();
      if (open) {
        ranges.push({ id: open.id, start: open.start, end: t.index + t[0].length });
      }
    } else {
      const idm = /id="([^"]+)"/.exec(t[0]);
      stack.push({ id: idm ? idm[1] : null, start: t.index });
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  return ranges;
}

function rewriteUrls(html, subject) {
  const base = '/jee/' + subject;
  const resolveUrl = function (u) {
    if (/^(https?:|\/\/|data:|#)/.test(u)) return u;
    return u.startsWith('/') ? path.posix.normalize(u) : path.posix.join(base, u);
  };
  html = html.replace(/\bsrcset="([^"]+)"/g, function (full, val) {
    const out = val.split(',').map(function (part) {
      const seg = part.trim().split(/\s+/);
      const rest = seg.slice(1).join(' ');
      return rest ? resolveUrl(seg[0]) + ' ' + rest : resolveUrl(seg[0]);
    }).join(', ');
    return 'srcset="' + out + '"';
  });
  return html.replace(/\b(src|href)="([^"]+)"/g, function (full, a, val) {
    if (/^(https?:|\/\/|#|mailto:|tel:|data:)/.test(val)) return full;
    let v = resolveUrl(val);
    if (v.endsWith('.html')) v = v.slice(0, -5);
    if (v.endsWith('/index')) v = v.slice(0, -5) + '/';
    else if (v === 'index') v = '/';
    return a + '="' + v + '"';
  });
}

function extract(inputPath, subject, slug) {
  const html = fs.readFileSync(inputPath, 'utf8');

  const title = decode(stripTags((/<title>([\s\S]*?)<\/title>/.exec(html) || [, ''])[1]));
  const metaDescription = decode((/<meta name="description" content="([\s\S]*?)"/.exec(html) || [, ''])[1]);
  const keywords = decode((/<meta name="keywords" content="([\s\S]*?)"/.exec(html) || [, ''])[1]);
  const canonical = (/<link rel="canonical" href="([^"]*)"/.exec(html) || [, ''])[1];

  const heroM = /<section id="hero"[\s\S]*?<\/section>/.exec(html);
  let hero = {};
  if (heroM) {
    const h = heroM[0];
    const pill = stripTags((/<p class="pill[^>]*>([\s\S]*?)<\/p>/.exec(h) || [, ''])[1]);
    const h1Raw = (/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(h) || [, ''])[1];
    const accentM = /<span class="block text-primary[^>]*>([\s\S]*?)<\/span>/.exec(h1Raw);
    const headingAccent = accentM ? stripTags(accentM[1]) : '';
    const heading = stripTags(h1Raw.replace(/<span class="block text-primary[\s\S]*?<\/span>/, ''));
    const subheading = stripTags((/<p class="text-lg[^>]*>([\s\S]*?)<\/p>/.exec(h) || [, ''])[1]);
    const dds = [...h.matchAll(/<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(m => stripTags(m[1]));
    const ticker = [];
    const tseen = new Set();
    const tre = /<span class="ticker-item"><span class="tk-name">([\s\S]*?)<\/span><span class="tk-eq">([\s\S]*?)<\/span><\/span>/g;
    let tm;
    while ((tm = tre.exec(h))) {
      const name = decode(stripTags(tm[1]));
      const eq = decode(stripTags(tm[2]));
      const k = name + '|' + eq;
      if (!tseen.has(k)) { tseen.add(k); ticker.push({ name: name, eq: eq }); }
    }
    const imgM = /<img\b[^>]*>/.exec(h);
    let image = {};
    if (imgM) {
      const tag = imgM[0];
      image = {
        src: attr(tag, 'src'),
        srcset: attr(tag, 'srcset'),
        sizes: attr(tag, 'sizes'),
        alt: attr(tag, 'alt'),
        title: attr(tag, 'title')
      };
    }
    hero = {
      pill,
      heading,
      headingAccent,
      subheading,
      stats: { sections: dds[0] || '', examples: dds[1] || '', readTime: dds[2] || '', cost: dds[3] || '₹0' },
      ticker: ticker,
      image
    };
  }

  const toc = [];
  const collectToc = function (scope) {
    const re = /<a href="#([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(scope))) {
      const label = stripTags(m[2]);
      if (label && !toc.some(t => t.id === m[1])) toc.push({ id: m[1], label: label });
    }
  };
  const tocBlockM = /<div class="flex flex-wrap gap-2 text-sm">([\s\S]*?)<\/div>/.exec(html);
  if (tocBlockM) collectToc(tocBlockM[1]);
  if (!toc.length) collectToc(html);

  const masked = html
    .replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, m => ' '.repeat(m.length))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, m => ' '.repeat(m.length));
  const mainOpen = /<main\b[^>]*>/i.exec(masked);
  let mainHtml = '';
  let mainEnd = -1;
  if (mainOpen) {
    const start = mainOpen.index + mainOpen[0].length;
    mainEnd = masked.indexOf('</main>', start);
    if (mainEnd === -1) {
      const bodyEnd = masked.indexOf('</body>', start);
      mainEnd = bodyEnd !== -1 ? bodyEnd : masked.length;
    }
    mainHtml = html.slice(start, mainEnd);
  }
  const ranges = sectionRanges(mainHtml);

  const sections = [];
  const firstStart = ranges.length ? ranges[0].start : mainHtml.length;
  const intro = mainHtml.slice(0, firstStart).trim();
  if (intro) sections.push({ id: 'intro', title: '', html: rewriteUrls(intro, subject) });
  for (const r of ranges) {
    const inner = mainHtml.slice(r.start, r.end);
    if (!r.id || r.id === 'faq' || r.id === 'hero') continue;
    const h2 = (/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(inner) || [, ''])[1];
    sections.push({ id: r.id, title: stripTags(h2), html: rewriteUrls(inner, subject) });
  }

  // Sections after </main> (e.g. the SEO summary). Skip Related-notes + ToC + FAQ.
  if (mainEnd !== -1) {
    const all = sectionRanges(html);
    let n = 0;
    for (const r of all) {
      if (r.start <= mainEnd) continue;
      if (r.id === 'hero' || r.id === 'faq') continue;
      const inner = html.slice(r.start, r.end);
      const head = stripTags(inner).slice(0, 160);
      if (/Table of Contents/.test(head)) continue;
      if (/Related\s+\w+\s+Notes/.test(head)) continue;
      const h2 = (/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(inner) || [, ''])[1];
      sections.push({ id: r.id || ('extra' + (++n)), title: stripTags(h2), html: rewriteUrls(inner, subject) });
    }
  }

  const faqSectionM = /<section id="faq"[\s\S]*?<\/section>/.exec(html);
  const faqs = [];
  if (faqSectionM) {
    const re = /<details[\s\S]*?<summary[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span>[\s\S]*?<\/summary>[\s\S]*?<div class="px-5 pb-5">([\s\S]*?)<\/div>[\s\S]*?<\/details>/g;
    let m;
    while ((m = re.exec(faqSectionM[0]))) {
      faqs.push({ q: stripTags(m[1]), a: m[2].trim() });
    }
  }

  if (!hero.heading) {
    const og = stripTags((/<meta property="og:title" content="([\s\S]*?)"/.exec(html) || [, ''])[1]);
    const tt = stripTags((/<title>([\s\S]*?)<\/title>/.exec(html) || [, ''])[1]);
    let heading = (og || tt)
      .split('|')[0]
      .split(' - ')[0]
      .split(' – ')[0]
      .replace(/\s+for\s+JEE[\s\S]*$/i, '')
      .replace(/\s+JEE\s+Notes\s*$/i, '')
      .replace(/\s+Complete\s+Notes[\s\S]*$/i, '')
      .trim();
    if (!heading) heading = titleFromSlug(slug);
    const chapterCount = sections.filter(s => /^chapter/.test(s.id)).length;
    hero = {
      pill: subject.charAt(0).toUpperCase() + subject.slice(1) + ' · JEE Main & Advanced 2026',
      heading: decode(heading),
      headingAccent: 'notes, formulas & PYQs for JEE 2026',
      subheading: metaDescription,
      stats: {
        sections: chapterCount ? String(chapterCount) : '',
        examples: '',
        readTime: '',
        cost: '₹0'
      },
      ticker: [],
      image: {}
    };
  }

  const darken = require('./darken');
  for (const s of sections) s.html = darken.transformHtml(s.html);
  for (const f of faqs) f.a = darken.transformHtml(f.a);

  const { normalizeSections } = require('./normalize');
  normalizeSections(sections);

  return {
    subject,
    slug,
    title,
    metaDescription,
    keywords,
    canonical: canonical || ('/jee/' + subject + '/' + slug),
    hero,
    toc,
    sections,
    faqs,
    related: [],
    dates: { published: '', modified: '' }
  };
}

const args = process.argv.slice(2);
if (require.main === module) {
  const [inputPath, subject, slug, outputPath] = args;
  if (!inputPath || !subject || !slug || !outputPath) {
    console.error('Usage: node scripts/extract-chapter.js <input.html> <subject> <slug> <output.json>');
    process.exit(1);
  }
  const data = extract(inputPath, subject, slug);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(data, null, 2));
  console.log('Wrote ' + outputPath);
  console.log('  meta title: ' + data.title);
  console.log('  toc items: ' + data.toc.length);
  console.log('  sections: ' + data.sections.length);
  console.log('  faqs: ' + data.faqs.length);
}

module.exports = { extract: extract };
