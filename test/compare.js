const fs=require('fs'), path=require('path');
const {calculate}=require('../www/calc.js');
const dir=process.argv[2];
const cases=JSON.parse(fs.readFileSync(path.join(dir,'cases.json')));
const ids=['res1','main1','main2','main3','main4','res4','fwd','ctr','aft','upr'];
let worst=0, fails=0, checks=0;
const cmp=(k,label,a,b,tol=1e-6)=>{checks++;const d=Math.abs(a-b)/Math.max(1,Math.abs(b)); worst=Math.max(worst,d); if(!(d<tol)){fails++;console.log(`case ${k} ${label}: app=${a} sheet=${b}`);}};
cases.forEach((c,k)=>{
  const rows=fs.readFileSync(path.join(dir,`case${String(k).padStart(2,'0')}.csv`),'utf8').split('\n').map(l=>l.split('\t'));
  const cell=(ref)=>{const col=ref.charCodeAt(0)-65,row=+ref.slice(1)-1;return rows[row][col];};
  const r=calculate(c);
  if(!r.ok){fails++;console.log('case',k,'errors',r.errors);return;}
  r.tanks.forEach((t,i)=>{cmp(k,'arm '+t.id,t.arm,+cell('C'+(8+i)));cmp(k,'mom '+t.id,t.moment,+cell('D'+(8+i)));});
  cmp(k,'fuel wt',r.fuelWeight,+cell('B19'));cmp(k,'fuel mom',r.fuelMoment,+cell('D19'));
  cmp(k,'cargo mom',r.cargoMoment,+cell('D37'));
  cmp(k,'adj wt',r.adjustedWeight,+cell('B39'));cmp(k,'adj mom',r.adjustedMoment,+cell('D39'));
  cmp(k,'cg',r.cgArm,+cell('C39'));cmp(k,'%mac',r.percentMAC,+cell('B41'));
  checks++; if(cell('C41').trim()!==r.limitMessage){fails++;console.log('case',k,'msg',cell('C41'),r.limitMessage);}
  if(k<3||r.exceedsAft) console.log(`case ${k}: wt ${r.adjustedWeight} CG ${r.cgArm.toFixed(2)} %MAC ${r.percentMAC.toFixed(2)} ${r.limitMessage}`);
});
console.log(`${checks} checks, ${fails} failures, worst relative diff ${worst.toExponential(2)}`);
process.exit(fails?1:0);
