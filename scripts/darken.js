// Maps light-theme Tailwind classes used in legacy chemistry/maths content
// onto the dark surface/ink palette so every page matches notes-physics.css.

const EXACT = {
  'bg-white': 'bg-surface-1',
  'bg-white/10': 'bg-surface-2',
  'bg-white/20': 'bg-surface-2',
  'bg-black': 'bg-surface-3',
  'bg-gray-50': 'bg-surface-2',
  'bg-gray-100': 'bg-surface-2',
  'bg-gray-200': 'bg-surface-2',
  'bg-gray-800': 'bg-surface-3',
  'bg-gray-900': 'bg-surface-3',
  'bg-slate-50': 'bg-surface-2',
  'bg-slate-100': 'bg-surface-2',
  'text-black': 'text-ink',
  'text-gray-900': 'text-ink',
  'text-gray-800': 'text-ink',
  'text-gray-700': 'text-ink',
  'text-gray-600': 'text-ink-muted',
  'text-gray-500': 'text-ink-muted',
  'text-gray-400': 'text-ink-subtle',
  'text-gray-300': 'text-ink-subtle',
  'text-slate-900': 'text-ink',
  'text-slate-800': 'text-ink',
  'text-slate-700': 'text-ink',
  'text-slate-500': 'text-ink-muted',
  'border-gray-200': 'border-hairline',
  'border-gray-300': 'border-hairline',
  'border-gray-700': 'border-hairline-strong',
  'border-slate-200': 'border-hairline',
  'border-slate-300': 'border-hairline',
  'divide-gray-200': 'divide-hairline'
};

const COLORS = 'blue|green|emerald|teal|cyan|purple|violet|indigo|pink|rose|red|orange|amber|yellow|lime|fuchsia|sky|gray|slate|zinc|neutral|stone';
const shade = '(50|100|200|300|400|500|600|700|800|900|950)';

const RULES = [
  { re: new RegExp('^bg-(' + COLORS + ')-' + shade + '(?:\\/\\d+)?$'), to: 'bg-surface-2' },
  { re: new RegExp('^hover:bg-(' + COLORS + ')-' + shade + '(?:\\/\\d+)?$'), to: 'hover:bg-surface-2' },
  { re: new RegExp('^text-(' + COLORS + ')-(' + shade + ')$'), to: 'text-ink' },
  { re: new RegExp('^border-(' + COLORS + ')-' + shade + '$'), to: 'border-hairline-strong' },
  { re: new RegExp('^divide-(' + COLORS + ')-' + shade + '$'), to: 'divide-hairline' },
  { re: new RegExp('^from-(' + COLORS + ')-' + shade + '$'), to: 'from-surface-2' },
  { re: new RegExp('^to-(' + COLORS + ')-' + shade + '$'), to: 'to-surface-3' },
  { re: new RegExp('^via-(' + COLORS + ')-' + shade + '$'), to: 'via-surface-3' }
];

function mapToken(t) {
  if (!t) return t;
  if (EXACT[t]) return EXACT[t];
  for (const r of RULES) if (r.re.test(t)) return r.to;
  return t;
}

function transformHtml(html) {
  if (typeof html !== 'string' || html.indexOf('class="') === -1) return html;
  return html.replace(/class="([^"]*)"/g, function (m, cls) {
    const out = cls.split(/\s+/).map(mapToken).join(' ');
    return 'class="' + out + '"';
  });
}

function transformDeep(value) {
  if (typeof value === 'string') return transformHtml(value);
  if (Array.isArray(value)) return value.map(transformDeep);
  if (value && typeof value === 'object') {
    const o = {};
    for (const k of Object.keys(value)) o[k] = transformDeep(value[k]);
    return o;
  }
  return value;
}

module.exports = { transformHtml: transformHtml, transformDeep: transformDeep, mapToken: mapToken };
