'use strict';
function modal(h){$('#mbox').innerHTML=`<button class="mx" onclick="closeModal()" aria-label="Fechar">${uiIcon('btn_close','✕')}</button>`+h;$('#mbox').dataset.k='';$('#modal').classList.add('on')}
function closeModal(){$('#modal').classList.remove('on')}
/* ============ interface ============ */
let tab='hunt',dirty=true,bagFilter='all',bagSort='rar',skCur='crystals',sumSec='item'; // sumSec: seção aberta da Invocação ('item' | 'skill')
/* abas do menu inferior; 'class' é tela secundária que acende a aba pai. Companheiros estão desligados por enquanto (a aba 'pets' segue no código, sem entrada no menu). */
const TABS=[['hunt','Caçada','menu_hunt','⚔️'],['hero','Herói','menu_hero','🧙'],['gear','Equipar','menu_equip','🎒'],['summon','Invocar','core','🌀'],['quests','Missões','menu_quests','📜']];
const NAVOF={skills:'gear',class:'hero',history:'more',ranking:'more',shop:'more',lair:'more',codex:'more',settings:'more'}; // Loja, Histórico, Ranking e Covil ficam dentro do menu ☰ (topo); 'more' não tem aba embaixo
/* controles de volume (a assinatura da tela ignora os volumes: redesenhar no meio do arrasto o interromperia) */
$('#panel').addEventListener('input',e=>{const r=e.target.closest('[data-snd]');if(r)Snd.set(r.dataset.snd,r.value/100)});
$('#panel').addEventListener('change',e=>{const r=e.target.closest('[data-snd]');if(r)Snd.play(r.dataset.snd==='sv'?'claim':'click')}); // ao soltar: toca uma amostra no novo volume
/* ---------- tutorial: destaque + balão ---------- */
let tutLast=-1;
function paintTut(){
  let el=$('#tut');const st=tutCur();
  if(!st){if(el)el.remove();return}
  if(!S.gender||$('#modal').classList.contains('on')){if(el)el.style.display='none';return}
  if(tutLast!==S.tut){tutLast=S.tut;if(st.tab&&tab!==st.tab){go(st.tab);return}}
  const A=$('#app').getBoundingClientRect();
  if(!el){
    el=document.createElement('div');el.id='tut';el.innerHTML='<div class="tr"></div><div class="tb"></div>';$('#app').appendChild(el);
    el.onclick=e=>{const b=e.target.closest('[data-tut]');if(!b)return;
      if(b.dataset.tut==='back'){const c=tutCur();if(c&&c.tab)go(c.tab);return}
      if(b.dataset.tut==='ok')tutAdvance();else{tutFinish(false);toast('Tutorial pulado. Para rever: ☰ › Ajustes.')}
      paintTut()};
  }
  el.style.display='';
  const tb=el.querySelector('.tb'),tr=el.querySelector('.tr');
  let pill=el.querySelector('.tp');
  if(!pill){pill=document.createElement('button');pill.className='tp buy gem';pill.dataset.tut='back';pill.textContent='▶ Continuar tutorial';el.appendChild(pill)}
  const away=!!st.tab&&tab!==st.tab; // o jogador saiu da tela do passo: some o balão, fica só o atalho para voltar
  pill.style.display=away?'':'none';tb.style.display=away?'none':'';
  if(away){tr.style.display='none';el.classList.remove('dim');return}
  const sig=S.tut+'|'+tab;
  if(tb.dataset.k!==String(S.tut)){
    tb.dataset.k=S.tut;
    const x=st.x.replace('{h}',BAL.offline.capHours).replace('{c}',BAL.tutorial.reward.crystals).replace('{f}',BAL.tutorial.reward.frags);
    tb.innerHTML=`<div class="tn">${S.tut+1}/${tutN()}</div><b>${st.t}</b><p>${x}</p>`+
      (st.ev?`<div class="th">👆 Toque no destaque para continuar</div>`:`<button class="buy gem" data-tut="ok">${st.btn||'Entendi'}</button>`)+
      `<button class="tsk" data-tut="skip">Pular tutorial</button>`;
  }
  const T=st.sel?document.querySelector(st.sel):null,R=T?T.getBoundingClientRect():null,vis=!!R&&R.width>2&&R.height>2;
  if(vis){
    tr.style.cssText=`display:block;left:${R.left-A.left-5}px;top:${R.top-A.top-5}px;width:${R.width+10}px;height:${R.height+10}px`;
  }else tr.style.display='none';
  el.classList.toggle('dim',!vis&&!st.nodim);
  const bh=tb.offsetHeight;let top;
  if(!vis)top=st.nodim?A.height-bh-84:(A.height-bh)/2; // sem destaque: ou centralizado, ou embaixo (para não cobrir o que o texto explica)
  else{const cy=R.top-A.top+R.height/2;top=cy>A.height*.5?R.top-A.top-bh-16:R.bottom-A.top+16}
  top=Math.max(64,Math.min(A.height-bh-84,top));
  tb.style.top=top+'px';
}
window.addEventListener('resize',()=>paintTut());
function buildTabs(){$('#tabs').innerHTML=TABS.map(([k,n,ic,fb])=>`<button data-tab="${k}"><span class="ti">${ic?aIcon(ic,fb,'',40):fb}</span>${n}<i class="dot" data-dot="${k==='gear'?'gearnav':k}"></i></button>`).join('')}
function paintTabs(){const on=NAVOF[tab]||tab;document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===on));const mb=$('#moreBtn');if(mb)mb.classList.toggle('on',on==='more')}
function go(t){if(t==='core'){t='summon';sumSec='item'} // atalho antigo do Núcleo -> Invocação, seção de equipamentos
  tab=t;if(t==='summon')dotSeen();paintTabs();lastSig='';render();if(t==='hunt'){for(const id of['#chBattle','#chPlayers']){const l=$(id);if(l)l.scrollTop=l.scrollHeight}}const p=$('#panel');p.scrollTop=0;p.classList.remove('anim');void p.offsetWidth;p.classList.add('anim');clearTimeout(animT);animT=setTimeout(()=>p.classList.remove('anim'),420);tutEvent('tab:'+t);paintTut()} // a animação de entrada vale só ao trocar de aba: se a classe ficasse, todo re-render do painel (a cada abate) repetia o fade e a tela piscava
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(b.dataset.go)});
$('#tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;if(b.dataset.tab==='hunt'&&tab==='hunt'&&!$('#modal').classList.contains('on')){openHuntWhere();return}go(b.dataset.tab)};
/* bolinhas de notificação: algo novo para fazer */
function notifs(){
  const r={
    hero:(!S.cls&&S.lvl>=BAL.classLevel)||canPromote()||tpFree()>0,
    gear:betterInInv(),
    summon:!!summonDot(),
    skills:(S.eq.some((x,j)=>x==null&&j<skillSlotsOpen())&&S.sk.some((l,i)=>l>0&&skillUsable(i)&&skillEquipped(i)<0)),
    quests:questList().some(x=>x.ok)||loginInfo().ready,
    more:(S.lair<0&&lairKeys()>=BAL.lair.keys.cap)||S.stones>0&&sockFree()
  };
  r.gearnav=r.gear||r.skills; // Habilidades mora dentro de Equipar: a bolinha da barra soma as duas
  return r;
}
/* só o que exige decisão agora pulsa: missão pronta, escolha de classe e promoção */
function hotDots(){return{quests:questList().some(x=>x.ok)||loginInfo().ready,hero:(!S.cls&&S.lvl>=BAL.classLevel)||canPromote()}}
function paintDots(){const n=notifs(),hot=hotDots();document.querySelectorAll('[data-dot]').forEach(d=>{const k=d.dataset.dot;d.classList.toggle('on',!!n[k]);d.classList.toggle('hot',!!n[k]&&!!hot[k])})}
function setImg(img,k){const u=ART[k];if(u&&img.getAttribute('src')!==u)img.src=u}
function uiEnemy(){
  const sc=$('#scene');let k=0;
  for(const e of foes){k++;
    const f=document.createElement('div');f.className='unit foe'+(e.boss?' boss':'');
    e.w=Math.min(e.w,Math.round(sc.clientHeight*.64)||e.w); // chefe não estoura a cena baixa
    f.style.width=e.w+'px';f.style.right=e.right+'px';
    f.style.setProperty('--ex',(sc.clientWidth||400)+'px');
    e.arrAt=performance.now()+(RM?0:(ENTER_MS+e.t*300)/GSPD);f.style.animationDelay=(RM?0:e.t*300/GSPD)+'ms';f.style.animationDuration=(RM?0:ENTER_MS/GSPD)+'ms'; // entra andando pela direita
    f.innerHTML='<div class="sh"></div><img alt="Inimigo" width="84" height="84" decoding="async"><div class="fxi"></div><div class="bar"><i></i></div>';
    const mon=BAL.ui.pixelFoes?(PX_MON[e.z]||[])[e.fix!=null?e.fix:(e.mi!=null?e.mi:(e.boss?2:(k%2)))]:null;
    if(mon){e.px=mon;f.classList.add('px');if(PX_FLY.includes(mon))f.classList.add('fly');f.style.setProperty('--pw',(e.boss?Math.min(150,e.w):Math.round(e.w*1.15))+'px');pxFoePreload(mon);const im0=f.querySelector('img');im0.dataset.f='parado';im0.src=pxFoeUrl(mon,'parado');for(const n of PXM_F){if(n==='parado')continue;const i=document.createElement('img');i.className='pxf';i.alt='';i.dataset.f=n;i.src=pxFoeUrl(mon,n);i.style.visibility='hidden';im0.after(i)}} // quadros empilhados: trocar de pose só liga/desliga a imagem (sem recarregar)
    else setImg(f.querySelector('img'),(e.boss?'boss':'enemy')+e.z);
    sc.insertBefore(f,$('#sfx'));e.el=f;e.bar=f.querySelector('.bar i');e.fxEl=f.querySelector('.fxi');
  }
  const z=foes[0].z,bgu=HAS['bg'+z]?`url(${ART['bg'+z]})`:'none';
  if(uiEnemy.bg!==bgu){uiEnemy.bg=bgu;document.querySelectorAll('#bgimg i').forEach(i=>i.style.backgroundImage=bgu)}
  $('#scene').style.backgroundImage=HAS['bg'+z]?'none':BGCSS[z]; // (não usar o atalho 'background': ele zera o background-clip da moldura)
}
function hurtAnim(e){const f=e.el;if(!f)return;e.hAt=performance.now();f.classList.add('hit');clearTimeout(e.hT);e.hT=setTimeout(()=>f.classList.remove('hit'),80)}
/* números de dano em pixel art (dígitos desenhados por nós em assets/ui/dano): sobem rápido, desaceleram, fogem para trás e encolhem */
const DGL={},DGM={},DGCH='0123456789kmbtacdinopqsx'; // glifos do número de dano: dígitos + K M B T e as letras de Qa Qi Sx Sp Oc No Dc
let DGOK=false;
async function loadDigitArt(){
  try{const m=await (await fetch('assets/ui/dano/meta.json'+AV)).json();Object.assign(DGM,m);
    await Promise.all(['crit','normal','cura'].flatMap(r=>[...DGCH].map(c=>new Promise(res=>{const i=new Image();i.onload=()=>{DGL[r+c]=i;res()};i.onerror=res;i.src=`assets/ui/dano/${r}/${c}.png${AV}`}))));
    DGOK=Object.keys(DGL).length>=DGCH.length*3}catch(e){}
}
function fltPx(raw,cls,who){
  const t=pxNum(raw);if(!t)return false;
  const kind=cls==='crit'?'crit':cls==='heal'?'cura':'normal',m=DGM[kind];if(!m)return false;
  const fx=$('#fx');if(fx.children.length>60)return true; // muito cheio: descarta (não cai no texto)
  const H=kind==='crit'?46:kind==='cura'?26:30,sc=H/m.h,sw=$('#scene').clientWidth||420;
  const d=document.createElement('div');d.className='fln';if(kind==='crit')d.style.zIndex=2;
  d.innerHTML=[...t].map(c=>{c=c.toLowerCase();const g=DGL[kind+c];return g?`<img src="${g.src}" alt="" style="width:${(m.w[c]*sc).toFixed(1)}px;height:${H}px">`:''}).join('');
  let left,top;const ox=fx.offsetLeft,oy=fx.offsetTop; // o #fx fica deslocado dentro da cena
  if(who==='hero'){const h=$('#hero');left=sw*(.14+Math.random()*.1)+30-ox;top=h.offsetTop-oy+h.offsetHeight*.4}
  else if(who&&typeof who==='object'&&who.el){left=sw-who.right-who.w/2-18-ox+(Math.floor(Math.random()*3)-1)*9+(Math.random()-.5)*6;top=who.el.offsetTop-oy+who.el.offsetHeight*.72}
  else{left=sw*.7;top=110}
  d.style.left=left.toFixed(1)+'px';d.style.top=top.toFixed(1)+'px';fx.appendChild(d);
  const rm=typeof RM!=='undefined'&&RM,big=kind==='crit';
  const R=big?[56,78]:[42,60],a=d.animate(rm?[{opacity:1},{opacity:0}]:[
    {transform:`translate(-50%,-100%) scale(${big?1.45:1.25})`,opacity:1},
    {transform:'translate(-50%,calc(-100% - 18px)) scale(1)',opacity:1,offset:.15},
    {transform:`translate(calc(-50% + 8px),calc(-100% - ${R[0]}px)) scale(.85)`,opacity:1,offset:.65},
    {transform:`translate(calc(-50% + 14px),calc(-100% - ${R[1]}px)) scale(.6)`,opacity:0}],
    {duration:big?1100:900,easing:'ease-out',fill:'forwards'});
  a.onfinish=()=>d.remove();setTimeout(()=>d.remove(),1300);
  return true;
}
function flt(t,cls,who,raw){
  if(BAL.ui.pixelNums&&DGOK&&raw!=null&&(cls==='crit'||cls==='dmg'||cls==='sk'||cls==='heal')&&fltPx(raw,cls,who))return;
  const fx=$('#fx');if(fx.children.length>18)return;
  const d=document.createElement('div');d.className='fl '+cls;d.textContent=t;
  const hero=who==='hero';
  let lx=58+Math.random()*22;
  if(who&&typeof who==='object'&&who.el){const sw=$('#scene').clientWidth||420;lx=Math.max(35,Math.min(88,(sw-who.right-who.w/2)/sw*100-4+Math.random()*6-3))}
  d.style.left=(hero?14+Math.random()*12:lx)+'%';
  d.style.top=(60+Math.random()*30)+'px';
  if(cls==='gold'){d.style.left='64%';d.style.top='36px'}
  fx.appendChild(d);setTimeout(()=>d.remove(),1000);
}
/* Aviso de AÇÃO DO JOGADOR em menus (comprar, equipar, vender...). Fica numa faixa fora do cenário de batalha; o combate usa Chat.battle. */
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');toastT=3}

function row(ic,title,desc,btn,cost,cur,act,arg,gem,extra){
  return `<div class="card"><div class="ic" ${extra||''}>${ic}</div><div class="tx"><b>${title}</b><span>${desc}</span></div>${btn?`<button class="buy ${gem?'gem':''}" data-act="${act}" data-arg="${arg}" data-cost="${cost}" data-cur="${cur}">${btn}</button>`:''}</div>`;
}
/* assinatura do estado que o painel atual exibe: só re-renderiza se mudou */
function panelSig(){
  const st=stats(true);
  switch(tab){
    case 'hunt':return 'h';
    case 'quests':return [dailyList().concat(weeklyList()).map(x=>x.p+(x.done?'d':'')).join(','),Math.floor(dqLeft()/60),loginInfo().ready,S.lg.n,questList().filter(x=>!/^[dw]:/.test(x.id)).map(x=>x.p+'/'+x.g).join(',')].join('|');
    case 'codex':return S.cx.join(',')+'|'+S.cf.join(',')+S.cards.join(',');
    case 'settings':return [Snd.cfg.music,Snd.cfg.sfx,Snd.cfg.combat].join(); // volumes ficam fora da assinatura: redesenhar no meio do arrasto do controle o interromperia
    case 'hero':return [S.lvl,Math.floor(S.xp),fmt(st.mag),pct(st.dodge),pct(st.block),pct(st.pen),pct(st.ls),st.regen,fmt(st.atk),fmt(st.hp),fmt(st.def),st.crit,st.spd,fmt(totalDps(st)),S.cls,S.tier,tpFree()].join('|');
    case 'gear':return JSON.stringify([S.items,S.enh,S.inv,bagFilter,bagSort,fmt(heroPower()),S.cls,S.tier,S.bagX]);
    case 'shop':return [fmt(S.crystals),fmt(S.gold),S.frags,S.tk,S.bagX,S.best].join('|');
    case 'ranking':return [Online.rk.status,Online.rk.at,Online.rk.throttled,Online.ready,Online.logged,S.nick,Online.rk.me&&Online.rk.me.rank].join('|');
    case 'history':return S.log.length+'|'+(S.log.length?S.log[S.log.length-1].t:0);
    case 'summon':return JSON.stringify([sumSec,fragGoldN(),fragGoldCost(),S.frags,S.core.lv,S.pity,S.auto,fmt(S.gold),fmt(S.crystals),S.tk,S.spity,skCur]);
    case 'lair':return JSON.stringify([lairSec,S.lair,lairKeys(),Math.floor(lairNextSec()/30),S.stones,S.cards,S.cf,S.best,st.atk>0?Object.keys(S.items).map(k=>S.items[k].cs):0]);
    case 'pets':return JSON.stringify([fmt(S.crystals),S.pets,fmt(st.atk)]);
    case 'skills':return JSON.stringify([S.sk,S.cp,S.eq,S.frags,S.crystals,S.tk,S.spity,skCur,skillSlotsOpen()]);
    case 'class':return JSON.stringify([S.lvl,S.cls,S.tier,S.tal,S.rs,fmt(S.crystals),fmt(S.gold),Math.floor(S.xp)]);
    default:{const q=questDef(S.qn);return [lairKeys(),S.best,fmt(S.total),fmt(offlineGain(3600).g),q.g,Math.min(q.g,q.p()),questList().map(x=>x.p+'/'+x.g).join(',')].join('|')}
  }
}
let lastSig='',pressAt=0,animT=0,lastPaint=0;
/* ponteiro pressionado na área do painel: adia re-render para o clique nunca se perder */
const isPressing=()=>pressAt>0&&performance.now()-pressAt<3000;
$('#panel').addEventListener('pointerdown',()=>{pressAt=performance.now()});
for(const ev of['pointerup','pointercancel'])document.addEventListener(ev,()=>setTimeout(()=>{pressAt=0},80));
function flushPanel(){if(dirty&&panelSig()!==lastSig)render();else dirty=false}
function render(){
  const st=stats(true),p=$('#panel');let h='';$('#app').dataset.tab=tab;
  if(tab==='hero'){
    h+=`<div class="card"><div class="ic">⭐</div><div class="tx"><b>Nível ${S.lvl}${S.cls?` · ${classEvoName()}`:` · ${HERO_TITLE}`}</b><span>${S.lvl>=BAL.xp.maxLv?'Nível máximo':`XP ${fmt(S.xp)}/${fmt(xpNeed(S.lvl))}`}</span><div class="xpb"><i style="width:${S.lvl>=BAL.xp.maxLv?100:S.xp/xpNeed(S.lvl)*100}%"></i></div></div><button class="buy gem" data-go="class">${canPromote()?'Promover!':'Classe'}</button></div>
    <div class="stats"><div><b>${fmt(st.atk)}</b>ATQ</div><div><b>${fmt(st.hp)}</b>HP</div><div><b>${fmt(st.def)}</b>DEF</div><div><b>${pct(st.crit)}</b>Crítico</div><div><b>${st.spd.toFixed(2)}/s</b>Vel. ataque</div><div><b>${fmt(totalDps(st))}</b>DPS</div></div>
    <div class="stats sec"><div><b>${fmt(st.mag)}</b>Mágico</div><div><b>${pct(st.dodge)}</b>Esquiva</div><div><b>${pct(st.block)}</b>Bloqueio</div><div><b>${pct(st.pen)}</b>Penetração</div><div><b>${pct(st.ls)}</b>Roubo vida</div><div><b>${(st.regen*100).toFixed(2)}%</b>Regen/s extra</div></div>
    <h3>Como ficar mais forte</h3>
    <div class="card"><div class="ic">${aIcon('core',ICON.core)}</div><div class="tx"><b>Invocação</b><span>Equipamentos (Núcleo Astral) e habilidades novas, no mesmo lugar. Aprimore o Núcleo com ouro para achar itens raros.</span></div><button class="buy" data-go="summon">Ir</button></div>
    <div class="card"><div class="ic">${aIcon('menu_skills','✨')}</div><div class="tx"><b>Habilidades</b><span>Equipe as habilidades que disparam sozinhas e veja a coleção.</span></div><button class="buy gem" data-go="skills">Ir</button></div>
    <div class="card"><div class="ic">🔮</div><div class="tx"><b>Fusão e aprimoramento</b><span>Funda ${BAL.item.fuseCount} itens iguais e aprimore o equipado com ouro.</span></div><button class="buy" data-go="gear">Ir</button></div>`;
  }
  if(tab==='gear'||tab==='skills')h+=eqSegHtml();
  if(tab==='gear')h+=gearHtml(st);
  if(tab==='summon')h+=summonHtml();
  if(tab==='pets'){
    h+=`<h3>Companheiros (${ci('crystal')} ${fmt(S.crystals)})</h3>`;
    PETS.forEach((p,i)=>{
      const lv=S.pets[i],ic=`<img src="${ART['pet'+i]}" width="46" height="46" decoding="async" loading="lazy" alt="">`;
      const dps=lv?fmt(petDpsOne(i,st,lv)):'—';
      h+=row(ic,`${p.n} ${lv?`<small>Nv ${lv}</small>`:''}`,`${p.d} Dano: ${dps}/s`,lv?`${ci('crystal')} ${petLvlCost(i)}`:`${ci('crystal')} ${p.cost}`,lv?petLvlCost(i):p.cost,'crystals','pet',i,1);
    });
    h+=`<p class="mini">Cristais caem de chefes e, raramente, de monstros. Companheiros atacam sozinhos e escalam com o seu ATQ.</p>`;
  }
  if(tab==='skills')h+=skillsHtml();
  if(tab==='shop')h+=shopHtml();
  if(tab==='lair')h+=lairHtml();
  if(tab==='history')h+=historyHtml();
  if(tab==='ranking')h+=rankingShell();
  if(tab==='class')h+=classTabHtml();
  if(tab==='quests'){
    const qc=x=>`<div class="card${x.done?' qdone':''}"><div class="ic">${x.ic}</div><div class="tx"><b>${x.t}</b><span>${fmt(x.p)}/${fmt(x.g)}</span><div class="xpb"><i style="width:${x.p/x.g*100}%"></i></div></div><button class="buy gem ${x.ok?'':'off'}" data-act="claimq" data-arg="${x.id}">${x.done?'✓ Coletada':`${x.ok?'Coletar':''} ${ci('crystal')}${x.gem}`}</button></div>`;
    const left=dqLeft(),wl=wqLeft(),I=loginInfo(),D=BAL.login.days;
    const chip=(r,k)=>{const st=I.ready?(k<I.pos?'past':k===I.pos?'today':''):(k<=I.pos?'past':'');return `<div class="lgd ${st}"><small>Dia ${k+1}</small>${r.c?`<b>${ci('crystal')}${r.c}</b>`:''}${r.f?`<b>${ci('frag')}${r.f}</b>`:''}</div>`};
    h+=`<h3>Login diário <small class="rst">sequência: ${I.streak} dia${(I.streak)===1?'':'s'}</small></h3><div class="card lgc"><div class="lgrow">${D.map(chip).join('')}</div><button class="buy gem ${I.ready?'':'off'}" data-act="claimlg">${I.ready?'Coletar dia '+(I.pos+1):'✓ Volte amanhã'}</button></div>`;
    h+=`<h3>Diárias <small class="rst">reinicia em ${Math.floor(left/3600)}h ${String(Math.floor(left%3600/60)).padStart(2,'0')}min</small></h3>`+dailyList().map(qc).join('');
    h+=`<h3>Semanais <small class="rst">reinicia em ${Math.floor(wl/86400)}d ${Math.floor(wl%86400/3600)}h</small></h3>`+weeklyList().map(qc).join('')+`<h3>Desafios</h3>`+questList().filter(x=>!/^[dw]:/.test(x.id)).map(qc).join('');
  }
  if(tab==='settings'){
    const C=Snd.cfg;
    const row=(k,vk,t,d)=>`<div class="card"><div class="tx"><b>${t}</b><span>${d}</span>${vk?`<input type="range" class="vol" min="0" max="100" step="5" value="${Math.round(C[vk]*100)}" data-snd="${vk}" aria-label="Volume: ${t}">`:''}</div><button class="buy gem ${C[k]?'':'off'}" data-act="sndt" data-arg="${k}">${C[k]?'Ligada':'Desligada'}</button></div>`;
    h+=`<button class="buy gem back" data-go="more">‹ Menu</button><h3>Som</h3>`
      +row('music','mv','Música','Trilha calma de aventura, sempre diferente.')
      +row('sfx','sv','Efeitos sonoros','Cliques, recompensas e invocações.')
      +row('combat',null,'Sons de combate','Golpes, habilidades e dano. Desligue se cansar.')
      +`<h3>Ajuda</h3><div class="card"><div class="tx"><b>Tutorial</b><span>Rever a introdução do jogo.</span></div><button class="buy gem" data-act="tutredo">Rever</button></div>`
      +`<p class="mini">O som é gerado pelo próprio jogo e fica mudo quando a aba está em segundo plano. Estas opções valem só para este aparelho.</p>`;
  }
  if(tab==='codex'){
    const T=BAL.codex.tiers,found=S.cx.filter(n=>n>0).length;
    h+=`<button class="buy gem back" data-go="more">‹ Menu</button><div class="stats"><div><b>${found}/${S.cx.length}</b>Descobertos</div><div><b>${fmt(S.total)}</b>Abates totais</div><div><b>${fmt(S.cx.reduce((a,b)=>a+b,0))}</b>Contados no Códex</div></div><p class="mini">A contagem por monstro começa a partir desta versão. Monstros de mundos que você já concluiu aparecem como descobertos. ★ com ${T.join(' / ')} abates.</p>`;
    for(let z=0;z<BAL.stage.zones;z++){
      h+=`<h3>${ZONES[z]}</h3><div class="cdx">`+[0,1,2].map(m=>{
        const i=z*3+m,n=S.cx[i],seen=n>0,st=T.filter(t=>n>=t).length,own=S.cards[i],fr=S.cf[i];
        return `<div class="cx r${m}${seen?'':' unk'}"><div class="cxi"><img src="${pxFoeUrl(PX_MON[z][m],'parado')}" alt="" draggable="false"></div><b>${seen?cardName(i):'???'}</b><span class="cxn">${seen?`${fmt(n)} abate${n===1?'':'s'}`:'Não descoberto'}</span><span class="cxs">${'★'.repeat(st)}${'☆'.repeat(T.length-st)}</span><small>${seen?(own?'🃏 Carta obtida':fr>0?`🃏 ${fr}/${cardNeed(i)} frag.`:''):''}</small></div>`}).join('')+`</div>`;
    }
  }
  if(tab==='more'){
    const mm=offlineGain(3600);
    const kn=lairKeys(),cap=BAL.lair.keys.cap;
    h+=`<div class="mcv"><div class="ic">${aIcon('covil','🗼','',54)}</div><div class="tx"><b>Covil</b><span>Cartas de monstros, pedras de slot e chaves. Roda até com o jogo fechado.</span><em>${aIcon('chave_covil','🔑','',14)} ${kn}/${cap}${S.lair>=0?' · em andamento':''}</em></div><button class="buy gem" data-go="lair">${S.lair>=0?'Ver':'Entrar'}</button></div>
    <div class="mg"><button class="mt" data-go="codex"><span class="ic">📖</span><b>Códex</b><small>Monstros e abates</small></button><button class="mt" data-go="ranking"><span class="ic">🏆</span><b>Ranking</b><small>Poder de combate</small></button><button class="mt soon" data-go="shop"><span class="ic">🛒</span><b>Loja</b><small>Em breve</small></button><button class="mt" data-go="settings"><span class="ic">🔊</span><b>Ajustes</b><small>Som e tutorial</small></button></div>`;
    h+=cloudCard();
    h+=`<h3>Progresso</h3><div class="stats"><div><b>${S.best}</b>Melhor fase</div><div><b>${fmt(S.total)}</b>Abates</div><div><b>${fmt(mm.g)}</b>${ci('gold')}/hora off</div></div>
    <p class="mini">Seu herói continua treinando por até ${BAL.offline.capHours} horas com o jogo fechado.</p>
    <div class="card"><div class="tx"><b>Reiniciar jogo</b><span>Apaga todo o progresso.</span></div><button class="buy off" data-c="red" data-act="reset">Apagar</button></div>
    <div class="card"><div class="tx"><b>Histórico de transações</b><span>Ouro, cristais, fragmentos e tickets (local).</span></div><button class="buy gem" data-go="history">Abrir</button></div>
    <p class="mini">Artes geradas por IA (Gemini) pelo autor do projeto. Veja o README.</p>`;
  }
  p.innerHTML=h;dirty=false;lastSig=panelSig();lastPaint=performance.now();refreshAfford();paintDots();
  if(tab==='ranking')paintRanking();
}
$('#panel').onclick=e=>{
  const b=e.target.closest('[data-act]');if(!b||b.disabled||(b.classList.contains('off')&&b.tagName==='BUTTON'&&b.dataset.cost))return;
  const a=b.dataset.act,g=b.dataset.arg;
  if(a==='lsec'){lairSec=g;dirty=true}else if(a==='lgo'){if(lairEnter(+g))go('hunt')}else if(a==='lout')lairExit('Saiu do Covil.');else if(a==='card')cardModal(+g);
  else if(a==='ssec'){sumSec=g;dirty=true;flushPanel()}else if(a==='gosk'){sumSec='skill';go('summon')}
  else if(a==='pull')pull(+g);else if(a==='coreup')upgradeCore();else if(a==='coreinfo')coreInfo();else if(a==='frag')buyFrags();else if(a==='fraggold')buyFragsGold();else if(a==='auto'){S.auto=!S.auto;if(S.auto)equipBest();dirty=true}
  else if(a==='slot')slotInfo(g);else if(a==='inv')invInfo(+g);else if(a==='fuse')fuseAll();else if(a==='enhall')enhAllModal();else if(a==='best')equipBest();else if(a==='sellc')sellCommon();else if(a==='recall')recycleModal(BAL.recycleAll.defaultMaxRar);
  else if(a==='bf'){bagFilter=g;dirty=true}else if(a==='bs'){bagSort=g;dirty=true}
  else if(a==='cls'){if(chooseClass(g)){refreshHeroArt();render()}}else if(a==='promo'){if(promote()){refreshHeroArt();render()}}else if(a==='tal')buyTalent(g);else if(a==='respec')respec();
  else if(a==='enh')buyEnh(g);else if(a==='pet')buyPet(+g);else if(a==='claimq')claimAny(g||'main');else if(a==='claimlg')claimLogin();else if(a==='sndt'){Snd.set(g,!Snd.cfg[g]);dirty=true;Snd.play('click')}else if(a==='tutredo'){tutRestart();go('hunt')}
  else if(a==='scur'){skCur=g;dirty=true}else if(a==='sum')doSummon(+g);else if(a==='sprob')skillProbModal();
  else if(a==='sslot')skillSlotModal(+g);else if(a==='skill')skillModal(+g);
  else if(a==='buy')shopBuy(g);else if(a==='nopay')toast(BAL.shop.payNote+'.');
  else if(a==='prof')openProfile(g);else if(a==='rkref'){if(Online.rk.status!=='loading')Online.ranking(true)}
  else if(a==='cin')Cloud.signIn();else if(a==='cout')Cloud.signOut();else if(a==='csync'){Cloud.syncNow();toast('Sincronizando…')}
  else if(a==='reset'){modal(`<h3>Apagar tudo?</h3><p>Isso não pode ser desfeito.</p><button class="buy" onclick="closeModal()">Cancelar</button> <button class="buy off" data-c="red" onclick="hardReset()">Apagar</button>`)}
  flushPanel();
};
/* aplica um save vindo da nuvem (já é o mesmo formato do local) sem recarregar a página */
function applyCloudSave(o){
  applyRaw(o);clearFoes();buff=0;buffAmt=0;cds=cdsNew();castFlash=cdsNew();heroFx={};needClass=false;classAsked=false;needPromo=false;promoAsked=false;
  S.last=storage.clock();storage.save(S);refreshHeroArt();heroHp=stats().hp;if(!S.cls&&S.lvl>=BAL.classLevel)needClass=true;if(canPromote())needPromo=true;spawnT=0;lastSig='';dirty=true;render();
}
function cloudCard(){
  const c=Cloud.info(),ago=c.at?Math.max(0,Math.floor((Date.now()-c.at)/60000)):0;
  const stt={sending:'Enviando…',offline:'Sem conexão — salvo no aparelho',error:'Falha ao sincronizar — salvo no aparelho',idle:c.at?(ago<1?'Sincronizado agora':`Sincronizado há ${ago}min`):'Conectado'}[c.state]||'';
  let b;
  if(c.logged)b=`<div class="card"><div class="ic">${c.photo?`<img src="${c.photo.replace(/"/g,'')}" alt="" referrerpolicy="no-referrer" width="40" height="40" style="border-radius:50%">`:'☁️'}</div><div class="tx"><b>${(c.name||'Conta Google').replace(/[<>&]/g,'')}</b><span>${stt}</span></div></div><div class="card" style="gap:6px"><button class="buy" data-act="csync">Sincronizar agora</button><button class="buy off" data-c="gray" data-act="cout">Sair</button></div>`;
  else b=`<div class="card"><div class="ic">☁️</div><div class="tx"><b>Entrar com Google</b><span>Leve seu progresso entre PC e celular.</span></div><button class="buy" data-c="blue" data-act="cin">Entrar com Google</button></div>`;
  return `<h3>Conta e nuvem</h3>${b}<p class="mini">Seu progresso fica salvo neste aparelho${c.logged?' e na nuvem':' (e na nuvem, se você entrar)'}.</p>`;
}
function hardReset(){storage.clear();S=fresh();ensureNick();clearFoes();buff=0;buffAmt=0;cds=cdsNew();castFlash=cdsNew();heroFx={};needClass=false;classAsked=false;needPromo=false;promoAsked=false;bagFilter='all';refreshHeroArt();heroHp=stats().hp;closeModal();spawnT=0;render()}

/* ---------- inventário ---------- */
function gearHtml(st){
  const on=k=>SLOTS.some(x=>x.k===k),cell=k=>slotHtml(k,S.items[k],{act:'slot',arg:k,enh:S.enh[k]});
  const DL=DOLL.l.filter(on),DR=DOLL.r.filter(on),DB=DOLL.b.filter(on).concat(SLOTS.map(x=>x.k).filter(k=>![...DOLL.l,...DOLL.r,...DOLL.b].includes(k)));
  let h=`<div class="doll"${dollBg()}><div class="col">${DL.map(cell).join('')}</div><div class="mid"><div class="dstage"><div class="dsh"></div><img class="hp" src="${heroArtUrl()}" width="130" height="130" decoding="async" alt=""></div><div class="pt">⚔ ${fmt(heroPower())}<small>Poder total</small></div><div class="brow">${DB.map(cell).join('')}</div></div><div class="col">${DR.map(cell).join('')}</div></div>`;
  const full=S.inv.length>=invMax();
  if(Object.keys(S.items).some(k=>S.items[k]))h+=`<button class="buy" data-act="enhall" data-cost="${enhMinCost()}" data-cur="gold">⬆ Aprimorar tudo</button>`;
  h+=`<div class="cap"><h3>Mochila</h3><h3><b class="${full?'full':''}">${S.inv.length}/${invMax()}</b></h3></div>`;
  h+=`<div class="bagbar"><button class="${bagFilter==='all'?'on':''}" data-act="bf" data-arg="all">Todos</button>${SLOTS.map(sl=>`<button class="${bagFilter===sl.k?'on':''}" data-act="bf" data-arg="${sl.k}" title="${sl.n}">${slotIconHtml(sl.k)}</button>`).join('')}<span class="sep"></span><button class="${bagSort==='rar'?'on':''}" data-act="bs" data-arg="rar">Raridade</button><button class="${bagSort==='pow'?'on':''}" data-act="bs" data-arg="pow">Poder</button></div>`;
  const list=S.inv.map((it,i)=>({it,i,p:itemPower(it)})).filter(x=>bagFilter==='all'||x.it.s===bagFilter);
  list.sort((a,b)=>bagSort==='rar'?(b.it.r-a.it.r||b.p-a.p):(b.p-a.p||b.it.r-a.it.r));
  if(!list.length)h+=`<div class="empty-st">${S.inv.length?'Nenhum item neste filtro.':'Mochila vazia. Use o Núcleo Astral para ganhar equipamentos!'}</div>`;
  else h+=`<div class="bag">${list.map(x=>slotHtml(x.it.s,x.it,{act:'inv',arg:x.i,better:x.p>itemPower(S.items[x.it.s])})).join('')}</div>`;
  h+=`<div class="chips"><button class="buy" data-act="fuse">Fundir</button><button class="buy" data-act="best">Equipar melhores</button><button class="buy gem" data-act="sellc">Vender comuns</button><button class="buy gem" data-act="recall">♻️ Reciclar tudo</button></div>
    <p class="mini">▲ = melhor que o equipado · 🔒 = protegido contra venda, reciclagem e fusão. ★ = item da sua classe (+${Math.round(BAL.item.classBonus*100)}%); com classe, armas e mão secundária só caem do tipo da sua classe (${classGearLine()}). Fundir: ${BAL.item.fuseCount} itens do mesmo espaço e raridade viram 1 de raridade acima.</p>`;
  return h;
}
/* ---------- Reciclar tudo ---------- */
function recycleModal(maxRar){
  maxRar=Math.max(0,Math.min(RAR.length-1,maxRar|0));
  const P=recyclePlan(maxRar),T=BAL.item.confirmSellRar;
  const opts=RAR.map((r,i)=>`<option value="${i}" ${i===maxRar?'selected':''}>Até ${r.n}</option>`).join('');
  const rows=RAR.map((r,i)=>P.byRar[i]?`<div class="lr" style="--c:${r.c}"><span>${r.n}</span><b>×${P.byRar[i]}</b></div>`:'').join('');
  const total=[P.gold?`${ci('gold')} ${fmt(P.gold)}`:'',P.frags?`${ci('frag')} ${P.frags}`:''].filter(Boolean).join(' · ')||'—';
  const locked=S.inv.filter(it=>it.lk).length;
  modal(`<h3>♻️ Reciclar tudo</h3><label class="rcl" for="rcSel">Reciclar itens da mochila</label><select id="rcSel" class="rcsel" onchange="recycleModal(+this.value)">${opts}</select>
  ${P.n?rows:'<div class="empty-st" style="margin:8px 0">Nenhum item nessa seleção.</div>'}
  <div class="rctot">Rende: <b>${total}</b></div>
  <p class="mini">Baixa raridade vira ouro; Raro ou acima vira fragmentos. Itens bloqueados 🔒${locked?` (${locked})`:''} e equipados nunca entram.${maxRar>=T?` <b>Atenção: inclui itens ${RAR[T].n}+.</b>`:''}</p>
  <div class="cmbt"><button class="buy off" data-c="gray" onclick="closeModal()">Cancelar</button><button class="buy ${P.n?'':'off'}" ${P.n?'':'disabled'} onclick="recycleGo(${maxRar})">${P.rare?'Continuar…':'Confirmar'}</button></div>`);
}
function recycleGo(maxRar){
  const P=recyclePlan(maxRar);if(!P.n){recycleModal(maxRar);return}
  if(P.rare>0){
    modal(`<h3>⚠️ Reciclar itens ${RAR[BAL.item.confirmSellRar].n}+?</h3><p style="font-size:14px">Esta seleção tem <b>${P.rare}</b> ite${P.rare>1?'ns':'m'} de raridade ${RAR[BAL.item.confirmSellRar].n} ou acima (de ${P.n} no total). Isso <b>não pode ser desfeito</b>.</p><div class="cmbt"><button class="buy off" data-c="gray" onclick="recycleModal(${maxRar})">Voltar</button><button class="buy" data-c="red" onclick="recycleDo(${maxRar},${P.rare})">Reciclar ${P.rare} raros</button></div>`);
    return;
  }
  recycleDo(maxRar,0);
}
function recycleDo(maxRar,ack){
  const r=recycleAll(maxRar,ack);
  if(r&&r.need){recycleGo(maxRar);return} // a mochila mudou: pede de novo com a contagem atual
  closeModal();dirty=true;flushPanel();
}
/* texto da regra de drop da classe atual (ex.: "Arco e Aljava"); sem classe, a regra geral */
function classGearLine(){
  const c=S.cls;if(!c)return 'arma inicial até escolher a classe';
  return `${TYPE[BAL.drops.classWeapon[c]].n} e ${TYPE[BAL.drops.classOff[c]].n}`;
}
/* fundo do boneco: floresta da batalha (bg0, ou o do mundo atual se já carregado) */
function dollBg(){const k=HAS['bg'+zoneOf(S.stage)]?'bg'+zoneOf(S.stage):HAS.bg0?'bg0':null;return k?` style="background-image:url(${ART[k]})"`:''}
function coreHtml(){
  const L=S.core,pc=corePct(L.lv),maxed=L.lv>=CORE_MAX,B=BAL.core;
  return `<div class="lamp"><button class="qm" data-act="coreinfo" aria-label="Ver chances" title="Chances">?</button><div class="big" data-act="coreinfo">${aIcon('core',ICON.core)}</div>
      <b>Núcleo Astral · Nv ${L.lv}</b>
      <div style="font-size:11px;opacity:.7">Só sorteia itens — não dá bônus de atributos.</div>
      <div style="font-size:12px;opacity:.85;margin-top:4px">${ci('frag')} ${S.frags} fragmentos · ${PITY_AT-S.pity>0?`Mágico+ garantido em ${PITY_AT-S.pity}`:'Mágico+ garantido na próxima'} puxadas<br>Raro+: ${fmtP(pc.slice(2).reduce((a,b)=>a+b,0))} · Épico+: ${fmtP(pc.slice(4).reduce((a,b)=>a+b,0))}</div>
      <div class="row2"><button class="buy ${S.frags<B.pull1?'off':''}" data-act="pull" data-arg="${B.pull1}">Puxar ×${B.pull1} · ${ci('frag')}${B.pull1}</button><button class="buy ${S.frags<B.pull10?'off':''}" data-act="pull" data-arg="${B.pull10}">Puxar ×${B.pull10} · ${ci('frag')}${B.pull10}</button></div>
      <div class="row2"><button class="buy ${S.gold<coreCost()||maxed?'off':''}" ${maxed?'':`data-cost="${coreCost()}" data-cur="gold" `}data-act="coreup">${maxed?'Nível máx.':`Aprimorar chances ${ci('gold')}${fmt(coreCost())}`}</button></div>
      <div class="row2"><button class="buy gem ${S.crystals<B.fragCrystalCost?'off':''}" data-act="frag">+1${ci('frag')} por ${ci('crystal')}${B.fragCrystalCost}</button><button class="buy ${S.auto?'':'off'}" data-act="auto">Equipar auto: ${S.auto?'ON':'OFF'}</button></div>
      <div class="row2"><button class="buy ${S.gold<fragGoldCost()?'off':''}" data-cost="${fragGoldCost()}" data-cur="gold" data-act="fraggold">+1${ci('frag')} por ${ci('gold')}${fmt(fragGoldCost())}</button></div>
      <p class="mini fxn">Troca de ouro: o preço sobe ${Math.round((B.fragGold.growth-1)*100)}% a cada troca${fragGoldN()?` (${fragGoldN()} feita${fragGoldN()>1?'s':''}; volta ao normal em ${fmtWait(fragGoldResetMs())})`:' e volta ao normal em '+B.fragGold.windowH+' h sem trocar'}.</p></div>`;
}
/* ---------- Invocação: um só menu, duas seções (equipamentos = Núcleo Astral · habilidades) ---------- */
function summonHtml(){
  const seg=`<div class="cur" style="margin:2px 0 8px"><button class="${sumSec==='item'?'on':''}" data-act="ssec" data-arg="item">${aIcon('core','🌀','',22)} Equipamentos</button><button class="${sumSec==='skill'?'on':''}" data-act="ssec" data-arg="skill">${aIcon('core_skill','📖','',22)} Habilidades</button></div>`;
  return seg+(sumSec==='skill'?skillSummonHtml():coreHtml());
}
/* ---------- habilidades ---------- */
const skC=id=>RAR[BAL.skills[id].r].c;
/* nome curto no rótulo dos espaços/ícones: campo 's' da habilidade ou a 1ª palavra do nome (s evita colisão: 'Chuva Astral' x 'Chuva de Flechas') */
const skShort=x=>{const d=typeof x==='number'?BAL.skills[x]:x;return d.s||d.n.split(' ')[0]};
function skillsHtml(){
  const G=BAL.skillGacha,open=skillSlotsOpen();
  let h=`<h3>Habilidades equipadas</h3><p class="mini" style="margin-top:-4px">Disparam sozinhas, em ordem, assim que a recarga termina. Toque num espaço para trocar.</p><div class="sks">`;
  BAL.skillSlots.forEach((sl,j)=>{
    if(j>=open){h+=`<div class="ssl lock"><span class="si">${uiIcon('lock','🔒')}</span><b>Nv ${sl.lv}</b>Fase ${sl.stage}</div>`;return}
    const id=S.eq[j];
    h+=id==null?`<div class="ssl empty" data-act="sslot" data-arg="${j}"><span class="si">＋</span>Vazio</div>`
      :`<div class="ssl" style="--c:${skC(id)}" data-act="sslot" data-arg="${j}"><span class="si">${skIco(id)}</span><b>${skShort(id)}</b>Nv ${S.sk[id]}</div>`;
  });
  h+=`</div><div class="card"><div class="ic">✨</div><div class="tx"><b>Invocar novas habilidades</b><span>A invocação de habilidades fica no menu Invocação, junto dos equipamentos.</span></div><button class="buy gem" data-act="gosk">Ir</button></div>`;
  const usable=SKILLS.map((_,i)=>i).filter(skillUsable).sort((a,b)=>SKILLS[b].r-SKILLS[a].r||(S.sk[b]>0)-(S.sk[a]>0)||a-b); // coleção por raridade (mais rara primeiro): genéricas + as da sua classe (as exclusivas de outras classes não aparecem)
  const found=usable.filter(i=>S.sk[i]>0).length;
  h+=`<h3>Coleção (${found}/${usable.length})</h3><div class="grid4">`;
  usable.forEach(id=>{
    const d=SKILLS[id],lv=S.sk[id];
    if(!lv){h+=`<div class="skc un" data-act="skill" data-arg="${id}"><span class="si">❔</span>???<br>${RAR[d.r].n}</div>`;return}
    const mx=lv>=G.maxLv,need=skCopiesNeed(lv),e=skillEquipped(id)>=0;
    h+=`<div class="skc" style="--c:${skC(id)}" data-act="skill" data-arg="${id}"><em class="lvb" style="font-style:normal">Nv ${lv}${mx?' MAX':''}</em>${e?'<span class="eqb">EQ</span>':''}<span class="si" style="margin-top:8px">${skIco(id)}</span>${skShort(d)}<div class="cpb"><i style="width:${mx?100:S.cp[id]/need*100}%"></i></div><small style="opacity:.7">${mx?'—':S.cp[id]+'/'+need}</small></div>`;
  });
  return h+`</div>`;
}
function skillSummonHtml(){
  const G=BAL.skillGacha,ten=G.pulls.ten,one=G.pulls.one,fif=G.pulls.fifty,cc=G.cost[skCur];
  const can1=S[skCur]>=cc.one,can10=S[skCur]>=cc.ten,can50=S[skCur]>=cc.fifty,sym=ci(skCur==='crystals'?'crystal':skCur==='tk'?'tk':'frag');
  return `<div class="summon"><button class="qm" data-act="sprob" aria-label="Ver probabilidades" title="Probabilidades">?</button><div class="big">${aIcon('core_skill','📖','',70)}</div><b style="font-size:17px">Invocação de Habilidades</b>
    <div style="font-size:12px;opacity:.85;margin-top:2px">Épica+ garantida em ${skillPityLeft()} invocações · cópias repetidas aumentam o nível</div>
    <div class="cur"><button class="${skCur==='crystals'?'on':''}" data-act="scur" data-arg="crystals">${aIcon('crystal',ICON.crystal)} ${fmt(S.crystals)}</button><button class="${skCur==='frags'?'on':''}" data-act="scur" data-arg="frags">${aIcon('fragment',ICON.frag)} ${fmt(S.frags)}</button><button class="${skCur==='tk'?'on':''}" data-act="scur" data-arg="tk">${ICON.tk} ${fmt(S.tk)}</button></div>
    <div class="row2"><button class="buy ${can1?'':'off'}" data-act="sum" data-arg="${one}"><b>×${one}</b><small>${sym} ${cc.one}</small></button><button class="buy ${can10?'':'off'}" data-act="sum" data-arg="${ten}"><b>×${ten}</b><small>${sym} ${cc.ten}</small></button><button class="buy ${can50?'':'off'}" data-act="sum" data-arg="${fif}"><b>×${fif}</b><small>${sym} ${cc.fifty}</small></button></div>
    <div class="row2"><button class="buy gem" data-go="skills">🎒 Minhas habilidades</button></div></div>`;
}
/* etiqueta "Exclusiva: Caçador" (nome da etapa atual da classe) ou "Todas as classes" */
const skClsTag=d=>d.cls?`Exclusiva: ${clsName(d.cls,S.cls===d.cls?tierOf(S):1)}`:'Todas as classes';
function skillCard(id,extra){const d=SKILLS[id];return `<div class="cmb" style="--c:${skC(id)}"><div class="cmt"><div class="slot" style="--c:${skC(id)};width:52px;flex:none"><span class="si">${skIco(id)}</span></div><div><b style="color:${skC(id)}">${d.n}</b><br><span style="font-size:12px">${RAR[d.r].n} · ${SKILL_TYPE(d)} · Recarga ${d.cd}s<br>${skClsTag(d)}</span></div></div>${extra||''}</div>`}
function skillModal(id){
  const d=SKILLS[id],lv=S.sk[id],G=BAL.skillGacha;
  if(!lv){modal(`<h3>Habilidade não descoberta</h3><div class="cmb" style="--c:${skC(id)}"><p style="margin:4px">Tipo: ${SKILL_TYPE(d)} · ${RAR[d.r].n}<br>Invoque habilidades para descobrir esta.</p></div><button class="buy off" ${grayBtn} onclick="closeModal()">Fechar</button>`);return}
  const mx=lv>=G.maxLv,eq=skillEquipped(id),open=skillSlotsOpen();
  let btns='';for(let j=0;j<open;j++)btns+=`<button class="buy ${eq===j?'':'gem'}" onclick="equipSkill(${id},${j});closeModal();flushPanel()">${eq===j?'✔ ':''}Espaço ${j+1}</button>`;
  modal(`<h3>${skIco(id)} ${d.n}</h3>${skillCard(id,`<div class="at"><span>Nível</span><b>${lv}/${G.maxLv}</b></div><div class="at"><span>Cópias</span><b>${mx?'Máximo':S.cp[id]+'/'+skCopiesNeed(lv)}</b></div><p style="font-size:13px;margin:6px 2px">${skillDesc(d,lv)}</p>${mx?'':`<p style="font-size:12px;opacity:.8;margin:2px">Nv ${lv+1}: ${skillDesc(d,lv+1)}</p>`}`)}<div class="cmh">Equipar em:</div><div class="cmbt" style="flex-wrap:wrap">${btns}</div>${eq>=0?`<button class="buy off cmk" ${grayBtn} onclick="unequipSkill(${eq});closeModal();flushPanel()">Desequipar</button><br>`:''}<button class="buy off cmk" ${grayBtn} onclick="closeModal()">Fechar</button>`);
}
function skillSlotModal(j){
  const own=S.sk.map((l,i)=>l>0&&skillUsable(i)?i:-1).filter(i=>i>=0).sort((x,y)=>SKILLS[y].r-SKILLS[x].r||x-y); // mais rara primeiro
  if(!own.length){modal(`<h3>Espaço ${j+1}</h3><p>Você ainda não tem habilidades.</p><button class="buy" onclick="closeModal()">Ok</button>`);return}
  const cur=S.eq[j];
  modal(`<h3>Espaço ${j+1}</h3>${own.map(id=>`<div class="card" style="text-align:left;--c:${skC(id)};cursor:pointer;border-color:${id===cur?'#ffd23f':'#17102e'}" onclick="equipSkill(${id},${j});closeModal();flushPanel()"><div class="ic" style="--c:${skC(id)}">${skIco(id)}</div><div class="tx"><b>${SKILLS[id].n} <small>Nv ${S.sk[id]}</small></b><span>${skillDesc(SKILLS[id],S.sk[id])}</span></div></div>`).join('')}${cur!=null?`<button class="buy off cmk" ${grayBtn} onclick="unequipSkill(${j});closeModal();flushPanel()">Esvaziar espaço</button><br>`:''}<button class="buy off cmk" ${grayBtn} onclick="closeModal()">Fechar</button>`);
}
function skillProbModal(){
  const G=BAL.skillGacha,w=skillWeights(),tot=w.reduce((a,[,x])=>a+x,0);
  const rows=w.map(([r,x])=>`<div class="lr" style="--c:${RAR[r].c}"><span>${RAR[r].n}<br><small style="font-weight:400;opacity:.85">${skillPool(r).map(i=>SKILLS[i].n).join(', ')}</small></span><b>${fmtP(x/tot*100)}</b></div>`).join('');
  modal(`<h3>📊 Probabilidades</h3>${rows}<p style="font-size:12px;opacity:.85">Garantia: a cada ${G.pityAt} invocações sem ${RAR[G.pityMinRar].n}+, a próxima é ${RAR[G.pityMinRar].n}+. Dentro da raridade, cada habilidade tem chance igual. Cópia repetida: ${G.copies.base} cópias levam ao Nv 2, +${G.copies.step} por nível seguinte (máx. Nv ${G.maxLv}).</p><button class="buy off" ${grayBtn} onclick="closeModal()">Fechar</button>`);
}
function doSummon(n){
  const res=summonSkill(n,skCur);if(!res)return;
  let cards;
  if(res.length>BAL.skillGacha.pulls.ten){ // ×50: agrupa por habilidade (mais rara primeiro) em vez de 50 cartas
    const m=new Map();for(const r of res){const o=m.get(r.id)||{id:r.id,n:0,isNew:false,max:0};o.n++;if(r.isNew)o.isNew=true;if(r.max)o.max++;m.set(r.id,o)}
    cards=[...m.values()].sort((a,b)=>SKILLS[b.id].r-SKILLS[a.id].r||b.n-a.n).map((o,i)=>`<div class="rvc" style="--c:${skC(o.id)};--d:${Math.min(i,10)}"><span class="si">${skIco(o.id)}</span>${skShort(SKILLS[o.id])}<em class="${o.isNew?'nw':''}">${o.isNew?'NOVA! ':''}×${o.n}</em></div>`).join('');
  }else cards=res.map((r,i)=>{const d=SKILLS[r.id];
    return `<div class="rvc" style="--c:${skC(r.id)};--d:${i}"><span class="si">${skIco(r.id)}</span>${skShort(d)}${r.isNew?'<em class="nw">NOVA!</em>':r.max?'<em>+1 💠</em>':r.up?`<em>Nv ${S.sk[r.id]}↑</em>`:'<em>+1 cópia</em>'}</div>`}).join('');
  modal(`<h3>✨ Invocação!</h3><div class="rv ${res.length===1?'one':''} ${res.length>BAL.skillGacha.pulls.ten?'many':''}">${cards}</div><button class="buy" onclick="closeModal();flushPanel()">Ótimo!</button>`);
}
function refreshAfford(){
  document.querySelectorAll('#panel [data-cost],#mbox [data-cost]').forEach(b=>{
    const have=S[b.dataset.cur==='crystals'?'crystals':b.dataset.cur==='tk'?'tk':b.dataset.cur==='frags'?'frags':'gold'];
    b.classList.toggle('off',have<+b.dataset.cost);
  });
}
let skStripSig='';
function buildHud(){
  document.querySelectorAll('.ri').forEach(r=>{r.innerHTML=aIcon(r.dataset.ic,HUD_FB[r.dataset.ic])});
  $('#pwi').innerHTML=aIcon('slot_weapon','⚔');
}
const _tx={};function setTxt(sel,v){if(_tx[sel]===v)return;_tx[sel]=v;$(sel).textContent=v} // só escreve no HUD quando o valor muda (evita refazer o layout a cada quadro)
function uiFrame(){
  const st=stats();
  setTxt('#gold',fmt(S.gold));setTxt('#crystals',fmt(S.crystals));setTxt('#frags',fmt(S.frags));
  setTxt('#power',fmt(heroPower()));
  const hk=`${S.lvl}|${S.nick}`;
  if(hk!==uiFrame.h){uiFrame.h=hk;$('#hname').textContent=S.nick||heroTitleOf(S);$('#hlv').textContent=`Nv ${S.lvl}`}
  $('#hxp').style.width=(S.lvl>=BAL.xp.maxLv?100:S.xp/xpNeed(S.lvl)*100)+'%';
  const bossStage=isBossStage(),KP=BAL.stage.killsPerStage;
  let nodes='';for(let i=0;i<KP;i++){nodes+=(i===KP-1&&bossStage)?`<span class="b">💀</span>`:`<span class="${i<S.kills?'f':''}"></span>`}
  lairBtnPaint();
  const sk0=`${S.stage}|${S.kills}|${S.lvl}|${S.farm}|${S.chal}|${S.lair}|${S.lair>=0?lairKeys():''}`;
  if(sk0!==uiFrame.k){uiFrame.k=sk0;const cb=$('#chal');cb.hidden=!S.farm||S.lair>=0;if(S.farm)cb.textContent=`⚔ Desafiar fase ${S.chal||S.stage+1}`;
    $('#stinfo').innerHTML=S.lair>=0?`Covil · ${cardName(S.lair)} (${CARD_RN[cardRar(S.lair)]})<div class="nodes"><span class="lk">🔑 ${lairKeys()}/${BAL.lair.keys.cap}</span></div>`:`${ZONES[zoneOf(S.stage)]} · Fase ${S.stage}${S.farm?' · Treinando':bossStage?' · Chefe!':''} ▾<div class="nodes">${nodes}</div>`}
  if(heroArtChanged){heroArtChanged=false;refreshHeroArt();dirty=true}
  if(!S.gender&&!genderAsked&&!$('#modal').classList.contains('on')){genderAsked=true;openGenderModal()}
  else if(needClass&&!classAsked&&!$('#modal').classList.contains('on')){classAsked=true;openClassModal()}
  else if(needPromo&&!promoAsked&&!$('#modal').classList.contains('on')){promoAsked=true;openPromoModal()}
  setFx($('#hfx'),heroFx);syncPets();
  $('#hero .bar i').style.width=Math.max(0,heroHp/st.hp*100)+'%';
  for(const f of foes){if(f.bar)f.bar.style.width=Math.max(0,f.hp/f.max*100)+'%';if(f.fxEl)setFx(f.fxEl,f.fx)}
  skillStrip();questBar();
}
/* faixa de habilidades: só mostra estado; o disparo é automático (tick) */
function skillStrip(){
  const sk=$('#skills'),open=skillSlotsOpen(),sig=S.eq.join(',')+'|'+open+'|'+S.autoSk;
  if(sig!==skStripSig){
    skStripSig=sig;
    sk.innerHTML=BAL.skillSlots.map((sl,j)=>{
      if(j>=open)return `<div class="sk lock" data-go="skills" title="Desbloqueia no nível ${sl.lv} e fase ${sl.stage}"><span class="si">${uiIcon('lock','🔒')}</span>Nv ${sl.lv}</div>`;
      const id=S.eq[j];
      if(id==null)return `<div class="sk empty" data-go="skills"><span class="si">＋</span>Vazio</div>`;
      return `<div class="sk" data-go="skills" style="--c:${skC(id)}" data-id="${id}"><span class="au">AUTO</span><span class="si">${skIco(id)}</span>${skShort(id)}<div class="cd"></div><div class="ct"></div></div>`;
    }).join('')+`<button type="button" class="sk atg ${S.autoSk?'on':'off'}" data-tog="autosk" aria-pressed="${S.autoSk}" aria-label="Uso automático das habilidades: ${S.autoSk?'ligado':'desligado'}"><span class="at">AUTO</span><b>${S.autoSk?'ON':'OFF'}</b></button>`;
  }
  for(const el of sk.children){
    const id=el.dataset.id;if(id===undefined)continue;
    const cd=cds[id],d=SKILLS[id];
    const cdE=el._cd||(el._cd=el.querySelector('.cd')),ctE=el._ct||(el._ct=el.querySelector('.ct')),a=Math.round(Math.min(1,cd/d.cd)*180)*2;
    if(el._a!==a){el._a=a;cdE.style.setProperty('--a',a+'deg')} // varredura radial de recarga
    const ct=cd>0?Math.ceil(cd):'';if(el._t!==ct){el._t=ct;ctE.textContent=ct}
    el.classList.toggle('rdy',cd<=0);
    const fr=castFlash[id]>0;if(fr!==el._f){el._f=fr;el.classList.toggle('fire',fr)}
  }
}

/* 7ª bolinha: liga/desliga o disparo automático das habilidades (desligado = só ataque básico) */
$('#skills').addEventListener('click',e=>{
  const t=e.target.closest('[data-tog="autosk"]');
  if(t){e.stopPropagation();S.autoSk=!S.autoSk;skStripSig='';skillStrip();dirty=true;toast(S.autoSk?'Habilidades automáticas: ligadas':'AUTO desligado: toque numa habilidade pronta para lançar');return}
  const b=e.target.closest('.sk[data-id]');
  if(b&&!S.autoSk){e.stopPropagation();manualCast(+b.dataset.id)} // AUTO desligado: a bolinha lança; ligado: abre a tela de Habilidades (data-go)
});
/* ============ loop ============ */
let lastT=0,accUI=0,accSave=0;
/* velocidade do jogo (1x ou 2x) para testar mais rápido: acelera combate, recargas e cena; não mexe no offline nem no save */
let GSPD=storage.flag('ilhas-astrais-spd')==='2'?2:1;
function paintSpd(){const b=$('#spd');if(!b)return;b.textContent=GSPD+'x';b.classList.toggle('on',GSPD===2);b.setAttribute('aria-pressed',GSPD===2)}
function toggleSpd(){GSPD=GSPD===2?1:2;storage.setFlag('ilhas-astrais-spd',GSPD);paintSpd();toast(GSPD===2?'Velocidade 2x':'Velocidade normal')}
function frame(t){
  const dt=Math.min(BAL.combat.maxDt,(t-lastT)/1000||0);lastT=t;
  for(let i=0;i<GSPD;i++)tick(dt);uiFrame();sceneFx(dt*GSPD);
  if(toastT>0){toastT-=dt;if(toastT<=0)$('#toast').classList.remove('on')}
  accUI+=dt;if(accUI>.25){accUI=0;if(dirty&&!isPressing()&&performance.now()-lastPaint>1500)flushPanel();refreshAfford();paintDots();paintTut()}
  accSave+=dt;if(accSave>5){accSave=0;save();Cloud.touch()}
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();Cloud.touch()}else{applyOffline();lastT=performance.now()}});
addEventListener('pagehide',save);
/* depuração: só existe se o interruptor 'ilhas-astrais-debug' estiver definido (via storage.flag) */
try{if(storage.flag('ilhas-astrais-debug'))window.__G={get S(){return S},power:heroPower,itemPower,compareModal,mkItem,SLOTS,tick,pull,upgradeCore,coreCost,equipBest,fuseAll,stats,buyEnh,buyPet,summonSkill,skillGain,equipSkill,unequipSkill,sellInv,recycleInv,toggleLock,unequip,go,doSummon,enhCost,get enemy(){return firstFoe()},get foes(){return foes},get heroHp(){return heroHp},get heroFx(){return heroFx},applyStatus,gainXp,chooseClass,buyTalent,respec,promote,canPromote,talentList,set heroHp(v){heroHp=v},render}}catch(e){}

function paintCloudIcon(){
  const e=$('#cloudi'),c=Cloud.info();if(!e)return;
  e.style.display=c.logged?'block':'none';
  e.textContent=c.state==='sending'?'🔄':c.state==='offline'||c.state==='error'?'⚠️':'☁️';
  e.title=c.state==='offline'?'Sem conexão':c.state==='sending'?'Enviando…':'Sincronizado';
}
async function boot(){
  applyRaw(await storage.load());buildTabs();buildHud();paintTabs();
  const z0=zoneOf(S.stage);
  await Promise.all([loadUi(),loadArt([heroKey(),'enemy'+z0,'boss'+z0,'bg'+z0])]); // só o essencial bloqueia o início
  loadArt(Object.keys(SRC).filter(k=>!HAS[k])).then(()=>{refreshHeroArt();lastSig='';dirty=true}); // o resto carrega em segundo plano
  refreshHeroArt();loadDigitArt();paintSpd();$('#spd').onclick=e=>{e.stopPropagation();toggleSpd()};$('#chal').onclick=e=>{e.stopPropagation();if(challengeStage())toast('Desafio iniciado!')};$('#stinfo').onclick=e=>{e.stopPropagation();openHuntMap()};
  heroHp=stats().hp;if(!S.cls&&S.lvl>=BAL.classLevel)needClass=true;if(canPromote())needPromo=true;
  Cloud.init({getState:()=>S,apply:applyCloudSave,toast,modal,closeModal,onStatus:()=>{if(tab==='more'){lastSig='';dirty=true}paintCloudIcon()}});
  applyOffline();
  spawn();
  render();
  requestAnimationFrame(t=>{lastT=t;frame(t)});
}

/* ============ status, classe e visual do herói ============ */
let classAsked=false,promoAsked=false;
function setFx(el,fx){
  if(!el)return;
  const l=fxList(fx),key=l.map(k=>k+(k==='poison'?fx.poison.n:'')).join(',');
  if(el.dataset.k===key)return;
  el.dataset.k=key;
  el.innerHTML=l.map(k=>`<span title="${STATUS_NAME[k]}">${STATUS_ICON[k]}${k==='poison'&&fx.poison.n>1?`<sub>${fx.poison.n}</sub>`:''}</span>`).join('');
}
function refreshHeroArt(){
  const u=heroArtUrl();
  for(const im of [$('#hero img'),$('#avatar img')]){if(BAL.ui.pixelHero&&im.closest('#hero'))continue;if(im.getAttribute('src')!==u)im.src=u}
}
const effText=(eff,m)=>Object.keys(eff).map(k=>`${BLBL[k]} +${k==='defA'?fmt(eff[k]*m):Math.round(eff[k]*m*1000)/10+'%'}`).join(' · ');
let genderAsked=false;
function openGenderModal(){
  const c=g=>`<button class="gp" onclick="setGender('${g}')"><img src="assets/characters/pixel/${pxHeroDir().replace(/_[mf]$/,'')}_${g}/e_parado.png${AV}" alt=""><span>${g==='f'?'Heroína':'Herói'}</span></button>`;
  modal(`<h3>✨ Escolha seu herói</h3><p style="font-size:13px">É só o visual: não muda atributos. Dá para trocar depois no Perfil.</p><div class="gpick">${c('m')}${c('f')}</div>`);
}
function setGender(g){S.gender=g==='f'?'f':'m';heroArtChanged=true;dirty=true;closeModal();storage.save(S)}
/* ---- Mapa de caçada (toque no nome da fase): trechos de 100 fases, 1 cartão por mundo (10 fases), filtro de chefes ----
   Treinar = farmAt(n): não avança de fase, mas dá ouro, XP e abates; só em fases já alcançadas e anteriores à atual. */
const MAP_SPAN=100;
let mapBlk=0,mapView=0,mapOpen=-1,mapSel=1,mapScroll=-1;
const huntTop=()=>S.farm?S.chal:S.stage;
function openHuntMap(){
  if(S.lair>=0){toast('Saia do Covil para abrir o mapa.');return}
  mapSel=Math.min(Math.max(1,S.stage),Math.max(1,S.best));mapBlk=Math.floor((mapSel-1)/MAP_SPAN);mapView=0;
  mapOpen=Math.floor((mapSel-1)/BAL.stage.stagesPerZone)*BAL.stage.stagesPerZone+1;mapScroll=-1;huntMapHtml();
}
function huntMapRedraw(){const l=$('#hml');mapScroll=l?l.scrollTop:-1;huntMapHtml()}
function huntMapHtml(){
  const E=BAL.stage.bossEvery,Z=BAL.stage.stagesPerZone,best=Math.max(1,S.best);
  const nBlk=Math.floor((best-1)/MAP_SPAN)+1; // +1 trecho seguinte, bloqueado
  const a0=mapBlk*MAP_SPAN+1,b0=a0+MAP_SPAN-1;
  const chips=Array.from({length:nBlk+1},(_,k)=>{const a=k*MAP_SPAN+1,lk=a>best;return `<button class="hc${k===mapBlk?' on':''}${lk?' lk':''}" ${lk?'disabled':`onclick="mapPick(${k})"`}>${a}–${a+MAP_SPAN-1}${lk?' 🔒':''}</button>`}).join('');
  let bosses=0,seen=0;for(let s=a0;s<=b0;s++)if(s%E===0){bosses++;if(s<=best)seen++}
  let list='';
  if(mapView===0){
    for(let a=a0;a<=b0;a+=Z){
      const b=a+Z-1,z=zoneOf(a),lk=a>best,done=b<=best,open=!lk&&a===mapOpen;
      const st=done?'✓ completo':lk?`🔒 fase ${a}`:`📍 fase ${best}<br>${best-a+1}/${Z}`;
      const bs=[];for(let s=a;s<=b;s++)if(s%E===0)bs.push(s);
      list+=`<div class="hz${!lk&&!done?' hnow':''}${lk?' lk':''}${open?' open':''}"><div class="hzh" ${lk?'':`onclick="mapZone(${a})"`}><div class="th" style="background-image:url(${ART['bg'+z]||`assets/backgrounds/bg${z}.jpg`})"></div><div class="t"><b>${ZONES[z]}</b><small>Fases ${a}–${b} · 💀 ${bs.join(' e ')}</small></div><div class="st">${st}</div></div>`;
      if(open){
        list+='<div class="hcs">'+Array.from({length:Z},(_,j)=>{const s=a+j,c=[];if(s%E===0)c.push('b');if(s===mapSel)c.push('s');if(s>best)c.push('k');if(s===S.stage)c.push('c');return `<button class="${c.join(' ')}" ${s>best?'disabled':`onclick="mapCell(${s})"`}>${s%E===0?'💀 ':''}${s}</button>`}).join('')+'</div>';
      }
      list+='</div>';
    }
  }else{
    for(let s=a0;s<=b0;s++){
      if(s%E)continue;const z=zoneOf(s),lk=s>best;
      list+=`<div class="hb${lk?' lk':''}"><img src="${pxFoeUrl(PX_MON[z][2],'parado')}" alt="" ${lk?'style="filter:brightness(0)"':''}><div class="t"><b>${lk?'???':BOSS[z]}</b><small>Fase ${s} · ${ZONES[z]}</small></div>${lk?`<small>🔒 fase ${s}</small>`:s===S.stage?'<small>📍 aqui</small>':`<button class="buy" onclick="mapGo(${s})">Treinar</button>`}</div>`;
    }
  }
  const top=huntTop();let foot;
  if(mapView===1){
    foot=S.farm?`<div class="l"><b>Desafio atual: fase ${S.chal}</b>Você está treinando na ${S.stage}</div><button class="buy" onclick="mapGo(${S.chal})">Voltar ao desafio</button>`:`<div class="l"><b>Fase ${S.stage}</b>Toque em Treinar num chefe anterior</div>`;
  }else{
    const sel=mapSel,z=zoneOf(sel),isB=sel%E===0;
    let btn;
    if(sel===S.stage)btn=`<button class="buy off" ${grayBtn}>Você está aqui</button>`;
    else if(S.farm&&sel>=S.chal)btn=`<button class="buy" onclick="mapGo(${sel})">Voltar ao desafio</button>`;
    else if(S.farm||sel<S.stage)btn=`<button class="buy" onclick="mapGo(${sel})">Treinar aqui</button>`;
    else btn=`<button class="buy off" ${grayBtn}>Só fases anteriores</button>`;
    foot=`<div class="l"><b>Fase ${sel}${isB?' 💀 Chefe':''}</b>${isB?BOSS[z]+' · ':''}${ZONES[z]}${S.farm?`<br>Desafio: fase ${S.chal}`:''}</div>${btn}`;
  }
  modal(`<h3>Mapa de caçada</h3><div class="hchips">${chips}</div><div class="hseg"><button class="${mapView===0?'on':''}" onclick="mapV(0)">Todas as fases</button><button class="${mapView===1?'on':''}" onclick="mapV(1)">💀 Chefes</button></div><p class="mini" style="margin:4px 0">Melhor fase <b>${best}</b> · chefes deste trecho: <b>${seen}</b> de ${bosses}</p><div class="hml" id="hml">${list}</div><div class="hft">${foot}</div>`);
  const l=$('#hml');if(l){if(mapScroll<0){const o=l.querySelector('.hz.open,.hz.hnow');l.scrollTop=o?Math.max(0,o.offsetTop-4):0}else l.scrollTop=mapScroll}
}
function mapPick(k){mapBlk=k;const a=k*MAP_SPAN+1;mapSel=(S.stage>=a&&S.stage<a+MAP_SPAN)?S.stage:a;mapOpen=Math.floor((mapSel-1)/BAL.stage.stagesPerZone)*BAL.stage.stagesPerZone+1;mapScroll=-1;huntMapHtml()}
function mapV(v){mapView=v;mapScroll=-1;huntMapHtml()}
function mapZone(a){mapOpen=mapOpen===a?-1:a;huntMapRedraw()}
function mapCell(s){mapSel=s;huntMapRedraw()}
function mapGo(n){
  if(!(S.farm||n<S.stage)){toast('Só dá para treinar em fases anteriores à sua.');return}
  const was=S.farm,top=huntTop();closeModal();
  if(farmAt(n))toast(was&&n>=top?'Desafio iniciado!':`Treinando na fase ${n}`);
}
/* ---- "Onde caçar?": toque em Caçada estando nela. Campanha (mapa), Covil e, depois, Torre e Arena ---- */
function openHuntWhere(){
  const inL=S.lair>=0,row=(ic,t,sub,btn,off)=>`<div class="card${off?' soonc':''}" style="text-align:left"><div class="ic">${ic}</div><div class="tx"><b>${t}</b><span>${sub}</span></div>${btn}</div>`;
  modal(`<h3>Onde caçar?</h3>`
    +row(aIcon('menu_hunt','⚔️'),'Campanha',`${ZONES[zoneOf(S.stage)]} · Fase ${S.stage}${S.farm?' · treinando':''}`,inL?`<button class="buy" onclick="closeModal();lairExit('Saiu do Covil.')">Voltar</button>`:`<button class="buy" onclick="closeModal();openHuntMap()">Abrir mapa</button>`)
    +row(aIcon('covil','🗼'),'Covil',inL?`Em andamento: ${cardName(S.lair)}`:`🔑 ${lairKeys()}/${BAL.lair.keys.cap} chaves · cartas de monstros`,`<button class="buy gem" onclick="closeModal();go('lair')">${inL?'Ver':'Entrar'}</button>`)
    +row('🗼','Torre','Em breve','',1)+row('⚔️','Arena','Em breve','',1));
}
/* Equipar tem duas abas: Itens | Habilidades (a barra de baixo tem só 5 botões) */
function eqSegHtml(){return `<div class="eqseg"><button class="${tab==='gear'?'on':''}" data-go="gear">🎒 Itens<i class="dot" data-dot="gear"></i></button><button class="${tab==='skills'?'on':''}" data-go="skills">✨ Habilidades<i class="dot" data-dot="skills"></i></button></div>`}
function openClassModal(){
  const b=CLASSES.map(c=>`<div class="card" style="text-align:left"><div class="ic">${c.ic}</div><div class="tx"><b>${c.n}</b><span>${c.d}<br>${effText(BAL.cls[c.k].tiers[0],1)}</span></div><button class="buy" onclick="if(chooseClass('${c.k}')){closeModal();refreshHeroArt();render()}">Escolher</button></div>`).join('');
  modal(`<h3>👑 Escolha sua classe!</h3><p style="font-size:13px">Nível ${BAL.classLevel} alcançado: o Aventureiro vira Espadachim, Arqueiro, Mago ou Ladino. A escolha é permanente; os talentos podem ser redefinidos. No nível ${BAL.promo.lv} você será promovido(a).</p>${b}<button class="buy off" data-c="gray" onclick="closeModal()">Decidir depois</button>`);
}
/* texto do custo da promoção ('Gratuita' se não há custo) */
const promoCostTxt=()=>{const c=promoCostOf();return c.length?c.map(([k,v])=>`${k==='gold'?ICON.gold:ICON.crystal} ${fmt(v)}`).join(' · '):'Gratuita'};
function openPromoModal(){
  if(!canPromote())return;
  const k=S.cls,B=BAL.cls[k];
  modal(`<h3>🌟 Promoção disponível!</h3><div class="card" style="text-align:left"><div class="ic">${clsIcon(k,2)}</div><div class="tx"><b>${clsName(k,1)} → ${clsName(k,2)}</b><span>${CLS[k].d2}<br>${effText(B.tiers2[0],1)}</span></div></div><p style="font-size:13px">Você chegou ao nível ${BAL.promo.lv}! Talentos e equipamentos são mantidos, e novos talentos e evoluções (níveis ${BAL.evoLv2.join(' e ')}) ficam disponíveis. Custo: <b>${promoCostTxt()}</b>.</p><div class="cmbt"><button class="buy off" data-c="gray" onclick="closeModal()">Depois</button><button class="buy" onclick="if(promote()){closeModal();refreshHeroArt();render()}">Promover</button></div>`);
}
/* marcos de classe/nível (BAL) com o nome da fase de cada um para a classe c */
function classMilestones(c){
  const L=[[BAL.classLevel,c?`Classe: ${clsName(c,1)}`:'Escolha da classe (Espadachim, Arqueiro, Mago ou Ladino)']];
  BAL.evoLv.forEach((l,i)=>L.push([l,c?`Evolução: ${clsEvo(c,1,i+1)}`:`Evolução ${i+1}`]));
  L.push([BAL.promo.lv,c?`Promoção: ${clsName(c,2)}`:'Promoção (Cavaleiro, Caçador ou Arcanista)']);
  BAL.evoLv2.forEach((l,i)=>L.push([l,c?`Evolução: ${clsEvo(c,2,i+1)}`:`Evolução ${i+3}`]));
  L.push([BAL.xp.maxLv,'Nível máximo']);
  return L;
}
function classTabHtml(){
  let h=`<button class="buy gem back" data-go="hero">‹ Herói</button>`;
  if(!S.cls){
    h+=`<div class="card"><div class="ic">✨</div><div class="tx"><b>${HERO_TITLE} <small>Nv ${S.lvl}</small></b><span>${S.lvl<BAL.classLevel?`No nível ${BAL.classLevel} você escolhe Espadachim, Arqueiro, Mago ou Ladino.`:'Escolha sua classe abaixo.'}</span></div></div>`;
    if(S.lvl>=BAL.classLevel){h+=`<h3>Escolha sua classe</h3>`;for(const c of CLASSES)h+=row(c.ic,c.n,`${c.d} ${effText(BAL.cls[c.k].tiers[0],1)}`,'Escolher',0,'gold','cls',c.k,0).replace(' data-cost="0" data-cur="gold"','')}
  }else{
    const k=S.cls,B=BAL.cls[k],t=tierOf(S),i=classTier(),evoL=t===2?BAL.evoLv2:BAL.evoLv,nx=evoL[i],tiers=t===2?B.tiers2:B.tiers;
    const evo=clsEvo(k,t,i),nm=clsName(k,t);
    h+=`<div class="card"><div class="ic">${clsIcon(k,t)}</div><div class="tx"><b>${evo}${evo!==nm?` <small>${nm}</small>`:''}</b><span>Etapa ${t} de 2 · ${t===2?CLS[k].d2:CLS[k].d}</span><span style="display:block">${effText(tiers[i],1)}</span><span style="display:block">${nx?`Próxima evolução (${clsEvo(k,t,i+1)}) no nível ${nx}.`:t===2?'Evolução máxima!':(S.lvl>=BAL.promo.lv?'Evolução da etapa 1 completa.':`Evolução da etapa 1 completa. Promoção no nível ${BAL.promo.lv}.`)}</span></div></div>`;
    if(canPromote())h+=`<div class="card promo"><div class="ic">${clsIcon(k,2)}</div><div class="tx"><b>Promoção: ${clsName(k,2)}!</b><span>${CLS[k].d2}</span><span style="display:block">${effText(B.tiers2[0],1)}</span><span style="display:block">Custo: ${promoCostTxt()} · mantém talentos e equipamentos.</span></div><button class="buy" data-act="promo">Promover</button></div>`;
    else if(t===1)h+=`<p class="mini">Faltam ${BAL.promo.lv-S.lvl} nível(is) para a promoção a ${clsName(k,2)}.</p>`;
    h+=`<h3>Marcos</h3><div class="mile">${classMilestones(k).map(([l,n])=>`<div class="${S.lvl>=l?'done':''}"><b>Nv ${l}</b><span>${S.lvl>=l?'✔ ':''}${n}</span></div>`).join('')}</div>`;
    h+=`<h3>Talentos · ${tpFree()} ponto${tpFree()===1?'':'s'} livre${tpFree()===1?'':'s'}</h3>`;
    const tl=talentList();
    let gHead=false;
    for(const x of tl){
      if(x.g&&!gHead){gHead=true;h+=`<h3>Talentos gerais</h3><p class="mini" style="margin-top:-4px">Valem para qualquer classe: mais dano, vida, ouro, XP e cristais.</p>`}
      const r=S.tal[x.k]||0,can=tpFree()>0&&r<x.max;
      h+=`<div class="card"><div class="tx"><b>${x.n} <small>${r}/${x.max}</small></b><span>${effText(x.eff,1)} por nível</span></div><button class="buy ${can?'':'off'}" data-act="tal" data-arg="${x.k}">+1</button></div>`;
    }
    if(t===1)for(const x of B.talents2||[])h+=`<div class="card lockd"><div class="tx"><b>${x.n} <small>0/${x.max}</small></b><span>🔒 Só após a promoção (${clsName(k,2)}) · ${effText(x.eff,1)} por nível</span></div><button class="buy off" disabled>🔒</button></div>`;
    const rc=respecCost();
    h+=`<button class="buy gem ${S.crystals<rc||!tpSpent()?'off':''}" data-act="respec" ${tpSpent()?`data-cost="${rc}" data-cur="crystals"`:''}>Redefinir talentos ${ci('crystal')} ${rc}</button><p class="mini">Cada redefinição custa mais cristais. Pontos: 1 por nível a partir do ${BAL.classLevel} (até o ${BAL.xp.maxLv}).</p>`;
  }
  return h;
}
/* ============ boneco do inventário: 11 espaços (4 + 4 nas laterais, 3 embaixo do herói) ============ */
const DOLL={l:['weapon','helm','armor','gloves'],r:['off','cape','pants','boots'],b:['belt','amulet','ring']}; // layout do boneco: colunas (esq./dir.) e linha de baixo, na ordem de exibição

/* ============ loja e histórico (sem pagamento real) ============ */
const brl=v=>'R$ '+v.toFixed(2).replace('.',',');
function shopHtml(){
  const SH=BAL.shop;
  let h=`<button class="buy gem back" data-go="more">‹ Menu</button><h3>Cristais</h3><div class="notice">🔒 ${SH.payNote}. Os pacotes abaixo são apenas uma prévia.</div><div class="packs">`;
  for(const p of SH.packs)h+=`<div class="pack">${p.tag?`<em class="ptag">${p.tag}</em>`:''}<div class="pi">${aIcon('crystal',ICON.crystal,'',64)}</div><b>${fmt(p.crystals)}</b><span class="pn">${p.n}</span><button class="buy off" disabled data-act="nopay" title="${SH.payNote}">Comprar ${brl(p.brl)}</button></div>`;
  h+=`</div><h3>Itens (${ci('crystal')} ${fmt(S.crystals)} · ${ci('gold')} ${fmt(S.gold)})</h3>`;
  for(const g of SH.goods){
    const pr=shopPrice(g),left=shopLeft(g),sold=left<=0,ic=g.give.tk?ICON.tk:g.give.bagX?'🎒':null,icn=ic?`<span style="font-size:26px">${ic}</span>`:aIcon('fragment',ICON.frag,'',48);
    const sym=ci(pr.cur==='gold'?'gold':'crystal');
    h+=`<div class="card"><div class="ic">${icn}</div><div class="tx"><b>${g.n}</b><span>${g.d}${g.limit==='bag'?` · ${SH.bagMax-left}/${SH.bagMax} (mochila ${invMax()})`:''}</span></div>${sold?`<button class="buy off" disabled>Esgotado</button>`:`<button class="buy ${pr.cur==='gold'?'':'gem'}" data-act="buy" data-arg="${g.id}" data-cost="${pr.v}" data-cur="${pr.cur}">${sym} ${fmt(pr.v)}</button>`}</div>`;
  }
  h+=`<div class="card"><div class="ic">🎟️</div><div class="tx"><b>Seus tickets: ${fmt(S.tk)}</b><span>Use na aba Habilidades, escolhendo 🎟️ como moeda de invocação.</span></div></div>`;
  h+=`<button class="buy gem back" data-go="history" style="margin-top:4px">📒 Histórico de transações</button>`;
  return h;
}
const fmtDate=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return `${z(d.getDate())}/${z(d.getMonth()+1)} ${z(d.getHours())}:${z(d.getMinutes())}`};
function historyHtml(){
  let h=`<button class="buy gem back" data-go="shop">‹ Loja</button><h3>Histórico de transações</h3>`;
  if(!S.log.length)return h+`<div class="empty-st">Nenhuma transação ainda. Compras na loja, missões, chefes e invocações aparecem aqui.</div>`;
  h+=`<div class="hist"><div class="hr hh"><span>Data</span><span>Tipo</span><span>Δ</span><span>Saldo</span></div>`;
  for(let i=S.log.length-1;i>=0;i--){
    const e=S.log[i],cur=e.c==='frags'?'frag':e.c;
    h+=`<div class="hr"><span>${fmtDate(e.t)}</span><span>${TXL[e.k]||e.k}${e.n?`<small>${e.n}</small>`:''}</span><span class="${e.d>0?'up':'dn'}">${e.d>0?'+':'−'}${fmt(Math.abs(e.d))} ${ci(cur)}</span><span>${fmt(e.b)}</span></div>`;
  }
  return h+`</div><p class="mini">Guarda as últimas ${BAL.log.max} movimentações neste aparelho.</p>`;
}
/* faixa fina da missão no idle: toque para ver (ou coletar, se pronta) */
let qbarSig='';
function questBar(){
  const L=questList(),rd=L.filter(x=>x.ok),q=rd[0]||L.reduce((a,b)=>b.p/b.g>a.p/a.g?b:a),p=q.p,ok=q.ok,more=rd.length-1;
  const sig=`${q.id}|${Math.floor(p)}|${q.g}|${rd.length}`;
  if(sig===qbarSig)return;qbarSig=sig;
  const el=$('#qbar');el.classList.toggle('ok',ok);
  el.innerHTML=`<span class="qt">${q.ic} ${q.t}</span><span class="qp"><i style="width:${p/q.g*100}%"></i></span><b>${ok?'Coletar '+ci('crystal')+q.gem+(more>0?' +'+more:''):fmt(p)+'/'+fmt(q.g)}</b>`;
}
$('#qbar').onclick=()=>{const r=questList().find(x=>x.ok);if(r){claimAny(r.id);qbarSig='';flushPanel()}else go('quests')};
$('#hero').onclick=()=>go('gear');

boot();
