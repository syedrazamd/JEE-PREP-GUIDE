// Convert blog pages to the shared dark theme:
//  1. map light Tailwind classes -> dark tokens (scripts/darken.js, idempotent)
//  2. remove the runtime Tailwind CDN script + its config script
//  3. link the shared compiled stylesheet
//  4. re-color hardcoded lights inside inline <style> blocks
const fs = require('fs');
const path = require('path');
const { transformHtml } = require('./darken.js');

const BLOG = path.join(__dirname, '..', 'blog');
const CSS_HREF = '/jee/assets/css/notes-physics.css';

// blog-specific token tweaks on top of darken.mapToken
const EXTRA = {
  'bg-secondary/10': 'bg-accent/10',
  'bg-success/10': 'bg-success/10',
  'hover:bg-orange-600': 'hover:bg-accent',
  'text-gray-900': 'text-ink'
};

const COLOR_SWAP = [
  ['#f1f5f9', 'var(--color-surface-2)'],
  ['#94a3b8', 'var(--color-surface-4)'],
  ['#64748b', 'var(--color-ink-subtle)'],
  ['#fef3c7', 'var(--color-accent)'],
  ['#fde68a', 'var(--color-accent)'],
  ['#dbeafe', 'var(--color-primary)'],
  ['#bfdbfe', 'var(--color-secondary)'],
  ['#2563eb', 'var(--color-primary)'],
  ['#1d4ed8', 'var(--color-primary-hover)'],
  ['#1e40af', 'var(--color-primary-focus)'],
  ['#3b82f6', 'var(--color-primary)'],
  ['#d1fae5', 'var(--color-success)'],
  ['#a7f3d0', 'var(--color-success)'],
  ['#fee2e2', 'var(--color-danger)'],
  ['#fecaca', 'var(--color-danger)'],
  // highlight/box gradients -> surface tones
  ['linear-gradient(135deg, var(--color-accent) 0%, var(--color-accent) 100%)', 'linear-gradient(135deg, var(--color-surface-2) 0%, var(--color-surface-3) 100%)'],
  ['linear-gradient(135deg, var(--color-primary) 0%, var(--color-secondary) 100%)', 'linear-gradient(135deg, var(--color-surface-2) 0%, var(--color-surface-3) 100%)'],
  ['linear-gradient(135deg, var(--color-success) 0%, var(--color-success) 100%)', 'linear-gradient(135deg, var(--color-surface-2) 0%, var(--color-surface-3) 100%)'],
  ['linear-gradient(135deg, var(--color-danger) 0%, var(--color-danger) 100%)', 'linear-gradient(135deg, var(--color-surface-2) 0%, var(--color-surface-3) 100%)'],
  ['rgba(255, 255, 255, 0.9)', 'var(--color-surface-2)'],
  ['rgba(255,255,255,0.9)', 'var(--color-surface-2)'],
  ['rgba(37, 99, 235, 0.2)', 'rgba(130, 143, 255, 0.25)'],
  ['rgba(37, 99, 235, 0.3)', 'rgba(130, 143, 255, 0.3)'],
  ['rgba(245, 158, 11, 0.3)', 'rgba(245, 158, 11, 0.3)']
];

function mapToken(c) {
  return EXTRA[c] || darkenMap(c);
}
// re-require real mapToken
const darkenMap = (() => {
  const { mapToken } = require('./darken.js');
  return mapToken;
})();

files = fs.readdirSync(BLOG).filter(f => f.endsWith('.html'));
for (const f of files) {
  const p = path.join(BLOG, f);
  let h = fs.readFileSync(p, 'utf8');
  const before = h;

  // 1. classes -> dark tokens
  h = transformHtml(h);

  // 2. drop the CDN script tag
  h = h.replace(/\s*<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/g, '\n');

  // 3. drop the inline tailwind.config script block
  h = h.replace(/\n?\s*<script>\s*tailwind\.config = \{[\s\S]*?\}\s*<\/script>/g, '\n');

  // 4. link the shared dark stylesheet (before </head>)
  if (h.indexOf(CSS_HREF) === -1) {
    h = h.replace('</head>', '    <link rel="stylesheet" href="' + CSS_HREF + '">\n</head>');
  }

  // 5. recolor inline style blocks (lighter hex values only)
  h = h.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (m, attrs, body) => {
    let css = body;
    // body{ background handling first
    for (const [from, to] of COLOR_SWAP) css = css.split(from).join(to);
    return '<style' + attrs + '>' + css + '</style>';
  });

  // gradient body background of index becomes solid dark canvas:
  h = h.replace(/<body class="bg-gradient-to-br from-\S+ to-\S+ ([^"]*)"/, '<body class="$1"');
  if (h === before) {
    console.log(f + ': unchanged');
  } else {
    fs.writeFileSync(p, h);
    console.log(f + ': updated');
  }
}

// 6. body needs a background dark class if it lacked one
for (const f of files) {
  const p = path.join(BLOG, f);
  let h = fs.readFileSync(p, 'utf8');
  const bodyMatch = h.match(/<body class="([^"]*)"/);
  if (bodyMatch && !/\bbg-canvas\b/.test(bodyMatch[1]) && !/\bbg-surface/.test(bodyMatch[1])) {
    h = h.replace(/<body class="/, '<body class="bg-canvas text-ink ');
    fs.writeFileSync(p, h);
    console.log(f + ': body -> bg-canvas text-ink');
  }
}
