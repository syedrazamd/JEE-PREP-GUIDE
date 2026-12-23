const fs = require('fs');
const chapters = [
  'physics/kinematics','physics/electrostatics','physics/gravitation',
  'physics/current-electricity','physics/thermodynamics',
  'chemistry/atomic-structure','chemistry/chemical-equilibrium','chemistry/coordination-compounds','chemistry/some-basic-concepts-of-chemistry',
  'maths/quadratic-equations','maths/limits','maths/matrices'
];
let totalOK = true;
for (const c of chapters) {
  try {
    const d = JSON.parse(fs.readFileSync('data/' + c + '.formulas.json', 'utf8'));
    const a = d.groups.flatMap(g => g.formulas);
    console.log(c + ': ' + a.length + ' formulas');
    let hasError = false;
    for (const f of a) {
      const latex = f.latex;
      const bad = latex.match(/\\[a-zA-Z]+/g);
      if (bad) {
        console.log('  BAD LATEX: ' + latex + ' -> matches: ' + JSON.stringify(bad));
        totalOK = false;
      }
    }
  } catch (e) {
    console.log(c + ': ERROR ' + e.message);
    totalOK = false;
  }
}
console.log('\nAll LaTeX valid: ' + totalOK);
