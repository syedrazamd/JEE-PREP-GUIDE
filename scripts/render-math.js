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

module.exports = { renderMath, mathTotal: () => count };
