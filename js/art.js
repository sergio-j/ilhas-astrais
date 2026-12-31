'use strict';
/* ============ ARTE ============
   Cada arte tem uma chave e uma cadeia de candidatos (SRC): assets/<pasta>/<arquivo>  ->  art/<chave>.png  ->
   desenho provisório em SVG (FALL, abaixo). Ícones: assets/icons/*.png -> art/icons/*.svg -> emoji. */
const svg=(i,vb)=>'data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${vb||'0 0 100 100'}'>${i}</svg>`);
const SH=`<ellipse cx='50' cy='93' rx='28' ry='5' fill='rgba(0,0,0,.25)'/>`;
function eye(x,y,boss,glow){return `<circle cx='${x}' cy='${y}' r='6.5' fill='${glow?'#ffe45e':'#fff'}' stroke='#222' stroke-width='1.5'/><circle cx='${x+1}' cy='${y+1}' r='3' fill='${boss?'#e01818':'#222'}'/>`}
const FALLHERO=SH+
   `<path d='M50 14 Q84 46 80 68 Q76 90 50 90 Q24 90 20 68 Q16 46 50 14Z' fill='#ff9a3d' stroke='#9a3d12' stroke-width='3'/>`+
   `<path d='M50 34 Q70 54 67 70 Q64 86 50 86 Q36 86 33 70 Q30 54 50 34Z' fill='#ffe08a'/>`+
   `<path d='M50 16 Q50 2 68 4 Q70 20 52 24Z' fill='#5ccf6a' stroke='#237a33' stroke-width='2.5'/><path d='M50 18 Q56 12 64 8' stroke='#237a33' stroke-width='2' fill='none'/>`+
   `<circle cx='42' cy='64' r='4.5' fill='#3a2a1a'/><circle cx='58' cy='64' r='4.5' fill='#3a2a1a'/><circle cx='43.5' cy='62.5' r='1.5' fill='#fff'/><circle cx='59.5' cy='62.5' r='1.5' fill='#fff'/><path d='M46 74 Q50 78 54 74' stroke='#3a2a1a' stroke-width='2.5' fill='none' stroke-linecap='round'/>`+
   `<circle cx='16' cy='40' r='3' fill='#ffe08a' opacity='.8'/><circle cx='86' cy='52' r='2.5' fill='#ffe08a' opacity='.8'/>`;
const FALL={
  /* Espírito Novato: pequeno espírito elemental (chama-folha) */
  hero0:svg(FALLHERO)
};
const MCOL=[['#6fd36f','#2f7a2f'],['#9a9aae','#3d3d52'],['#8fd6d0','#2a6f78'],['#ff8a3d','#8a3511']];
function monSvg(t,boss){
  const[c,d]=MCOL[t];let b='',top=36;
  if(t==0){top=30;b=`<path d='M50 40 L44 14 L56 36Z M30 46 L12 28 L38 40Z M70 46 L88 28 L62 40Z' fill='${d}'/><path d='M50 40 Q50 22 66 18 Q68 34 54 42Z' fill='#9be58a' stroke='${d}' stroke-width='2.5'/><path d='M14 90 Q10 48 50 44 Q90 48 86 90Z' fill='${c}' stroke='${d}' stroke-width='3'/><path d='M22 62 L10 58 L22 70Z M78 62 L90 58 L78 70Z' fill='${d}'/>`+eye(37,66,boss)+eye(63,66,boss)+`<path d='M42 80 Q50 85 58 80' stroke='${d}' stroke-width='3' fill='none' stroke-linecap='round'/>`}
  if(t==1){top=30;b=`<path d='M50 52 L4 26 Q12 58 30 66Z' fill='${c}' stroke='${d}' stroke-width='3'/><path d='M50 52 L96 26 Q88 58 70 66Z' fill='${c}' stroke='${d}' stroke-width='3'/><path d='M36 40 L38 24 L46 36Z M64 40 L62 24 L54 36Z' fill='${d}'/><ellipse cx='50' cy='64' rx='21' ry='25' fill='${c}' stroke='${d}' stroke-width='3'/>`+eye(42,58,boss)+eye(58,58,boss)+`<path d='M44 74 L47 80 L50 74 L53 80 L56 74' stroke='#fff' stroke-width='2' fill='none'/>`}
  if(t==2){top=30;b=`<ellipse cx='50' cy='70' rx='36' ry='24' fill='${c}' stroke='${d}' stroke-width='3'/><circle cx='31' cy='44' r='12' fill='${c}' stroke='${d}' stroke-width='3'/><circle cx='69' cy='44' r='12' fill='${c}' stroke='${d}' stroke-width='3'/>`+eye(31,44,boss)+eye(69,44,boss)+`<path d='M30 72 Q50 88 70 72' stroke='${d}' stroke-width='3.5' fill='none' stroke-linecap='round'/><circle cx='36' cy='62' r='3' fill='${d}' opacity='.5'/><circle cx='64' cy='60' r='4' fill='${d}' opacity='.5'/>`}
  if(t==3){top=26;b=`<rect x='8' y='52' width='16' height='28' rx='7' fill='${c}' stroke='${d}' stroke-width='3'/><rect x='76' y='52' width='16' height='28' rx='7' fill='${c}' stroke='${d}' stroke-width='3'/><rect x='20' y='28' width='60' height='62' rx='14' fill='${c}' stroke='${d}' stroke-width='3'/><path d='M30 38 L40 50 L34 62M70 70 L62 80 L72 88' stroke='${d}' stroke-width='3' fill='none'/>`+eye(40,54,boss,1)+eye(60,54,boss,1)+`<rect x='38' y='72' width='24' height='6' rx='3' fill='${d}'/>`}
  let crown='';
  if(boss)crown=`<g transform='translate(0 ${top-26})'><path d='M30 24 L34 6 L43 18 L50 2 L57 18 L66 6 L70 24Z' fill='#ffd23f' stroke='#a87b00' stroke-width='2.5'/></g>`;
  return svg(SH+b+crown);
}
const PCOL=[['#ffd23f','Vaga-lume'],['#8c7be0','Coruja Rúnica'],['#ff7a2e','Raposa de Brasa'],['#5fd4f0','Dragãozinho de Cristal']];
function petSvg(i){
  const c=PCOL[i][0];let b='';
  if(i==0)b=`<ellipse cx='28' cy='46' rx='16' ry='9' fill='#cdf2ff' stroke='#6aa' stroke-width='2'/><ellipse cx='72' cy='46' rx='16' ry='9' fill='#cdf2ff' stroke='#6aa' stroke-width='2'/><circle cx='50' cy='56' r='24' fill='${c}' stroke='#a87b00' stroke-width='3'/>`+eye(42,52,0)+eye(58,52,0);
  if(i==1)b=`<path d='M26 30 L34 12 L44 28Z M74 30 L66 12 L56 28Z' fill='${c}' stroke='#5b3a1d' stroke-width='3'/><ellipse cx='50' cy='62' rx='28' ry='30' fill='${c}' stroke='#5b3a1d' stroke-width='3'/><ellipse cx='50' cy='72' rx='16' ry='16' fill='#e9cfae'/>`+eye(38,50,0)+eye(62,50,0)+`<path d='M46 58 L50 64 L54 58Z' fill='#ffb020'/><path d='M50 78 L45 88 L55 88Z M50 78 L50 90' stroke='#4b2a8a' stroke-width='2' fill='none'/>`;
  if(i==2)b=`<path d='M20 40 L28 8 L46 30Z M80 40 L72 8 L54 30Z' fill='${c}' stroke='#8a3511' stroke-width='3'/><path d='M14 44 Q50 20 86 44 Q82 84 50 88 Q18 84 14 44Z' fill='${c}' stroke='#8a3511' stroke-width='3'/><path d='M30 70 Q50 56 70 70 Q60 86 50 86 Q40 86 30 70Z' fill='#fff'/>`+eye(36,52,0)+eye(64,52,0)+`<circle cx='50' cy='70' r='4' fill='#222'/>`;
  if(i==3)b=`<path d='M20 52 L2 24 Q26 28 40 46Z M80 52 L98 24 Q74 28 60 46Z' fill='#bdf1ff' stroke='#1f6a85' stroke-width='3'/><path d='M34 30 L30 10 L44 24Z M66 30 L70 10 L56 24Z' fill='#ff9bf0' stroke='#8a2a7a' stroke-width='2'/><ellipse cx='50' cy='62' rx='28' ry='28' fill='${c}' stroke='#1f6a85' stroke-width='3'/><ellipse cx='50' cy='72' rx='16' ry='14' fill='#d6f6ff'/>`+eye(39,52,0)+eye(61,52,0)+`<circle cx='45' cy='72' r='2' fill='#1f6a85'/><circle cx='55' cy='72' r='2' fill='#1f6a85'/>`;
  return svg(SH+b);
}
for(let i=0;i<4;i++){FALL['enemy'+i]=()=>monSvg(i,0);FALL['boss'+i]=()=>monSvg(i,1);FALL['pet'+i]=()=>petSvg(i)}
for(let i=4;i<6;i++){FALL['enemy'+i]=()=>monSvg(i-4,0);FALL['boss'+i]=()=>monSvg(i-4,1)} // mundos 5-6: o fallback reaproveita as silhuetas dos mundos 1-2
const HERO_FILE={'':'hero_novato',guard:'hero_guardiao',hunter:'hero_cacador',arcane:'hero_arcanista',rogue:'hero_cacador'}; // evoluções reutilizam o sprite da classe
const ART={},HAS={};
const SRC={hero:['art/hero.png']}; // 'hero' = arte legada única (art/hero.png), usada só se faltar o sprite da classe
for(const f of Object.values(HERO_FILE))SRC[f]=[`assets/characters/${f}.png`,`art/${f}.png`];
for(let i=0;i<4;i++){
  SRC['enemy'+i]=[`assets/enemies/enemy${i}.png`,`art/enemy${i}.png`];
  SRC['boss'+i]=[`assets/enemies/boss${i}.png`,`art/boss${i}.png`];
  SRC['pet'+i]=[`assets/characters/pet${i}.png`,`art/pet${i}.png`];
  SRC['bg'+i]=[`assets/backgrounds/bg${i}.jpg`,`art/bg${i}.png`];
}
for(let i=4;i<6;i++){SRC['enemy'+i]=[`assets/enemies/enemy${i}.png`];SRC['boss'+i]=[`assets/enemies/boss${i}.png`];SRC['bg'+i]=[`assets/backgrounds/bg${i}.jpg`]}
for(const k in SRC){HAS[k]=false;ART[k]=FALL[k]?FALL[k]():null} // provisório já disponível de forma síncrona
function probe(u){return new Promise(r=>{const im=new Image();let done=false;const fin=ok=>{if(done)return;done=true;r(ok)};im.onload=()=>fin(true);im.onerror=()=>fin(false);setTimeout(()=>fin(false),4000);im.src=u})}
async function loadOne(k){
  for(const u of SRC[k]){if(await probe(u)){HAS[k]=true;ART[k]=u;return}}
}
const loadArt=keys=>Promise.all(keys.map(loadOne));
const heroKey=()=>HERO_FILE[S.cls||'']||HERO_FILE[''];
/* inimigos em pixel art: [comum A, comum B, chefe] por mundo; os voadores ficam acima do chão */
const PX_MON=[['brotinho','cogumelo','ent'],['esqueleto','morcego','golem'],['sapo','libelula','rainha'],['lagarto','fogofatuo','colosso'],['lobo','nevasca','urso'],['escorpiao','redemoinho','esfinge']];
const PX_FLY=['morcego','libelula','fogofatuo','nevasca','redemoinho'];
const AV='?v=3'; // versão da arte pixel: aumente quando trocar PNGs com o mesmo nome (as imagens ficam 7 dias em cache)
/* herói em pixel art: pasta por classe (etapa 1/2) e gênero */
const PX_HERO={'':['aventureiro','aventureiro'],guard:['espadachim','cavaleiro'],hunter:['arqueiro','cacador'],arcane:['mago','arcanista'],rogue:['ladino','assassino']};
const pxHeroDir=()=>{const p=PX_HERO[S.cls||'']||PX_HERO[''];return p[tierOf(S)===2?1:0]+'_'+(S.gender==='f'?'f':'m')};
function heroArtUrl(){if(BAL.ui.pixelHero)return `assets/characters/pixel/${pxHeroDir()}/e_parado.png${AV}`;const k=heroKey();return HAS[k]?ART[k]:HAS.hero?ART.hero:heroSvg(S.cls,tierOf(S)===2?2:classTier())}
/* molduras e botões em imagem (assets/ui): se existirem, o CSS troca o visual via classes em <html> */
async function loadUi(){
  const H=document.documentElement,L=[] /* v2: visual agora vem de assets/ui2 via CSS (css/styles.css) */;
  await Promise.all(L.map(async([f,c])=>{if(await probe(`assets/ui/${f}.png`))H.classList.add(c)}));
}
const BGCSS=['linear-gradient(#8fd8ff,#c9f4b0 62%,#5aa14a 62%,#3e7a34)','linear-gradient(#3b2a6b,#6a4aa8 62%,#2e2250 62%,#1d1636)','linear-gradient(#a9d6a0,#7fb58a 62%,#456b46 62%,#2f4d33)','linear-gradient(#5a1d1d,#c4552b 62%,#4a2020 62%,#2b1212)'];

/* Ícones de interface: assets/icons/<nome>.png; se faltar, tenta art/icons/<nome>.svg e por fim o emoji. */
const aIcon=(name,fb,cls,sz)=>`<img class="ai ${cls||''}" src="assets/icons/${name}.png" alt="" width="${sz||32}" height="${sz||32}" decoding="async" draggable="false" data-n="${name}" data-fb="${fb}" onerror="iconFail(this)">`;
function iconFail(im){
  if(!im.dataset.t){im.dataset.t=1;im.src='art/icons/'+im.dataset.n+'.svg';return}
  const sp=document.createElement('span');sp.className='aifb';sp.textContent=im.dataset.fb;im.replaceWith(sp);
}
/* imagem de assets/ui (lock, btn_close...) com fallback para emoji */
const uiIcon=(name,fb,cls)=>`<img class="ui ${cls||''}" src="assets/ui/${name}.png" alt="" decoding="async" draggable="false" data-fb="${fb}" onerror="this.outerHTML=this.dataset.fb">`;
const HUD_FB={gold:'🪙',crystal:'💎',fragment:'💠',core:'🌀'};
/* moeda inline (1em) em textos HTML */
const CI={gold:['gold','🪙'],crystal:['crystal','💎'],crystals:['crystal','💎'],frag:['fragment','💠'],frags:['fragment','💠'],core:['core','🌀'],tk:[null,'🎟️']};
const ci=n=>{const m=CI[n];return m[0]?aIcon(m[0],m[1],'ci',20):`<span class="aifb">${m[1]}</span>`};
const slotIconHtml=(k,it)=>{const t=it&&TYPE[it.t],sl=SLOT[k];return aIcon(t?t.ia:sl?sl.ia:'slot_'+k,sl?sl.ic:'❔')};
/* habilidade: ícone de assets (campo a) ou emoji (campo i) */
const skIco=id=>{const d=BAL.skills[id];return d.a?aIcon(d.a,d.i):d.i};

/* ============ visual provisório do herói por classe/evolução ============ */
const HERO_ACC={guard:['#9aa3ad','#4ba3ff','#ffd23f'],hunter:['#5ccf6a','#2fc6c6','#c04bff'],arcane:['#b05cff','#4be0ff','#ffe14d'],rogue:['#c8c8d8','#ff5d6c','#7b5cff']};
function heroSvg(cls,tier){
  const base=FALL.hero0;
  if(!cls||!HERO_ACC[cls])return base;
  const c=HERO_ACC[cls][tier]||HERO_ACC[cls][0];let o='';
  if(tier>=2)o+=`<circle cx='50' cy='52' r='47' fill='none' stroke='${c}' stroke-width='3' stroke-dasharray='6 5' opacity='.7'/>`;
  if(cls==='guard'){
    o+=`<path d='M6 52 L32 52 L32 78 Q19 92 6 78Z' fill='${c}' stroke='#222' stroke-width='3'/><path d='M19 58 L19 82' stroke='#222' stroke-width='2.5'/>`;
    if(tier>=1)o+=`<path d='M30 24 Q50 4 70 24 L66 32 Q50 20 34 32Z' fill='${c}' stroke='#222' stroke-width='2.5'/>`;
    if(tier>=2)o+=`<path d='M50 6 L54 -4 L46 -4Z' fill='#ffd23f'/>`;
  }
  if(cls==='hunter'){
    o+=`<path d='M82 24 Q108 56 82 90' stroke='${c}' stroke-width='5' fill='none' stroke-linecap='round'/><path d='M82 24 L82 90' stroke='#222' stroke-width='1.5'/>`;
    o+=`<path d='M30 40 Q50 52 70 40 L68 48 Q50 60 32 48Z' fill='${c}' stroke='#222' stroke-width='2'/>`;
    if(tier>=1)o+=`<path d='M44 8 L50 -2 L56 8Z M38 14 L50 6 L62 14Z' fill='${c}'/>`;
  }
  if(cls==='arcane'){
    o+=`<path d='M28 26 L50 -8 L72 26Z' fill='${c}' stroke='#222' stroke-width='2.5'/><ellipse cx='50' cy='26' rx='26' ry='5' fill='${c}' stroke='#222' stroke-width='2.5'/>`;
    o+=`<circle cx='88' cy='62' r='${7+tier*2}' fill='${c}' stroke='#fff' stroke-width='2' opacity='.9'/>`;
    if(tier>=1)o+=`<path d='M50 -2 l2 5 5 .5 -4 3 1.5 5 -4.5 -3 -4.5 3 1.5 -5 -4 -3 5 -.5Z' fill='#fff'/>`;
  }
  return svg(FALLHERO+o,'-8 -10 116 110');
}
