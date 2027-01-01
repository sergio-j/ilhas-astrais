'use strict';
/* som: só toca quando existe o motor de áudio (nos testes não existe) */
const snd=(k,a)=>{try{if(typeof Snd!=='undefined')Snd.play(k,a)}catch(e){}};
/* ============ regras ============ */
let buff=0,buffAmt=0,needClass=false,needPromo=false,heroAtkAt=-1e9,heroAtkInt=400; // heroAtkAt: instante do último golpe (só apresentação)
/* Linha no log de batalha (js/chat.js, objeto global Chat). Nada de texto sobre o cenário: tudo que nasce do combate vai para cá. */
const blog=(h,k)=>{if(typeof Chat!=='undefined')Chat.battle(h,k)};
const rarTxt=it=>`<b style="color:${RAR[it.r].c}">${itemName(it)}</b>`;
const cdsNew=()=>BAL.skills.map(()=>0);
let cds=cdsNew(),castFlash=cdsNew(); // recarga e brilho de disparo por id de habilidade
/* Fórmula única de poder: t = {atk,hp,def,crit,spd,mag,...} (crit/spd = bônus acima da base). */
function powerOf(t){const P=BAL.power;let s=0;for(const k in P)s+=(t[k]||0)*P[k];return s}
function itemPower(it){
  if(!it)return 0;const m=itemM(it);
  return Math.round(powerOf(it.st)*m);
}
/* Poder exibido: sem buff temporário (Fúria não faz o número oscilar). */
function heroPower(){const g=stats(true);return Math.round(powerOf(Object.assign({},g,{crit:g.crit-BAL.hero.baseCrit,spd:g.spd-1})))}
const zoneOf=s=>Math.floor((s-1)/BAL.stage.stagesPerZone)%BAL.stage.zones;
function enemyFor(stage,boss){
  const k=stage-1,E=BAL.enemy,B=E.boss,k1=Math.min(k,E.from-1),k2=Math.max(0,k-(E.from-1)); // até a fase E.from cresce com g; depois com g2 (curva do herói cresce menos que 1.17/fase: sem isso vira muro)
  const gr=(base,g,g2)=>base*Math.pow(g,k1)*Math.pow(g2==null?g:g2,k2);
  return{hp:gr(E.baseHp,E.hpGrowth,E.hpGrowth2)*(boss?B.hp:1),atk:gr(E.baseAtk,E.atkGrowth,E.atkGrowth2)*(boss?B.atk:1),gold:E.baseGold*Math.pow(E.goldGrowth,k)*(boss?B.gold:1),def:gr(E.baseDef,E.defGrowth,E.defGrowth2)*(boss?B.def:1),boss};
}
const enhCost=k=>Math.floor(BAL.item.enhCost*Math.pow(BAL.item.enhGrowth,S.enh[k]||0));
const petLvlCost=i=>S.pets[i]*Math.ceil(PETS[i].cost/BAL.pet.lvCostDiv);
/* DPS de um companheiro (nível lv>0) e total; DPS total do herói + companheiros. */
const petDpsOne=(i,st,lv)=>st.atk*PETS[i].mult*(1+BAL.pet.dpsPerLv*(lv-1));
function petDps(st){let d=0;if(!BAL.pet.enabled)return 0;for(let i=0;i<PETS.length;i++)if(S.pets[i]>0)d+=petDpsOne(i,st,S.pets[i]);return d}
const totalDps=st=>(st.atk+st.mag)*st.spd*(1+st.crit*(BAL.combat.critMult-1))+petDps(st);

/* ============ XP e classes ============ */
/* XP para sair do nível l: curva 'growth' até need.from, depois 'growth2' por nível (veja BAL.xp) */
const xpNeed=l=>{const N=BAL.xp.need;return Math.floor(N.base*Math.pow(N.growth,Math.min(l,N.from)-1)*Math.pow(N.growth2,Math.max(0,l-N.from)))};
const xpKill=(stage,boss)=>{const K=BAL.xp.kill;return K.base*Math.pow(K.growth,Math.min(stage,K.from)-1)*Math.pow(K.growth2,Math.max(0,stage-K.from))*(boss?K.boss:1)};
function gainXp(n){
  const X=BAL.xp;if(S.lvl>=X.maxLv)return;
  S.xp+=n;
  while(S.lvl<X.maxLv&&S.xp>=xpNeed(S.lvl)){
    S.xp-=xpNeed(S.lvl);const t0=classTier();S.lvl++;
    snd('lvl');blog(`⭐ Nível ${S.lvl}!`+(S.cls&&classTier()>t0?` Evoluiu: ${classEvoName()}!`:''),'lvl');
    if(S.cls&&classTier()>t0)heroArtChanged=true;
    if(!S.cls&&S.lvl>=BAL.classLevel)needClass=true;
    if(S.lvl===BAL.promo.lv&&canPromote()){needPromo=true;blog(`🌟 Promoção disponível! ${clsName(S.cls,1)} → ${clsName(S.cls,2)} (aba Herói › Classe)`,'lvl')}
  }
  if(S.lvl>=X.maxLv)S.xp=0;
  dirty=true;
}
let heroArtChanged=false;
const tpTotal=()=>S.cls?tpTotalAt(S.lvl):0;
const tpSpent=()=>{let n=0;for(const k in S.tal)n+=S.tal[k];return n};
const tpFree=()=>tpTotal()-tpSpent();
function chooseClass(k){
  if(S.cls||!CLS[k]||S.lvl<BAL.classLevel)return false;
  S.cls=k;needClass=false;heroArtChanged=true;dirty=true;
  const w=giveClassWeapon(S,true);giveClassOff(S,true);S.cg=1;
  if(S.auto)equipBest(); // a classe muda o bônus dos itens
  if(w)toast(`🎁 Arma de classe: ${itemName(w)}`);
  S.tier=1;blog(`${CLS[k].ic} Classe escolhida: ${CLS[k].n}!`,'lvl');
  toast(`${CLS[k].ic} Classe: ${CLS[k].n}`);return true;
}
/* custo da promoção em texto de {cur:valor} (BAL.promo.cost); 0 = gratuita */
const promoCostOf=()=>Object.entries(BAL.promo.cost||{}).filter(([,v])=>v>0);
/* Promoção (etapa 1 -> 2) no nível BAL.promo.lv: ação explícita, uma vez só. Mantém talentos, itens e pontos; paga BAL.promo.cost. */
function promote(){
  if(!canPromote())return false;
  const cost=promoCostOf();
  for(const[cur,v]of cost)if((S[cur]||0)<v){toast(`Faltam ${cur==='gold'?ICON.gold:ICON.crystal} para a promoção.`);return false}
  for(const[cur,v]of cost){S[cur]-=v;logTx('promo',cur,-v)}
  S.tier=2;needPromo=false;heroArtChanged=true;dirty=true;
  if(S.auto)equipBest(); // o bônus de classe dos itens não muda, mas garante a melhor combinação
  blog(`🌟 Promoção! ${clsName(S.cls,1)} → ${clsName(S.cls,2)}`,'lvl');
  toast(`${clsIcon(S.cls,2)} Promovido a ${clsName(S.cls,2)}!`);return true;
}
/* concede um item da classe de s no espaço sk (tipo em BAL.drops[tbl]); equip=true: equipa (o antigo vai à mochila). Retorna o item ou null. */
function giveClassGear(s,sk,tbl,equip){
  const t=BAL.drops[tbl][s.cls];if(!t||!TYPE[t])return null;
  const it=mkItem(SLOT[sk],BAL.drops.giftRarity,Math.max(1,s.best),t);
  if(equip){const old=s.items[sk];s.items[sk]=it;if(old)s.inv.push(old)}
  else s.inv.push(it);
  return it;
}
const giveClassWeapon=(s,equip)=>giveClassGear(s,'weapon','classWeapon',equip);
const giveClassOff=(s,equip)=>giveClassGear(s,'off','classOff',equip);
function buyTalent(k){
  if(!S.cls)return false;const t=talentList().find(x=>x.k===k);
  if(!t||tpFree()<=0||(S.tal[k]||0)>=t.max)return false;
  S.tal[k]=(S.tal[k]||0)+1;dirty=true;return true;
}
const respecCost=()=>Math.floor(BAL.talent.respec.base*Math.pow(BAL.talent.respec.growth,S.rs));
function respec(){
  const c=respecCost();if(!S.cls||!tpSpent()||S.crystals<c)return false;
  S.crystals-=c;logTx('respec','crystals',-c);S.rs++;S.tal={};dirty=true;toast('♻️ Talentos redefinidos!');return true;
}

/* ============ status ============ */
/* Cada unidade (herói: heroFx; inimigo: f.fx) guarda {burn:{t,dps},poison:{t,dps,n},freeze:{t},stun:{t,imm},shield:{amt,t}}. */
let heroFx={};
const hasFx=(fx,k)=>!!(fx[k]&&fx[k].t>0&&(k!=='shield'||fx.shield.amt>0));
/* pow = dps (burn/poison) ou valor absorvido (shield). mult = multiplicador de duração. Retorna true se aplicou. */
function applyStatus(fx,k,pow,o){
  o=o||{};const B=BAL.status[k],dm=(o.durM||0)+1,bm=o.boss&&BAL.status.bossMult[k]||1;
  if(k==='burn'){const c=fx.burn;fx.burn={t:B.dur*dm,dps:Math.max(pow,c&&c.t>0?c.dps:0)}}
  else if(k==='poison'){const c=fx.poison&&fx.poison.t>0?fx.poison:null,n=Math.min(B.maxStacks,(c?c.n:0)+1);fx.poison={t:B.dur*dm,dps:Math.max(pow,c?c.dps:0),n}}
  else if(k==='freeze')fx.freeze={t:B.dur*dm*bm};
  else if(k==='stun'){if(fx.stun&&(fx.stun.t>0||fx.stun.imm>0))return false;fx.stun={t:B.dur*dm*bm,imm:0}}
  else if(k==='shield'){const c=fx.shield&&fx.shield.t>0?fx.shield.amt:0;fx.shield={t:B.dur*dm,amt:Math.max(pow,c)}}
  else return false;
  return true;
}
/* Avança timers; retorna dano de DoT neste passo (ignora defesa/escudo? não: escudo absorve via absorb). */
function fxTick(fx,dt){
  let dot=0;
  if(fx.burn&&fx.burn.t>0){dot+=fx.burn.dps*dt;fx.burn.t-=dt}
  if(fx.poison&&fx.poison.t>0){dot+=fx.poison.dps*fx.poison.n*dt;fx.poison.t-=dt}
  if(fx.freeze&&fx.freeze.t>0)fx.freeze.t-=dt;
  if(fx.stun){if(fx.stun.t>0){fx.stun.t-=dt;if(fx.stun.t<=0)fx.stun.imm=BAL.status.stun.immune}else if(fx.stun.imm>0)fx.stun.imm-=dt}
  if(fx.shield&&fx.shield.t>0){fx.shield.t-=dt;if(fx.shield.t<=0)fx.shield.amt=0}
  return dot;
}
const isStunned=fx=>!!(fx.stun&&fx.stun.t>0);
const slowOf=fx=>fx.freeze&&fx.freeze.t>0?1-BAL.status.freeze.slow:1;
/* escudo absorve antes do HP; devolve o dano restante */
function absorb(fx,d){
  const sh=fx.shield;if(!sh||sh.t<=0||sh.amt<=0)return d;
  const a=Math.min(sh.amt,d);sh.amt-=a;return d-a;
}
/* Quem tem o que, para os indicadores visuais */
function fxList(fx){return Object.keys(STATUS_ICON).filter(k=>hasFx(fx,k))}

/* ============ combate ============ */
let foes=[],heroHp=BAL.hero.baseHp,atkT=0,petT=0,spawnT=0,toastT=0;
const firstFoe=()=>{for(const f of foes)if(f.hp>0)return f;return null};
/* só apresentação: o inimigo ainda está entrando andando (arrAt = quando chega). Enquanto isso ninguém ataca nem recebe dano; sem a cena (testes) arrAt não existe e nada espera. */
const arriving=f=>!!(f&&f.arrAt&&typeof performance!=='undefined'&&performance.now()<f.arrAt);
const isBossStage=()=>S.stage%BAL.stage.bossEvery===0;
function waveSize(){
  const W=BAL.combat.waveMax,N=BAL.stage.bossKillsNeeded;
  if(isBossStage()&&S.kills>=N)return 1;
  let mx=S.stage<=3?W.upTo3:S.stage<10?W.upTo9:W.more;
  if(isBossStage())mx=Math.min(mx,N-S.kills); /* o chefe só aparece após os abates necessários */
  return Math.max(1,1+Math.floor(rand()*mx));
}
function spawn(){
  if(S.lair>=0&&lairSpawn())return; // modo Covil (js/lair.js); sem chave cai na campanha
  const boss=isBossStage()&&S.kills>=BAL.stage.bossKillsNeeded;
  const z=zoneOf(S.stage),n=boss?1:waveSize(),Z=BAL.enemy.zone;
  const w=boss?150:n===1?110:n===2?92:78;
  foes=[];
  for(let i=0;i<n;i++){
    const f=Object.assign(enemyFor(S.stage,boss),{z,mi:boss?2:(i+1)%2,name:boss?BOSS[z]:MON[z],t:i*.4,dodge:Z.dodge[z]||0,block:Z.block[z]||0,magShare:Z.magic[z]||0,fx:{}});
    if(n>1){f.hp*=BAL.combat.multiFoe.hp;f.atk*=BAL.combat.multiFoe.atk}
    f.max=f.hp;f.w=w;f.right=6+(n-1-i)*(w+4);
    foes.push(f);
  }
  uiEnemy();
}
/* mitigação genérica: def/(def+defK*atk) */
const mitig=(def,atk)=>atk>0&&def>0?def/(def+BAL.combat.defK*atk):0;
/* Golpe do herói no inimigo. Retorna {miss,dmg,crit,blocked}. Ordem dos sorteios: esquiva, crítico, variação, bloqueio. */
function heroStrike(st,f){
  const C=BAL.combat;
  if(chance(f.dodge))return{miss:true,dmg:0,crit:false,blocked:false};
  const crit=rand()<st.crit,v=C.dmgVar[0]+rand()*C.dmgVar[1],cm=crit?C.critMult:1,def=f.def*(1-st.pen);
  let d=st.atk*cm*v*(1-mitig(def,st.atk))+st.mag*cm*v*(1-mitig(def*C.magicDefPct,st.mag));
  const blocked=chance(f.block);if(blocked)d*=1-C.blockReduce;
  return{miss:false,dmg:Math.max(C.minDmg,d),crit,blocked};
}
/* Golpe do inimigo no herói (parte física + mágica). Retorna {miss,dmg,blocked}; dmg já mitigado, antes do escudo. */
function foeStrike(st,f){
  const C=BAL.combat;
  if(chance(st.dodge))return{miss:true,dmg:0,blocked:false};
  const mg=f.atk*(f.magShare||0),ph=f.atk-mg;
  let d=ph*(1-mitig(st.def,f.atk))+mg*(1-mitig(st.def*C.magicDefPct,f.atk));
  const blocked=chance(st.block);if(blocked)d*=1-C.blockReduce;
  return{miss:false,dmg:Math.max(C.minDmg,d),blocked};
}
function hitEnemy(f,d,cls){f.hp-=d;flt(fmt(d),cls,f,d);hurtAnim(f)}
/* só apresentação: o projétil (js/fx.js) leva o número de dano até o alvo; sem fx.js o efeito é imediato */
const atImpact=(f,fn)=>{if(typeof shoot==='function')shoot(f,fn);else fn()};
function hit(st,f){
  const r=heroStrike(st,f);
  {const n=typeof performance!=='undefined'?performance.now():0;heroAtkInt=Math.max(30,Math.min(600,n-heroAtkAt));heroAtkAt=n} // intervalo entre golpes: a pose do ataque se ajusta a ele
  $('#hero').classList.add('atk');setTimeout(()=>$('#hero').classList.remove('atk'),110);
  if(typeof petHop==='function')petHop();
  if(r.miss){atImpact(f,()=>{});return r} // o projétil passa direto; sem texto no cenário
  f.hp-=r.dmg;atImpact(f,()=>{flt(fmt(r.dmg),r.crit?'crit':'dmg',f,r.dmg);hurtAnim(f);snd(r.crit?'crit':'hit')});
  if(st.ls>0&&r.dmg>0){const h=Math.min(st.hp-heroHp,r.dmg*st.ls);if(h>0){heroHp+=h;flt('+'+fmt(h),'heal','hero',h)}}
  heroProc(st,f);
  return r;
}
/* status que o herói aplica ao acertar (classe/talentos) */
function heroProc(st,f){
  const pw=(st.atk+st.mag)*(1+st.dotM),o={durM:st.durM,boss:f.boss},B=BAL.status;
  if(chance(st.burnCh))applyStatus(f.fx,'burn',pw*B.burn.dps,o);
  if(chance(st.poisonCh))applyStatus(f.fx,'poison',pw*B.poison.dps,o);
  if(chance(st.freezeCh))applyStatus(f.fx,'freeze',0,o);
  if(chance(st.stunCh))applyStatus(f.fx,'stun',0,o);
}
/* Habilidade id: efeitos genéricos da tabela BAL.skills (dano em área, status, cura, escudo, buff). */
function castSkill(i,st){
  const d=BAL.skills[i],lv=Math.max(1,S.sk[i]),v=o=>o.base+o.perLv*lv;
  cds[i]=d.cd;castFlash[i]=BAL.ui.castFlash;mqBump('skill');snd('skill');
  if(typeof skillFx==='function')skillFx(d,d.dmg?foes.filter(f=>f.hp>0):[]); // só apresentação
  if(d.dmg){
    const pw=d.st?(st.atk+st.mag)*(1+st.dotM)*(BAL.status[d.st.k].dps||0):0;
    for(const f of foes.slice())if(f.hp>0){
      const dm=(st.atk+st.mag)*v(d.dmg);hitEnemy(f,dm,'sk');
      if(st.lsSk>0){const h=Math.min(st.hp-heroHp,dm*st.lsSk);if(h>0){heroHp+=h;flt('+'+fmt(h),'heal','hero',h)}}
      if(d.st&&chance(d.st.ch))applyStatus(f.fx,d.st.k,pw,{durM:st.durM,boss:f.boss});
    }
  }
  if(d.heal){const h=st.hp*v(d.heal);heroHp=Math.min(st.hp,heroHp+h);flt('+'+fmt(h),'heal','hero',h)}
  if(d.shield)applyStatus(heroFx,'shield',st.hp*v(d.shield)*(1+st.shieldM),{});
  if(d.buff){buff=d.buff.dur;buffAmt=v(d.buff)}
  blog(`${d.i} ${d.n}`,'skill');
}
/* decide se o disparo automático faz sentido agora */
/* disparo MANUAL (só com AUTO desligado): o jogador toca numa bolinha pronta. Ignora castBelow (a cura vale a qualquer hora),
   mas não gasta à toa: sem alvo, buff/escudo já ativo, atordoado ou em recarga não dispara. Devolve true se lançou. */
function manualCast(id){
  if(S.autoSk||!skillUsable(id)||!(S.sk[id]>0)||cds[id]>0)return false;
  if(!S.eq.slice(0,skillSlotsOpen()).includes(id))return false;
  if(isStunned(heroFx)||!foes.length||arriving(firstFoe()))return false;
  const d=BAL.skills[id];
  if(d.dmg&&!firstFoe())return false;
  if(d.buff&&buff>0)return false;
  if(!d.heal&&!d.dmg&&d.shield&&hasFx(heroFx,'shield'))return false;
  castSkill(id,stats());return true;
}
function canCast(i,st){
  const d=BAL.skills[i];
  if(!firstFoe())return false; // sem inimigo vivo na tela nenhuma habilidade dispara (nem buff, escudo ou cura): evita gastar a recarga à toa
  if(d.castBelow&&heroHp>st.hp*d.castBelow)return false;
  if(!d.heal&&!d.dmg&&d.shield&&hasFx(heroFx,'shield'))return false;
  if(d.buff&&buff>0)return false;
  if(d.dmg&&!firstFoe())return false;
  return true;
}
/* ---------- slots e coleção de habilidades ---------- */
const skillSlotsOpen=()=>skillSlotsOpenFor(S);
const skillEquipped=id=>S.eq.indexOf(id);
/* habilidade com 'cls' é exclusiva dessa classe (id interno, vale nas 2 etapas); sem 'cls' = genérica. Sem classe só as genéricas. */
const skillUsable=id=>{const c=BAL.skills[id].cls;return !c||c===S.cls};
function equipSkill(id,slot){
  if(!S.sk[id]||!skillUsable(id)||slot<0||slot>=skillSlotsOpen())return false;
  const cur=S.eq[slot],old=S.eq.indexOf(id);
  if(old>=0)S.eq[old]=cur===undefined?null:cur; // troca de lugar
  S.eq[slot]=id;dirty=true;return true;
}
function unequipSkill(slot){if(S.eq[slot]==null)return false;S.eq[slot]=null;dirty=true;return true}
const skCopiesNeed=lv=>BAL.skillGacha.copies.base+(lv-1)*BAL.skillGacha.copies.step;
/* Recebe 1 cópia: descobre (Nv1) ou soma cópias e sobe de nível. Retorna {id,isNew,up,max}. */
function skillGain(id){
  const G=BAL.skillGacha;
  if(!S.sk[id]){
    S.sk[id]=1;S.cp[id]=0;
    const free=S.eq.findIndex((x,j)=>x==null&&j<skillSlotsOpen());
    if(free>=0)S.eq[free]=id;
    return{id,isNew:true,up:0,max:false};
  }
  if(S.sk[id]>=G.maxLv){for(const k in G.maxRefund)S[k]+=G.maxRefund[k];return{id,isNew:false,up:0,max:true}}
  S.cp[id]++;let up=0;
  while(S.sk[id]<G.maxLv&&S.cp[id]>=skCopiesNeed(S.sk[id])){S.cp[id]-=skCopiesNeed(S.sk[id]);S.sk[id]++;up++}
  if(S.sk[id]>=G.maxLv)S.cp[id]=0;
  return{id,isNew:false,up,max:false};
}
/* pesos de raridade (índice RAR -> peso) e chance de cada habilidade (uniforme dentro da raridade) */
const skillPool=r=>BAL.skills.map((d,i)=>d.r===r&&skillUsable(i)?i:-1).filter(i=>i>=0); // habilidades de uma raridade que a classe atual pode usar
const skillWeights=()=>BAL.skillGacha.weights.filter(([r])=>skillPool(r).length>0);
const skillPityLeft=()=>Math.max(0,BAL.skillGacha.pityAt-S.spity);
function skillRollRar(){
  const G=BAL.skillGacha,min=S.spity>=G.pityAt-1?G.pityMinRar:0,w=skillWeights().filter(([r])=>r>=min);
  let tot=0;for(const[,x]of w)tot+=x;
  let x=rand()*tot;
  for(const[r,wt]of w){x-=wt;if(x<0)return r}
  return w[w.length-1][0];
}
function skillRoll(){
  const r=skillRollRar(),pool=skillPool(r);
  return pool[Math.floor(rand()*pool.length)];
}
const skillCost=(cur,n)=>{const P=BAL.skillGacha.pulls;return BAL.skillGacha.cost[cur][n>=P.fifty?'fifty':n>=P.ten?'ten':'one']};
/* Invoca n vezes (n = pulls.one/ten) pagando em 'crystals' ou 'frags'. Retorna lista de resultados ou null. */
function summonSkill(n,cur){
  const G=BAL.skillGacha;
  if(cur!=='crystals'&&cur!=='frags'&&cur!=='tk')return null;
  const c=skillCost(cur,n);
  if(S[cur]<c){toast(`Faltam ${cur==='crystals'?ICON.crystal:cur==='tk'?ICON.tk:ICON.frag}! Vença chefes e fases.`);return null}
  S[cur]-=c;if(cur!=='frags')logTx('summon',cur,-c);
  const res=[];
  for(let i=0;i<n;i++){
    const id=skillRoll();S.spity++;
    if(BAL.skills[id].r>=G.pityMinRar)S.spity=0;
    res.push(skillGain(id));
  }
  dqBump('pull',n);dirty=true;return res;
}
/* bolinha de "dá pra comprar": só acende quando entrou recurso suficiente para mais uma rodada desde a última vez que você olhou (ou gastou).
   dotRef guarda o saldo visto; abrir a Invocação chama dotSeen(). Vive só na sessão, sem salvar. */
const dotRef={};
function dotGain(k,v,t){if(dotRef[k]===undefined||dotRef[k]>v)dotRef[k]=v;return v-dotRef[k]>=t}
function dotSeen(){dotRef.f=S.frags;dotRef.c=S.crystals;dotRef.t=S.tk}
const summonDot=()=>{const G=BAL.skillGacha;return dotGain('f',S.frags,BAL.core.pull10)|dotGain('c',S.crystals,G.cost.crystals.ten)|dotGain('t',S.tk,G.cost.tk.ten)};
function tick(dt){
  if(!foes.length){spawnT-=dt;if(spawnT<=0)spawn();else return}
  buff=Math.max(0,buff-dt);
  const st=stats(),C=BAL.combat,stunned=isStunned(heroFx);
  for(let i=0;i<cds.length;i++){cds[i]=Math.max(0,cds[i]-dt*(1+st.cdR));castFlash[i]=Math.max(0,castFlash[i]-dt)}
  const hdot=fxTick(heroFx,dt);
  heroHp=Math.min(st.hp,heroHp+st.hp*(BAL.hero.regenPct+st.regen)*dt)-hdot;
  if(heroHp<=0){die(st);return}
  const hold=arriving(firstFoe()); // 1º inimigo ainda chegando: espera
  if(!stunned&&!hold&&S.autoSk)for(let j=0;j<skillSlotsOpen();j++){const id=S.eq[j];if(id!=null&&S.sk[id]>0&&skillUsable(id)&&cds[id]<=0&&canCast(id,st))castSkill(id,st)}
  if(!stunned&&!hold){atkT+=dt*slowOf(heroFx);const iv=1/st.spd;
    while(atkT>=iv){const t=firstFoe();if(!t)break;atkT-=iv;hit(st,t)}}
  const pd=petDps(st),pt=firstFoe();
  if(pd>0&&pt){pt.hp-=pd*dt;petT+=dt;if(petT>=1){petT=0;flt(fmt(pd),'pet')}}
  for(const f of foes){const dd=fxTick(f.fx,dt);f.hp-=dd;if(dd>0&&st.lsSk>0)heroHp=Math.min(st.hp,heroHp+dd*st.lsSk)} // status também devolve vida (talentos do Mago)
  for(const f of foes.slice())if(f.hp<=0)kill(f);
  if(!foes.length){spawnT=C.spawnDelay;return}
  for(const f of foes){
    if(isStunned(f.fx)||arriving(f))continue;
    f.t+=dt*slowOf(f.fx);
    if(f.t>=C.foeAtkInterval){f.t-=C.foeAtkInterval;foeAttack(st,f)}
  }
  if(heroHp<=0)die(st);
}
function foeAttack(st,f){
  f.aAt=performance.now(); // só apresentação: quadro de ataque do inimigo
  const r=foeStrike(st,f);
  if(r.miss)return;
  if(r.blocked){if(chance(st.stunBlk))applyStatus(f.fx,'stun',0,{boss:f.boss})}
  const dmg=absorb(heroFx,r.dmg);heroHp-=dmg;
  if(dmg>0){flt('-'+fmt(dmg),'hurt','hero');snd('hurt')}
  const S0=BAL.status,z=S0.zone[f.z];
  if(z&&chance(z.ch*(f.boss?S0.bossChMult:1))){
    const dot=f.atk*S0.foeDotMult*(S0[z.k]&&S0[z.k].dps||0);
    applyStatus(heroFx,z.k,dot,{boss:false});
  }
}
function kill(e){
  const D=BAL.drop;foes.splice(foes.indexOf(e),1);
  cxKill(e);dqBump('kill');snd(e.boss?'boss':'kill');
  if(e.lair){const el0=e.el;if(el0){el0.classList.add('dead');setTimeout(()=>el0.remove(),350)}if(!foes.length)lairClear();dirty=true;return} // Covil: sem ouro/XP/fase; só as recompensas da onda
  const B=classBonus(),xp=xpKill(S.stage,e.boss)*(1+(B.xpM||0)),gold=e.gold*(1+(B.goldM||0));
  S.gold+=gold;S.total++;
  if(e.boss){const c=Math.floor((D.bossCrystalBase+Math.floor(S.stage/D.bossCrystalStageDiv))*(1+(B.crystalM||0)));S.crystals+=c;logTx('boss','crystals',c);blog(`👑 ${e.name} derrotado! +${fmt(xp)} XP · +${fmt(gold)} ${ICON.gold} · +${c} ${ICON.crystal}`,'boss')}
  else{
    blog(`${e.name} derrotado · +${fmt(xp)} XP · +${fmt(gold)} ${ICON.gold}`,'kill');
    if(chance(D.crystalChance+(B.crystalCh||0))){S.crystals++;blog(`${ICON.crystal} Drop: cristal`,'drop')}
  }
  gainXp(xp);
  S.qk++;S.kills++;if(e.boss)mqBump('boss');
  if(S.kills>=BAL.stage.killsPerStage&&S.farm)S.kills=0; // treinando (morreu na fase seguinte): repete esta fase sem avançar até o jogador desafiar
  else if(S.kills>=BAL.stage.killsPerStage){const done=S.stage;S.kills=0;S.stage++;S.best=Math.max(S.best,S.stage);heroHp=stats().hp; // passou de fase: HP restaurado
   const c=e.boss?D.fragsPerBoss+Math.floor(done/D.fragsBossDiv):D.fragsPerStage;S.frags+=c;snd('stage');blog(`🏁 Fase ${done} concluída! +${c} ${ICON.frag} fragmento${c>1?'s':''} de Núcleo`,'stage')}
  dirty=true;
  const el=e.el;if(el){el.classList.add('dead');setTimeout(()=>el.remove(),350)}
}
function clearFoes(){for(const f of foes)if(f.el)f.el.remove();foes=[]}
function die(st){
  if(S.lair>=0){lairDie(st);return}
  clearFoes();spawnT=BAL.combat.deathDelay;heroHp=st.hp;heroFx={};S.kills=0;
  if(!S.farm){S.chal=S.stage;S.farm=1} // morreu desafiando: guarda a fase do desafio
  if(S.stage>1)S.stage--; // toda derrota volta mais uma fase (se morre aqui, morreria de novo): treina até o jogador desafiar de novo
  blog(`💀 Derrotado! Voltando para a fase ${S.stage}...`,'death');
  dirty=true;
}
/* botão "Desafiar": volta a avançar de fase, tentando de novo a fase em que morreu (HP cheio) */
function challengeStage(){
  if(!S.farm)return false;
  S.farm=0;S.stage=Math.max(1,S.chal||S.stage+1);S.chal=0;S.kills=0;
  clearFoes();heroHp=stats().hp;heroFx={};spawnT=0;dirty=true;
  blog(`⚔ Desafio: fase ${S.stage}!`,'stage');
  return true;
}
/* treino numa fase já alcançada (1..melhor): não avança de fase até desafiar. Serve para rever chefes antigos
   (missões de chefe) ou fugir de uma fase difícil. n >= fase do desafio equivale a desafiar. */
function farmAt(n){
  n=Math.floor(n);if(!(n>=1)||n>Math.max(1,S.best)||S.lair>=0)return false;
  if(!S.farm){if(n>=S.stage)return false;S.chal=S.stage;S.farm=1}
  else if(n>=(S.chal||S.stage+1))return challengeStage();
  S.stage=n;S.kills=0;clearFoes();heroHp=stats().hp;heroFx={};spawnT=0;dirty=true;
  blog(`🎯 Treinando na fase ${n}`,'stage');return true;
}
/* ---------- Núcleo Astral, inventário e fusão ---------- */
/* tipos sorteáveis de um espaço. Sem classe: arma só a inicial. Com classe: o espaço 'weapon' só sorteia a arma da classe
   (BAL.drops.classWeapon), 'off' só o item de mão secundária da classe (BAL.drops.classOff); os demais, tipos da classe ou sem classe. Nunca vazio. */
function dropTypes(sk,cls){
  const all=typesOf(sk),D=BAL.drops;if(!D.classOnly)return all;
  if(cls===undefined)cls=S.cls;
  if(!cls)return sk==='weapon'?all.filter(t=>!t.cls):all;
  const only=sk==='weapon'?D.classWeapon[cls]:sk==='off'?D.classOff[cls]:null;
  if(only&&TYPE[only]&&TYPE[only].slot===sk)return[TYPE[only]];
  const f=all.filter(t=>!t.starter&&(!t.cls||t.cls===cls));
  return f.length?f:all;
}
function mkItem(slot,r,lv,tk){
  const st={},I=BAL.item,tl=dropTypes(slot.k);
  const T=tk&&TYPE[tk]&&TYPE[tk].slot===slot.k?TYPE[tk]:tl.length>1?tl[Math.floor(rand()*tl.length)]:tl[0];
  const add=(k,w)=>{const sc=(k==='crit'||k==='spd')?1:Math.pow(I.lvGrowth,lv-1);st[k]=STATB[k]*w*sc*RAR[r].m*(I.jitter[0]+rand()*I.jitter[1])};
  const d=T.dist||DIST[slot.k];for(const k in d)add(k,d[k]);
  if(r>=I.extraRarity){const x=T.extra||EXTRA[slot.k];if(!(x in st))add(x,(x==='crit'||x==='spd')?I.extraW.crit:I.extraW.other)}
  const X=I.secondary;
  if(r>=X.minRarity){ // estatísticas secundárias: só raridades altas
    const n=Math.min(X.max,1+Math.floor((r-X.minRarity)/X.every)),pool=(T.sec||SECP[slot.k]).filter(k=>!(k in st));
    for(let i=0;i<n&&pool.length;i++){
      const k=pool.splice(Math.floor(rand()*pool.length),1)[0];
      if(k==='mag')add(k,X.magW);
      else st[k]=X.base[k]*(1+X.rarStep*(r-X.minRarity))*(X.jitter[0]+rand()*X.jitter[1]);
    }
  }
  return{s:slot.k,t:T.k,r,lv,st};
}
const itemName=it=>{const T=TYPE[it.t]||TYPE[defType(it.s)];return `${T.n} ${ADJ[T.g||'m'][it.r]}`};
/* etiqueta de classe preferida do item (com bônus ativo quando bate com a do herói) */
const clsTagHtml=it=>{const c=itemCls(it);if(!c)return '';const on=clsMatch(it),t=S.cls===c?tierOf(S):1;return `<span class="ctag ${on?'on':''}">${clsIcon(c,t)} ${clsName(c,t)}${on?` · +${Math.round(BAL.item.classBonus*100)}%`:''}</span>`};
function coreWeightsAt(lv){
  const C=BAL.core,L=C.late,e=Math.max(0,lv-3);
  const b=lv<=3?C.tbl[lv-1]:[Math.max(L.common.min,L.common.base-L.common.slope*e),Math.min(L.unc.max,L.unc.base+L.unc.slope*e),Math.min(L.rare.max,L.rare.base+L.rare.slope*e),Math.min(L.magic.max,L.magic.base+L.magic.slope*e)];
  return[b[0],b[1],b[2],b[3],...C.high.map(([w,s])=>Math.max(0,w*(lv-s)))];
}
const coreWeights=()=>coreWeightsAt(S.core.lv);
const corePct=lv=>{const w=coreWeightsAt(lv),t=w.reduce((a,b)=>a+b,0);return w.map(x=>x/t*100)};
const coreCost=()=>S.core.lv===1?BAL.core.costLv1:Math.floor(BAL.core.costBase*Math.pow(BAL.core.costGrowth,S.core.lv-2));
const fmtP=x=>x===0?'0%':(Math.abs(x-Math.round(x))<.05?Math.round(x):Math.round(x*10)/10)+'%';
function rollRar(){
  let min=S.pity>=PITY_AT-1?PITY_TIER:0;
  const w=coreWeights();let tot=0;for(let i=min;i<w.length;i++)tot+=w[i];
  // garantia (pity) num nível de Núcleo em que a raridade garantida ainda tem chance 0 (nv1): vale a melhor raridade que já existe,
  // senão tot=0 e o sorteio caía no último índice (a raridade mais alta do jogo)
  if(tot<=0){for(let i=w.length-1;i>=0;i--)if(w[i]>0){min=i;break}for(let i=min;i<w.length;i++)tot+=w[i]}
  let x=rand()*tot;
  for(let i=min;i<w.length;i++){x-=w[i];if(x<0)return i}
  return w.length-1;
}
function upgradeCore(){
  const c=coreCost();if(S.core.lv>=CORE_MAX||S.gold<c)return;
  S.gold-=c;S.core.lv++;toast(`${ICON.core} Núcleo Astral aprimorado para o nível ${S.core.lv}!`);dirty=true;
  if($('#modal').classList.contains('on')&&$('#mbox').dataset.k==='core')coreInfo();
}
function coreInfo(){
  const a=corePct(S.core.lv),mx=S.core.lv>=CORE_MAX,b=corePct(Math.min(CORE_MAX,S.core.lv+1));
  let rows='';
  RAR.forEach((r,i)=>{rows+=`<div class="lr" style="--c:${r.c}"><span>${r.n}</span><b>${fmtP(a[i])}</b><b class="nx">${mx?'—':fmtP(b[i])}</b></div>`});
  modal(`<h3>${ICON.core} Núcleo Astral</h3><div class="lh"><span>Nível ${S.core.lv}</span><span>${mx?'Nível máximo':'Próximo: '+(S.core.lv+1)}</span></div>${rows}<p style="font-size:12px;opacity:.85">Aprimore para aumentar a chance de itens raros. Raridades altas só aparecem em níveis altos.</p>${mx?'':`<button class="buy ${S.gold<coreCost()?'off':''}" data-cost="${coreCost()}" data-cur="gold" onclick="upgradeCore()">Aprimorar chances ${ICON.gold} ${fmt(coreCost())}</button><br>`}<button class="buy off" data-c="gray" onclick="closeModal()">Fechar</button>`);
  $('#mbox').dataset.k='core';
}
/* HTML único de slot de equipamento. o: {act,arg,enh,style}. it=null => vazio. */
function slotHtml(k,it,o){
  o=o||{};const a=o.act?` data-act="${o.act}" data-arg="${o.arg}"`:'';
  if(!it)return `<div class="slot empty"${a} title="${SLOT[k].n}">${slotIcon(k)}</div>`;
  return `<div class="slot"${a} style="--c:${RAR[it.r].c}${o.style||''}">${slotIcon(k,it)}<em class="lv">Lv.${it.lv}</em>${o.enh?`<small>+${o.enh}</small>`:''}${it.lk?`<span class="lkb">${uiIcon('lock','🔒')}</span>`:''}${clsMatch(it)?'<span class="cmk2" title="Classe preferida">★</span>':''}${o.better?'<span class="upb">▲</span>':''}</div>`;
}
function pull(n){
  if(S.frags<n){toast(`Faltam fragmentos ${ICON.frag}! Vença fases ou troque cristais.`);return}
  const got=[];
  for(let i=0;i<n;i++){
    if(S.inv.length>=invMax()){toast('Mochila cheia!');break}
    S.frags--;S.ql++;S.pity++;
    const r=rollRar();if(r>=PITY_TIER)S.pity=0;
    const it=mkItem(SLOTS[Math.floor(rand()*SLOTS.length)],r,S.best);
    S.inv.push(it);got.push(it);
  }
  if(!got.length)return;
  dqBump('pull',got.length);snd('pull',Math.max(...got.map(it=>it.r)));tutEvent('pull');
  for(const it of got)blog(`🎁 Núcleo: ${rarTxt(it)}`,'drop');
  let eqd=false;
  if(S.auto){const keep=JSON.stringify(S.items);equipBest();eqd=JSON.stringify(S.items)!==keep}
  dirty=true;
  if(got.length===1&&!S.auto){compareModal(got[0],'pull');return}
  if(got.length===1&&S.auto&&!S.inv.includes(got[0]))eqd=true;
  else if(got.length===1)toast('Item guardado na mochila (não é melhor que o atual).');
  const shown=got.map(it=>`<span class="it">${slotHtml(it.s,it,{style:';width:52px;display:inline-flex'})}</span>`).join('');
  modal(`<h3>${ICON.core} Desejos realizados!</h3><div class="pull">${shown}</div><p style="font-size:13px">${got.length===1?`${itemName(got[0])}<br><b style="color:${RAR[got[0].r].c}">${RAR[got[0].r].n}</b> · Lv.${got[0].lv} · ⚔ ${fmt(itemPower(got[0]))}${eqd?'<br><span class="up">Equipado!</span>':''}`:`${got.length} itens na mochila.`}</p><button class="buy" onclick="closeModal()">Ótimo!</button>`);
}
function equipBest(){
  let changed=false;
  for(const sl of SLOTS){
    let bi=-1,bv=S.items[sl.k]?itemPower(S.items[sl.k]):-1;
    S.inv.forEach((it,i)=>{if(it.s===sl.k){const p=itemPower(it);if(p>bv){bv=p;bi=i}}});
    if(bi>=0){const old=S.items[sl.k];S.items[sl.k]=S.inv.splice(bi,1)[0];if(old)S.inv.push(old);changed=true}
  }
  if(changed){toast('✨ Melhores itens equipados!');snd('equip')}
  dirty=true;
}
function equipInv(i){const it=S.inv[i];if(!it)return;const old=S.items[it.s];S.items[it.s]=S.inv.splice(i,1)[0];if(old)S.inv.push(old);closeModal();dirty=true;snd('equip')}
function sellVal(it){const I=BAL.item;return Math.max(1,powerOf(it.st)*I.sellMult*Math.pow(I.sellLvGrowth,it.lv)*(1+it.r))}
const recycleVal=it=>BAL.item.recycleFrags[it.r]||0;
/* Venda/reciclagem: itens bloqueados nunca saem; Raro+ pedem confirmação (force=true após confirmar). */
function sellInv(i,force){
  const it=S.inv[i];if(!it)return;
  if(it.lk){toast('🔒 Item bloqueado. Desbloqueie para vender.');return}
  if(hasSock(it)&&!force){confirmSock(i,'sell');return}
  if(it.r>=BAL.item.confirmSellRar&&!force){confirmSell(i,'sell');return}
  const g=sellVal(it);sockRemember(it);S.gold+=g;S.inv.splice(i,1);toast(`Vendido por ${fmt(g)} ${ICON.gold}`);closeModal();dirty=true;
}
function recycleInv(i,force){
  const it=S.inv[i];if(!it)return;
  if(it.lk){toast('🔒 Item bloqueado. Desbloqueie para reciclar.');return}
  const f=recycleVal(it);if(!f)return;
  if(hasSock(it)&&!force){confirmSock(i,'recycle');return}
  if(it.r>=BAL.item.confirmSellRar&&!force){confirmSell(i,'recycle');return}
  const g=recycleItems([i],true);toast(`Reciclado: +${g.frags} ${ICON.frag}`);closeModal();dirty=true;
}
/* ---- reciclar (um ou vários): UMA função aplica o ganho; os valores vêm de BAL.item (recycleFrags / sellVal) ----
   Rendimento de um item: raridade com recycleFrags>0 rende fragmentos; as de baixa raridade (recycleFrags=0) são vendidas por ouro (sellVal). */
function recycleYield(it){const f=recycleVal(it);return f?{frags:f,gold:0}:{frags:0,gold:sellVal(it)}}
/* remove os itens da mochila nos índices dados e credita o ganho. Nunca toca em bloqueados nem no equipado. Retorna {n,frags,gold}. */
function recycleItems(idx,allowSock){ // allowSock: só a reciclagem de UM item, já confirmada; em massa, item com slot nunca sai
  const set=new Set(idx),out={n:0,frags:0,gold:0},keep=[];
  S.inv.forEach((it,i)=>{
    if(set.has(i)&&!it.lk&&(allowSock||!hasSock(it))&&S.items[it.s]!==it){sockRemember(it);mqBump('recycle');const y=recycleYield(it);out.n++;out.frags+=y.frags;out.gold+=y.gold}
    else keep.push(it);
  });
  S.inv=keep;S.frags+=out.frags;S.gold+=out.gold;
  if(out.n)dirty=true;
  return out;
}
/* seleção para "Reciclar tudo": raridade <= maxRar, sem bloqueio, nada equipado. {idx,byRar:{r:n},n,frags,gold,rare (nº com raridade >= confirmSellRar)} */
function recyclePlan(maxRar){
  const P={idx:[],byRar:{},n:0,frags:0,gold:0,rare:0};
  S.inv.forEach((it,i)=>{
    if(it.lk||hasSock(it)||it.r>maxRar||S.items[it.s]===it)return;
    const y=recycleYield(it);
    P.idx.push(i);P.byRar[it.r]=(P.byRar[it.r]||0)+1;P.n++;P.frags+=y.frags;P.gold+=y.gold;
    if(it.r>=BAL.item.confirmSellRar)P.rare++;
  });
  return P;
}
/* Executa. Se a seleção inclui raridade Raro+, só roda com ackRare === nº exato de itens Raro+ (confirmação explícita com a contagem). */
function recycleAll(maxRar,ackRare){
  const P=recyclePlan(maxRar);
  if(!P.n){toast('Nada para reciclar.');return null}
  if(P.rare>0&&ackRare!==P.rare)return{need:'rare',plan:P};
  const r=recycleItems(P.idx);
  const parts=[r.gold?`+${fmt(r.gold)} ${ICON.gold}`:'',r.frags?`+${r.frags} ${ICON.frag}`:''].filter(Boolean).join(' · ');
  blog(`♻️ Reciclou ${r.n} ite${r.n>1?'ns':'m'} · ${parts}`,'drop');
  toast(`♻️ ${r.n} ite${r.n>1?'ns reciclados':'m reciclado'}: ${parts}`);
  return{done:true,result:r};
}
function toggleLock(i){const it=S.inv[i];if(!it)return;if(it.lk)delete it.lk;else it.lk=1;dirty=true;return !!it.lk}
function toggleLockEq(k){const it=S.items[k];if(!it)return;if(it.lk)delete it.lk;else it.lk=1;dirty=true}
function unequip(k){
  const it=S.items[k];if(!it)return false;
  if(S.inv.length>=invMax()){toast('Mochila cheia! Libere espaço.');return false}
  S.inv.push(it);delete S.items[k];dirty=true;return true;
}
function sellCommon(){
  let g=0,n=0;
  S.inv=S.inv.filter(it=>{if(it.r<=BAL.item.sellCommonMaxRar&&!it.lk&&!hasSock(it)){g+=sellVal(it);n++;return false}return true});
  S.gold+=g;toast(n?`Vendeu ${n} itens por ${fmt(g)} ${ICON.gold}`:'Nada para vender.');dirty=true;
}
function fuseAll(){
  const N=BAL.item.fuseCount;let made=0,again=true;
  while(again){
    again=false;
    for(const sl of SLOTS)for(let r=0;r<RAR.length-1;r++){
      const idx=[];S.inv.forEach((it,i)=>{if(it.s===sl.k&&it.r===r&&!it.lk&&!hasSock(it))idx.push(i)});
      if(idx.length>=N){
        const use=idx.slice(0,N),lv=Math.max(...use.map(i=>S.inv[i].lv)),t0=S.inv[use[0]].t; // o tipo do 1º item é mantido
        S.inv=S.inv.filter((_,i)=>!use.includes(i));
        S.inv.push(mkItem(sl,r+1,lv,t0));made++;again=true;
      }
    }
  }
  if(made){toast(`🔮 ${made} fusão(ões) realizada(s)!`);if(S.auto)equipBest()}else toast(`Precisa de ${N} itens iguais, sem bloqueio (mesmo espaço e raridade).`);
  dirty=true;
}
/* itens da mochila melhores que o equipado (para a bolinha de notificação) */
const betterInInv=()=>S.inv.some(it=>itemPower(it)>itemPower(S.items[it.s]));
/* câmbio ouro → fragmento: preço ancorado no ouro da fase (acompanha a renda), sobe a cada troca e reinicia após a janela */
const fragGoldN=()=>{const W=BAL.core.fragGold.windowH*3.6e6,now=storage.clock();return S.fxN>0&&now>=S.fxAt&&now-S.fxAt<W?S.fxN:0};
const fragGoldCost=()=>{const F=BAL.core.fragGold;return Math.max(1,Math.floor(enemyFor(S.best,false).gold*F.kills*Math.pow(F.growth,fragGoldN())))};
const fragGoldResetMs=()=>S.fxN>0?Math.max(0,S.fxAt+BAL.core.fragGold.windowH*3.6e6-storage.clock()):0;
function buyFragsGold(){const c=fragGoldCost();if(S.gold<c)return false;if(!fragGoldN())S.fxN=0;S.gold-=c;logTx('frag','gold',-c);if(!S.fxN)S.fxAt=storage.clock();S.fxN++;S.frags++;dirty=true;return true}
function buyFrags(){const c=BAL.core.fragCrystalCost;if(S.crystals<c)return;S.crystals-=c;logTx('frag','crystals',-c);S.frags++;dirty=true}
function statRows(it,m){return STATO.filter(k=>it.st[k]).map(k=>`<div class="at"><span>${STATL[k]}</span><b>${fmtStat(k,it.st[k]*m)}</b></div>`).join('')}
const grayBtn='data-c="gray"',redBtn='data-c="red"';
function slotInfo(k){
  const it=S.items[k],sl=SLOT[k];
  if(!it){modal(`<h3>${sl.n}</h3><p>Espaço vazio. Use o Núcleo Astral para achar itens${S.inv.some(x=>x.s===k)?' ou equipe um da mochila':''}!</p>${S.inv.some(x=>x.s===k)?`<button class="buy" onclick="bagFilter='${k}';closeModal();dirty=true;flushPanel()">Ver itens da mochila</button><br>`:''}<button class="buy off" ${grayBtn} onclick="closeModal()">Fechar</button>`);return}
  let best=null,bp=itemPower(it);S.inv.forEach((x,i)=>{if(x.s===k&&itemPower(x)>bp){bp=itemPower(x);best=i}});
  const cmp=best!==null?`<div class="cmh">Melhor na mochila</div><div class="cmb nw" style="--c:${RAR[S.inv[best].r].c}"><div class="cmt">${itemIco(S.inv[best])}<div><b style="color:${RAR[S.inv[best].r].c}">${itemName(S.inv[best])}</b><br><span style="font-size:12px">⚔ ${fmt(bp)} · <b class="up">+${fmt(bp-itemPower(it))}</b></span></div></div></div><button class="buy" onclick="equipInv(${best})">Trocar por este</button>`:'';
  const full=S.inv.length>=invMax();
  modal(`<h3 class="rtt" style="color:${RAR[it.r].c}">${itemName(it)}</h3><div class="cmb" style="--c:${RAR[it.r].c}"><div class="cmt">${itemIco(it)}<div><b style="color:${RAR[it.r].c}">${RAR[it.r].n}</b><br><span style="font-size:12px">${TYPE[it.t].n} · ⚔ ${fmt(itemPower(it))} · +${S.enh[k]||0}</span></div></div>${clsTagHtml(it)}${statRows(it,itemM(it))}</div>${sockHtml(it,'w:'+k)}${cmp}<div class="cmbt"><button class="buy" data-cost="${enhCost(k)}" data-cur="gold" onclick="buyEnh('${k}');slotInfo('${k}')">Aprimorar ${ICON.gold} ${fmt(enhCost(k))}</button><button class="buy gem ${full?'off':''}" onclick="if(unequip('${k}'))closeModal()">Desequipar</button></div>${enhBatchHtml(k)}<button class="buy off cmk" ${grayBtn} onclick="closeModal()">Fechar</button>`);
}
/* linha de botões ×5, ×10 e Máx do aprimoramento; cada um mostra o custo total e some o brilho se faltar ouro */
function enhBatchHtml(k){
  const mx=enhAfford(k),btn=(n,label)=>`<button class="buy" data-cost="${enhCostN(k,n)}" data-cur="gold" onclick="buyEnhN('${k}',${n});slotInfo('${k}')">${label}<br>${ICON.gold} ${fmt(enhCostN(k,n))}</button>`;
  return `<div class="cmbt enx">${btn(5,'×5')}${btn(10,'×10')}<button class="buy ${mx<1?'off':''}" ${mx<1?'':`data-cost="${enhCostN(k,1)}" data-cur="gold"`} onclick="buyEnhN('${k}','max');slotInfo('${k}')">Máx${mx>0?` (+${mx})`:''}<br>${ICON.gold} ${fmt(enhCostN(k,Math.max(mx,1)))}</button></div>`;
}
function invInfo(i){const it=S.inv[i];if(it)compareModal(it,'inv')}
function itemIco(it){return slotHtml(it.s,it)}
function confirmSell(i,mode){
  const it=S.inv[i];if(!it)return;const rc=mode==='recycle';
  modal(`<h3>${rc?'Reciclar':'Vender'} item ${RAR[it.r].n}?</h3><div class="cmb" style="--c:${RAR[it.r].c}"><div class="cmt">${itemIco(it)}<div><b style="color:${RAR[it.r].c}">${itemName(it)}</b><br><span style="font-size:12px">⚔ ${fmt(itemPower(it))}</span></div></div></div><p style="font-size:13px">${rc?`Você receberá ${recycleVal(it)} ${ICON.frag}.`:`Você receberá ${fmt(sellVal(it))} ${ICON.gold}.`} Isso não pode ser desfeito.</p><div class="cmbt"><button class="buy off" ${grayBtn} onclick="invInfo(${i})">Cancelar</button><button class="buy" data-c="red" onclick="${rc?'recycleInv':'sellInv'}(${i},true)">Confirmar</button></div>`);
}
function confirmSock(i,mode){
  const it=S.inv[i];if(!it)return;const rc=mode==='recycle';
  modal(`<h3>${rc?'Reciclar':'Vender'} item com slots?</h3><div class="cmb" style="--c:${RAR[it.r].c}"><div class="cmt">${itemIco(it)}<div><b style="color:${RAR[it.r].c}">${itemName(it)}</b><br><span style="font-size:12px">${it.cs.length} slot${it.cs.length>1?'s':''} aberto${it.cs.length>1?'s':''}</span></div></div></div><p style="font-size:13px">As pedras de slot deste item serão <b>perdidas</b>. As cartas continuam com você e o item novo precisa ser slotado de novo. Isso não pode ser desfeito.</p><div class="cmbt"><button class="buy off" ${grayBtn} onclick="invInfo(${i})">Cancelar</button><button class="buy" data-c="red" onclick="${rc?'recycleInv':'sellInv'}(${i},true)">Confirmar</button></div>`);
}
function compareModal(it,from){
  const idx=S.inv.indexOf(it);if(idx<0){closeModal();return}
  const cur=S.items[it.s],m=itemM(it),pn=itemPower(it),pc=itemPower(cur),d=pn-pc,sl=SLOT[it.s];
  let rows='';
  for(const k of STATO){
    const nv=(it.st[k]||0)*m,cv=cur?(cur.st[k]||0)*itemM(cur):0;
    if(!nv&&!cv)continue;
    const a=nv>cv+1e-9?'<i class="up">▲</i>':nv<cv-1e-9?'<i class="dn">▼</i>':'';
    rows+=`<div class="at"><span>${STATL[k]}</span><b>${fmtStat(k,nv)} ${a}</b></div>`;
  }
  const curBlk=cur?`<div class="cmb" style="--c:${RAR[cur.r].c}"><div class="cmt">${itemIco(cur)}<div><b style="color:${RAR[cur.r].c}">${itemName(cur)}</b><br><span style="font-size:12px">⚔ ${fmt(pc)}</span></div></div>${clsTagHtml(cur)}${statRows(cur,itemM(cur))}</div>`:`<div class="cmb" style="--c:#5b4a99"><div class="cmt">${slotHtml(it.s,null)}<div><b>${sl.n}</b><br><span style="font-size:12px">Espaço vazio</span></div></div></div>`;
  const rf=recycleVal(it);
  modal(`<h3>${from==='pull'?ICON.core+' Desejo realizado!':'Comparar equipamento'}</h3>${cur?`<div class="cmh">Equipamento atual</div>${curBlk}`:curBlk}
  <div class="cmb nw" style="--c:${RAR[it.r].c}"><span class="newb">${from==='pull'?'NOVO':'MOCHILA'}</span><div class="cmt">${itemIco(it)}<div><b style="color:${RAR[it.r].c}">${itemName(it)}</b><br><span style="font-size:12px">${TYPE[it.t].n} · ${RAR[it.r].n} · <b class="${d>=0?'up':'dn'}">⚔ ${d>=0?'+':'−'}${fmt(Math.abs(d))}</b></span></div></div>${clsTagHtml(it)}${rows}</div>
  ${sockHtml(it,'i:'+idx)}
  <div class="cmbt"><button class="buy" onclick="equipInv(${idx})">Equipar</button><button class="buy gem ${it.lk?'off':''}" onclick="sellInv(${idx})">Vender ${ICON.gold}${fmt(sellVal(it))}</button></div>
  <div class="cmbt">${rf?`<button class="buy gem ${it.lk?'off':''}" onclick="recycleInv(${idx})">Reciclar +${rf}${ICON.frag}</button>`:''}<button class="buy ${it.lk?'':'off'}" ${it.lk?'':grayBtn} onclick="toggleLock(${idx});invInfo(${idx});dirty=true">${it.lk?'🔒 Bloqueado':'🔓 Bloquear'}</button></div><button class="buy off cmk" ${grayBtn} onclick="closeModal()">${from==='pull'?'Guardar':'Fechar'}</button>`);
}
function slotIcon(k,it){return slotIconHtml(k,it)}

/* ---------- missões ---------- */
function questDef(n){
  const Q=BAL.quest,t=n%3,l=Math.floor(n/3),gem=Q.rewardBase+l*Q.rewardPerLv;
  if(t===0){const g=Math.min(Q.kills.cap,Q.kills.base+l*Q.kills.add);return{t:`Derrotar inimigos ${g} vezes`,g,p:()=>S.qk,gem}}
  if(t===1){const g=Q.stage.base+l*Q.stage.add;return{t:`Chegar à fase ${g}`,g,p:()=>S.best,gem}}
  const g=Math.min(Q.pulls.cap,Q.pulls.mul*(l+1));return{t:`Usar o Núcleo Astral ${g} vezes`,g,p:()=>S.ql,gem};
}
/* missões extras: contar progresso, meta/recompensa por nível e coletar */
const mqDef=q=>{const n=S.mq[q.k].n;return{k:q.k,t:q.t,ic:q.ic,g:Math.min(q.cap,q.base+n*q.add),gem:q.gem+n*q.gemAdd,n}};
function mqBump(k,by){const r=S.mq&&S.mq[k];if(r){r.p+=by||1;dirty=true}dqBump(k,by||1)}
/* ---------- Códex: abates por monstro ---------- */
function cxKill(e){
  const mi=e.fix!=null?e.fix:e.mi;if(e.z==null||mi==null)return;
  const i=e.z*3+mi;if(i>=0&&i<S.cx.length)S.cx[i]++;
}
/* ---------- missões diárias e semanais (mesmo motor) ---------- */
const dayKey=()=>{const t=storage.clock();return Math.floor((t-new Date(t).getTimezoneOffset()*6e4)/864e5)};
const weekKey=()=>Math.floor((dayKey()+3)/7); // semana começa na segunda (1/1/1970 foi quinta)
const dqLeft=()=>{const t=storage.clock(),o=new Date(t).getTimezoneOffset()*6e4;return Math.max(0,Math.ceil((864e5-((t-o)%864e5))/1000))};
const wqLeft=()=>dqLeft()+(6-((dayKey()+3)%7))*86400;
const PER={d:{f:'dq',key:dayKey,cfg:()=>BAL.daily,bonus:'Bônus do dia (todas)'},w:{f:'wq',key:weekKey,cfg:()=>BAL.weekly,bonus:'Bônus da semana (todas)'}};
function perRoll(p){ // novo período = tudo zerado; relógio voltando atrás não reinicia
  const P=PER[p],k=P.key();
  if(!S[P.f]||k>S[P.f].d){const o={d:k,p:{},c:{},b:0};for(const q of P.cfg().list){o.p[q.k]=0;o.c[q.k]=0}S[P.f]=o;dirty=true}
}
const dqRoll=()=>perRoll('d'),wqRoll=()=>perRoll('w');
function perBump(p,k,by){
  const q=PER[p].cfg().list.find(x=>x.k===k);if(!q)return;
  perRoll(p);const o=S[PER[p].f];o.p[k]=Math.min(q.g,(o.p[k]||0)+(by||1));
}
function dqBump(k,by){perBump('d',k,by);perBump('w',k,by)} // cada evento conta na diária e na semanal
function perList(p){
  perRoll(p);const P=PER[p],o=S[P.f],pre=p+':';
  const L=P.cfg().list.map(q=>{const n=Math.min(q.g,o.p[q.k]||0),done=!!o.c[q.k];return{id:pre+q.k,t:q.t,ic:q.ic,g:q.g,p:n,gem:q.gem,done,ok:!done&&n>=q.g}});
  const n=L.filter(x=>x.done).length;
  L.push({id:pre+'bonus',t:P.bonus,ic:'🎁',g:L.length,p:n,gem:P.cfg().bonus.gem,done:!!o.b,ok:!o.b&&n>=L.length});
  return L;
}
const dailyList=()=>perList('d'),weeklyList=()=>perList('w');
function claimPer(p,k){
  const x=perList(p).find(y=>y.id===p+':'+k);if(!x||!x.ok)return;
  const o=S[PER[p].f];S.crystals+=x.gem;logTx('quest','crystals',x.gem,x.t);
  if(k==='bonus')o.b=1;else o.c[k]=1;
  toast(`🎁 ${x.t}! +${x.gem} ${ICON.crystal}`);snd('claim');dirty=true;
}
const claimDaily=k=>claimPer('d',k),claimWeekly=k=>claimPer('w',k);
/* ---------- bônus de login (sequência de 7 dias) ---------- */
function loginInfo(){
  const t=dayKey(),L=S.lg,D=BAL.login.days;
  if(L.d===t)return{ready:false,pos:(L.n-1)%D.length,streak:L.n};                 // já coletou hoje: pos = dia coletado
  const cont=L.d===t-1&&L.n>0,n=cont?L.n+1:1;
  return{ready:t>L.d,pos:(n-1)%D.length,streak:n-1,next:n};                       // pos = dia de hoje na sequência
}
function claimLogin(){
  const I=loginInfo();if(!I.ready)return false;
  const r=BAL.login.days[I.pos];
  if(r.c){S.crystals+=r.c;logTx('login','crystals',r.c,'Login diário')}
  if(r.f){S.frags+=r.f;logTx('login','frags',r.f,'Login diário')}
  S.lg={d:dayKey(),n:I.next};snd('claim');tutEvent('login');
  toast(`📅 Login do dia ${I.pos+1}! ${r.c?`+${r.c} ${ICON.crystal} `:''}${r.f?`+${r.f} ${ICON.frag}`:''}`);dirty=true;return true;
}
/* ---------- tutorial guiado ---------- */
const tutN=()=>BAL.tutorial.steps.length;
const tutCur=()=>S.tut<tutN()?BAL.tutorial.steps[S.tut]:null;
const tutSkipNow=st=>!!st&&st.skip==='noLogin'&&!loginInfo().ready;
function tutFinish(reward){
  S.tut=tutN();
  if(reward&&!S.tr){
    const R=BAL.tutorial.reward;S.tr=1;S.crystals+=R.crystals;S.frags+=R.frags;
    logTx('tut','crystals',R.crystals,'Tutorial');logTx('tut','frags',R.frags,'Tutorial');
    toast(`🎁 Presente! +${R.crystals} ${ICON.crystal} +${R.frags} ${ICON.frag}`);snd('claim');
  }
  dirty=true;
}
function tutAdvance(){
  if(S.tut>=tutN())return;
  S.tut++;
  while(S.tut<tutN()&&tutSkipNow(BAL.tutorial.steps[S.tut]))S.tut++;
  if(S.tut>=tutN())tutFinish(true);
  dirty=true;
}
function tutEvent(ev){const st=tutCur();if(st&&st.ev===ev)tutAdvance()}
function tutRestart(){S.tut=0;dirty=true}
function claimMq(k){
  const q=BAL.questExtra.find(x=>x.k===k),r=S.mq[k];if(!q)return;const d=mqDef(q);if(r.p<d.g)return;
  S.crystals+=d.gem;logTx('quest','crystals',d.gem,q.t);toast(`🎁 ${q.t}! +${d.gem} ${ICON.crystal}`);
  r.n++;r.p=0;dirty=true;
}
/* todas as missões numa lista só: a principal (cadeia) + as extras */
function questList(){
  const m=questDef(S.qn),L=[{id:'main',t:m.t,ic:'📜',g:m.g,p:Math.min(m.g,m.p()),gem:m.gem}];
  for(const q of BAL.questExtra){const d=mqDef(q);L.push({id:q.k,t:d.t,ic:d.ic,g:d.g,p:Math.min(d.g,S.mq[q.k].p),gem:d.gem})}
  for(const x of L)x.ok=x.p>=x.g;
  for(const x of dailyList().concat(weeklyList()))if(!x.done&&(!x.id.endsWith(':bonus')||x.ok))L.push(x); // diárias e semanais pendentes (bônus só quando pronto): entram na barra do topo e nos avisos
  return L;
}
const claimAny=id=>id==='main'?claimQuest():id.startsWith('d:')?claimDaily(id.slice(2)):id.startsWith('w:')?claimWeekly(id.slice(2)):claimMq(id);
function claimQuest(){
  const q=questDef(S.qn);if(q.p()<q.g)return;
  S.crystals+=q.gem;logTx('quest','crystals',q.gem);toast(`🎁 Missão completa! +${q.gem} ${ICON.crystal}`);
  S.qn++;S.qk=0;S.ql=0;dirty=true;
}

/* ============ compras ============ */
function buyEnh(k){if(!S.items[k])return;const c=enhCost(k);if(S.gold<c)return;mqBump('enh');S.gold-=c;S.enh[k]=(S.enh[k]||0)+1;dirty=true}
/* aprimorar em lote: soma os custos de n níveis seguidos e compra tudo de uma vez (n pode ser 'max' = quanto o ouro pagar) */
const enhCostAt=l=>Math.floor(BAL.item.enhCost*Math.pow(BAL.item.enhGrowth,l));
function enhCostN(k,n){let t=0,l=S.enh[k]||0;for(let i=0;i<n;i++)t+=enhCostAt(l+i);return t}
function enhAfford(k){let g=S.gold,l=S.enh[k]||0,n=0;while(n<BAL.item.enhBatchMax){const c=enhCostAt(l+n);if(!(g>=c))break;g-=c;n++}return n}
/* aprimorar tudo: gasta o ouro sempre no equipado de próximo nível mais barato (os itens sobem parelhos); retorna {n níveis, cost, per:{slot:níveis}} sem alterar o estado */
function enhAllPlan(){
  const lv={};for(const sl of SLOTS)if(S.items[sl.k])lv[sl.k]=S.enh[sl.k]||0;
  const keys=Object.keys(lv),cap=BAL.item.enhBatchMax*Math.max(1,keys.length),per={};let g=S.gold,n=0,cost=0;
  while(n<cap){let bk=null,bc=Infinity;for(const k of keys){const c=enhCostAt(lv[k]);if(c<bc){bc=c;bk=k}}if(bk===null||!(g>=bc))break;g-=bc;cost+=bc;lv[bk]++;per[bk]=(per[bk]||0)+1;n++}
  return{n,cost,per};
}
const enhMinCost=()=>{let m=Infinity;for(const sl of SLOTS)if(S.items[sl.k])m=Math.min(m,enhCostAt(S.enh[sl.k]||0));return m};
function enhAll(){const p=enhAllPlan();if(p.n<1)return 0;S.gold-=p.cost;for(const k in p.per)S.enh[k]=(S.enh[k]||0)+p.per[k];mqBump('enh',p.n);dirty=true;return p.n}
function enhAllModal(){
  const p=enhAllPlan();if(p.n<1){toast('Ouro insuficiente para aprimorar.');return}
  const rows=SLOTS.filter(sl=>p.per[sl.k]).map(sl=>`<div style="display:flex;justify-content:space-between;gap:8px"><span>${sl.n}</span><b>+${S.enh[sl.k]||0} → +${(S.enh[sl.k]||0)+p.per[sl.k]}</b></div>`).join('');
  modal(`<h3>Aprimorar tudo</h3><p style="font-size:13px">Gasta ${ICON.gold} <b>${fmt(p.cost)}</b> em <b>+${p.n}</b> níveis, sempre no equipamento mais barato de subir.</p><div style="font-size:13px;margin:6px 0 10px">${rows}</div><div class="cmbt"><button class="buy off" ${grayBtn} onclick="closeModal()">Cancelar</button><button class="buy" onclick="const n=enhAll();closeModal();if(n)toast('⬆ +'+n+' níveis de aprimoramento')">Confirmar</button></div>`);
}
function buyEnhN(k,n){if(!S.items[k])return 0;const m=n==='max'?enhAfford(k):Math.min(n,enhAfford(k));if(m<1)return 0;S.gold-=enhCostN(k,m);S.enh[k]=(S.enh[k]||0)+m;mqBump('enh',m);dirty=true;return m}
function buyPet(i){const c=S.pets[i]?petLvlCost(i):PETS[i].cost;if(S.crystals<c)return;S.crystals-=c;logTx('pet','crystals',-c,PETS[i].n);S.pets[i]++;dirty=true}

/* ============ histórico de transações e loja ============ */
/* registra uma movimentação já aplicada em S[cur]: {t: data (relógio da camada de storage), k: tipo, c: moeda, d: delta, b: saldo depois, n: nome opcional} */
function logTx(k,cur,d,n){
  if(!d||!LOG_CUR.includes(cur))return;
  const e={t:storage.clock(),k,c:cur,d,b:S[cur]};if(n)e.n=n;
  S.log.push(e);if(S.log.length>BAL.log.max)S.log.splice(0,S.log.length-BAL.log.max);
  dirty=true;
}
/* preço de um item da loja: {cur,v} */
function shopPrice(g){
  const cur=Object.keys(g.cost)[0],c=g.cost[cur];
  if(typeof c==='number')return{cur,v:c};
  const e=c.by==='bag'?S.bagX:c.by==='best'?S.best-1:0;
  return{cur,v:Math.floor(c.base*Math.pow(c.growth,e))};
}
const shopLeft=g=>g.limit==='bag'?BAL.shop.bagMax-S.bagX:Infinity;
function shopBuy(id){
  const g=BAL.shop.goods.find(x=>x.id===id);if(!g)return false;
  const p=shopPrice(g);
  if(shopLeft(g)<=0){toast('Limite atingido.');return false}
  if(S[p.cur]<p.v){toast(`Faltam ${p.cur==='gold'?ICON.gold:ICON.crystal}!`);return false}
  S[p.cur]-=p.v;logTx('shop',p.cur,-p.v,g.n);
  for(const k in g.give){
    S[k]+=g.give[k];
    if(k!=='bagX')logTx('shop',k,g.give[k],g.n);
  }
  toast(`🛒 ${g.n}!`);dirty=true;return true;
}

/* ============ offline ============ */
function offlineGain(sec){
  const O=BAL.offline,st=stats(true),e=enemyFor(S.stage,false);
  const ttk=e.hp/Math.max(totalDps(st),.01)+.6;
  const g=sec*(e.gold/ttk)*O.mult;
  const crystals=Math.floor(sec/ttk*BAL.drop.crystalChance*O.mult);
  return{g,crystals};
}
/* O relógio do dispositivo é só "melhor esforço": nada é concedido se o relógio voltou
   (Date.now() < S.last). A versão com servidor fará a validação real do tempo offline. */
function applyOffline(){
  const O=BAL.offline,now=storage.clock();
  if(!Number.isFinite(S.last)||now<S.last)return;
  const sec=Math.min((now-S.last)/1000,O.capHours*3600);
  if(sec<O.minSec)return;
  if(S.lair>=0){ // saiu com o Covil ligado: as ondas que couberem no tempo e nas chaves
    const html=lairOffline(sec);S.last=now;
    if(html)modal(html+`<button class="buy" onclick="closeModal()">Beleza!</button>`);
    save();return;
  }
  const{g,crystals}=offlineGain(sec);
  S.gold+=g;S.crystals+=crystals;logTx('offline','crystals',crystals);S.last=now;
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);
  modal(`<h3 style="font-size:20px">Bem-vindo de volta! ✨</h3><p>Seu Aventureiro treinou por <b>${h?h+'h ':''}${m}min</b> enquanto você estava fora.</p><p style="font-size:20px">${ci('gold')} +${fmt(g)}<br>${ci('crystal')} +${crystals}</p><button class="buy" onclick="closeModal()">Coletar</button>`);
  save();
}
