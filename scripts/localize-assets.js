// scripts/localize-assets.js — one-shot (L5c): self-host KaTeX CSS/fonts + Inter/JetBrains in head.ejs.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'views', 'partials', 'head.ejs');
let h = fs.readFileSync(FILE, 'utf8');
const c = { fontface: 0, katexlink: 0, katexnoscript: 0, jsdelivr: 0, google: 0, emptynoscript: 0 };

h = h.replace(/<style>[^<]*KaTeX_AMS[\s\S]*?<\/style>/i, () => { c.fontface++; return ''; });

const replacement = [
  "<style>@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url(/assets/fonts/inter-latin.woff2) format('woff2')}@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:100 800;font-display:swap;src:url(/assets/fonts/jetbrains-latin.woff2) format('woff2')}</style>",
  '<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/inter-latin.woff2" crossorigin>',
  '<link rel="stylesheet" href="/assets/katex/katex.min.css">',
  '<link rel="preload" as="font" type="font/woff2" href="/assets/katex/fonts/KaTeX_Main-Regular.woff2" crossorigin>',
  '<link rel="preload" as="font" type="font/woff2" href="/assets/katex/fonts/KaTeX_Math-Italic.woff2" crossorigin>',
  '<link rel="preload" as="font" type="font/woff2" href="/assets/katex/fonts/KaTeX_AMS-Regular.woff2" crossorigin>',
  '<link rel="preload" as="font" type="font/woff2" href="/assets/katex/fonts/KaTeX_Size1-Regular.woff2" crossorigin>'
].join('\n');
h = h.replace(/<link\b[^>]*rel="preload"[^>]*katex\.min\.css[^>]*>/i, () => { c.katexlink++; return replacement; });
h = h.replace(/<noscript>\s*<link[^>]*katex\.min\.css[^>]*>\s*<\/noscript>/i, () => { c.katexnoscript++; return ''; });
h = h.replace(/<link\b[^>]*cdn\.jsdelivr\.net[^>]*>/gi, () => { c.jsdelivr++; return ''; });
h = h.replace(/<link\b[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>/gi, () => { c.google++; return ''; });
h = h.replace(/<noscript>\s*<\/noscript>/gi, () => { c.emptynoscript++; return ''; });

fs.writeFileSync(FILE, h);
console.log(JSON.stringify(c));
const ok = c.fontface === 1 && c.katexlink === 1 && c.katexnoscript === 1 && c.jsdelivr === 1 && c.google === 4 && c.emptynoscript === 1;
console.log(ok ? 'LOCALIZE OK' : 'UNEXPECTED COUNTS — STOP AND REPORT');
process.exit(ok ? 0 : 1);
