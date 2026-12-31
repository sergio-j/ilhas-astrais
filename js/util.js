'use strict';
/* ============ utilidades ============ */
const $=s=>document.querySelector(s);
/* número para os dígitos pixel (0-9 e K): inteiro até 99.999, depois em milhares; acima de 1 bilhão => null (cai no texto) */
const pxNum=n=>{n=Math.floor(n);if(!(n>=0))return null;if(n<100000)return String(n);if(n<1e6)return Math.floor(n/1e3)+'K';if(n<1e9)return Math.floor(n/1e6)+'M';if(n<1e12)return Math.floor(n/1e9)+'B';if(n<1e15)return Math.floor(n/1e12)+'T';return null}; // K/M/B têm glifos próprios; acima de 1T cai no texto
const fmt=n=>{n=Math.max(0,n);if(n<1000)return String(Math.floor(n));const u=['','K','M','B','T','Qa','Qi','Sx'];let i=0;while(n>=1000&&i<u.length-1){n/=1000;i++}return(n<10?n.toFixed(2):n<100?n.toFixed(1):Math.floor(n))+u[i]};
const pct=n=>(n*100).toFixed(n*100%1?1:0)+'%';
const PCT_STATS=['crit','spd','dodge','block','pen','ls'];
const fmtStat=(st,v)=>PCT_STATS.includes(st)?'+'+(v*100).toFixed(1)+'%':st==='regen'?'+'+(v*100).toFixed(2)+'%/s':'+'+fmt(v);
/* RNG injetável: todo sorteio de regra passa por rand(). Testes chamam setRng(seeded(n)). */
let RNG=Math.random;
const rand=()=>RNG();
const setRng=f=>{RNG=typeof f==='function'?f:Math.random};
function seeded(seed){ // mulberry32
  let a=seed>>>0;
  return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
}
const chance=p=>p>0&&rand()<p;
