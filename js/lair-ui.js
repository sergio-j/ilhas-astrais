'use strict';
/* ============ telas do Covil, das cartas e dos slots (a lógica fica em js/lair.js) ============ */
let lairSec='floors';
/* ícone com tamanho fixo (o .ai global é 100%x100%) */
const cvIcon=(n,fb,sz,cls)=>aIcon(n,fb,cls||'',sz).replace('<img ',`<img style="width:${sz}px;height:${sz}px" `);
const miniCard=c=>`<span class="mc r${cardRar(c)}"><img src="${pxFoeUrl(CARDS[c].k,'parado')}" alt="" draggable="false"></span>`;
/* carta inteira: ilustração (sprite do monstro) atrás da moldura. Sem a carta, mostra silhueta/progresso. */
function cardHtml(i,o){
  o=o||{};const own=S.cards[i],r=cardRar(i),fr=S.cf[i],need=cardNeed(i),seen=own||fr>0;
  return `<div class="tc r${r}${own?'':' lock'}" ${o.act?`data-act="${o.act}" data-arg="${i}"`:''}>
    <div class="tcart"><img src="${pxFoeUrl(CARDS[i].k,'parado')}" alt="" class="${seen?'':'sil'}" draggable="false"></div>
    <img class="tcfr" src="assets/ui/cartas/moldura_${r}.png" alt="" draggable="false">
    <b class="tcn">${seen?cardName(i):'???'}</b>
    <span class="tce">${own?cardEffTxt(i):`${fr}/${need}`}</span>${own?'':`<i class="tcb"><i style="width:${Math.min(100,fr/need*100)}%"></i></i>`}</div>`;
}
function lairTotals(){
  const b={};cardBonusAdd((o,m)=>{for(const k in o)b[k]=(b[k]||0)+o[k]*m});
  return Object.keys(b).length?effFmt(b):'nenhum (equipe cartas nos slots dos itens)';
}
function lairHtml(){
  const K=BAL.lair.keys,kn=lairKeys(),nx=lairNextSec(),own=S.cards.filter(Boolean).length;
  let h=`<h3>${cvIcon('covil','🗼',26)} Covil</h3>
  <div class="lhd"><div>${cvIcon('chave_covil','🔑',30)}<b>${kn}/${K.cap}</b><small>${kn<K.cap?'próxima em '+fmtWait(nx*1000):'chaves cheias'}</small></div>
  <div>${cvIcon('pedra_slot','🪨',30)}<b>${S.stones}/${BAL.lair.stone.hold}</b><small>pedras de slot</small></div>
  <div>${cvIcon('carta_verso','🃏',30)}<b>${own}/${NCARDS}</b><small>cartas</small></div></div>
  <div class="seg"><button class="${lairSec==='floors'?'on':''}" data-act="lsec" data-arg="floors">Andares</button><button class="${lairSec==='cards'?'on':''}" data-act="lsec" data-arg="cards">Cartas</button></div>`;
  if(lairSec==='cards'){
    h+=`<p class="mini">Bônus das cartas nos itens equipados: <b>${lairTotals()}</b></p><div class="cgrid">${CARDS.map((_,i)=>cardHtml(i,{act:'card'})).join('')}</div>
    <p class="mini">Toque numa carta para ver como conseguir. Cada item tem até ${BAL.cards.maxSock} slots (abra com pedras de slot) e cada carta vale até ${BAL.cards.maxCopies} vezes no conjunto.</p>`;
    return h;
  }
  h+=`<p class="mini">Cada onda limpa gasta 1 chave e pode dropar fragmentos da carta do monstro do andar e, às vezes, uma pedra de slot. O Covil roda sozinho, até com o jogo fechado (até ${BAL.offline.capHours} h). A campanha fica parada enquanto você está nele.</p>`;
  for(let w=0;w<6;w++){
    const open=lairWingOpen(w);
    h+=`<h4 class="lw">${ZONES[w]}${open?'':` · 🔒 fase ${10*w+1}`}</h4>`;
    for(let r=0;r<3;r++){
      const i=w*3+r,on=S.lair===i,got=S.cards[i],D=BAL.lair.drop[r];
      h+=`<div class="lf${on?' on':''}${open?'':' off'}"><span class="mc r${r}"><img src="${pxFoeUrl(CARDS[i].k,'parado')}" alt="" draggable="false"></span>
      <div class="tx"><b>${cardName(i)}</b> <em class="rt r${r}">${CARD_RN[r]}</em>
        <span>${got?'✔ Carta obtida · só pedras de slot':`${S.cf[i]}/${cardNeed(i)} fragmentos · fase ref. ${lairRefStage(i)}`}</span>
        ${got?'':`<div class="xpb"><i style="width:${Math.min(100,S.cf[i]/cardNeed(i)*100)}%"></i></div>`}</div>
      <button class="buy ${on?'':'gem'}" data-act="${on?'lout':'lgo'}" data-arg="${i}">${on?'Sair':'Entrar'}</button></div>`;
    }
  }
  h+=`<p class="mini">Probabilidades por onda limpa: comum ${Math.round(BAL.lair.drop[0].p*100)}% (${BAL.lair.drop[0].min}-${BAL.lair.drop[0].max} fragmentos), rara ${Math.round(BAL.lair.drop[1].p*100)}% (${BAL.lair.drop[1].min}-${BAL.lair.drop[1].max}), chefe ${Math.round(BAL.lair.drop[2].p*100)}% (${BAL.lair.drop[2].min}); carta inteira ${String(BAL.lair.drop[0].full*100).replace('.',',')}% / ${String(BAL.lair.drop[1].full*100).replace('.',',')}% / ${String(BAL.lair.drop[2].full*100).replace('.',',')}%; pedra de slot ${String(BAL.lair.stone.p*100).replace('.',',')}% (garantida após ${BAL.lair.stone.pity} ondas sem pedra).</p>`;
  return h;
}
function cardModal(i){
  const own=S.cards[i],r=cardRar(i),w=cardWing(i),D=BAL.lair.drop[r],seen=own||S.cf[i]>0;
  modal(`<h3>${seen?cardName(i):'Carta desconhecida'}</h3><div class="cbig">${cardHtml(i)}</div>
  <p class="mini"><b style="color:${CARD_RC[r]}">${CARD_RN[r]}</b> · ${ZONES[w]} · ${own?'Obtida':`${S.cf[i]}/${cardNeed(i)} fragmentos`}</p>
  <p>${cardEffTxt(i)}</p>
  <p class="mini">Cai no Covil, andar ${CARD_RN[r].toLowerCase()} de ${ZONES[w]}: ${Math.round(D.p*100)}% por onda de ${D.min===D.max?D.min:D.min+' a '+D.max} fragmento${D.max>1?'s':''} (precisa de ${cardNeed(i)}) e ${String(D.full*100).replace('.',',')}% de cair a carta inteira.</p>
  <button class="buy gem ${lairWingOpen(w)?'':'off'}" onclick="lairGoUi(${i})">${S.lair===i?'Voltar à cena':'Ir para este andar'}</button><button class="buy off cmk" ${grayBtn} onclick="closeModal()">Fechar</button>`);
}
function lairGoUi(i){closeModal();if(S.lair===i||lairEnter(i))go('hunt')}

/* ---- slots de carta no modal do item (ref: 'w:<espaço>' equipado, 'i:<índice>' mochila) ---- */
const sockTarget=ref=>ref[0]==='w'?S.items[ref.slice(2)]:S.inv[+ref.slice(2)];
const sockReopen=ref=>ref[0]==='w'?slotInfo(ref.slice(2)):invInfo(+ref.slice(2));
function sockHtml(it,ref){
  const n=it.cs?it.cs.length:0,mx=sockMax();let b='';
  for(let j=0;j<n;j++){const c=it.cs[j];b+=`<button class="sck${c>=0?' f':''}" onclick="cardPick('${ref}',${j})" aria-label="Slot ${j+1}">${c>=0?miniCard(c):cvIcon('soquete','⚪',40)}</button>`}
  for(let j=n;j<mx;j++)b+=`<button class="sck add" onclick="sockOpenUi('${ref}')" aria-label="Abrir slot">${cvIcon('pedra_slot','🪨',28)}<small>+ slot</small></button>`;
  const r=S.cr[it.s],redo=!n&&r?`<button class="buy gem" onclick="sockRedoUi('${ref}')">Refazer slots do item anterior (${r.n} ${cvIcon('pedra_slot','🪨',16,'ci')})</button>`:'';
  return `<div class="cmh">Slots de carta · ${cvIcon('pedra_slot','🪨',16,'ci')} ${S.stones}</div><div class="sockrow">${b}</div>${redo}${!S.stones&&!n?'<p class="mini">Pedras de slot caem no Covil (Mais › Covil).</p>':''}`;
}
function sockOpenUi(ref){const it=sockTarget(ref);if(sockOpen(it))sockReopen(ref)}
function sockRedoUi(ref){const it=sockTarget(ref);if(sockRedo(it))sockReopen(ref)}
function cardPick(ref,j){
  const it=sockTarget(ref);if(!it||!it.cs)return;
  const cur=it.cs[j],used=cardCopies(it),worn=ref[0]==='w',M=BAL.cards.maxCopies;
  const list=CARDS.map((_,i)=>i).filter(i=>S.cards[i]).sort((a,b)=>cardRar(b)-cardRar(a)||a-b);
  let h=`<h3>Escolher carta</h3><div class="cpick">`;
  if(!list.length)h+='<p>Você ainda não tem nenhuma carta. Farme fragmentos no Covil!</p>';
  for(const i of list){
    const n=(used[i]||0)+it.cs.filter((x,k)=>x===i&&k!==j).length,full=worn&&n>=M;
    h+=`<button class="cpr${i===cur?' on':''}${full?' dim':''}" onclick="cardSetUi('${ref}',${j},${i})">${miniCard(i)}<span class="tx"><b>${cardName(i)}</b><small>${cardEffTxt(i)}</small></span><em>${worn?n+'/'+M:''}</em></button>`;
  }
  h+='</div>'+(cur>=0?`<button class="buy off" ${grayBtn} onclick="cardSetUi('${ref}',${j},-1)">Esvaziar slot</button>`:'')+`<button class="buy off cmk" ${grayBtn} onclick="sockReopen('${ref}')">Voltar</button>`;
  modal(h);
}
function cardSetUi(ref,j,c){const it=sockTarget(ref);if(it&&sockSet(it,j,c))sockReopen(ref)}

/* botão do Covil na cena: chaves e estado */
function lairBtnPaint(){
  const b=$('#lairBtn');if(!b)return;const kn=lairKeys(),k=kn+'|'+S.lair;
  if(k===lairBtnPaint.k)return;lairBtnPaint.k=k;
  b.innerHTML=`${cvIcon('covil','🗼',18)}<b>${kn}</b>`;b.classList.toggle('on',S.lair>=0);
}
