// Path A final step: strip runtime Tailwind from the root pages
// (about / contact / privacy / terms), darken them, and link the
// shared compiled stylesheet. Idempotent.
const fs = require('fs');
const path = require('path');
const { transformHtml } = require('./darken.js');

const ROOT = path.join(__dirname, '..');
const CSS_HREF = '/jee/assets/css/notes-physics.css';
const FILES = ['about-us.html', 'contact-us.html', 'privacy-policy.html', 'terms-and-conditions.html'];

for (const f of FILES) {
  const p = path.join(ROOT, f);
  let h = fs.readFileSync(p, 'utf8');
  const before = h;

  h = transformHtml(h);

  // body: neutral dark canvas instead of light gray
  h = h.replace('<body class="bg-surface-2">', '<body class="bg-canvas text-ink">');
  h = h.replace('<body class="bg-gray-50">', '<body class="bg-canvas text-ink">');

  // drop CDN script + config script
  h = h.replace(/\s*<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/g, '\n');
  h = h.replace(/\n?\s*<script>\s*tailwind\.config = \{[\s\S]*?\}\s*<\/script>/g, '\n');

  // link shared compiled stylesheet
  if (h.indexOf(CSS_HREF) === -1) {
    h = h.replace('</head>', '    <link rel="stylesheet" href="' + CSS_HREF + '">\n</head>');
  }

  if (h === before) console.log(f + ': unchanged');
  else { fs.writeFileSync(p, h); console.log(f + ': updated'); }
}
