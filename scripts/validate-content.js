// scripts/validate-content.js — build-time validation gate for the JSON-driven
// content pages (formula sheets, short notes, PYQs).
//
// Scans data/{subject}/*.{formulas,shortnotes,pyq}.json (plus .INVALID.json
// variants used to prove the gate fails loudly). Every error is printed as:
//   [CONTENT-ERROR] <file> -> <field> -> <reason>
// and the process exits 1, so a broken content file can never reach a deploy
// (Netlify keeps the last good deploy when a build fails — by design).
//
// Validation runs automatically on require(); scripts/build-ssg.js wires it in
// with a plain require(). Also runnable standalone: node scripts/validate-content.js

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const SUBJECTS = ['physics', 'chemistry', 'maths'];
// Slugs that may NEVER name a chapter because they are reserved hub URLs.
const RESERVED_SLUGS = new Set(['formula-sheets', 'short-notes', 'pyq']);
// Matches data/{subject}/<slug>.formulas.json, <slug>.shortnotes.json,
// <slug>.pyq.json and the .INVALID.json variants (safety-gate test).
const CONTENT_RE = /\.(formulas|shortnotes|pyq)(\.INVALID)?\.json$/;

const chapters = require('../data/chapters.json');

// LaTeX commands that must always be written with a leading backslash in JSON
// source (so they survive JSON parsing as a single backslash). Scanned in:
//   formulas.latex, shortnotes.formulas, and $...$ segments of pyq
// question/options/solution. Never scans useWhen or plain English prose.
const LATEX_CMDS = 'frac|sqrt|text|vec|bar|hat|mu|nu|lambda|Delta|alpha|beta|gamma|theta|omega|pi|pm|times|cdot|cdots|ldots|circ|sin|cos|tan|cot|sec|csc|log|ln|lim|sum|int|infty|rightarrow|leftarrow|leq|geq|neq|approx|equiv|propto|quad|qquad|mathrm|mathbb|binom|partial|nabla|overline|overrightarrow|begin|end|left|right';
// Split a string into LaTeX segments: whole string for formulas/shortnotes,
// only $...$ segments for pyq.
function latexSegments(str, isPyq) {
  if (!isPyq || typeof str !== 'string') return [str || ''];
  const segs = [];
  const parts = String(str).split('$');
  for (let i = 1; i < parts.length; i += 2) segs.push(parts[i]);
  return segs;
}
// Check one LaTeX segment for missing backslashes and report as [CONTENT-ERROR].
function checkLatex(seg, fieldKey, err) {
  const reA = new RegExp('\\b(' + LATEX_CMDS + ')\\b', 'g');
  let m;
  while ((m = reA.exec(seg)) !== null) {
    if (m.index === 0 || seg[m.index - 1] !== '\\') {
      err(fieldKey, 'LaTeX command "' + m[0] + '" missing backslash prefix (found "' + m[0] + '{" without "\\")');
    }
  }
  const reB = /[A-Za-z]{2,}\{/g;
  while ((m = reB.exec(seg)) !== null) {
    const word = m[0].slice(0, -1);
    if ((m.index === 0 || seg[m.index - 1] !== '\\') && LATEX_CMDS.split('|').indexOf(word) !== -1) {
      err(fieldKey, 'LaTeX command "' + word + '{" missing backslash prefix (found "' + word + '{" without "\\")');
    }
  }
}
// Validate LaTeX backslashes in a content document.
function validateLatexBackslashes(d, type, err, prefix) {
  const isPyq = type === 'pyq';
  if (type === 'formulas') {
    (d.groups || []).forEach(function (g, gi) {
      (g.formulas || []).forEach(function (f, fi) {
        latexSegments(f.latex || '', isPyq).forEach(function (seg) {
          checkLatex(seg, prefix + '.groups[' + gi + '].formulas[' + fi + '].latex', err);
        });
      });
    });
  } else if (type === 'shortnotes') {
    (d.sections || []).forEach(function (s, si) {
      (s.formulas || []).forEach(function (f, fi) {
        latexSegments(f || '', isPyq).forEach(function (seg) {
          checkLatex(seg, prefix + '.sections[' + si + '].formulas[' + fi + ']', err);
        });
      });
    });
  } else if (type === 'pyq') {
    (d.questions || []).forEach(function (q, qi) {
      ['question', 'solution'].forEach(function (field) {
        latexSegments(q[field] || '', isPyq).forEach(function (seg) {
          checkLatex(seg, prefix + '.questions[' + qi + '].' + field, err);
        });
      });
      (q.options || []).forEach(function (o, oi) {
        latexSegments(o || '', isPyq).forEach(function (seg) {
          checkLatex(seg, prefix + '.questions[' + qi + '].options[' + oi + ']', err);
        });
      });
    });
  }
}

// Fast lookup of every real chapter as "subject/slug", plus a subject-agnostic
// set of all slugs for the "does this slug exist at all?" check.
const chapterSet = new Set();
const slugSet = new Set();
for (const sub of Object.keys(chapters)) {
  for (const c of chapters[sub]) {
    chapterSet.add(sub + '/' + c.slug);
    slugSet.add(c.slug);
  }
}

// Returns every content file on disk: { file, rel, subject, slug, type, invalid }
function findContentFiles() {
  const out = [];
  for (const sub of SUBJECTS) {
    const dir = path.join(DATA_DIR, sub);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const m = CONTENT_RE.exec(name);
      if (!m) continue;
      out.push({
        file: path.join(dir, name),
        rel: 'data/' + sub + '/' + name,
        subject: sub,
        slug: name.replace(CONTENT_RE, ''),
        type: m[1],
        invalid: Boolean(m[2])
      });
    }
  }
  return out;
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function validateFormulas(d, err) {
  if (!Array.isArray(d.groups) || d.groups.length < 2) {
    err('groups', 'expected >=2 groups, got ' + (Array.isArray(d.groups) ? d.groups.length : 'none'));
    return;
  }
  let total = 0;
  d.groups.forEach(function (g, gi) {
    if (!g || !isNonEmptyString(g.name)) err('groups[' + gi + '].name', 'required non-empty');
    if (!g || !Array.isArray(g.formulas) || g.formulas.length === 0) {
      err('groups[' + gi + '].formulas', 'expected a non-empty array');
      return;
    }
    g.formulas.forEach(function (f, fi) {
      const key = 'groups[' + gi + '].formulas[' + fi + ']';
      if (!f || typeof f !== 'object') { err(key, 'required object'); return; }
      if (!isNonEmptyString(f.latex)) err(key + '.latex', 'required non-empty');
      if (!isNonEmptyString(f.useWhen)) err(key + '.useWhen', 'required non-empty');
      else if (f.useWhen.trim().length < 8) err(key + '.useWhen', 'must be >= 8 chars (got ' + f.useWhen.trim().length + ')');
      if (f.note !== undefined && typeof f.note !== 'string') err(key + '.note', 'must be a string when present');
      total++;
    });
  });
  if (total < 8) err('groups', 'expected >=8 formulas total, got ' + total);
  validateLatexBackslashes(d, 'formulas', err, '');
}

function validateShortnotes(d, err) {
  if (!Array.isArray(d.sections) || d.sections.length < 3) {
    err('sections', 'expected >=3 sections, got ' + (Array.isArray(d.sections) ? d.sections.length : 'none'));
    return;
  }
  d.sections.forEach(function (s, si) {
    if (!s || !isNonEmptyString(s.heading)) err('sections[' + si + '].heading', 'required non-empty');
    if (!s || !Array.isArray(s.points) || s.points.length < 3) {
      err('sections[' + si + '].points', 'expected >=3 non-empty points, got ' + (s && Array.isArray(s.points) ? s.points.length : 'none'));
      return;
    }
    s.points.forEach(function (p, pi) {
      if (!isNonEmptyString(p)) err('sections[' + si + '].points[' + pi + ']', 'must be a non-empty string');
    });
    if (s.formulas !== undefined) {
      if (!Array.isArray(s.formulas)) err('sections[' + si + '].formulas', 'must be an array of LaTeX strings');
      else s.formulas.forEach(function (f, fi) {
        if (!isNonEmptyString(f)) err('sections[' + si + '].formulas[' + fi + ']', 'must be a non-empty string');
      });
    }
  });
  validateLatexBackslashes(d, 'shortnotes', err, '');
}

function validatePyq(d, err) {
  if (!Array.isArray(d.questions) || d.questions.length < 5) {
    err('questions', 'expected >=5 questions, got ' + (Array.isArray(d.questions) ? d.questions.length : 'none'));
    return;
  }
  const seen = new Set();
  d.questions.forEach(function (q, qi) {
    const key = 'questions[' + qi + ']';
    if (!q || typeof q !== 'object') { err(key, 'required object'); return; }
    if (!isNonEmptyString(q.id)) err(key + '.id', 'required non-empty');
    else if (seen.has(q.id)) err(key + '.id', 'duplicate id "' + q.id + '"');
    else seen.add(q.id);
    if (!isNonEmptyString(q.exam)) err(key + '.exam', 'required non-empty (use "Practice" when provenance is unverifiable)');
    if (!isNonEmptyString(q.question)) err(key + '.question', 'required non-empty');
    if (!isNonEmptyString(q.solution) || q.solution.trim().length < 30) {
      err(key + '.solution', 'required, >= 30 chars (got ' + (isNonEmptyString(q.solution) ? q.solution.trim().length : 0) + ')');
    }
    // ANTI-FABRICATION RULE: year/shift may ONLY be set for genuine JEE Main /
    // JEE Advanced papers (user-provided source). Never invent provenance.
    if ((q.year !== undefined || q.shift !== undefined) && q.exam !== 'JEE Main' && q.exam !== 'JEE Advanced') {
      err(key + '.year/shift', 'year/shift allowed only when exam is "JEE Main" or "JEE Advanced" (got "' + q.exam + '") — never invent provenance');
    }
    if (q.year !== undefined && !Number.isInteger(q.year)) err(key + '.year', 'must be an integer year when present');
    if (q.shift !== undefined && !isNonEmptyString(q.shift)) err(key + '.shift', 'must be a non-empty string when present');
    if (q.marks !== undefined && typeof q.marks !== 'number') err(key + '.marks', 'must be a number when present');
    if (q.options !== undefined) {
      if (!Array.isArray(q.options) || q.options.length < 2) {
        err(key + '.options', 'must be an array with >= 2 options when present');
      } else {
        q.options.forEach(function (o, oi) {
          if (!isNonEmptyString(o)) err(key + '.options[' + oi + ']', 'must be a non-empty string');
        });
        // options present => MCQ => answer must be one of A/B/C/D
        if (!isNonEmptyString(q.answer) || !/^[A-Da-d]$/.test(q.answer.trim())) {
          err(key + '.answer', 'MCQ answer must be one of A/B/C/D when options are present');
        }
      }
    }
  });
  validateLatexBackslashes(d, 'pyq', err, '');
}

function validateEntry(entry) {
  const errors = [];
  const err = function (field, reason) { errors.push(entry.rel + ' -> ' + field + ' -> ' + reason); };

  let d;
  try {
    d = JSON.parse(fs.readFileSync(entry.file, 'utf8'));
  } catch (e) {
    err('JSON', 'parse failed: ' + e.message);
    return errors;
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    err('root', 'expected a JSON object');
    return errors;
  }

  // ---- shared checks (all 3 types) ----
  if (!isNonEmptyString(d.chapter)) {
    err('chapter', 'required non-empty string');
  } else {
    if (RESERVED_SLUGS.has(d.chapter)) {
      err('chapter', 'reserved slug "' + d.chapter + '" collides with hub URLs (formula-sheets/short-notes/pyq)');
    }
    if (!slugSet.has(d.chapter)) {
      err('chapter', 'slug "' + d.chapter + '" not found in data/chapters.json');
    }
  }
  if (!SUBJECTS.includes(d.subject)) {
    err('subject', 'must be one of ' + SUBJECTS.join(', ') + ', got ' + JSON.stringify(d.subject));
  } else {
    if (d.subject !== entry.subject) {
      err('subject', 'subject "' + d.subject + '" does not match folder "' + entry.subject + '"');
    }
    if (isNonEmptyString(d.chapter) && !chapterSet.has(d.subject + '/' + d.chapter)) {
      err('chapter', 'slug "' + d.chapter + '" does not exist under subject "' + d.subject + '"');
    }
  }
  const upd = String(d.updated === undefined ? '' : d.updated);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(upd) || isNaN(Date.parse(upd))) {
    err('updated', 'required ISO date YYYY-MM-DD, got ' + JSON.stringify(d.updated));
  }
  if (d.faqs !== undefined) {
    if (!Array.isArray(d.faqs)) err('faqs', 'must be an array of {q,a}');
    else d.faqs.forEach(function (f, i) {
      if (!f || typeof f !== 'object') { err('faqs[' + i + ']', 'required object'); return; }
      if (!isNonEmptyString(f.q)) err('faqs[' + i + '].q', 'required non-empty');
      if (!isNonEmptyString(f.a)) err('faqs[' + i + '].a', 'required non-empty');
    });
  }

  // ---- type-specific checks ----
  if (entry.type === 'formulas') validateFormulas(d, err);
  else if (entry.type === 'shortnotes') validateShortnotes(d, err);
  else if (entry.type === 'pyq') validatePyq(d, err);

  return errors;
}

// Validates every content file on disk; returns all errors found.
function validateAll() {
  const errors = [];
  for (const entry of findContentFiles()) {
    const errs = validateEntry(entry);
    for (const e of errs) errors.push(e);
  }
  return errors;
}

// Run the gate on require() so every consumer (build-ssg, CLI) gets it for free.
const errors = validateAll();
if (errors.length) {
  errors.forEach(function (e) { console.log('[CONTENT-ERROR] ' + e); });
  process.exit(1);
}

module.exports = { findContentFiles: findContentFiles, validateAll: validateAll, CONTENT_RE: CONTENT_RE };