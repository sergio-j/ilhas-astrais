'use strict';
const enhM=k=>1+BAL.item.enhBonus*(S.enh[k]||0);
/* bônus de classe: +BAL.item.classBonus quando a classe preferida do item é a do herói */
const clsMatch=it=>!!(S.cls&&itemCls(it)===S.cls);
const itemM=it=>enhM(it.s)*(clsMatch(it)?1+BAL.item.classBonus:1);
/* capacidade da mochila: base + ampliações compradas na loja */
const invMaxFor=s=>BAL.item.invMax+(s.bagX||0)*BAL.shop.bagStep;
const invMax=()=>invMaxFor(S);
/* ============ estado ============ */
const fresh=()=>({v:BAL.version,cx:Array(BAL.stage.zones*3).fill(0),dq:null,wq:null,lg:{d:0,n:0},tut:0,tr:0,mq:Object.fromEntries(BAL.questExtra.map(q=>[q.k,{n:0,p:0}])),cards:BAL.cards.list.map(()=>0),cf:BAL.cards.list.map(()=>0),stones:0,sp:0,lair:-1,lloss:0,lc:0,lk:{n:BAL.lair.keys.cap,t:0},cr:{},fxN:0,fxAt:0,bagX:0,gender:'',farm:0,chal:0,tk:0,log:[],gold:0,crystals:0,frags:BAL.start.frags,stage:1,kills:0,best:1,up:{atk:0,hp:0,def:0,crit:0,spd:0},items:{},enh:{},inv:[],core:{lv:1,xp:0},pity:0,auto:true,autoSk:true,qn:0,qk:0,ql:0,pets:[0,0,0,0],sk:BAL.skills.map((_,i)=>i?0:1),cp:BAL.skills.map(()=>0),eq:BAL.skillSlots.map((_,i)=>i?null:0),spity:0,last:storage.clock(),total:0,lvl:1,xp:0,cls:'',tier:1,tal:{},rs:0,cg:0,nick:'',nickAt:0});
/* nº de slots de habilidade abertos (nível E fase atingidos) para o estado s */
const skillSlotsOpenFor=s=>BAL.skillSlots.filter(x=>s.lvl>=x.lv&&s.best>=x.stage).length;
let S=fresh();

const num=(v,d,lo,hi)=>{v=+v;return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d};
const int=(v,d,lo,hi)=>Math.floor(num(v,d,lo,hi));
/* Migração por versão: cada passo leva v->v+1. Saves sem v (legado) são v0. */
function migrate(o){
  if(!o||typeof o!=='object'||Array.isArray(o))return {};
  let v=int(o.v,0,0,1e6);
  if(v<1){ // v0 -> v1: renomeações gemas/velas/lanterna -> cristais/fragmentos/núcleo
    if(o.crystals===undefined&&o.gems!==undefined)o.crystals=o.gems;
    if(o.frags===undefined&&o.candles!==undefined)o.frags=o.candles;
    if(o.core===undefined&&o.lamp!==undefined)o.core=o.lamp;
    v=1;
  }
  if(v<2){ // v1 -> v2: nível/XP do herói, classe, talentos
    if(o.lvl===undefined)o.lvl=1;
    if(o.xp===undefined)o.xp=0;
    if(o.cls===undefined)o.cls='';
    if(o.tal===undefined)o.tal={};
    if(o.rs===undefined)o.rs=0;
    v=2;
  }
  if(v<3){ // v2 -> v3: habilidades viram coleção (gacha); cp = cópias, eq = equipadas por slot, spity = pity das habilidades
    if(o.cp===undefined)o.cp=[];
    if(o.spity===undefined)o.spity=0;
    v=3; // 'eq' ausente: sanitize equipa as já possuídas, 1 por slot desbloqueado
  }
  if(v<4){ // v3 -> v4: tipos de item (por classe), mochila ampliável, tickets e histórico de transações
    const fix=it=>{if(it&&typeof it==='object'&&it.t===undefined&&SLOT[it.s])it.t=defType(it.s)};
    if(o.items&&typeof o.items==='object')for(const k in o.items)fix(o.items[k]);
    if(Array.isArray(o.inv))o.inv.forEach(fix);
    if(o.bagX===undefined)o.bagX=0;
    if(o.tk===undefined)o.tk=0;
    if(o.log===undefined)o.log=[];
    v=4;
  }
  if(v<5){ // v4 -> v5: campo cg (arma de classe já concedida); a concessão em si agora é feita no passo v5 -> v6
    if(o.cg===undefined)o.cg=0;
    v=5;
  }
  if(v<6){ // v5 -> v6: arma e mão secundária só do tipo da classe; quem tem classe recebe (uma vez) o que faltar, já equipado
    o._mig6=true;
    v=6;
  }
  if(v<7){ // v6 -> v7: nick público (padrão gerado em ensureNick) e instante da última troca
    if(o.nick===undefined)o.nick='';
    if(o.nickAt===undefined)o.nickAt=0;
    v=7;
  }
  if(v<8){ // v7 -> v8: classes em duas etapas. Quem já tem classe vira ETAPA 1 (Guardião->Espadachim, Caçador->Arqueiro, Arcanista->Mago; ids iguais) e, se já está no nível de promoção, vê a oferta
    if(o.tier===undefined)o.tier=1;
    v=8;
  }
  o.v=v;
  return o;
}
function cleanItem(it){
  if(!it||typeof it!=='object'||!SLOT[it.s]||!BAL.slots.active.includes(it.s))return null;
  const st={};let any=false;
  if(it.st&&typeof it.st==='object')for(const k of STATO)if(k in it.st){st[k]=num(it.st[k],0,0,1e15);any=true}
  if(!any)return null;
  const t=TYPE[it.t]&&TYPE[it.t].slot===it.s?it.t:defType(it.s);
  const o={s:it.s,t,r:int(it.r,0,0,RAR.length-1),lv:int(it.lv,1,1,9999),st};if(it.lk)o.lk=1;
  if(Array.isArray(it.cs)){const cs=it.cs.slice(0,BAL.cards.maxSock).map(x=>Number.isInteger(x)&&x>=-1&&x<BAL.cards.list.length?x:-1);if(cs.length)o.cs=cs} // slots de carta (-1 = vazio)
  return o;
}
/* pontos de talento ganhos até o nível lvl */
const tpTotalAt=lvl=>Math.max(0,lvl-BAL.classLevel+1)*BAL.talent.perLevel;
/* Valida/sanea qualquer save carregado: números finitos e dentro de limites. */
function sanitize(o){
  const s=fresh(),BIG=1e300;
  s.gold=num(o.gold,0,0,BIG);s.crystals=num(o.crystals,0,0,BIG);s.frags=num(o.frags,s.frags,0,BIG);
  s.stage=int(o.stage,1,1,99999);s.best=Math.max(s.stage,int(o.best,1,1,99999));
  s.kills=int(o.kills,0,0,BAL.stage.killsPerStage-1);
  for(const k in s.up)s.up[k]=int(o.up&&o.up[k],0,0,1e6);
  for(const sl of SLOTS){
    const it=cleanItem(o.items&&o.items[sl.k]);
    if(it&&it.s===sl.k)s.items[sl.k]=it;
    const e=int(o.enh&&o.enh[sl.k],0,0,1e5);if(e)s.enh[sl.k]=e;
  }
  s.bagX=int(o.bagX,0,0,BAL.shop.bagMax);s.tk=int(o.tk,0,0,1e9);
  if(Array.isArray(o.log))for(const x of o.log.slice(-BAL.log.max)){
    if(!x||typeof x!=='object'||!LOG_CUR.includes(x.c))continue;
    const e={t:num(x.t,0,0,8.64e15),k:String(x.k||'').slice(0,16),c:x.c,d:num(x.d,0,-1e300,1e300),b:num(x.b,0,0,1e300)};
    if(x.n)e.n=String(x.n).slice(0,40);
    s.log.push(e);
  }
  if(Array.isArray(o.inv))for(const x of o.inv){if(s.inv.length>=invMaxFor(s))break;const it=cleanItem(x);if(it)s.inv.push(it)}
  s.core={lv:int(o.core&&o.core.lv,1,1,CORE_MAX),xp:num(o.core&&o.core.xp,0,0,BIG)};
  s.pity=int(o.pity,0,0,1e6);s.auto=o.auto!==false;s.autoSk=o.autoSk!==false;
  for(const q of BAL.questExtra){const r=o.mq&&o.mq[q.k];s.mq[q.k]={n:int(r&&r.n,0,0,9999),p:num(r&&r.p,0,0,BIG)}}
  s.qn=int(o.qn,0,0,1e6);s.qk=num(o.qk,0,0,BIG);s.ql=num(o.ql,0,0,BIG);
  // Códex: abates por monstro (mundo x [comum, rara, chefe]). Save antigo não guardava o histórico: marca só o que o progresso garante.
  s.cx=Array.from({length:BAL.stage.zones*3},(_,i)=>int(o.cx&&o.cx[i],0,0,1e12));
  if(!Array.isArray(o.cx))cxInfer(s,int(o.best,1,1,1e6));
  // missões diárias: dia (relógio local), progresso, coletadas e bônus
  const per=(x,C)=>x&&typeof x==='object'?{d:int(x.d,0,0,1e7),p:Object.fromEntries(C.list.map(q=>[q.k,int(x.p&&x.p[q.k],0,0,q.g)])),c:Object.fromEntries(C.list.map(q=>[q.k,x.c&&x.c[q.k]?1:0])),b:x.b?1:0}:null;
  s.dq=per(o.dq,BAL.daily);s.wq=per(o.wq,BAL.weekly);
  const TN=BAL.tutorial.steps.length,old=o.total>0||o.lvl>1||o.best>1;      // save antigo (sem campo tut) = já jogou: sem tutorial e sem presente
  s.tut=o.tut===undefined?(old?TN:0):int(o.tut,0,0,TN);s.tr=o.tr===undefined?(old?1:0):(o.tr?1:0);
  s.lg={d:int(o.lg&&o.lg.d,0,0,1e7),n:int(o.lg&&o.lg.n,0,0,1e6)}; // login diário: último dia coletado e tamanho da sequência
  s.pets=s.pets.map((_,i)=>int(o.pets&&o.pets[i],0,0,9999));
  s.sk=s.sk.map((d,i)=>int(o.sk&&o.sk[i],d,0,BAL.skillGacha.maxLv));
  s.cp=s.cp.map((_,i)=>int(o.cp&&o.cp[i],0,0,1e6));
  s.spity=int(o.spity,0,0,1e6);
  if(Array.isArray(o.eq)){ // válida: só habilidades possuídas, sem repetir
    const used=new Set();
    s.eq=s.eq.map((_,j)=>{const id=o.eq[j];if(Number.isInteger(id)&&s.sk[id]>0&&!used.has(id)){used.add(id);return id}return null});
  }else{ // migração: 1 habilidade possuída por slot desbloqueado, em ordem
    const own=s.sk.map((l,i)=>l>0?i:-1).filter(i=>i>=0);
    s.eq=s.eq.map((_,j)=>own[j]===undefined?null:own[j]);
  }
  s.total=num(o.total,0,0,BIG);
  s.last=num(o.last,storage.clock(),0,8.64e15); // pode estar no futuro (relógio voltou): applyOffline trata
  s.lvl=int(o.lvl,1,1,BAL.xp.maxLv);s.xp=num(o.xp,0,0,BIG);
  s.eq=s.eq.map((id,j)=>j<skillSlotsOpenFor(s)?id:null); // slots ainda bloqueados ficam vazios
  s.rs=int(o.rs,0,0,1e6);
  if(typeof o.cls==='string'&&CLS[o.cls]&&s.lvl>=BAL.classLevel){
    s.cls=o.cls;s.tier=int(o.tier,1,1,2)===2&&s.lvl>=BAL.promo.lv?2:1;
    let left=tpTotalAt(s.lvl);
    for(const t of talentsOf(s.cls,s.tier)){const r=Math.min(int(o.tal&&o.tal[t.k],0,0,t.max),left);if(r>0){s.tal[t.k]=r;left-=r}}
  }
  { // cartas, Covil e pedras de slot
    const NC=BAL.cards.list.length,K=BAL.lair.keys;
    s.cards=s.cards.map((_,i)=>o.cards&&o.cards[i]?1:0);
    s.cf=s.cf.map((_,i)=>s.cards[i]?0:int(o.cf&&o.cf[i],0,0,BAL.cards.need[i%3]-1));
    s.stones=int(o.stones,0,0,BAL.lair.stone.hold);s.sp=int(o.sp,0,0,1e6);s.lc=int(o.lc,0,0,1e9);
    s.lair=Number.isInteger(o.lair)&&o.lair>=0&&o.lair<NC?o.lair:-1;s.lloss=int(o.lloss,0,0,99);
    s.lk={n:int(o.lk&&o.lk.n,K.cap,0,K.cap),t:num(o.lk&&o.lk.t,0,0,8.64e15)};
    if(o.cr&&typeof o.cr==='object')for(const sl of SLOTS){const r=o.cr[sl.k];if(r&&Array.isArray(r.c)){const n=int(r.n,0,1,BAL.cards.maxSock);s.cr[sl.k]={n,c:r.c.slice(0,n).map(x=>Number.isInteger(x)&&x>=-1&&x<NC?x:-1)}}}
    const own=it=>{if(it&&it.cs)it.cs=it.cs.map(c=>c>=0&&s.cards[c]?c:-1)}; // só cartas que o jogador tem
    for(const k in s.items)own(s.items[k]);s.inv.forEach(own);
  }
  s.fxN=int(o.fxN,0,0,99999);s.fxAt=s.fxN?num(o.fxAt,0,0,8.64e15):0; // trocas ouro→fragmento na janela atual
  s.farm=o.farm?1:0;s.chal=s.farm?int(o.chal,0,0,99999):0; // treinando após morrer; chal = fase a desafiar
  s.gender=o.gender==='f'?'f':o.gender==='m'?'m':''; // visual do herói; vazio = ainda não escolheu
  s.cg=o.cg?1:0;
  s.nickAt=num(o.nickAt,0,0,8.64e15);
  s.nick=typeof o.nick==='string'&&typeof validateNick==='function'&&validateNick(o.nick).ok?o.nick:''; // vazio => ensureNick gera o padrão
  if(s.cls&&BAL.drops.migrateGift){ // nada é removido; o que sobra vai para a mochila
    if(o._mig6){ // v5->v6: arma equipada fora do tipo da classe => arma da classe equipada; mão secundária vazia/de outra classe => item da classe equipado
      const wt=BAL.drops.classWeapon[s.cls];
      if(!s.items.weapon||s.items.weapon.t!==wt)giveClassWeapon(s,true);
      if(!s.items.off||itemCls(s.items.off)!==s.cls)giveClassOff(s,true);
      s.cg=1;
    }
  }
  return s;
}
/* aplica um objeto lido da camada de persistência (js/storage.js) */
function applyRaw(r){try{S=r?sanitize(migrate(r)):fresh()}catch(e){S=fresh()}ensureStarter();ensureNick()}
/* todo save tem um nick público: o padrão é gerado (nunca nome/e-mail da conta Google) */
function ensureNick(){if(!S.nick||!validateNick(S.nick).ok)S.nick=defaultNick()}
/* herói sem classe e sem nenhuma arma: recebe a arma neutra inicial */
function ensureStarter(){
  if(S.cls||S.items.weapon||S.inv.some(i=>i.s==='weapon')||!TYPE[BAL.drops.starterWeapon])return;
  S.items.weapon=mkItem(SLOT.weapon,0,1,BAL.drops.starterWeapon);
}
function load(){applyRaw(storage.load())}
function save(){S.last=storage.clock();storage.save(S)}
/* ---- classes em duas etapas (S.tier 1|2; ids internos iguais nas duas) ---- */
const tierOf=s=>s.cls&&s.tier===2?2:1;
/* talentos disponíveis para a classe c na etapa t (a etapa 2 soma os talents2) */
const talentsOf=(c,t)=>{const B=BAL.cls[c];return (t===2?B.talents.concat(B.talents2||[]):B.talents).concat(BAL.talentsAll||[])}; // da classe + gerais (BAL.talentsAll)
const talentList=()=>S.cls?talentsOf(S.cls,tierOf(S)):[];
/* índice da evolução (0..2) dentro da etapa atual de s: marcos de BAL.evoLv (etapa 1) ou BAL.evoLv2 (etapa 2) */
const evoIdxOf=s=>!s.cls?0:(tierOf(s)===2?BAL.evoLv2:BAL.evoLv).filter(l=>s.lvl>=l).length;
const classTier=()=>evoIdxOf(S);
/* nome/ícone/descrição de exibição de uma classe (id interno) numa etapa: clsName('hunter',1)='Arqueiro', clsName('hunter',2)='Caçador' */
const clsName=(k,t)=>CLS[k]?(t===2?CLS[k].n2:CLS[k].n):'';
const clsIcon=(k,t)=>CLS[k]?(t===2?CLS[k].ic2:CLS[k].ic):'✨';
const clsEvo=(k,t,i)=>CLS[k]?(t===2?CLS[k].evo2:CLS[k].evo)[i]||clsName(k,t):'';
const HERO_TITLE='Aventureiro';
/* título do herói (sem classe: Aventureiro) */
const heroTitleOf=s=>s.cls?clsEvo(s.cls,tierOf(s),evoIdxOf(s)):HERO_TITLE;
const classEvoName=()=>S.cls?clsEvo(S.cls,tierOf(S),classTier()):'';
/* id público da classe (perfil/chat/ranking, <= 12 caracteres): 'hunter' (etapa 1) ou 'hunter2' (etapa 2). parsePubCls devolve {cls,tier} ou null */
const pubCls=s=>s.cls?s.cls+(tierOf(s)===2?'2':''):'';
const parsePubCls=v=>{const m=typeof v==='string'&&/^([a-z]+)(2?)$/.exec(v);return m&&CLS[m[1]]?{cls:m[1],tier:m[2]?2:1}:null};
/* promoção disponível: classe de etapa 1 no nível BAL.promo.lv ou acima */
const canPromote=()=>!!S.cls&&tierOf(S)===1&&S.lvl>=BAL.promo.lv;
/* item com slots de carta abertos (protegido como se estivesse bloqueado nas vendas/reciclagens em massa) */
const hasSock=it=>!!(it&&it.cs&&it.cs.length);
/* bônus das cartas nos itens equipados (até BAL.cards.maxCopies cópias de cada; o excedente não conta) */
function cardBonusAdd(add){
  const cnt={};
  for(const sl of SLOTS){const it=S.items[sl.k];if(it&&it.cs)for(const c of it.cs)if(c>=0&&S.cards&&S.cards[c]&&(cnt[c]=(cnt[c]||0)+1)<=BAL.cards.maxCopies)add(BAL.cards.list[c].eff,1)}
}
/* Soma dos bônus da classe (evolução atual da etapa atual) + talentos + cartas. */
function classBonus(){
  const b={};
  const add=(o,m)=>{for(const k in o)b[k]=(b[k]||0)+o[k]*m};
  if(S.cls&&BAL.cls[S.cls]){
    const c=BAL.cls[S.cls],t=tierOf(S);add((t===2?c.tiers2:c.tiers)[classTier()],1);
    for(const x of talentsOf(S.cls,t)){const r=S.tal[x.k]||0;if(r)add(x.eff,r)}
  }
  cardBonusAdd(add);
  return b;
}
/* teto de velocidade de ataque da classe atual (BAL.hero.spdCapCls pode ser número ou [etapa1, etapa2]) */
function spdCapNow(){const c=BAL.hero.spdCapCls&&BAL.hero.spdCapCls[S.cls];return Array.isArray(c)?c[tierOf(S)-1]:(c||BAL.hero.spdCap)}
/* noBuff=true: stats sem o buff temporário da Fúria (para exibição). */
function stats(noBuff){
  const g={atk:0,hp:0,def:0,spd:0,crit:0,mag:0,dodge:0,block:0,pen:0,ls:0,regen:0},H=BAL.hero,b=classBonus(),cap=H.cap;
  for(const s of SLOTS){const it=S.items[s.k];if(it){const m=itemM(it);for(const k in it.st)g[k]+=it.st[k]*m}}
  const fury=(!noBuff&&buff>0)?1+buffAmt:1;
  const lv=H.lvStat*(S.lvl-1),core=H.baseAtk+g.atk;
  return{
    atk:core*(1+lv+(b.atkM||0))*fury,
    hp:(H.baseHp+g.hp)*(1+lv+(b.hpM||0)),
    def:g.def*(1+(b.defM||0))+(b.defA||0),
    crit:Math.min(H.critCap,H.baseCrit+g.crit+(b.critA||0)),
    spd:1+Math.min(g.spd+(b.spdA||0),spdCapNow()),
    mag:(g.mag+core*(b.magAtk||0))*(1+(b.magM||0))*fury,
    dodge:Math.min(cap.dodge,g.dodge+(b.dodgeA||0)),
    block:Math.min(cap.block,g.block+(b.blockA||0)),
    pen:Math.min(cap.pen,g.pen+(b.penA||0)),
    ls:Math.min(cap.ls,g.ls+(b.lsA||0)),lsSk:Math.min(cap.lsSk,b.lsSk||0), // roubo de vida das habilidades e do dano de status (o 'ls' acima só vale nos golpes básicos)
    regen:g.regen+(b.regenA||0),
    cdR:b.cdR||0,dotM:b.dotM||0,durM:b.durM||0,shieldM:b.shieldM||0,stunBlk:b.stunBlk||0,
    burnCh:b.burnCh||0,poisonCh:b.poisonCh||0,freezeCh:b.freezeCh||0,stunCh:b.stunCh||0
  };
}
/* Códex retroativo: zona concluída = os 3 monstros já foram vistos; zona em andamento = só o chefe, se já passou por uma fase de chefe. Nunca passa de 1. */
function cxInfer(s,best){
  const Z=BAL.stage.zones,P=BAL.stage.stagesPerZone,B=BAL.stage.bossEvery;
  for(let z=0;z<Z;z++){
    const first=z*P+1,last=first+P-1;
    if(best>last){for(let m=0;m<3;m++)s.cx[z*3+m]=Math.max(s.cx[z*3+m],1)}
    else if(best>first){for(let st=first;st<best;st++)if(st%B===0){s.cx[z*3+2]=Math.max(s.cx[z*3+2],1);break}}
  }
}
