'use strict';
/* ============ Covil, cartas e pedras de slot ============
   18 cartas (1 por monstro, ordem dos andares): para cada mundo [comum, rara, épica/chefe]. Valores em BAL.cards / BAL.lair.
   Estado (state.js): S.cards[i] (0/1), S.cf[i] (fragmentos), S.stones, S.sp (ondas sem pedra), S.lair (andar ativo ou -1),
   S.lloss (derrotas seguidas), S.lk={n,t} (chaves e instante da última), S.cr (layout de slots do último item slotado destruído, por espaço).
   Item: it.cs = [-1|id da carta, ...] (um por slot aberto, até BAL.cards.maxSock). */
const CARDS=BAL.cards.list,NCARDS=CARDS.length;
const CARD_RN=['Comum','Rara','Épica'],CARD_RC=['#c98a4b','#6fb6ff','#c77dff'];
const cardRar=i=>i%3,cardWing=i=>Math.floor(i/3),cardNeed=i=>BAL.cards.need[cardRar(i)];
const cardName=i=>CARDS[i].n;
/* texto curto dos bônus de uma carta: "+4% Vida · +4% Defesa" */
const effFmt=eff=>Object.keys(eff).map(k=>`+${String(Math.round(eff[k]*1000)/10).replace('.',',')}% ${BLBL[k]}`).join(' · ');
const cardEffTxt=i=>effFmt(CARDS[i].eff);
/* mundo liberado: precisa já ter alcançado a 1ª fase dele (nos mundos que repetem, tudo liberado) */
const lairWingOpen=w=>S.best>=10*w+1;
const lairRefStage=i=>10*cardWing(i)+1+BAL.lair.refOff[cardRar(i)]; // fixa por andar (não acompanha a melhor fase)

/* ---- chaves ---- */
function lairKeys(){
  const K=BAL.lair.keys,k=S.lk,now=storage.clock();
  if(k.n>=K.cap){k.n=K.cap;k.t=now;return k.n}
  if(!Number.isFinite(k.t)||k.t<=0||k.t>now)k.t=now; // relógio voltou ou primeira vez: recomeça a contagem
  const add=Math.floor((now-k.t)/1000/K.regenSec);
  if(add>0){k.n=Math.min(K.cap,k.n+add);k.t=k.n>=K.cap?now:k.t+add*K.regenSec*1000}
  return k.n;
}
/* segundos até a próxima chave (0 se cheio) */
function lairNextSec(){
  const K=BAL.lair.keys;if(lairKeys()>=K.cap)return 0;
  return Math.max(0,K.regenSec-(storage.clock()-S.lk.t)/1000);
}
function lairSpend(n){
  n=n||1;if(lairKeys()<n)return false;
  if(S.lk.n>=BAL.lair.keys.cap)S.lk.t=storage.clock(); // saindo do cheio: começa a regenerar agora
  S.lk.n-=n;dirty=true;return true;
}

/* ---- monstro do andar ---- */
function lairEnemy(i){
  const w=cardWing(i),r=cardRar(i),Z=BAL.enemy.zone;
  const f=enemyFor(lairRefStage(i),r===2);
  return Object.assign(f,{z:w,name:cardName(i),fix:r,lair:1,t:0,dodge:Z.dodge[w]||0,block:Z.block[w]||0,magShare:Z.magic[w]||0,fx:{}});
}
/* nova onda do andar ativo (chamada por spawn()). Devolve false se não deu (sem chave): o chamador cai na campanha. */
function lairSpawn(){
  const i=S.lair,L=BAL.lair;
  if(!lairSpend(1)){lairExit('🔑 Sem chaves: de volta à campanha.');return false}
  const n=L.wave[cardRar(i)],w=n===1?150:n===2?92:78;
  foes=[];heroHp=stats().hp;heroFx={};
  for(let j=0;j<n;j++){
    const f=lairEnemy(i);f.t=j*.4;
    if(n>1){f.hp*=BAL.combat.multiFoe.hp;f.atk*=BAL.combat.multiFoe.atk}
    f.max=f.hp;f.w=w;f.right=6+(n-1-j)*(w+4);foes.push(f);
  }
  uiEnemy();return true;
}
function lairEnter(i){
  if(!Number.isInteger(i)||i<0||i>=NCARDS)return false;
  if(!lairWingOpen(cardWing(i))){toast(`🔒 Alcance a fase ${10*cardWing(i)+1} para abrir este mundo.`);return false}
  if(lairKeys()<1){toast('🔑 Sem chaves. Elas voltam com o tempo.');return false}
  S.lair=i;S.lloss=0;clearFoes();spawnT=0;heroFx={};heroHp=stats().hp;dirty=true;
  blog(`🗼 Covil: ${cardName(i)} (${CARD_RN[cardRar(i)]})`,'stage');return true;
}
function lairExit(msg){
  if(S.lair<0)return;
  S.lair=-1;S.lloss=0;clearFoes();spawnT=0;heroFx={};heroHp=stats().hp;dirty=true;
  if(msg){toast(msg);blog(msg,'stage')}
}
/* derrota no Covil: a chave já foi gasta; sem drop. Duas seguidas encerram o modo. */
function lairDie(st){
  clearFoes();spawnT=BAL.combat.deathDelay;heroHp=st.hp;heroFx={};S.lloss++;dirty=true;
  blog('💀 Derrotado no Covil: a chave foi perdida.','death');
  if(S.lloss>=BAL.lair.stopLosses)lairExit('💀 Duas derrotas seguidas: saiu do Covil. Fortaleça o herói e tente de novo.');
}

/* ---- recompensas ---- */
function cardGain(i){
  S.cards[i]=1;S.cf[i]=0;dirty=true;
  const m=`🃏 Carta obtida: ${cardName(i)} (${CARD_RN[cardRar(i)]})!`;toast(m);blog(m,'boss');
}
/* sorteia as recompensas de uma onda limpa do andar i; devolve {fr,card,stone} (fr = fragmentos ganhos) */
function lairRoll(i){
  const D=BAL.lair.drop[cardRar(i)],T=BAL.lair.stone,out={fr:0,card:false,stone:false};
  if(!S.cards[i]){
    if(chance(D.full)){cardGain(i);out.card=true}
    else if(chance(D.p)){
      const n=D.min+Math.floor(rand()*(D.max-D.min+1));
      S.cf[i]+=n;out.fr=n;
      if(S.cf[i]>=cardNeed(i)){out.card=true;cardGain(i)}
    }
  }
  if(S.stones<T.hold){
    S.sp++;
    if(S.sp>=T.pity||chance(T.p)){S.stones++;S.sp=0;out.stone=true}
  }
  return out;
}
/* chamada quando o último monstro da onda morre */
function lairClear(){
  mqBump('lair');
  const i=S.lair;if(i<0)return;
  S.lloss=0;S.lc=(S.lc||0)+1;
  const o=lairRoll(i);
  if(o.fr&&!o.card)blog(`💠 ${cardName(i)}: +${o.fr} fragmento${o.fr>1?'s':''} (${S.cf[i]}/${cardNeed(i)})`,'drop');
  if(o.stone){const m='🪨 Pedra de slot encontrada!';toast(m);blog(m,'drop')}
  dirty=true;
}
/* offline: simula as ondas que cabem no tempo e nas chaves. Devolve texto-resumo ou null. */
function lairOffline(sec){
  const i=S.lair;if(i<0)return null;
  const L=BAL.lair,st=stats(true),e=lairEnemy(i),n=L.wave[cardRar(i)],C=BAL.combat;
  const mf=n>1?C.multiFoe:{hp:1,atk:1},hp=e.hp*mf.hp;
  const ttk=hp/Math.max(totalDps(st),.01);                               // por monstro
  const inc=e.atk*mf.atk*(1-mitig(st.def,e.atk*mf.atk))*(1-st.dodge)*(1-st.block*C.blockReduce)/C.foeAtkInterval*n;
  const taken=inc*ttk*(n+1)/2;                                          // dano médio por onda (monstros morrem em sequência)
  const head=`<h3>🗼 Covil: ${cardName(i)}</h3>`;
  if(taken>=st.hp*(1+st.ls*3))return head+'<p>O herói não aguentaria as ondas desse andar sozinho. Nada foi ganho.</p>';
  const clearSec=Math.max(L.offClearSec,ttk*n+C.spawnDelay+2);
  const waves=Math.min(Math.floor(sec/clearSec),lairKeys());
  if(waves<1)return head+'<p>Sem chaves para lutar.</p>';
  lairSpend(waves);mqBump('lair',waves);
  const tot={fr:0,card:false,stone:0};
  for(let w=0;w<waves;w++){const o=lairRoll(i);tot.fr+=o.fr;tot.card=tot.card||o.card;if(o.stone)tot.stone++}
  S.lc=(S.lc||0)+waves;dirty=true;
  const parts=[`${waves} onda${waves>1?'s':''}`];
  if(tot.fr)parts.push(`${tot.fr} ${ci('frag')} fragmento${tot.fr>1?'s':''} de carta`);
  if(tot.card)parts.push(`🃏 a carta ${cardName(i)}!`);
  if(tot.stone)parts.push(`🪨 ${tot.stone} pedra${tot.stone>1?'s':''} de slot`);
  return head+`<p>${parts.join('<br>')}</p>`+(S.cards[i]?'':`<p class="mini">${cardName(i)}: ${S.cf[i]}/${cardNeed(i)}</p>`);
}

/* ---- slots nos itens ---- */
const sockMax=()=>BAL.cards.maxSock;
/* quantas cópias de cada carta já estão nos itens EQUIPADOS (só elas contam para o limite) */
function cardCopies(except){
  const c={};
  for(const sl of SLOTS){const it=S.items[sl.k];if(it&&it!==except&&it.cs)for(const x of it.cs)if(x>=0)c[x]=(c[x]||0)+1}
  return c;
}
/* abre mais um slot no item (gasta 1 pedra) */
function sockOpen(it){
  if(!it)return false;const n=it.cs?it.cs.length:0;
  if(n>=sockMax()){toast('Este item já tem todos os slots.');return false}
  if(S.stones<1){toast('🪨 Sem pedra de slot. Elas caem no Covil.');return false}
  S.stones--;(it.cs=it.cs||[]).push(-1);dirty=true;return true;
}
/* coloca a carta c (ou -1 para esvaziar) no slot j do item. Respeita posse e o limite de cópias do conjunto. */
function sockSet(it,j,c){
  if(!it||!it.cs||j<0||j>=it.cs.length)return false;
  if(c>=0){
    if(!S.cards[c]){toast('Você ainda não tem essa carta.');return false}
    const worn=Object.values(S.items).includes(it),n=cardCopies(it)[c]||0,mine=it.cs.filter((x,k)=>x===c&&k!==j).length;
    if(worn&&n+mine>=BAL.cards.maxCopies){toast(`Limite: ${BAL.cards.maxCopies} cópias da mesma carta no conjunto.`);return false}
  }
  it.cs[j]=c;dirty=true;return true;
}
/* guarda o layout de um item com slot que vai ser destruído (venda/reciclagem), para "Refazer slots" no próximo item daquele espaço */
function sockRemember(it){
  if(!hasSock(it))return;
  S.cr[it.s]={n:it.cs.length,c:it.cs.slice()};
}
const sockRedoCost=it=>{const r=S.cr[it.s];return r?r.n:0};
/* refaz no item (sem slots) o layout do item destruído: gasta 1 pedra por slot; cartas que não pode repor ficam vazias */
function sockRedo(it){
  const r=S.cr[it.s];if(!it||hasSock(it)||!r)return false;
  if(S.stones<r.n){toast(`🪨 Faltam pedras (${S.stones}/${r.n}).`);return false}
  S.stones-=r.n;it.cs=[];
  r.c.forEach((c,j)=>{it.cs.push(-1);if(c>=0&&S.cards[c])sockSet(it,j,c)});
  delete S.cr[it.s];dirty=true;return true;
}
/* há algum item equipado com slot vazio ou que ainda pode abrir mais slots? (bolinha de aviso) */
const sockFree=()=>SLOTS.some(sl=>{const it=S.items[sl.k];return it&&(!it.cs||it.cs.length<sockMax()||it.cs.includes(-1)&&S.cards.some(Boolean))});
