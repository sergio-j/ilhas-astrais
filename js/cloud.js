'use strict';
/* ============ NUVEM (opcional): login Google + save em Firestore ============
   O jogo funciona 100% offline; nada aqui roda até o usuário tocar em Entrar ou já existir sessão
   salva em localStorage 'ilhas-astrais-cloud'. O SDK do Firebase é carregado por import() sob demanda.
   Guarda só uid, nome e foto (para exibir). Decisões usam `rev` (contador), nunca o relógio do cliente. */
const Cloud=(()=>{
  const CFG={apiKey:'AIzaSyANlV97nrQ8iemrPFzjCUT5zxBJupSTknw',authDomain:'ilhas-astrais.web.app',projectId:'ilhas-astrais',storageBucket:'ilhas-astrais.firebasestorage.app',messagingSenderId:'39149547862',appId:'1:39149547862:web:aaab1fffb524a5469726f7'};
  const SDK='https://www.gstatic.com/firebasejs/10.14.1/';
  const K='ilhas-astrais-cloud',KRD='ilhas-astrais-redirect',KDEV='ilhas-astrais-dev',KBK='ilhas-astrais-backup-';
  const DEBOUNCE=30000,MINGAP=20000;

  /* ---- lógica pura (testável sem rede) ----
     local: {lvl,stage,best,empty}; cloud: null | {rev,dev,data,lvl,stage}
     flags: {dev, baseRev (última rev sincronizada, null se nunca), dirty (alterações não enviadas), same (dados iguais), mode:'login'|'resume'|'push'}
     retorna 'noop' | 'upload' | 'adopt' | 'conflict' */
  function decide(local,cloud,flags){
    flags=flags||{};local=local||{};
    if(!cloud)return local.empty?'noop':'upload';
    if(flags.same)return 'noop';
    if(local.empty)return 'adopt';
    const mode=flags.mode||'login';
    if(mode==='login')return 'conflict';
    const base=flags.baseRev==null?-1:flags.baseRev;
    const other=cloud.dev!==flags.dev;
    if(cloud.rev>base&&other)return flags.dirty?'conflict':'adopt'; // outro aparelho avançou
    if(mode==='push')return 'upload'; // nuvem é a nossa última versão: pode gravar
    return flags.dirty?'upload':'noop';
  }
  const summarize=s=>{s=s||{};return{lvl:s.lvl|0||1,stage:s.stage|0||1,best:s.best|0||1,empty:(s.lvl|0||1)<=1&&(s.stage|0||1)<=1&&(s.best|0||1)<=1&&!(s.inv&&s.inv.length)&&!(s.total>0)&&!(s.items&&Object.keys(s.items).some(k=>k!=='weapon'))}};
  const sigOf=s=>{const c=Object.assign({},s);delete c.last;return JSON.stringify(c)};

  /* ---- estado ---- */
  const authCbs=[];
  const fireAuth=()=>{for(const f of authCbs)try{f(user?{uid:user.uid}:null)}catch(e){}};
  let H=null,sdk=null,sdkP=null,auth=null,db=null,user=null,rec=null,dirty=false,sig='',timer=0,lastPush=0,busy=false,pending=null,synced=false,hookedVis=false;
  const st={state:'off',at:0};
  const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
  const devId=()=>{let d=ls.get(KDEV);if(!d){d=(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)).slice(0,16);ls.set(KDEV,d)}return d};
  const loadRec=()=>{try{return JSON.parse(ls.get(K))||null}catch(e){return null}};
  const saveRec=()=>{if(rec)ls.set(K,JSON.stringify(rec))};
  const setSt=(s)=>{st.state=s;if(s==='idle')st.at=Date.now();if(H&&H.onStatus)try{H.onStatus(info())}catch(e){}};
  const info=()=>({state:st.state,at:st.at,logged:!!user||!!(rec&&rec.uid),name:rec&&rec.name||'',photo:rec&&rec.photo||'',revKnown:rec&&rec.rev});
  const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;

  function load(){
    if(sdk)return Promise.resolve(sdk);
    if(sdkP)return sdkP;
    sdkP=Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-firestore.js')]).then(([a,b,c])=>{
      const app=a.initializeApp(CFG);
      auth=b.getAuth(app);db=c.getFirestore(app);
      sdk=Object.assign({},a,b,c);return sdk;
    }).catch(e=>{sdkP=null;throw e});
    return sdkP;
  }

  function backup(raw){ls.set(KBK+Date.now(),raw);for(const k of keys())if(k!==latestBk())ls.del(k)}
  function keys(){const o=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.indexOf(KBK)===0)o.push(k)}}catch(e){}return o}
  function latestBk(){return keys().sort().pop()}

  const snapshot=()=>{const s=H.getState();return{raw:JSON.stringify(s),obj:s}};
  function applyCloud(c,why){
    let obj;try{obj=JSON.parse(c.data)}catch(e){H.toast('Dados da nuvem inválidos.');return false}
    try{backup(snapshot().raw)}catch(e){}
    H.apply(obj);
    rec.rev=c.rev;saveRec();sig=sigOf(H.getState());dirty=false;
    if(why)H.toast(why);
    return true;
  }

  async function readDoc(){
    const r=await sdk.getDoc(sdk.doc(db,'saves',user.uid));
    return r.exists()?r.data():null;
  }
  const mkCloud=d=>d?{rev:d.rev|0,dev:d.dev,data:d.data,lvl:d.lvl,stage:d.stage}:null;

  async function upload(force){
    if(busy)return;busy=true;setSt('sending');
    try{
      const {raw,obj}=snapshot(),sm=summarize(obj),dev=devId(),ref=sdk.doc(db,'saves',user.uid),base=rec.rev==null?-1:rec.rev;
      let res=await sdk.runTransaction(db,async tx=>{
        const snap=await tx.get(ref),cur=snap.exists()?snap.data():null;
        if(cur&&!force&&(cur.rev|0)>base&&cur.dev!==dev)return{conflict:cur};
        const rev=(cur?cur.rev|0:0)+1;
        tx.set(ref,{data:raw,rev,dev,savedAt:sdk.serverTimestamp(),v:obj.v|0,lvl:sm.lvl,stage:sm.stage});
        return{rev};
      });
      if(res.conflict){busy=false;setSt('idle');return resolve(mkCloud(res.conflict),'push')}
      rec.rev=res.rev;saveRec();sig=sigOf(obj);dirty=false;lastPush=Date.now();setSt('idle');
    }catch(e){setSt(online()?'error':'offline');schedule(MINGAP*2)}
    busy=false;
  }

  /* aplica a decisão para (cloud, mode) */
  function resolve(cloud,mode){
    const {raw,obj}=snapshot(),loc=summarize(obj);
    const same=!!cloud&&cloud.data===raw||(!!cloud&&(()=>{try{return sigOf(JSON.parse(cloud.data))===sigOf(obj)}catch(e){return false}})());
    const d=decide(loc,cloud,{dev:devId(),baseRev:rec.rev,dirty,same,mode});
    if(d==='noop'){if(cloud){rec.rev=cloud.rev;saveRec()}dirty=false;setSt('idle');return Promise.resolve(d)}
    if(d==='adopt'){applyCloud(cloud,mode==='login'?'Progresso carregado da nuvem':'Progresso atualizado da nuvem');setSt('idle');return Promise.resolve(d)}
    if(d==='upload')return upload(mode==='login'&&!cloud).then(()=>d);
    pending=cloud;askConflict(cloud,loc);setSt('idle');return Promise.resolve(d);
  }

  function askConflict(cloud,loc){
    H.modal(`<h3>☁️ Qual progresso manter?</h3><div class="card" style="text-align:left"><div class="tx"><b>Nuvem</b><span>Nv ${cloud.lvl||'?'} · Fase ${cloud.stage||'?'}</span></div><button class="buy" onclick="Cloud.choose('cloud')">Usar nuvem</button></div><div class="card" style="text-align:left"><div class="tx"><b>Este aparelho</b><span>Nv ${loc.lvl} · Fase ${loc.stage}</span></div><button class="buy" onclick="Cloud.choose('local')">Usar este</button></div><p class="mini">O progresso descartado fica guardado como cópia de segurança neste aparelho.</p>`);
  }
  async function choose(w){
    const c=pending;pending=null;H.closeModal();if(!c||!user)return;
    if(w==='cloud')applyCloud(c,'Progresso carregado da nuvem');
    else{
      try{ls.set(KBK+Date.now(),c.data);for(const k of keys())if(k!==latestBk())ls.del(k)}catch(e){}
      rec.rev=c.rev;saveRec();await upload(true);
    }
    setSt(st.state==='sending'?'idle':st.state);
  }

  async function sync(mode){
    if(!user||!sdk)return;
    if(!online()){setSt('offline');return}
    setSt('sending');
    try{const c=mkCloud(await readDoc());await resolve(c,mode)}catch(e){setSt(online()?'error':'offline')}
  }

  function schedule(ms){
    if(!user||timer)return;
    const wait=Math.max(ms==null?DEBOUNCE:ms,MINGAP-(Date.now()-lastPush),0);
    timer=setTimeout(()=>{timer=0;if(dirty&&user&&!pending)push()},wait);
  }
  async function push(){
    if(!user||!sdk||pending)return;
    if(!online()){setSt('offline');return}
    const {obj}=snapshot();if(summarize(obj).empty&&rec.rev==null)return;
    try{const c=mkCloud(await readDoc());
      // rev da nuvem avançou por outro aparelho? deixa o decide() mandar
      await resolve(c,'push');
    }catch(e){setSt(online()?'error':'offline')}
  }
  /* chamado pelo jogo a cada save local (barato): detecta mudança e agenda envio */
  function touch(){
    if(!user||!H)return;
    const s=sigOf(H.getState());
    if(s!==sig){sig=s;dirty=true;schedule()}
    if(typeof Online!=='undefined')Online.touch(); // perfil público: debounce próprio (>= 60 s) em js/online.js
  }
  function onVis(){
    if(document.hidden){touch();if(dirty)push()}
    else if(user&&sdk)sync('resume');
  }

  function bind(){
    if(hookedVis)return;hookedVis=true;
    document.addEventListener('visibilitychange',onVis);
    if(typeof addEventListener==='function')addEventListener('pagehide',()=>{touch();if(dirty)push()});if(typeof addEventListener==='function')addEventListener('online',()=>{if(user)sync('resume')});
  }

  async function attach(){
    await load();
    const sf=sdk;
    await sf.setPersistence(auth,sf.browserLocalPersistence).catch(()=>{});
    sf.onAuthStateChanged(auth,u=>{
      if(u){
        user=u;const first=!rec||rec.uid!==u.uid;
        if(first)rec={uid:u.uid,rev:null};
        rec.name=u.displayName||'';rec.photo=u.photoURL||'';saveRec();
        sig=sigOf(H.getState());bind();
        sync(first||rec.rev==null?'login':'resume');
        fireAuth();
      }else{user=null;if(rec&&H)setSt('off');fireAuth()}
    });
    // volta do login por redirecionamento (celular): sem isto a volta do Google caía no jogo sem entrar
    sf.getRedirectResult(auth).then(()=>ls.del(KRD)).catch(e=>{ls.del(KRD);H&&H.toast('Não foi possível concluir o login'+(e&&e.code?' ('+e.code+')':'')+'. Tente de novo.');setSt(user?'idle':'off')});
  }
  const touchDevice=()=>{try{return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches)}catch(e){return false}};

  async function signIn(){
    if(!H)return;
    try{
      setSt('sending');await attach().catch(e=>{throw e});
      const p=new sdk.GoogleAuthProvider();
      try{
        if(touchDevice()){ls.set(KRD,'1');await sdk.signInWithRedirect(auth,p);return} // celular: popup falha (tela branca); vai direto por redirecionamento
        await sdk.signInWithPopup(auth,p)
      }catch(e){
        if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'))await sdk.signInWithRedirect(auth,p);
        else if(e&&(e.code==='auth/popup-closed-by-user'||e.code==='auth/cancelled-popup-request')){setSt(user?'idle':'off')}
        else throw e;
      }
    }catch(e){
      setSt('off');H.toast(online()?'Não foi possível entrar. Tente de novo.':'Sem conexão — entre quando estiver online.');
    }
  }
  async function signOut(){
    try{if(sdk)await sdk.signOut(auth)}catch(e){}
    user=null;rec=null;ls.del(K);dirty=false;pending=null;setSt('off');fireAuth();H&&H.toast('Você saiu da conta. O progresso continua neste aparelho.');
  }
  function syncNow(){if(!user||!sdk){return}if(pending)return;if(dirty)push();else sync('resume')}

  /* init: h={getState,apply,toast,modal,closeModal,onStatus}. Só carrega o SDK se já houver sessão salva. */
  function init(h){
    H=h;rec=loadRec();
    if(rec&&rec.uid){setSt('idle');st.at=0;setTimeout(()=>attach().catch(()=>setSt(online()?'error':'offline')),1500)}
    else if(ls.get(KRD)){setSt('sending');attach().catch(()=>{ls.del(KRD);setSt(online()?'error':'offline')})} // acabou de voltar do login do Google
  }
  /* acesso do módulo online (js/online.js): {sdk,db,uid} só com sessão ativa e SDK carregado; senão null */
  const net=()=>user&&sdk&&db?{sdk,db,uid:user.uid}:null;
  const onAuth=f=>{if(typeof f==='function')authCbs.push(f)};
  return{init,net,onAuth,decide,summarize,sigOf,signIn,signOut,syncNow,touch,choose,info,_st:st};
})();
