// scripts/render-math.js — build-time KaTeX (L5).
// Runs the SAME auto-render library the browser used, inside jsdom,
// scoped to a <main> element exactly like the old client script.
const { JSDOM } = require('jsdom');
const renderMathInElement = require('katex/contrib/auto-render');

const DELIMITERS = [
  { left: '\\(', right: '\\)', display: false },
  { left: '\\[', right: '\\]', display: true },
  { left: '$$', right: '$$', display: true },
  { left: '$', right: '$', display: false }
];

let count = 0;
let dom = null;
let main = null;

function renderMath(html) {
  if (!html || typeof html !== 'string') return html;
  if (!dom) {
    dom = new JSDOM('<!DOCTYPE html><html><body><main id="m"></main></body></html>');
    global.document = dom.window.document; // auto-render uses the global document
    global.window = dom.window;
    global.Node = dom.window.Node;
    global.Element = dom.window.Element;
    main = global.document.getElementById('m');
  }
  main.innerHTML = html;
  const before = main.querySelectorAll('.katex').length;
  renderMathInElement(main, { delimiters: DELIMITERS, throwOnError: false });
  const after = main.querySelectorAll('.katex').length;
  count += after - before;
  // KaTeX emits a hidden MathML tree next to the visual HTML purely for
  // assistive tech. That tree is laid out on every page even though it is
  // visually clipped, which dominates mobile layout time on math-heavy
  // chapters. Replace it with an equivalent aria-label so screen readers
  // still get the expression while browsers skip the duplicate layout.
  main.querySelectorAll('.katex').forEach(function (el) {
    const mml = el.querySelector('.katex-mathml');
    if (!mml) return;
    const clone = mml.cloneNode(true);
    clone.querySelectorAll('annotation').forEach(function (a) { a.parentNode.removeChild(a); });
    const label = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    if (label) {
      el.setAttribute('role', 'math');
      el.setAttribute('aria-label', label);
    }
    mml.parentNode.removeChild(mml);
  });
  return main.innerHTML;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Render prose that may contain inline $...$ math: HTML-escape the non-math
// segments so < and & survive as text, then KaTeX-render the math segments.
// The first char after $ must not be a digit or whitespace to avoid matching
// currency amounts like $5 or $10.
function renderMathProse(text) {
  if (!text || typeof text !== 'string') return text;
  const parts = text.split(/(\$[^\$\n\d\s][^\$\n]*\$)/);
  return parts.map((part, i) => {
    if (i % 2 === 1) {
      // Odd indices are captured $...$ math segments
      return renderMath(part);
    }
    // Even indices are prose - escape HTML so < and & render as text
    return escapeHtml(part);
  }).join('');
}

module.exports = { renderMath, renderMathProse, mathTotal: () => count };
