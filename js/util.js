'use strict';
/* ============ utilidades ============ */
const $=s=>document.querySelector(s);
/* número para os dígitos pixel (0-9 e K): inteiro até 99.999, depois em milhares; acima de 1 bilhão => null (cai no texto) */
const NUM_SUF=['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc']; // mil, milhão, bilhão, trilhão, quatrilhão (1e15), quintilhão (1e18), sextilhão (1e21), septilhão, octilhão, nonilhão, decilhão (1e33)
const numScale=n=>{let i=0;while(i<NUM_SUF.length-1&&n>=+('1e'+3*(i+1)))i++;return[n/+('1e'+3*i),i]}; // uma divisão só, com a potência exata: dividir 11 vezes por 1000 acumula erro (1e33 virava 999No)
const pxNum=n=>{n=Math.floor(n);if(!(n>=0))return null;if(n<100000)return String(n);const[v,i]=numScale(n);return v>=1000?null:Math.floor(v)+NUM_SUF[i]}; // todas as letras (K M B T Qa Qi Sx Sp Oc No Dc) têm glifos próprios; só acima de 999Dc (1e36) cai no texto
const fmt=n=>{n=Math.max(0,n);if(n<1000)return String(Math.floor(n));const[v,i]=numScale(n);return(v<10?v.toFixed(2):v<100?v.toFixed(1):Math.floor(v))+NUM_SUF[i]};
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
