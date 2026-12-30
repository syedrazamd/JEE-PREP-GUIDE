// scripts/diagnose-blockers.js — read-only
const fs=require('fs'),path=require('path');
const CTRL=/[\x00-\x08\x0B\x0C\x0E-\x1F]|\t|\n|\r/;
let eaten=[],proseMath=[],titles=new Map();

console.log('=== 1. EATEN BACKSLASHES (control chars inside parsed strings) ===');
for(const s of ['physics','chemistry','maths']){
  const d=`data/${s}`; if(!fs.existsSync(d))continue;
  for(const f of fs.readdirSync(d).filter(x=>x.endsWith('.json'))){
    const p=path.join(d,f); let j; try{j=JSON.parse(fs.readFileSync(p,'utf8'))}catch{continue}
    const walk=(o,k)=>{
      if(typeof o==='string'){ if(CTRL.test(o)) eaten.push([p,k,JSON.stringify(o).slice(0,90)]); }
      else if(Array.isArray(o)) o.forEach((v,i)=>walk(v,`${k}[${i}]`));
      else if(o&&typeof o==='object') Object.keys(o).forEach(x=>walk(o[x],k?`${k}.${x}`:x));
    };
    walk(j,'');
  }
}
eaten.forEach(([p,k,v])=>console.log(`  ${p}\n    ${k} = ${v}`));
console.log(`  TOTAL: ${eaten.length}\n`);

console.log('=== 2. $...$ INSIDE PROSE FIELDS (pipeline may not process these) ===');
for(const s of ['physics','chemistry','maths']){
  const d=`data/${s}`; if(!fs.existsSync(d))continue;
  for(const f of fs.readdirSync(d).filter(x=>x.endsWith('.json'))){
    const p=path.join(d,f); let j; try{j=JSON.parse(fs.readFileSync(p,'utf8'))}catch{continue}
    (j.groups||[]).forEach((g,gi)=>(g.formulas||[]).forEach((x,fi)=>{
      if(/\$[^$]+\$/.test(x.useWhen||'')) proseMath.push([p,`groups[${gi}].formulas[${fi}].useWhen`]);
    }));
    (j.sections||[]).forEach((sec,si)=>(sec.points||[]).forEach((pt,pi)=>{
      if(/\$[^$]+\$/.test(pt)) proseMath.push([p,`sections[${si}].points[${pi}]`]);
    }));
    (j.questions||[]).forEach(q=>{
      if(/\$[^$]+\$/.test(q.solution||'')) proseMath.push([p,`${q.id}.solution`]);
    });
  }
}
proseMath.forEach(([p,k])=>console.log(`  ${p}  ${k}`));
console.log(`  TOTAL: ${proseMath.length}\n`);

console.log('=== 3. WHERE TITLES ARE BUILT ===');
const {execSync}=require('child_process');
const sh=c=>{try{return execSync(c,{encoding:'utf8'})}catch{return''}};
['scripts/build-ssg.js','server.js'].forEach(f=>{
  if(!fs.existsSync(f))return;
  sh(`grep -n "title" ${f}`).split('\n').filter(Boolean).slice(0,20).forEach(l=>console.log(`  ${f}:${l}`));
});
console.log('\n  Does the pipeline math-render prose fields?');
['scripts/build-ssg.js','server.js'].forEach(f=>{
  if(!fs.existsSync(f))return;
  sh(`grep -n "useWhen\\|points\\|renderMath\\|katex" ${f}`).split('\n').filter(Boolean).slice(0,25).forEach(l=>console.log(`  ${f}:${l}`));
});
