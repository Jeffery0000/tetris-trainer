import { opening, newRun, plan } from '../js/mech.js';
import { H } from '../js/engine.js';
const perms=(a)=>a.length<2?[a]:a.flatMap((x,i)=>perms([...a.slice(0,i),...a.slice(i+1)]).map(r=>[x,...r]));
let ok=0,all=perms([...'IJLOSTZ']),bad=[];
for(const q of all){const r=newRun(opening(process.env.OP || 'short'),new Array(H).fill(0));const m=plan(r,'',[...q]);if(m&&m.line.length>=6)ok++;else bad.push(q.join(''))}
console.log(ok,all.length,(ok/all.length*100).toFixed(1)+'%',bad.filter((_,i)=>i%60==0).join(' '));
