// scripts/seo-helpers.js — shared SEO metadata, image extraction, and internal/external link graph
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// Cross-subject and intra-subject chapter relationship graph (subject/slug -> related keys)
const RELATED_GRAPH = {
  // Physics
  'physics/units-and-dimensions': ['physics/kinematics', 'physics/laws-of-motion', 'physics/electrostatics', 'physics/capacitance', 'chemistry/some-basic-concepts-of-chemistry'],
  'physics/kinematics': ['physics/units-and-dimensions', 'physics/laws-of-motion', 'physics/work-energy-and-power', 'maths/vector-algebra', 'maths/application-of-derivatives'],
  'physics/laws-of-motion': ['physics/kinematics', 'physics/work-energy-and-power', 'physics/centre-of-mass-and-collision', 'physics/rotational-motion', 'maths/vector-algebra'],
  'physics/work-energy-and-power': ['physics/laws-of-motion', 'physics/centre-of-mass-and-collision', 'physics/rotational-motion', 'physics/gravitation', 'maths/definite-integration'],
  'physics/rotational-motion': ['physics/centre-of-mass-and-collision', 'physics/work-energy-and-power', 'physics/simple-harmonic-motion', 'physics/fluid-mechanics', 'maths/vector-algebra'],
  'physics/gravitation': ['physics/work-energy-and-power', 'physics/electrostatics', 'physics/rotational-motion', 'physics/simple-harmonic-motion'],
  'physics/fluid-mechanics': ['physics/laws-of-motion', 'physics/work-energy-and-power', 'physics/thermal-properties-of-matter', 'physics/simple-harmonic-motion', 'chemistry/states-of-matter'],
  'physics/centre-of-mass-and-collision': ['physics/laws-of-motion', 'physics/work-energy-and-power', 'physics/rotational-motion', 'physics/kinematics'],
  'physics/thermal-properties-of-matter': ['physics/thermodynamics', 'physics/kinetic-theory-of-gases', 'physics/fluid-mechanics', 'chemistry/thermodynamics'],
  'physics/thermodynamics': ['physics/kinetic-theory-of-gases', 'physics/thermal-properties-of-matter', 'chemistry/thermodynamics', 'chemistry/states-of-matter'],
  'physics/kinetic-theory-of-gases': ['physics/thermodynamics', 'physics/thermal-properties-of-matter', 'chemistry/states-of-matter', 'chemistry/thermodynamics'],
  'physics/simple-harmonic-motion': ['physics/wave-motion', 'physics/rotational-motion', 'physics/work-energy-and-power', 'maths/trigonometry'],
  'physics/wave-motion': ['physics/simple-harmonic-motion', 'physics/wave-optics', 'physics/electromagnetic-waves', 'maths/trigonometry'],
  'physics/electrostatics': ['physics/capacitance', 'physics/gravitation', 'physics/current-electricity', 'maths/vector-algebra'],
  'physics/capacitance': ['physics/electrostatics', 'physics/current-electricity', 'physics/alternating-current', 'maths/differential-equations'],
  'physics/current-electricity': ['physics/capacitance', 'physics/electrostatics', 'physics/magnetic-effect-of-current-and-magnetism', 'physics/semiconductors'],
  'physics/magnetic-effect-of-current-and-magnetism': ['physics/current-electricity', 'physics/electromagnetic-induction', 'physics/electrostatics', 'maths/vector-algebra'],
  'physics/electromagnetic-induction': ['physics/magnetic-effect-of-current-and-magnetism', 'physics/alternating-current', 'physics/current-electricity', 'physics/electromagnetic-waves'],
  'physics/alternating-current': ['physics/electromagnetic-induction', 'physics/capacitance', 'physics/electromagnetic-waves', 'maths/complex-numbers'],
  'physics/electromagnetic-waves': ['physics/alternating-current', 'physics/wave-optics', 'physics/wave-motion', 'physics/dual-nature-of-radiation-and-matter'],
  'physics/ray-optics': ['physics/wave-optics', 'physics/electromagnetic-waves', 'maths/straight-lines', 'maths/trigonometry'],
  'physics/wave-optics': ['physics/ray-optics', 'physics/wave-motion', 'physics/electromagnetic-waves', 'physics/dual-nature-of-radiation-and-matter'],
  'physics/semiconductors': ['physics/current-electricity', 'physics/dual-nature-of-radiation-and-matter', 'physics/atoms-and-nuclei'],
  'physics/dual-nature-of-radiation-and-matter': ['physics/atoms-and-nuclei', 'physics/wave-optics', 'chemistry/atomic-structure', 'physics/semiconductors'],
  'physics/atoms-and-nuclei': ['physics/dual-nature-of-radiation-and-matter', 'chemistry/atomic-structure', 'physics/electrostatics', 'physics/semiconductors'],

  // Chemistry
  'chemistry/some-basic-concepts-of-chemistry': ['chemistry/states-of-matter', 'chemistry/atomic-structure', 'chemistry/redox-reactions', 'chemistry/ionic-equilibrium', 'physics/units-and-dimensions'],
  'chemistry/atomic-structure': ['chemistry/periodic-classification', 'chemistry/chemical-bonding', 'physics/atoms-and-nuclei', 'physics/dual-nature-of-radiation-and-matter'],
  'chemistry/states-of-matter': ['chemistry/some-basic-concepts-of-chemistry', 'chemistry/thermodynamics', 'physics/kinetic-theory-of-gases', 'physics/thermodynamics'],
  'chemistry/thermodynamics': ['chemistry/chemical-equilibrium', 'chemistry/electrochemistry', 'physics/thermodynamics', 'physics/kinetic-theory-of-gases'],
  'chemistry/chemical-equilibrium': ['chemistry/ionic-equilibrium', 'chemistry/thermodynamics', 'chemistry/chemical-kinetics', 'maths/quadratic-equations'],
  'chemistry/ionic-equilibrium': ['chemistry/chemical-equilibrium', 'chemistry/electrochemistry', 'chemistry/some-basic-concepts-of-chemistry', 'maths/quadratic-equations'],
  'chemistry/redox-reactions': ['chemistry/electrochemistry', 'chemistry/some-basic-concepts-of-chemistry', 'chemistry/d-and-f-block'],
  'chemistry/electrochemistry': ['chemistry/redox-reactions', 'chemistry/thermodynamics', 'chemistry/ionic-equilibrium', 'physics/current-electricity'],
  'chemistry/chemical-kinetics': ['chemistry/chemical-equilibrium', 'chemistry/surface-chemistry', 'chemistry/thermodynamics', 'maths/differential-equations'],
  'chemistry/surface-chemistry': ['chemistry/chemical-kinetics', 'chemistry/states-of-matter', 'chemistry/biomolecules'],
  'chemistry/periodic-classification': ['chemistry/atomic-structure', 'chemistry/chemical-bonding', 'chemistry/d-and-f-block'],
  'chemistry/chemical-bonding': ['chemistry/periodic-classification', 'chemistry/coordination-compounds', 'chemistry/general-organic-chemistry'],
  'chemistry/d-and-f-block': ['chemistry/coordination-compounds', 'chemistry/periodic-classification', 'chemistry/redox-reactions'],
  'chemistry/coordination-compounds': ['chemistry/chemical-bonding', 'chemistry/d-and-f-block', 'chemistry/iupac-nomenclature'],
  'chemistry/general-organic-chemistry': ['chemistry/iupac-nomenclature', 'chemistry/hydrocarbons', 'chemistry/haloalkanes-and-haloarenes', 'chemistry/chemical-bonding'],
  'chemistry/iupac-nomenclature': ['chemistry/general-organic-chemistry', 'chemistry/hydrocarbons', 'chemistry/aldehydes-ketones-carboxylic-acids'],
  'chemistry/hydrocarbons': ['chemistry/general-organic-chemistry', 'chemistry/haloalkanes-and-haloarenes', 'chemistry/alcohols-phenols-ethers', 'chemistry/aldehydes-ketones-carboxylic-acids'],
  'chemistry/haloalkanes-and-haloarenes': ['chemistry/general-organic-chemistry', 'chemistry/hydrocarbons', 'chemistry/alcohols-phenols-ethers'],
  'chemistry/alcohols-phenols-ethers': ['chemistry/haloalkanes-and-haloarenes', 'chemistry/aldehydes-ketones-carboxylic-acids', 'chemistry/general-organic-chemistry'],
  'chemistry/aldehydes-ketones-carboxylic-acids': ['chemistry/alcohols-phenols-ethers', 'chemistry/amines', 'chemistry/general-organic-chemistry'],
  'chemistry/amines': ['chemistry/aldehydes-ketones-carboxylic-acids', 'chemistry/general-organic-chemistry', 'chemistry/biomolecules'],
  'chemistry/biomolecules': ['chemistry/amines', 'chemistry/aldehydes-ketones-carboxylic-acids', 'chemistry/surface-chemistry'],

  // Maths
  'maths/sets': ['maths/relations-and-functions', 'maths/permutations-and-combinations', 'maths/probability'],
  'maths/relations-and-functions': ['maths/sets', 'maths/limits', 'maths/continuity-and-differentiability', 'maths/quadratic-equations'],
  'maths/complex-numbers': ['maths/quadratic-equations', 'maths/trigonometry', 'maths/sequences-and-series', 'maths/vector-algebra'],
  'maths/quadratic-equations': ['maths/complex-numbers', 'maths/sequences-and-series', 'maths/application-of-derivatives', 'chemistry/ionic-equilibrium'],
  'maths/sequences-and-series': ['maths/quadratic-equations', 'maths/binomial-theorem', 'maths/principle-of-mathematical-induction', 'maths/limits'],
  'maths/permutations-and-combinations': ['maths/probability', 'maths/binomial-theorem', 'maths/sets'],
  'maths/binomial-theorem': ['maths/permutations-and-combinations', 'maths/sequences-and-series', 'maths/limits'],
  'maths/principle-of-mathematical-induction': ['maths/sequences-and-series', 'maths/binomial-theorem', 'maths/mathematical-reasoning'],
  'maths/mathematical-reasoning': ['maths/sets', 'maths/principle-of-mathematical-induction', 'maths/relations-and-functions'],
  'maths/matrices': ['maths/determinants', 'maths/three-dimensional-geometry', 'maths/vector-algebra'],
  'maths/determinants': ['maths/matrices', 'maths/three-dimensional-geometry', 'maths/straight-lines'],
  'maths/limits': ['maths/continuity-and-differentiability', 'maths/sequences-and-series', 'maths/trigonometry'],
  'maths/continuity-and-differentiability': ['maths/limits', 'maths/application-of-derivatives', 'maths/indefinite-integration'],
  'maths/application-of-derivatives': ['maths/continuity-and-differentiability', 'maths/definite-integration', 'maths/quadratic-equations'],
  'maths/indefinite-integration': ['maths/definite-integration', 'maths/differential-equations', 'maths/continuity-and-differentiability'],
  'maths/definite-integration': ['maths/indefinite-integration', 'maths/differential-equations', 'maths/application-of-derivatives'],
  'maths/differential-equations': ['maths/indefinite-integration', 'maths/definite-integration', 'physics/capacitance'],
  'maths/straight-lines': ['maths/circle', 'maths/parabola', 'maths/three-dimensional-geometry'],
  'maths/circle': ['maths/straight-lines', 'maths/parabola', 'maths/ellipse', 'maths/hyperbola'],
  'maths/parabola': ['maths/circle', 'maths/ellipse', 'maths/hyperbola', 'maths/straight-lines'],
  'maths/ellipse': ['maths/parabola', 'maths/hyperbola', 'maths/circle'],
  'maths/hyperbola': ['maths/ellipse', 'maths/parabola', 'maths/circle'],
  'maths/trigonometry': ['maths/complex-numbers', 'maths/limits', 'maths/indefinite-integration', 'physics/simple-harmonic-motion'],
  'maths/vector-algebra': ['maths/three-dimensional-geometry', 'maths/determinants', 'physics/kinematics'],
  'maths/three-dimensional-geometry': ['maths/vector-algebra', 'maths/straight-lines', 'maths/matrices'],
  'maths/probability': ['maths/permutations-and-combinations', 'maths/sets', 'maths/statistics'],
  'maths/statistics': ['maths/probability', 'maths/sequences-and-series', 'maths/sets']
};

const EXTERNAL_REFS = {
  physics: [
    { label: 'NCERT Class 11 & 12 Physics Textbooks', url: 'https://ncert.nic.in/textbook.php' },
    { label: 'NTA JEE Main Official Syllabus & Updates', url: 'https://jeemain.nta.nic.in/' },
    { label: 'JEE Advanced Official Portal', url: 'https://jeeadv.ac.in/' }
  ],
  chemistry: [
    { label: 'NCERT Class 11 & 12 Chemistry Textbooks', url: 'https://ncert.nic.in/textbook.php' },
    { label: 'IUPAC Gold Book (Chemical Terminology)', url: 'https://goldbook.iupac.org/' },
    { label: 'NTA JEE Main Official Portal', url: 'https://jeemain.nta.nic.in/' }
  ],
  maths: [
    { label: 'NCERT Class 11 & 12 Mathematics Textbooks', url: 'https://ncert.nic.in/textbook.php' },
    { label: 'NTA JEE Main Official Syllabus', url: 'https://jeemain.nta.nic.in/' },
    { label: 'JEE Advanced Official Portal', url: 'https://jeeadv.ac.in/' }
  ]
};

function extractHeroMedia(sectionsOrHtml, slug, subject) {
  const html = Array.isArray(sectionsOrHtml)
    ? sectionsOrHtml.map(s => s.html || '').join('\n')
    : String(sectionsOrHtml || '');

  let desktop = '';
  let mobile = '';

  const srcMatch = html.match(/<img[^>]+src="(\/(?:jee|blog)\/[^"]+\.(?:webp|png|jpe?g))"/i);
  if (srcMatch) desktop = srcMatch[1];

  const srcsetMatch = html.match(/srcset="([^"]+)"/i);
  if (srcsetMatch) {
    const parts = srcsetMatch[1].split(',');
    for (const part of parts) {
      const url = part.trim().split(/\s+/)[0];
      if (/-mobile\./i.test(url)) mobile = url;
      else if (url && !desktop) desktop = url;
    }
  }

  if (!desktop && subject && slug && ['physics', 'chemistry', 'maths'].includes(subject)) {
    const candidate = `/jee/${subject}/${slug}.webp`;
    if (fs.existsSync(path.join(ROOT, 'jee', subject, `${slug}.webp`))) {
      desktop = candidate;
    }
  }

  if (!mobile && desktop && desktop.endsWith('.webp')) {
    const mobCandidate = desktop.replace(/\.webp$/, '-mobile.webp');
    if (fs.existsSync(path.join(ROOT, mobCandidate.replace(/^\//, '')))) {
      mobile = mobCandidate;
    }
  }

  return {
    ogImage: desktop || '/logo-header.webp',
    ogImageWidth: desktop ? 1424 : 128,
    ogImageHeight: desktop ? 752 : 128,
    heroDesktopImage: desktop,
    heroMobileImage: mobile || desktop
  };
}

function buildChapterLookup(chaptersData) {
  const map = {};
  for (const sub of Object.keys(chaptersData || {})) {
    chaptersData[sub].forEach((c, idx) => {
      map[`${sub}/${c.slug}`] = {
        subject: sub,
        slug: c.slug,
        title: c.title,
        num: c.num || '',
        readTime: c.readTime || '',
        blurb: c.blurb || c.metaDescription || '',
        index: idx
      };
    });
  }
  return map;
}

function getChapterRelations(subject, slug, chaptersData) {
  const list = (chaptersData && chaptersData[subject]) || [];
  const idx = list.findIndex(c => c.slug === slug);
  const prev = idx > 0 ? { subject, ...list[idx - 1] } : null;
  const next = idx >= 0 && idx < list.length - 1 ? { subject, ...list[idx + 1] } : null;

  const lookup = buildChapterLookup(chaptersData);
  const key = `${subject}/${slug}`;
  const mappedKeys = RELATED_GRAPH[key] || [];
  const related = [];
  const seen = new Set([key]);
  if (prev) seen.add(`${subject}/${prev.slug}`);
  if (next) seen.add(`${subject}/${next.slug}`);

  for (const rk of mappedKeys) {
    if (lookup[rk] && !seen.has(rk)) {
      related.push(lookup[rk]);
      seen.add(rk);
    }
  }
  // Top up from same subject if fewer than 4 related
  for (const c of list) {
    if (related.length >= 5) break;
    const ck = `${subject}/${c.slug}`;
    if (!seen.has(ck)) {
      related.push(lookup[ck]);
      seen.add(ck);
    }
  }

  return {
    prev,
    next,
    related: related.slice(0, 5),
    externalRefs: EXTERNAL_REFS[subject] || EXTERNAL_REFS.physics,
    subjectLabel: subject === 'maths' ? 'Mathematics' : subject.charAt(0).toUpperCase() + subject.slice(1)
  };
}

function formatDisplayDate(iso) {
  if (!iso) return 'December 2026';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const DEFAULT_BLOG_LINKS = [
  { href: '/blog/jee-main-2026-do-or-die-chapters-to-score-200-marks', title: 'JEE Main 2026 Do-or-Die Chapters (200+ Marks)', tag: 'Strategy' },
  { href: '/blog/comedk-2026-registration-exam-date-application-form-fees', title: 'COMEDK 2026 Dates, Fees & Registration', tag: 'Exam' },
  { href: '/blog/iiith-ugee-2026-registration-date-eligibility-and-application-process', title: 'IIIT-H UGEE 2026 Full Form, Dates & Fees', tag: 'Exam' },
  { href: '/blog/wbjee-2026-registration-date-exam-date-application-form', title: 'WBJEE 2026 Registration Date & Fees', tag: 'Exam' }
];

module.exports = {
  extractHeroMedia,
  getChapterRelations,
  formatDisplayDate,
  DEFAULT_BLOG_LINKS,
  EXTERNAL_REFS
};
