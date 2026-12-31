'use strict';
/* ============ Chat (tela idle) ============
   Duas abas: "Batalha" (log local do combate, não vai para o save) e "Jogadores" (chat entre jogadores).

   PONTOS DE INTEGRAÇÃO (a próxima leva liga o chat real):
   - Chat.battle(html, kind)   adiciona uma linha ao log de batalha. html é confiável (montado pelo jogo).
                               kind: kill | boss | drop | skill | stage | death | lvl | info (só muda a cor/ícone via CSS).
                               Linhas idênticas e consecutivas viram uma só com contador (×N). Máx. BAL.chat.max linhas.
   - Chat.setPlayersView(fn)   troca o conteúdo da aba Jogadores. fn(el) recebe o contêiner (#chPlayers) e desenha dentro dele;
                               pode devolver uma função de limpeza, chamada antes da próxima troca. fn=null volta ao aviso padrão.
                               A view é re-renderizada ao abrir a aba e em Chat.refreshPlayers() (chame quando o login mudar).
   - Chat.refreshPlayers()     re-renderiza a aba Jogadores.
   - Chat.onTab(fn)            fn('battle'|'players') quando o usuário troca de aba (ex.: assinar/cancelar o listener do Firestore).
   Sem login o padrão mostra o aviso "Entre com sua conta Google (aba Mais)...". */
const Chat=(()=>{
  const MAX=()=>(typeof BAL!=='undefined'&&BAL.chat&&BAL.chat.max)||80;
  let tab='battle',open=true,viewFn=null,viewCleanup=null,tabCb=null,last=null,lastKey='',lastN=0;
  const root=()=>$('#chat'),bl=()=>$('#chBattle'),pl=()=>$('#chPlayers');
  const two=n=>String(n).padStart(2,'0');
  const hhmm=()=>{const d=new Date();return two(d.getHours())+':'+two(d.getMinutes())};
  /* aviso padrão da aba Jogadores (sem conta). O botão leva à aba Mais, onde fica o login. */
  function defaultPlayers(el){
    el.innerHTML='<div class="chnote"><span>👥</span><p>Entre com sua conta Google (botão ☰ no topo) para conversar com outros jogadores</p><button class="buy" data-go="more">Abrir menu</button></div>';
  }
  function renderPlayers(){
    const el=pl();if(!el)return;
    if(typeof viewCleanup==='function'){try{viewCleanup()}catch(e){}}
    viewCleanup=null;el.innerHTML='';
    try{const r=(viewFn||defaultPlayers)(el);if(typeof r==='function')viewCleanup=r}catch(e){defaultPlayers(el)}
  }
  function paint(){
    const r=root();if(!r)return;
    r.classList.toggle('shut',!open);r.classList.toggle('pl',tab==='players');
    r.querySelectorAll('[data-ct]').forEach(b=>{const on=b.dataset.ct===tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
    bl().hidden=tab!=='battle';pl().hidden=tab!=='players';
    const t=r.querySelector('.chtog');t.textContent=open?'▾':'▴';t.setAttribute('aria-expanded',open);
  }
  function setTab(t){
    if(t===tab&&open)return;
    tab=t;open=true;paint();
    if(t==='players')renderPlayers();else{const e=bl();e.scrollTop=e.scrollHeight}
    if(tabCb)tabCb(t);
  }
  function battle(html,kind){
    const el=bl();if(!el)return;
    kind=kind||'info';
    const key=kind+'|'+html;
    if(last&&key===lastKey){ // linha igual à anterior: só incrementa o contador
      lastN++;let c=last.querySelector('.cc');
      if(!c){c=document.createElement('i');c.className='cc';last.appendChild(c)}
      c.textContent='×'+lastN;return;
    }
    const stick=el.scrollTop+el.clientHeight>=el.scrollHeight-10; // só acompanha se o usuário já estava no fim
    const row=document.createElement('div');row.className='cl k-'+kind;
    row.innerHTML='<time>'+hhmm()+'</time><span class="ct">'+html+'</span>';
    el.appendChild(row);last=row;lastKey=key;lastN=1;
    while(el.childElementCount>MAX())el.firstElementChild.remove();
    if(stick&&open&&tab==='battle')el.scrollTop=el.scrollHeight;
  }
  function init(){
    const r=root();if(!r)return;
    r.addEventListener('click',e=>{
      const b=e.target.closest('[data-ct]');if(b){setTab(b.dataset.ct);return}
      if(e.target.closest('.chtog')){open=!open;paint();if(open&&tab==='battle'){const l=bl();l.scrollTop=l.scrollHeight}}
    });
    const mq=matchMedia('(max-height:700px)'),hs=()=>{const C=BAL.chat;r.style.setProperty('--chatH',(mq.matches?C.heightSmallPx:C.heightPx)+'px')};
    hs();if(mq.addEventListener)mq.addEventListener('change',hs);
    paint();renderPlayers();
  }
  const api={
    battle,
    setPlayersView(fn){viewFn=typeof fn==='function'?fn:null;renderPlayers()},
    refreshPlayers:renderPlayers,
    onTab(fn){tabCb=typeof fn==='function'?fn:null},
    get tab(){return tab},
    get lines(){const e=bl();return e?e.childElementCount:0}
  };
  if(typeof document!=='undefined'&&document.querySelector&&$('#chat'))init();
  return api;
})();
