'use strict';
/* ============ ONLINE: perfil público, nick único, ranking e chat global (Firestore) ============
   Usa o SDK que js/cloud.js já carrega (Cloud.net() -> {sdk,db,uid}); sem login tudo aqui fica inerte e o jogo segue offline.
   Coleções: players/{uid} (perfil público), nicks/{chave} (unicidade do nick), chatGlobal/{id} (mensagens). Regras: firestore.rules.

   ⚠ LIMITAÇÃO HONESTA (ranking): não há Cloud Functions (plano Spark). O poder (cp), nível, fase e equipamentos são
   calculados no CLIENTE e enviados por ele; quem editar o código/consultar o Firestore pode publicar números falsos.
   As regras só validam formato e limites. Antes de qualquer recompensa real, o cp tem que ser recalculado/validado em
   servidor (Cloud Function ou verificação do save). Idem para o intervalo de troca de nick (só no cliente). */
const Online=(()=>{
  const C=()=>BAL.social;
  const K_BLOCK='ilhas-astrais-blocked';
  const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  const net=()=>(typeof Cloud!=='undefined'&&Cloud.net())||null;
  const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
  const errCode=e=>String(e&&(e.code||e.message)||e);
  const subs=new Set(); // telas interessadas: chamadas a cada mudança de estado
  const notify=()=>{for(const f of [...subs])try{f()}catch(e){}};

  /* ---------- bloqueados (só neste aparelho) ---------- */
  let blocked=[];try{const b=JSON.parse(ls.get(K_BLOCK));if(Array.isArray(b))blocked=b.filter(x=>typeof x==='string').slice(-C().blockMax)}catch(e){}
  const isBlocked=uid=>blocked.includes(uid);
  function toggleBlockUid(uid){blocked=toggleBlock(blocked,uid);ls.set(K_BLOCK,JSON.stringify(blocked));notify();return isBlocked(uid)}

  /* ---------- perfil próprio: nick + publicação ---------- */
  const mine={uid:null,nick:null,read:false}; // mine.nick = nick que está gravado em players/{uid} (e reservado em nicks/)
  let lastSig='',lastPubAt=0,pubBusy=false,pubP=null;
  const myDoc=()=>profileFromState(heroPower());

  /* reserva o nick numa transação: nicks/{chave} + players/{uid} juntos. Erros: 'nick-taken' | outros (rede/regras) */
  async function claim(nick){
    const n=net();if(!n)throw new Error('offline');
    const {sdk,db,uid}=n,key=nickKey(nick),nref=sdk.doc(db,'nicks',key),pref=sdk.doc(db,'players',uid);
    const data=Object.assign(profileFromState(heroPower(),Object.assign({},S,{nick})),{updatedAt:sdk.serverTimestamp()});
    await sdk.runTransaction(db,async tx=>{
      const ns=await tx.get(nref);
      if(ns.exists()&&ns.data().uid!==uid)throw new Error('nick-taken');
      const ps=await tx.get(pref);
      const oldKey=ps.exists()?ps.data().nickKey:null;
      let oldSnap=null,oldRef=null;
      if(oldKey&&oldKey!==key){oldRef=sdk.doc(db,'nicks',oldKey);oldSnap=await tx.get(oldRef)}
      tx.set(nref,{uid,nick,at:sdk.serverTimestamp()});
      if(oldSnap&&oldSnap.exists()&&oldSnap.data().uid===uid)tx.delete(oldRef);
      if(ps.exists())tx.update(pref,data);else tx.set(pref,data);
    });
    mine.uid=uid;mine.nick=nick;mine.read=true;
  }
  /* lê o perfil gravado (uma vez por sessão) e garante que o nick local está reservado; nick padrão em conflito é trocado sozinho */
  async function ensureMine(){
    const n=net();if(!n)throw new Error('offline');
    if(mine.uid!==n.uid){mine.uid=n.uid;mine.nick=null;mine.read=false}
    if(!mine.read){
      const snap=await n.sdk.getDoc(n.sdk.doc(n.db,'players',n.uid));
      mine.read=true;
      if(snap.exists()){
        const cn=snap.data().nick;
        mine.nick=typeof cn==='string'?cn:null;
        // nick local ainda é o padrão (nunca escolhido) e a nuvem já tem um nick válido: adota o da nuvem
        if(!S.nickAt&&mine.nick&&validateNick(mine.nick).ok&&mine.nick!==S.nick){S.nick=mine.nick;dirty=true;if(typeof save==='function')save();notify()}
      }
    }
    if(mine.nick===S.nick)return;
    for(let tries=0;;tries++){
      try{await claim(S.nick);return}
      catch(e){
        if(String(e&&e.message)!=='nick-taken'||tries>=5)throw e;
        const was=S.nick,chosen=S.nickAt>0;
        S.nick=defaultNick();S.nickAt=0;dirty=true;if(typeof save==='function')save();notify();
        if(chosen&&typeof toast==='function')toast(`O nick "${was}" já está em uso. Seu nick agora é ${S.nick}; troque no perfil.`);
      }
    }
  }
  /* envia o resumo público. force=true ignora o intervalo mínimo (ao esconder/fechar o app), mas só envia se algo mudou */
  function publish(force){
    if(pubP)return pubP;
    const n=net();if(!n||!online())return Promise.resolve(false);
    const doc=myDoc(),sig=JSON.stringify(doc);
    if(sig===lastSig&&mine.nick===S.nick)return Promise.resolve(false);
    if(!force&&Date.now()-lastPubAt<C().publishMinMs)return Promise.resolve(false);
    pubBusy=true;
    pubP=(async()=>{
      try{
        await ensureMine();
        const d2=myDoc();
        await n.sdk.updateDoc(n.sdk.doc(n.db,'players',n.uid),Object.assign({},d2,{updatedAt:n.sdk.serverTimestamp()}));
        lastSig=JSON.stringify(d2);lastPubAt=Date.now();return true;
      }catch(e){lastPubAt=Date.now();return false}
      finally{pubBusy=false;pubP=null}
    })();
    return pubP;
  }
  /* chamado a cada ~5 s por Cloud.touch(): publica se mudou e já passou o intervalo */
  const touch=()=>{if(net())publish(false)};
  const flush=()=>{if(net())publish(true)};

  /* troca de nick (valida, respeita o intervalo, reserva na nuvem se houver login). Retorna {ok,error} */
  async function changeNick(raw){
    const v=validateNick(raw);if(!v.ok)return v;
    if(raw===S.nick)return{ok:true,same:true};
    const cd=canChangeNick(S.nickAt,Date.now());
    if(!cd.ok)return{ok:false,error:`Você poderá trocar o nick de novo em ${fmtWait(cd.waitMs)}.`};
    if(typeof Cloud!=='undefined'&&Cloud.info().logged){
      if(!net())return{ok:false,error:'Conectando à conta… tente de novo em instantes.'};
      if(!online())return{ok:false,error:'Sem conexão. Entre online para trocar o nick da conta.'};
      try{await claim(raw)}
      catch(e){return{ok:false,error:String(e&&e.message)==='nick-taken'?'Esse nick já está em uso.':'Não foi possível reservar o nick agora. Tente de novo.'}}
    }
    S.nick=raw;S.nickAt=Date.now();dirty=true;if(typeof save==='function')save();lastSig='';notify();
    return{ok:true};
  }

  /* ---------- perfis de outros jogadores ---------- */
  const profCache=new Map();
  function cacheProfile(uid,p){profCache.set(uid,{at:Date.now(),p});if(profCache.size>200)profCache.delete(profCache.keys().next().value)}
  async function getProfile(uid){
    const c=profCache.get(uid);if(c&&Date.now()-c.at<C().profileCacheMs)return c.p;
    const n=net();if(!n)throw new Error('login');
    const snap=await n.sdk.getDoc(n.sdk.doc(n.db,'players',uid));
    if(!snap.exists())throw new Error('notfound');
    const p=cleanProfile(snap.data());if(!p)throw new Error('invalid');
    p.uid=uid;cacheProfile(uid,p);return p;
  }

  /* ---------- ranking ---------- */
  const rk={status:'idle',rows:[],me:null,at:0,err:'',throttled:false};
  const rkReset=()=>{rk.status='idle';rk.rows=[];rk.me=null;rk.at=0;rk.err='';rk.throttled=false};
  async function ranking(force){
    const n=net();
    if(!n){rk.status='off';notify();return rk}
    if(rk.status==='loading')return rk;
    const fresh=rk.at&&Date.now()-rk.at<C().rankCacheMs&&rk.status==='ok';
    rk.throttled=false;
    if(fresh){rk.throttled=!!force;notify();return rk}
    if(!online()){rk.status='error';rk.err='offline';notify();return rk}
    rk.status='loading';notify();
    try{
      const {sdk,db}=n,q=sdk.query(sdk.collection(db,'players'),sdk.orderBy('cp','desc'),sdk.limit(C().rankTop));
      const ss=await sdk.getDocs(q);
      const rows=[];
      ss.forEach(d=>{const p=cleanProfile(d.data());if(p){p.uid=d.id;rows.push(p);cacheProfile(d.id,p)}});
      rk.rows=rows;rk.at=Date.now();rk.status='ok';rk.err='';rk.me=null;
      const i=rows.findIndex(r=>r.uid===n.uid);
      if(i>=0)rk.me={rank:i+1,inTop:true};
      else if(mine.nick){ // fora do top 50: 1 consulta de contagem (barata); se falhar, omite
        try{
          const cnt=await sdk.getCountFromServer(sdk.query(sdk.collection(db,'players'),sdk.where('cp','>',myDoc().cp)));
          rk.me={rank:cnt.data().count+1,inTop:false,cp:myDoc().cp,nick:S.nick};
        }catch(e){}
      }
    }catch(e){rk.status='error';rk.err=errCode(e)}
    notify();return rk;
  }

  /* ---------- chat global ---------- */
  const chat={msgs:[],status:'idle',unsub:null,seen:false,sending:false,err:''};
  const gate={lastAt:0,lastText:null};
  function chatEval(){
    const want=!!net()&&chat.seen&&!(typeof document!=='undefined'&&document.hidden);
    if(want&&!chat.unsub)chatStart();else if(!want&&chat.unsub)chatStop();
  }
  function chatStart(){
    const n=net();if(!n)return;
    const {sdk,db}=n;
    chat.status='loading';chat.err='';
    try{
      const q=sdk.query(sdk.collection(db,'chatGlobal'),sdk.orderBy('ts','desc'),sdk.limit(C().chatLoad));
      chat.unsub=sdk.onSnapshot(q,ss=>{
        const out=[];
        ss.forEach(d=>{const x=d.data({serverTimestamps:'estimate'});const m=cleanMsg(d.id,Object.assign({},x,{ts:x.ts&&x.ts.toMillis?x.ts.toMillis():Date.now()}));if(m)out.push(m)});
        out.sort((a,b)=>a.ts-b.ts||(a.id<b.id?-1:1));
        chat.msgs=out;chat.status='ok';chat.err='';notify();
      },e=>{chat.status='error';chat.err=errCode(e);if(chat.unsub){try{chat.unsub()}catch(x){}}chat.unsub=null;notify()});
    }catch(e){chat.status='error';chat.err=errCode(e);chat.unsub=null;notify()}
    notify();
  }
  function chatStop(){if(chat.unsub){try{chat.unsub()}catch(e){}}chat.unsub=null;if(chat.status==='loading'||chat.status==='ok')chat.status='idle';notify()}
  /* reconectar à mão (botão "Tentar de novo") */
  const chatRetry=()=>{chat.status='idle';chat.err='';if(chat.unsub)chatStop();chatEval();notify()};
  /* envia uma mensagem. Retorna {ok} ou {ok:false,reason:'login'|'offline'|'empty'|'long'|'fast'|'repeat'|'rejected'|'error',waitMs?} */
  async function sendChat(raw){
    const n=net();if(!n)return{ok:false,reason:'login'};
    if(!online())return{ok:false,reason:'offline'};
    if(chat.sending)return{ok:false,reason:'fast',waitMs:500};
    const g=chatGate(gate,raw,Date.now());if(!g.ok)return g;
    chat.sending=true;gate.lastAt=Date.now();notify();
    try{
      await ensureMine();
      await publish(true); // mantém lvl/cls/cp em dia (ignora o intervalo) — o nick da mensagem tem que ser igual ao de players/{uid}
      const {sdk,db,uid}=n,b=sdk.writeBatch(db),mref=sdk.doc(sdk.collection(db,'chatGlobal'));
      b.set(mref,{uid,nick:S.nick,cls:S.cls||'',lvl:S.lvl,text:g.text,ts:sdk.serverTimestamp()});
      b.update(sdk.doc(db,'players',uid),{lastChat:sdk.serverTimestamp()});
      await b.commit();
      gate.lastText=g.text;chat.err='';chat.sending=false;notify();return{ok:true};
    }catch(e){
      chat.sending=false;notify();
      const c=errCode(e);
      return{ok:false,reason:/permission/.test(c)?'rejected':online()?'error':'offline'};
    }
  }
  const chatSeen=()=>{chat.seen=true;chatEval()};

  /* ---------- ligações ---------- */
  function onAuth(u){
    mine.uid=null;mine.nick=null;mine.read=false;lastSig='';lastPubAt=0;pubP=null;
    rkReset();profCache.clear();
    if(!u){chatStop();chat.msgs=[];chat.status='idle'}
    else{chatEval();setTimeout(()=>{if(net())publish(true)},800)}
    if(typeof Chat!=='undefined')Chat.refreshPlayers();
    notify();
  }
  if(typeof Cloud!=='undefined')Cloud.onAuth(onAuth);
  if(typeof document!=='undefined'&&document.addEventListener){
    document.addEventListener('visibilitychange',()=>{chatEval();if(document.hidden)flush()});
    if(typeof addEventListener==='function'){
      addEventListener('pagehide',flush);
      addEventListener('online',()=>{chatEval();publish(false)});
    }
  }
  if(typeof Chat!=='undefined')Chat.onTab(t=>{if(t==='players')chatSeen()});

  return{
    touch,flush,publish,changeNick,getProfile,ranking,rk,chat,gate,
    sendChat,chatRetry,chatSeen,isBlocked,toggleBlockUid,
    sub(f){subs.add(f);return()=>subs.delete(f)},
    get ready(){return !!net()},
    get logged(){return typeof Cloud!=='undefined'&&Cloud.info().logged},
    get myUid(){const n=net();return n?n.uid:''}
  };
})();
