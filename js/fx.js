'use strict';
/* ============ apresentação da cena de combate (só visual, não mexe nas regras) ============
   - fundo em rolagem infinita (4 faixas alternadas normal/espelhada = sem emenda) + faixa de chão em parallax
   - herói e inimigos andando enquanto a leva chega; pets seguindo o herói; efeitos de habilidade (WAAPI) */
const RM=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
const ENTER_MS=2000; // tempo que os inimigos levam para entrar andando (devagar: dá tempo de ver o herói correr)
const SCN={x:0,sp:0,W:0,walk:false,fight:false,buffed:false,hx:0,mv:false}; // hx = avanço do herói melee (px); mv = andando até o alvo
function sceneW(){const w=$('#scene').clientWidth;if(w)SCN.W=w;return SCN.W}
addEventListener('resize',()=>{SCN.W=0});
/* chamado a cada quadro (dt em s) */
function sceneFx(dt){
  if(document.hidden)return;
  const sc=$('#scene'),W=sceneW();if(!W)return;
  const now=performance.now();
  const moving=!foes.length||foes.some(f=>now<f.arrAt);
  const target=moving&&!RM?1:0;
  SCN.sp+=(target-SCN.sp)*Math.min(1,dt*(target?4:3));
  if(SCN.sp<.015)SCN.sp=0;
  if(SCN.sp>0){
    SCN.x=(SCN.x+SCN.sp*dt*115)%(2*W);SCN.g=((SCN.g||0)+SCN.sp*dt*270)%80; // rolagem rápida = o herói corre
    $('#bgimg').style.transform=`translate3d(${-SCN.x.toFixed(1)}px,0,0)`;
    $('#gnd i').style.transform=`translate3d(${-SCN.g.toFixed(1)}px,0,0)`;
  }
  const walk=SCN.sp>.3;
  if(walk!==SCN.walk){SCN.walk=walk;sc.classList.toggle('walk',walk)}
  if(!moving!==SCN.fight){SCN.fight=!moving;sc.classList.toggle('fight',!moving)}
  const bf=buff>0;if(bf!==SCN.buffed){SCN.buffed=bf;$('#hero').classList.toggle('buffed',bf)}
  for(const f of foes){const w=now<f.arrAt;if(f.el&&f.wk!==w){f.wk=w;f.el.classList.toggle('walk',w)}}
  meleeTick(dt,moving);
  pixelHeroTick(now);
  if(BAL.ui.pixelFoes)pixelFoeTick(now);
}
/* classe corpo a corpo: quando os inimigos chegam o herói ANDA até o primeiro e volta quando a leva acaba (só visual) */
function meleeTick(dt,moving){
  const h=$('#hero'),M=BAL.ui.melee,melee=M.classes.includes(S.cls||'');
  h.classList.toggle('melee',melee);
  let target=0;
  if(melee&&!moving){
    const t=firstFoe();
    if(t&&t.el){
      const sw=sceneW(),home=parseFloat(getComputedStyle(h).left)||0,foeLeft=sw-t.right-t.w;
      target=Math.max(0,foeLeft-M.gap-(home+h.offsetWidth)); // até a borda do inimigo
    }
  }
  const d=target-SCN.hx,sp=(d>0?M.speed:M.back)*dt;
  SCN.hx=RM||Math.abs(d)<=sp?target:SCN.hx+Math.sign(d)*sp;
  h.style.marginLeft=SCN.hx.toFixed(1)+'px';
  const mv=Math.abs(target-SCN.hx)>1;if(mv!==SCN.mv){SCN.mv=mv;h.classList.toggle('mv',mv)}
}
/* herói em pixel art (visão de lado, só virado para a direita): parado / andar A-B / preparar-golpear, por estado da cena */
const PXF=['parado','andar_a','andar_b','atk_prep','atk_golpe'];let pxDir='',pxHeroF='';
function pixelHeroTick(now){
  const h=$('#hero');if(!h)return;
  if(!BAL.ui.pixelHero){if(h.classList.contains('px')){h.classList.remove('px');refreshHeroArt()}return}
  if(!h.classList.contains('px'))h.classList.add('px');
  const dir='assets/characters/pixel/'+pxHeroDir()+'/e_';
  if(dir!==pxDir){pxDir=dir;const m=h.querySelector('img:not(.pxf)');m.dataset.f='parado';m.src=dir+'parado.png'+AV;for(const o of h.querySelectorAll('img.pxf'))o.remove();
    for(const n of PXF){if(n==='parado')continue;const i=document.createElement('img');i.className='pxf';i.alt='';i.dataset.f=n;i.src=dir+n+'.png'+AV;i.style.visibility='hidden';h.appendChild(i)}pxHeroF=''} // troca de classe/gênero: 5 quadros empilhados e já carregados
  /* golpe: a pose acompanha a velocidade de ataque (preparar → golpear dentro do intervalo entre golpes); com ataque rápido não fica presa em "preparar" */
  const da=now-heroAtkAt,dur=Math.min(280,heroAtkInt*.95);let f='parado';
  if(!SCN.mv&&da<dur)f=da<dur*.4?'atk_prep':'atk_golpe';
  else if(SCN.walk||SCN.mv)f=['andar_a','parado','andar_b','parado'][Math.floor(now/95)%4];
  if(f!==pxHeroF){pxHeroF=f;for(const i of h.querySelectorAll('img'))i.style.visibility=i.dataset.f===f?'visible':'hidden'}
}
/* inimigos em pixel art (viram para a esquerda): andando na entrada, parado, atacando, levando dano */
const PXM_PRE=new Set(),PXM_F=['parado','andar_a','andar_b','atk','dano'];
function pxFoeUrl(m,f){return `assets/enemies/pixel/${m}/e_${f}.png${AV}`}
function pxFoePreload(m){if(PXM_PRE.has(m))return;PXM_PRE.add(m);for(const f of PXM_F)new Image().src=pxFoeUrl(m,f)}
function pixelFoeTick(now){
  for(const e of foes){
    if(!e.px||!e.el)continue;
    let fr='parado';
    if(now<e.arrAt)fr=['andar_a','andar_b'][Math.floor(now/170)%2];
    else if(now-(e.hAt||-1e9)<150)fr='dano';
    else if(now-(e.aAt||-1e9)<280)fr='atk';
    if(e.pf!==fr){e.pf=fr;for(const i of e.el.querySelectorAll('img'))i.style.visibility=i.dataset.f===fr?'visible':'hidden'}
  }
}

/* ---------- companheiros ---------- */
let petSig='',lastHop=0;
function activePets(){const a=[];if(!BAL.pet.enabled)return a;for(let i=0;i<PETS.length;i++)if(S.pets[i]>0)a.push(i);return a.slice(-3)}
function syncPets(){
  const a=activePets(),sig=a.join(',');
  if(sig===petSig)return;petSig=sig;
  const box=$('#pets');
  box.innerHTML=a.map((id,k)=>`<div class="pet p${k}" style="--ph:${-k*.17}s"><div class="sh"></div><img alt="" width="40" height="40" decoding="async"></div>`).join('');
  [...box.children].forEach((el,k)=>setImg(el.querySelector('img'),'pet'+a[k]));
}
/* o herói atacou: companheiros dão um pulinho/investida (escalonados) */
function petHop(){
  const box=$('#pets'),now=performance.now();
  if(!box.children.length||now-lastHop<220)return;lastHop=now;
  [...box.children].forEach((el,k)=>el.animate([{transform:'translate(0,0) rotate(0)'},{transform:'translate(18px,-15px) rotate(10deg)',offset:.45},{transform:'translate(0,0) rotate(0)'}],{duration:320,delay:k*70,easing:'ease-out'}));
}

/* ---------- projéteis do herói ----------
   shoot(f,cb): ataque básico até o inimigo f; cb() roda no IMPACTO (é ali que nasce o número de dano).
   Arqueiro/Caçador: flecha (SVG inline) · Mago/Arcanista: orbe · Espadachim/Cavaleiro: golpe curto no alvo · sem classe: faísca.
   Sem animação (cb imediato) se prefers-reduced-motion, aba oculta, cena sem largura ou camada lotada. Todo elemento é removido no fim. */
const PJ_ARROW='<svg width="40" height="12" viewBox="0 0 40 12" aria-hidden="true"><path d="M5 6H32" stroke="#9a6a35" stroke-width="2.4" stroke-linecap="round"/><path d="M31 1.2L40 6L31 10.8Z" fill="#eef3f8" stroke="#66717e" stroke-width=".9" stroke-linejoin="round"/><path d="M0 .8L7 .8L10.5 6L7 11.2L0 11.2L3.2 6Z" fill="#d4533f"/><path d="M6 6H11" stroke="#f6e3b4" stroke-width="1.4"/></svg>';
let pjN=0,pjAt=-1e9,pjIdx=0;
function pjFly(kind,x0,y0,x1,y1,dur,delay,cb){
  const L=$('#sfx'),d=document.createElement('div');d.className='sf pj '+kind;
  if(kind==='arrow')d.innerHTML=PJ_ARROW;else if(kind==='spark')d.textContent='✦';
  L.appendChild(d);pjN++;
  const ang=Math.atan2(y1-y0,x1-x0)*180/Math.PI,arc=kind==='arrow'?-9:0,wob=kind==='arrow'?5:0;
  const tr=(x,y,r,sc)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) translate(-50%,-50%) scale(${sc})`;
  const mx=(x0+x1)/2,my=(y0+y1)/2+arc;
  let done=false,tm=0;
  const end=()=>{if(done)return;done=true;clearTimeout(tm);d.remove();pjN--;if(cb)cb()};
  const a=d.animate([
    {transform:tr(x0,y0,ang-wob,.8),opacity:0,offset:0},
    {transform:tr(x0+(mx-x0)*.12,y0+(my-y0)*.12,ang-wob,1),opacity:1,offset:.08},
    {transform:tr(mx,my,ang,1),opacity:1,offset:.5},
    {transform:tr(x1,y1,ang+wob,1),opacity:1,offset:1}
  ],{duration:dur,delay,fill:'both',easing:kind==='orb'?'ease-in':'linear'});
  a.onfinish=end;a.oncancel=end;
  tm=setTimeout(end,dur+delay+300); // rede de segurança: nunca vaza elemento nem perde o número de dano
}
function pjSlash(x,y,dur,delay,cb){ // Guardião: arco de corte no alvo
  const d=document.createElement('div');d.className='sf pj slash';$('#sfx').appendChild(d);pjN++;
  const tr=(r,sc)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) rotate(${r}deg) scale(${sc})`;
  let done=false,tm=0;
  const end=()=>{if(done)return;done=true;clearTimeout(tm);d.remove();pjN--;if(cb)cb()};
  const a=d.animate([{transform:tr(-75,.5),opacity:0},{transform:tr(-20,1),opacity:1,offset:.35},{transform:tr(35,1.15),opacity:0}],{duration:dur,delay,fill:'both',easing:'ease-out'});
  a.onfinish=end;a.oncancel=end;tm=setTimeout(end,dur+delay+300);
}
function shoot(f,cb){
  const P=BAL.ui.proj,L=$('#sfx');
  if(RM||document.hidden||!f||!f.el||!L||pjN>=P.max){cb();return}
  const lr=L.getBoundingClientRect();if(!lr.width){cb();return}
  const now=performance.now();pjIdx=now-pjAt<8?pjIdx+1:0;pjAt=now; // vários golpes no mesmo quadro saem escalonados
  const delay=pjIdx*P.stagger,h=$('#hero').getBoundingClientRect(),t=f.el.getBoundingClientRect();
  const x0=h.left+h.width*.7-lr.left,y0=h.top+h.height*.5-lr.top,x1=t.left+t.width*.5-lr.left,y1=t.top+t.height*.55-lr.top;
  const dur=Math.max(P.minMs,Math.min(P.maxMs,P.baseMs+Math.hypot(x1-x0,y1-y0)*P.msPerPx));
  const land=()=>{
    sfx('imp',x1,y1,[{transform:T(0,0,.25),opacity:.9},{transform:T(0,0,.75),opacity:0}],{duration:200});
    cb();
  };
  if(!BAL.ui.projectiles){land();return} // projéteis desligados: o dano aparece direto no alvo
  if(S.cls==='guard'||S.cls==='rogue')pjSlash(x1,y1,BAL.ui.slashMs,delay,land);
  else if(S.cls==='hunter'){
    const n=Math.min(P.volley[(tierOf(S)===2?3:0)+classTier()]||1,Math.max(1,P.max-pjN));
    pjFly('arrow',x0,y0,x1,y1,dur,delay,land);
    for(let i=1;i<n;i++){ // flechas extras: só visuais, mesma pancada
      const o=(i%2?1:-1)*Math.ceil(i/2)*7;
      pjFly('arrow',x0,y0+o*.6,x1,y1+o,dur,delay+i*45,null);
    }
  }
  else pjFly(S.cls==='arcane'?'orb':'spark',x0,y0,x1,y1,dur,delay,land);
}

/* ---------- efeitos de habilidade ---------- */
const rnd=(a,b)=>a+Math.random()*(b-a);
const T=(x,y,s,r)=>`translate(-50%,-50%) translate(${x}px,${y}px) scale(${s==null?1:s}) rotate(${r||0}deg)`;
/* cria um elemento de efeito animado em (x,y); keyframes já em T(). Devolve a animação (ou null se a camada está cheia). */
function sfx(cls,x,y,kf,opt,txt){
  const L=$('#sfx');if(L.childElementCount>80)return null;
  const d=document.createElement('div');d.className='sf '+cls;d.style.left=x+'px';d.style.top=y+'px';if(txt)d.textContent=txt;
  L.appendChild(d);
  const a=d.animate(kf,Object.assign({fill:'both',easing:'ease-out'},opt));a.onfinish=()=>d.remove();return a;
}
const center=el=>el?{x:el.offsetLeft+el.offsetWidth/2,y:el.offsetTop+el.offsetHeight*.55}:{x:80,y:80};
/* anel + clarão de impacto */
function impact(x,y,col,big){
  const s=big||1;
  sfx('imp',x,y,[{transform:T(0,0,.2),opacity:1},{transform:T(0,0,1.5*s),opacity:0}],{duration:420});
  sfx('ring',x,y,[{transform:T(0,0,.3),opacity:1,borderColor:col},{transform:T(0,0,1.7*s),opacity:0,borderColor:col}],{duration:480});
  for(let i=0;i<5;i++){const an=rnd(0,6.28),r=rnd(22,44)*s;sfx('sp',x,y,[{transform:T(0,0,1),opacity:1,color:col},{transform:T(Math.cos(an)*r,Math.sin(an)*r-8,.4),opacity:0,color:col}],{duration:rnd(380,560)},'✦')}
}
function flash(col,dur){sfx('flash',0,0,[{opacity:0},{opacity:.65,offset:.2},{opacity:0}],{duration:dur||420,easing:'ease-out'});const f=$('#sfx').lastChild;if(f)f.style.background=col}
function shake(a){if(RM)return;$('#bgimg').parentNode.animate([{translate:'0 0'},{translate:`${a}px ${-a/2}px`},{translate:`${-a}px ${a/2}px`},{translate:`${a/2}px 0`},{translate:'0 0'}],{duration:320})}
const FX_SK={
  rain(d,t){ // meteoros caindo do alto sobre cada inimigo
    t.forEach((c,fi)=>{for(let k=0;k<3;k++){
      const ex=c.x+(k-1)*16+rnd(-5,5),dl=fi*70+k*120,ey=c.y+rnd(-4,8);
      const a=sfx('mt',0,0,[{transform:T(ex-80,-30,1),opacity:0},{transform:T(ex-60,ey-90,1),opacity:1,offset:.12},{transform:T(ex,ey,1),opacity:1}],{duration:380,delay:dl,easing:'ease-in'});
      if(a)a.onfinish=function(){this.effect.target.remove();impact(ex,ey,'#ffb347',.8)};
    }});
  },
  nova(d,t){
    flash('radial-gradient(circle,#fff6d0,#ff9a3d 60%,#ff5a1f)',650);shake(5);
    t.forEach((c,fi)=>{const dl=fi*80;
      sfx('imp big',c.x,c.y,[{transform:T(0,0,.2),opacity:1},{transform:T(0,0,2.6),opacity:0}],{duration:620,delay:dl});
      sfx('ring',c.x,c.y,[{transform:T(0,0,.3),opacity:1,borderColor:'#ff8a3d'},{transform:T(0,0,3),opacity:0,borderColor:'#ff8a3d'}],{duration:700,delay:dl});
      for(let i=0;i<8;i++){const an=i*.785,r=rnd(34,66);sfx('sp',c.x,c.y,[{transform:T(0,0,1.2),opacity:1},{transform:T(Math.cos(an)*r,Math.sin(an)*r*.7,.4),opacity:0}],{duration:620,delay:dl},'💥')}
    });
  },
  frost(d,t){
    flash('radial-gradient(circle,#e8fbff,#7fd8ff 70%)',500);
    t.forEach((c,fi)=>{const dl=fi*80;
      sfx('shard',c.x,c.y,[{transform:T(0,-110,.6,200),opacity:0},{transform:T(0,0,1.4,200),opacity:1,offset:.7},{transform:T(0,0,2,200),opacity:0}],{duration:560,delay:dl,easing:'ease-in'});
      impact(c.x,c.y,'#9fe6ff',1.1);
      for(let i=0;i<6;i++){const an=i*1.05,r=rnd(26,50);sfx('sp',c.x,c.y,[{transform:T(0,0,.5),opacity:0},{transform:T(Math.cos(an)*r,Math.sin(an)*r*.7,1.1),opacity:1,offset:.4},{transform:T(Math.cos(an)*r*1.2,Math.sin(an)*r*.8+10,.7),opacity:0}],{duration:760,delay:dl+200},'❄')}
    });
  },
  toxic(d,t){
    t.forEach((c,fi)=>{
      for(let i=0;i<5;i++){const x=c.x+rnd(-26,26),y=c.y+rnd(-6,18),dl=fi*70+i*90;sfx('puff',x,y,[{transform:T(0,0,.3),opacity:0},{transform:T(rnd(-8,8),-12,1),opacity:.8,offset:.4},{transform:T(rnd(-12,12),-34,1.5),opacity:0}],{duration:1000,delay:dl})}
      sfx('sp',c.x,c.y-20,[{transform:T(0,10,.6),opacity:0},{transform:T(0,-14,1.5),opacity:1,offset:.4},{transform:T(0,-44,1.2),opacity:0}],{duration:1000,delay:fi*70+150},'☠️');
    });
  },
  heal(d,t,h){
    sfx('aura grn',h.x,h.y+16,[{transform:T(0,0,.4),opacity:0},{transform:T(0,-6,1.1),opacity:.9,offset:.4},{transform:T(0,-14,1.4),opacity:0}],{duration:1100});
    for(let i=0;i<9;i++){const x=h.x+rnd(-34,34);sfx('sp g',x,h.y+30,[{transform:T(0,0,.5),opacity:0},{transform:T(rnd(-6,6),-26,1.2),opacity:1,offset:.35},{transform:T(rnd(-10,10),-70,.6),opacity:0}],{duration:rnd(800,1200),delay:i*70},i%3?'✦':'+')}
  },
  ward(d,t,h){
    sfx('bubble',h.x,h.y,[{transform:T(0,0,.4),opacity:0},{transform:T(0,0,1.05),opacity:1,offset:.25},{transform:T(0,0,1),opacity:.85,offset:.8},{transform:T(0,0,1.15),opacity:0}],{duration:1200});
    impact(h.x,h.y,'#8fe3ff',.7);
  },
  fury(d,t,h){
    sfx('ring fire',h.x,h.y+14,[{transform:T(0,0,.3),opacity:1},{transform:T(0,0,1.9),opacity:0}],{duration:700});
    sfx('aura org',h.x,h.y+16,[{transform:T(0,0,.5),opacity:0},{transform:T(0,-4,1.2),opacity:.9,offset:.4},{transform:T(0,-12,1.5),opacity:0}],{duration:1000});
    for(let i=0;i<7;i++){const x=h.x+rnd(-32,32);sfx('sp',x,h.y+26,[{transform:T(0,0,.5),opacity:0},{transform:T(rnd(-6,6),-24,1.3),opacity:1,offset:.35},{transform:T(rnd(-8,8),-64,.5),opacity:0}],{duration:rnd(700,1000),delay:i*60},'🔥')}
  },
  bless(d,t,h){
    sfx('beam',h.x,h.y-20,[{transform:T(0,-70,1),opacity:0},{transform:T(0,-70,1),opacity:.95,offset:.25},{transform:T(0,-70,1),opacity:0}],{duration:900});
    FX_SK.heal(d,t,h);
    for(let i=0;i<6;i++){sfx('sp',h.x+rnd(-30,30),h.y-30+rnd(0,40),[{transform:T(0,-20,.4),opacity:0},{transform:T(0,0,1.3),opacity:1,offset:.5},{transform:T(0,16,.6),opacity:0}],{duration:900,delay:i*90},'✨')}
  }
};
/* chamado por castSkill: d = definição, foesHit = inimigos vivos atingidos */
function skillFx(d,foesHit){
  if(document.hidden||!$('#scene').clientWidth)return;
  const h=center($('#hero')),t=foesHit.map(f=>center(f.el));
  const fn=FX_SK[d.k];
  if(fn)fn(d,t,h);
  else{ // habilidade nova sem efeito próprio: genérico por tipo
    if(d.dmg)t.forEach(c=>impact(c.x,c.y,'#ff9bf0',1.2));
    if(d.heal)FX_SK.heal(d,t,h);else if(d.shield)FX_SK.ward(d,t,h);
    if(d.buff)FX_SK.fury(d,t,h);
  }
  if(d.dmg&&d.k!=='nova')t.forEach(c=>{if(d.st&&d.st.k==='burn'&&d.k!=='rain')sfx('sp',c.x,c.y-30,[{transform:T(0,0,.6),opacity:1},{transform:T(0,-26,1.2),opacity:0}],{duration:700},'🔥')});
}
