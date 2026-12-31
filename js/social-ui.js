'use strict';
/* ============ SOCIAL (telas): perfil, nick, ranking e aba Jogadores do chat ============
   Dados de outros jogadores passam por cleanProfile/cleanMsg (js/social.js) e o texto livre (nick, mensagem) entra
   SEMPRE por textContent. O HTML montado aqui só contém constantes do jogo e números já saneados.

   ⚠ Ranking: o cp vem do cliente de cada jogador e pode ser forjado (não há Cloud Functions). Veja o topo de js/online.js. */

/* ---------- perfil ---------- */
let pf={uid:'',self:true,p:null,sel:''};
const myProfile=()=>{const p=cleanProfile(profileFromState(heroPower()));p.nick=S.nick;return p};
const classLine=p=>{const c=parsePubCls(p.cls);if(!c)return `✨ ${HERO_TITLE}`;const e=clsEvo(c.cls,c.tier,p.evo),n=clsName(c.cls,c.tier);return `${clsIcon(c.cls,c.tier)} ${e}${e!==n?` <small>(${n})</small>`:''}`};
const pfOpen=()=>$('#modal').classList.contains('on')&&$('#mbox').dataset.k==='pf';
function pfSlot(k,it){
  if(!it)return `<div class="slot empty" title="${SLOT[k].n}">${slotIconHtml(k)}</div>`;
  return `<div class="slot" data-pk="${k}" style="--c:${RAR[it.r].c}">${slotIconHtml(k,it)}<em class="lv">Lv.${it.lv}</em>${it.e?`<small>+${it.e}</small>`:''}</div>`;
}
function pfDetail(k){
  const it=pf.p&&pf.p.equip[k],el=$('#pfDet');if(!el)return;
  document.querySelectorAll('#mbox [data-pk]').forEach(b=>b.classList.toggle('sel',b.dataset.pk===k));
  if(!it){el.innerHTML='<span class="mini">Toque num item para ver os atributos.</span>';return}
  const rows=STATO.filter(a=>it.st[a]).map(a=>`<div class="at"><span>${STATL[a]}</span><b>${fmtStat(a,it.st[a])}</b></div>`).join('');
  el.style.setProperty('--c',RAR[it.r].c);
  el.innerHTML=`<b style="color:${RAR[it.r].c}">${itemName({t:it.t,s:k,r:it.r})}</b><br><span style="font-size:12px">${RAR[it.r].n} · Lv.${it.lv}${it.e?` · +${it.e}`:''} · ⚔ ${fmt(powerOf(it.st))}</span>${rows}`;
}
/* p: perfil limpo. self: editável. */
function showProfile(p,self){
  pf.p=p;pf.self=!!self;pf.uid=self?'':p.uid;
  const eq=SLOTS.map(sl=>pfSlot(sl.k,p.equip[sl.k])).join('');
  const blk=!self&&Online.isBlocked(p.uid);
  modal(`<h3>Perfil</h3><div class="pfh"><div class="pfav">${self?`<img src="${heroArtUrl()}" alt="" width="64" height="64">`:`<span>${pubIcon(p.cls)||'✨'}</span>`}</div><div class="pfn"><b id="pfNick"></b>${self?'<button class="buy gem pfed" data-pa="edit">✏️ Editar</button>':''}<div class="pfc">${classLine(p)}</div></div></div>
  <div class="stats"><div><b>${p.lvl}</b>Nível</div><div><b>${p.stage}</b>Fase alcançada</div><div><b>⚔ ${fmt(p.cp)}</b>Poder total</div></div>
  <div class="cmh">Equipamentos</div><div class="pfeq">${eq}</div><div class="cmb" id="pfDet"></div>
  ${self?`<button class="buy off" data-c="gray" onclick="openGenderModal()">🎭 Trocar herói/heroína</button><p class="mini">${Online.logged?'Seu perfil público é atualizado sozinho a cada minuto.':'Você não está logado: ninguém mais vê o seu perfil. Entre com Google (aba Mais) para entrar no ranking.'}</p>`:`<button class="buy ${blk?'gem':'off'}" data-c="${blk?'blue':'red'}" data-pa="block">${blk?'Desbloquear jogador':'Bloquear jogador'}</button>`}
  <button class="buy off cmk" data-c="gray" onclick="closeModal()">Fechar</button>`);
  $('#mbox').dataset.k='pf';
  $('#pfNick').textContent=p.nick;
  pfDetail('');
}
function openProfile(uid,hint){
  if(!uid||uid===Online.myUid){showProfile(myProfile(),true);return}
  pf={uid,self:false,p:null,sel:''};
  modal(`<h3>Perfil</h3><div class="empty-st" style="margin:10px 0"><span class="spin">⏳</span> Carregando perfil de <b id="pfNick"></b>…</div><button class="buy off cmk" data-c="gray" onclick="closeModal()">Fechar</button>`);
  $('#mbox').dataset.k='pf';
  $('#pfNick').textContent=hint||'jogador';
  Online.getProfile(uid).then(p=>{if(pfOpen()&&pf.uid===uid&&!pf.p)showProfile(p,false)}).catch(e=>{
    if(!pfOpen()||pf.uid!==uid)return;
    const m=String(e&&e.message),msg=m==='notfound'?'Este jogador ainda não publicou o perfil.':m==='login'?'Entre com sua conta Google para ver perfis de outros jogadores.':(navigator.onLine===false?'Sem conexão. Tente de novo quando estiver online.':'Não foi possível carregar o perfil.');
    modal(`<h3>Perfil</h3><div class="empty-st" style="margin:10px 0">⚠️ ${msg}</div><div class="cmbt"><button class="buy off" data-c="gray" onclick="closeModal()">Fechar</button>${m==='notfound'||m==='login'?'':`<button class="buy" data-pa="retry">Tentar de novo</button>`}</div>`);
    $('#mbox').dataset.k='pf';pf.retry=hint;
  });
}
/* ---------- editar nick ---------- */
function nickEditor(){
  const cd=canChangeNick(S.nickAt,Date.now());
  modal(`<h3>Editar nick</h3><input id="nkIn" class="nkin" maxlength="${BAL.nick.max}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Novo nick">
  <div id="nkMsg" class="nkmsg" role="status"></div>
  <p class="mini">⚠️ O nick é <b>público</b>: aparece no chat, no ranking e no seu perfil para todos os jogadores. Não use nome real nem dados pessoais. ${BAL.nick.min}–${BAL.nick.max} caracteres: letras, números, espaço, _ e -.</p>
  <p class="mini">${cd.ok?`Você pode trocar a cada ${fmtWait(BAL.nick.changeMs)}.`:`Próxima troca em ${fmtWait(cd.waitMs)}.`}${Online.logged?'':' Sem login, o nick vale só neste aparelho.'}</p>
  <div class="cmbt"><button class="buy off" data-c="gray" data-pa="cancel">Cancelar</button><button class="buy ${cd.ok?'':'off'}" id="nkSave" data-pa="save">Salvar</button></div>`);
  $('#mbox').dataset.k='pf';
  const inp=$('#nkIn');inp.value=S.nick;
  inp.addEventListener('input',nickCheck);inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();nickSave()}});
  nickCheck();setTimeout(()=>{try{inp.focus();inp.select()}catch(e){}},50);
}
function nickCheck(){
  const inp=$('#nkIn'),msg=$('#nkMsg');if(!inp||!msg)return false;
  const v=validateNick(inp.value),cd=canChangeNick(S.nickAt,Date.now());
  const same=inp.value===S.nick;
  msg.className='nkmsg '+(v.ok&&cd.ok?'ok':'bad');
  msg.textContent=!v.ok?v.error:same?'Este já é o seu nick.':!cd.ok?`Você poderá trocar de novo em ${fmtWait(cd.waitMs)}.`:'✓ Nick válido';
  return v.ok&&cd.ok&&!same;
}
let nickBusy=false;
async function nickSave(){
  if(nickBusy||!nickCheck())return;
  const inp=$('#nkIn'),msg=$('#nkMsg'),btn=$('#nkSave');
  nickBusy=true;btn.classList.add('off');msg.className='nkmsg';msg.textContent='Salvando…';
  const r=await Online.changeNick(inp.value);
  nickBusy=false;
  if(!r.ok){if(pfOpen()&&$('#nkMsg')){$('#nkMsg').className='nkmsg bad';$('#nkMsg').textContent=r.error;$('#nkSave').classList.remove('off')}return}
  toast('✏️ Nick alterado!');
  if(pfOpen())showProfile(myProfile(),true);
}
/* cliques dentro do modal de perfil */
$('#mbox').addEventListener('click',e=>{
  if($('#mbox').dataset.k!=='pf')return;
  const k=e.target.closest('[data-pk]');if(k){pfDetail(k.dataset.pk);return}
  const a=e.target.closest('[data-pa]');if(!a)return;
  const act=a.dataset.pa;
  if(act==='edit')nickEditor();
  else if(act==='cancel')showProfile(myProfile(),true);
  else if(act==='save')nickSave();
  else if(act==='block'&&pf.p){const on=Online.toggleBlockUid(pf.p.uid);toast(on?'🚫 Jogador bloqueado. As mensagens dele ficam ocultas.':'Jogador desbloqueado.');showProfile(pf.p,false)}
  else if(act==='retry'&&pf.uid)openProfile(pf.uid,pf.retry);
});
$('#avatar').addEventListener('click',()=>openProfile());
$('#avatar').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openProfile()}});

/* ---------- ranking ----------
   ⚠ LIMITAÇÃO: sem Cloud Functions, o cp (e nível, fase, equipamentos) é calculado e enviado pelo próprio cliente; quem editar o
   código ou usar o SDK direto pode publicar valores falsos. As regras só validam formato/limites. Antes de qualquer recompensa
   real ligada ao ranking, valide/recalcule o cp em servidor (Cloud Function ou verificação do save). */
const rkAge=()=>Math.max(0,Math.round((Date.now()-Online.rk.at)/1000));
function rankingShell(){
  return `<button class="buy gem back" data-go="more">‹ Menu</button><h3>🏆 Ranking de poder</h3><div id="rkBox"></div><p class="mini">Top ${BAL.social.rankTop} por poder total. Os números são enviados pelo aparelho de cada jogador e ainda não são verificados por servidor.</p>`;
}
function paintRanking(){
  const box=$('#rkBox');if(!box)return;
  const R=Online.rk,mk=(cls,t)=>{const d=document.createElement('div');d.className=cls;d.textContent=t;return d};
  box.textContent='';
  if(!Online.logged||(!Online.ready&&R.status!=='ok')){
    const d=mk('empty-st',Online.logged?'Conectando à sua conta…':'Entre com sua conta Google para ver o ranking e aparecer nele.');
    if(!Online.logged){const b=document.createElement('button');b.className='buy';b.dataset.c='blue';b.dataset.act='cin';b.textContent='Entrar com Google';b.style.marginTop='10px';d.appendChild(document.createElement('br'));d.appendChild(b)}
    box.appendChild(d);return;
  }
  const exp=!R.at||Date.now()-R.at>=BAL.social.rankCacheMs;
  if(R.status==='idle'||(R.status==='ok'&&exp&&!R.throttled&&!Online._ranked)){Online._ranked=true;setTimeout(()=>{Online._ranked=false;Online.ranking(false)},0)}
  const bar=document.createElement('div');bar.className='rkbar';
  const rb=document.createElement('button');rb.className='buy gem';rb.dataset.act='rkref';rb.textContent='🔄 Atualizar';if(R.status==='loading')rb.classList.add('off');
  const info=document.createElement('span');info.className='mini';
  info.textContent=R.status==='loading'?'Carregando…':R.at?(R.throttled?`Atualizado há ${rkAge()} s — aguarde ${Math.max(1,Math.ceil((BAL.social.rankCacheMs-(Date.now()-R.at))/1000))} s para atualizar de novo.`:`Atualizado há ${rkAge()} s`):'';
  bar.appendChild(rb);bar.appendChild(info);box.appendChild(bar);
  if(R.status==='loading'&&!R.rows.length){box.appendChild(mk('empty-st','⏳ Carregando ranking…'));return}
  if(R.status==='error'){box.appendChild(mk('empty-st',R.err==='offline'?'Sem conexão. Conecte-se para ver o ranking.':'Não foi possível carregar o ranking. Toque em Atualizar para tentar de novo.'));return}
  if(R.status==='ok'&&!R.rows.length){box.appendChild(mk('empty-st','Ainda não há ninguém no ranking. Seu perfil é publicado automaticamente em até 1 minuto — volte e atualize!'));return}
  const list=document.createElement('div');list.className='rk';
  R.rows.forEach((p,i)=>list.appendChild(rankRow(document,p,i+1,Online.myUid,fmt)));
  box.appendChild(list);
  if(R.me&&!R.me.inTop){
    const sep=mk('rkgap','⋯');box.appendChild(sep);
    const me=rankRow(document,{uid:Online.myUid,nick:R.me.nick||S.nick,cls:pubCls(S),lvl:S.lvl,cp:R.me.cp},R.me.rank,Online.myUid,fmt);
    box.appendChild(me);
  }
}
/* ---------- aba Jogadores do chat ---------- */
function playersView(el){
  const note=(txt,btn)=>{
    el.textContent='';
    const w=document.createElement('div');w.className='chnote';
    const i=document.createElement('span');i.textContent='👥';const p=document.createElement('p');p.textContent=txt;
    w.appendChild(i);w.appendChild(p);
    if(btn){const b=document.createElement('button');b.className='buy';b.dataset.go='more';b.textContent=btn;w.appendChild(b)}
    el.appendChild(w);
  };
  if(!Online.logged){note('Entre com sua conta Google (aba Mais) para conversar com outros jogadores','Ir para Mais');return}
  if(!Online.ready){note('Conectando à sua conta…');return}
  el.textContent='';
  const wrap=document.createElement('div');wrap.className='cpl';
  const list=document.createElement('div');list.className='cpm';list.setAttribute('role','log');
  const st=document.createElement('div');st.className='cps';
  const form=document.createElement('form');form.className='cpf';form.autocomplete='off';
  const inp=document.createElement('input');inp.type='text';inp.maxLength=BAL.social.chatMax;inp.placeholder='Mensagem…';inp.setAttribute('aria-label','Mensagem do chat');inp.enterKeyHint='send';
  const btn=document.createElement('button');btn.type='submit';btn.className='cpb';btn.textContent='Enviar';
  form.appendChild(inp);form.appendChild(btn);
  wrap.appendChild(list);wrap.appendChild(st);wrap.appendChild(form);el.appendChild(wrap);
  let flash='',flashT=0,sig='';
  const setFlash=t=>{flash=t;clearTimeout(flashT);if(t)flashT=setTimeout(()=>{flash='';paint(true)},3500);paint(true)};
  function paint(force){
    const C=Online.chat,off=navigator.onLine===false;
    const msgs=C.msgs.filter(m=>!Online.isBlocked(m.uid));
    const s=[C.status,C.err,C.sending,off,flash,msgs.length,msgs.length?msgs[msgs.length-1].id:'',msgs.length?msgs[0].id:''].join('|');
    if(!force&&s===sig)return;sig=s;
    const stick=list.scrollTop+list.clientHeight>=list.scrollHeight-14;
    list.textContent='';
    if(C.status==='error'){
      const d=document.createElement('div');d.className='chnote';const p=document.createElement('p');p.textContent='Não foi possível carregar o chat.';
      const b=document.createElement('button');b.type='button';b.className='buy';b.textContent='Tentar de novo';b.onclick=()=>Online.chatRetry();
      d.appendChild(p);d.appendChild(b);list.appendChild(d);
    }else if(C.status!=='ok'){const d=document.createElement('div');d.className='cpe';d.textContent='⏳ Carregando mensagens…';list.appendChild(d)}
    else if(!msgs.length){const d=document.createElement('div');d.className='cpe';d.textContent='Nenhuma mensagem ainda. Diga olá! 👋';list.appendChild(d)}
    else for(const m of msgs)list.appendChild(msgRow(document,m,m.uid===Online.myUid));
    if(stick)list.scrollTop=list.scrollHeight;
    st.textContent=flash||(off?'Sem conexão — o chat volta quando você estiver online.':C.sending?'Enviando…':'');
    st.className='cps'+(flash||off?' bad':'');
    btn.disabled=C.sending||off;inp.disabled=off;btn.textContent=C.sending?'…':'Enviar';
  }
  list.addEventListener('click',e=>{const n=e.target.closest('.cn');if(n)openProfile(n.dataset.uid,n.textContent)});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const v=inp.value;if(!v.trim())return;
    const r=await Online.sendChat(v);
    if(r.ok){inp.value='';setFlash('');list.scrollTop=list.scrollHeight;return}
    setFlash({long:`Máximo de ${BAL.social.chatMax} caracteres.`,fast:`Calma! Espere ${Math.max(1,Math.ceil((r.waitMs||1000)/1000))} s para enviar de novo.`,repeat:'Você já enviou essa mensagem.',offline:'Sem conexão.',login:'Entre com sua conta para conversar.',rejected:'Mensagem recusada pelo servidor (muito rápida?). Tente de novo em instantes.',error:'Falha ao enviar. Tente de novo.',empty:''}[r.reason]||'Falha ao enviar.');
  });
  const off=Online.sub(()=>paint(false));
  addEventListener('online',()=>paint(true));addEventListener('offline',()=>paint(true));
  paint(true);list.scrollTop=list.scrollHeight;
  return()=>{off();clearTimeout(flashT)};
}
Chat.setPlayersView(playersView);
/* mudanças online: re-renderiza o ranking se estiver aberto */
Online.sub(()=>{if(typeof tab!=='undefined'&&tab==='ranking'){lastSig='';dirty=true}});
