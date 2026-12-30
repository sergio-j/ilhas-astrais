'use strict';
/* ============ SOCIAL: partes PURAS (sem DOM, sem rede) ============
   Nick, filtro de palavrões, limites de taxa do chat, lista de bloqueados, escape e o resumo público do perfil.
   Tudo aqui é testado em tests/social.test.js. A parte com Firestore está em js/online.js e a de telas em js/social-ui.js.
   Regra de ouro: texto vindo de OUTROS jogadores só entra no DOM com textContent; esc() existe só para o texto
   que o próprio jogo monta em HTML (ex.: o seu próprio nick dentro de um modal). */

/* ---- texto ---- */
const esc=s=>String(s==null?'':s).replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
/* minúsculas e sem acento */
const foldText=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/* chave única do nick na nuvem: minúsculas, sem acento, espaço vira _ (ex.: "João Silva" -> "joao_silva") */
const nickKey=n=>foldText(n).replace(/ /g,'_');

/* ---- filtro de palavrões (lista em BAL.badWords) ---- */
const LEET={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','!':'i','+':'t'};
/* um termo (sem espaços): tolera leetspeak simples (p0rr4, c4r4lh0), letras repetidas (puuuta) e dígitos soltos (puta123) */
function badToken(tok){
  const f=foldText(tok);if(!f)return false;
  const vs=new Set([f.replace(/[01345,78@$!+]/g,c=>LEET[c]||c).replace(/[^a-z]/g,''),f.replace(/[^a-z]/g,'')]);
  const hit=(v,w)=>w.length>=5?v.includes(w):v===w;
  for(const v of vs){
    if(!v)continue;
    const col=v.replace(/(.)\1+/g,'$1'); // "puuuta" -> "puta"; só vale se o termo realmente tinha letras repetidas
    for(const w of BAL.badWords){
      if(hit(v,w))return true;
      if(col!==v&&hit(col,w.replace(/(.)\1+/g,'$1')))return true;
    }
  }
  return false;
}
const hasBad=s=>{const m=String(s==null?'':s).match(/[\p{L}\p{N}@$!+]+/gu)||[];return m.some(badToken)||badToken(m.join(''))};
/* troca cada termo impróprio por *** (o resto da frase fica igual) */
const filterText=s=>String(s==null?'':s).replace(/[\p{L}\p{N}@$!+]+/gu,t=>{if(!badToken(t))return t;const m=t.match(/[!+$@]+$/);return '***'+(m&&m[0].length<t.length?m[0]:'')});

/* ---- nick ---- */
const NICK_RE=/^[\p{L}0-9_-]+(?: [\p{L}0-9_-]+)*$/u; // letras (com acento), números, _ e -, espaço simples só entre termos
/* {ok,nick,error}. Não faz trim: espaço no começo/fim é erro (a tela mostra a mensagem). */
function validateNick(n){
  const N=BAL.nick;
  if(typeof n!=='string')return{ok:false,error:'Escolha um nick.'};
  const len=[...n].length;
  if(len<N.min)return{ok:false,error:`O nick precisa de ${N.min} a ${N.max} caracteres.`};
  if(len>N.max)return{ok:false,error:`O nick precisa de ${N.min} a ${N.max} caracteres.`};
  if(n!==n.trim())return{ok:false,error:'Sem espaço no começo ou no fim.'};
  if(/ {2}/.test(n))return{ok:false,error:'Use só um espaço entre as palavras.'};
  if(!NICK_RE.test(n))return{ok:false,error:'Use só letras, números, espaço, _ e -.'};
  if(hasBad(n))return{ok:false,error:'Esse nick não é permitido.'};
  return{ok:true,nick:n};
}
/* nick padrão: prefixo + dígitos (usa Math.random para não consumir o RNG semeado do combate) */
const defaultNick=()=>{const N=BAL.nick;let d='';for(let i=0;i<N.digits;i++)d+=Math.floor(Math.random()*10);return N.prefix+d};
/* limite de troca: lastAt = instante da última troca (0 = nunca trocou) */
function canChangeNick(lastAt,now){
  const w=(lastAt||0)+BAL.nick.changeMs-now;
  return w>0&&lastAt>0?{ok:false,waitMs:w}:{ok:true,waitMs:0};
}
function fmtWait(ms){
  const m=Math.ceil(ms/60000);if(m<60)return m+' min';
  const h=Math.floor(m/60),r=m%60;return h+' h'+(r?' '+r+' min':'');
}

/* ---- chat: anti-spam do cliente ----
   gate: {lastAt,lastText}. Devolve {ok,text,reason,waitMs}. A regra do servidor (firestore.rules) repete o intervalo por jogador. */
function chatGate(gate,raw,now){
  const C=BAL.social;
  const text=String(raw==null?'':raw).replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
  if(!text)return{ok:false,reason:'empty'};
  if([...text].length>C.chatMax)return{ok:false,reason:'long'};
  const gap=now-(gate.lastAt||0);
  if(gap<C.chatMinGapMs)return{ok:false,reason:'fast',waitMs:C.chatMinGapMs-gap};
  const out=filterText(text); // lastText guarda o texto já filtrado: compara com o filtrado
  if(gate.lastText!=null&&foldText(gate.lastText)===foldText(out))return{ok:false,reason:'repeat'};
  return{ok:true,text:out};
}

/* ---- jogadores bloqueados (lista de uids; fica só neste aparelho (armazenamento local, fora do save na nuvem)) ---- */
function toggleBlock(list,uid){
  list=Array.isArray(list)?list.filter(x=>typeof x==='string'):[];
  if(typeof uid!=='string'||!uid||uid.length>128)return list;
  const i=list.indexOf(uid);
  if(i>=0){list.splice(i,1);return list}
  list.push(uid);
  while(list.length>BAL.social.blockMax)list.shift();
  return list;
}

/* ---- perfil público ---- */
/* limpa um item vindo da nuvem: só chaves conhecidas, números finitos, raridade/tipo válidos */
function cleanPubItem(k,it){
  if(!it||typeof it!=='object'||!SLOT[k]||!BAL.slots.active.includes(k))return null;
  const t=TYPE[it.t]&&TYPE[it.t].slot===k?it.t:null;if(!t)return null;
  const st={};
  if(it.st&&typeof it.st==='object')for(const a of STATO){const v=+it.st[a];if(Number.isFinite(v)&&v>0)st[a]=Math.min(v,1e15)}
  const r=Math.floor(+it.r),lv=Math.floor(+it.lv),e=Math.floor(+it.e||0);
  return{t,r:Number.isFinite(r)?Math.min(RAR.length-1,Math.max(0,r)):0,lv:Number.isFinite(lv)?Math.min(9999,Math.max(1,lv)):1,e:Number.isFinite(e)?Math.min(1e5,Math.max(0,e)):0,st};
}
/* ícone/nome de exibição de um id público de classe ('hunter' / 'hunter2'); '' se inválido */
const pubIcon=v=>{const c=parsePubCls(v);return c?clsIcon(c.cls,c.tier):''};
const pubName=v=>{const c=parsePubCls(v);return c?clsName(c.cls,c.tier):''};
/* limpa um documento players/{uid} inteiro (qualquer lixo vira null ou valores padrão) */
function cleanProfile(d){
  if(!d||typeof d!=='object')return null;
  const nk=validateNick(typeof d.nick==='string'?d.nick:'');
  const ci=(v,lo,hi)=>{v=Math.floor(+v);return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):lo};
  const p={nick:nk.ok?d.nick:'Jogador',cls:parsePubCls(d.cls)?d.cls:'',evo:ci(d.evo,0,2),lvl:ci(d.lvl,1,BAL.xp.maxLv),stage:ci(d.stage,1,99999),cp:ci(d.cp,0,BAL.social.cpMax),equip:{}};
  if(d.equip&&typeof d.equip==='object')for(const k of SLOTS.map(s=>s.k)){const it=cleanPubItem(k,d.equip[k]);if(it)p.equip[k]=it}
  return p;
}
/* resumo público do estado s (padrão: S) + poder cp. NÃO inclui e-mail, nome nem foto da conta. */
function profileFromState(cp,s){
  s=s||S;const eq={};
  for(const sl of SLOTS){
    const it=s.items[sl.k];if(!it)continue;
    const m=itemM(it),st={};
    for(const a of STATO)if(it.st[a]>0)st[a]=Math.round(it.st[a]*m*1e6)/1e6;
    eq[sl.k]={t:it.t,r:it.r,lv:it.lv,e:s.enh[sl.k]||0,st};
  }
  return{nick:s.nick,nickKey:nickKey(s.nick),cls:pubCls(s),evo:evoIdxOf(s),lvl:s.lvl,stage:s.best,cp:Math.min(BAL.social.cpMax,Math.max(0,Math.round(cp))),equip:eq};
}
/* mensagem do chat global vinda da nuvem -> objeto seguro (ou null). Todo texto de saída é só para textContent. */
function cleanMsg(id,d){
  if(!d||typeof d!=='object'||typeof d.uid!=='string'||!d.uid||d.uid.length>128||typeof d.text!=='string')return null;
  const text=filterText(d.text.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,BAL.social.chatMax));
  if(!text)return null;
  const lvl=Math.floor(+d.lvl);
  return{id:String(id),uid:d.uid,nick:typeof d.nick==='string'&&validateNick(d.nick).ok?d.nick:'Jogador',cls:parsePubCls(d.cls)?d.cls:'',lvl:Number.isFinite(lvl)?Math.min(BAL.xp.maxLv,Math.max(1,lvl)):1,text,ts:Number.isFinite(+d.ts)?+d.ts:0};
}
/* hora curta (HH:MM) de um instante em ms */
const hhmm=ms=>{const d=new Date(ms),z=n=>String(n).padStart(2,'0');return z(d.getHours())+':'+z(d.getMinutes())};
/* ---- construtores de linhas de DOM (recebem o "document" para serem testáveis). SÓ textContent: nunca innerHTML com dado de jogador ---- */
function msgRow(doc,m,own){
  const row=doc.createElement('div');row.className='cl cm'+(own?' own':'');
  const t=doc.createElement('time');t.textContent=m.ts?hhmm(m.ts):'';
  const n=doc.createElement('button');n.type='button';n.className='cn';n.textContent=m.nick;n.dataset.uid=m.uid;n.title='Ver perfil';
  const lv=doc.createElement('i');lv.className='cnl';lv.textContent=(pubIcon(m.cls)?pubIcon(m.cls)+' ':'')+'Nv '+m.lvl;
  const tx=doc.createElement('span');tx.className='ct';tx.textContent=m.text;
  const head=doc.createElement('span');head.className='ch';
  head.appendChild(n);head.appendChild(lv);
  row.appendChild(t);row.appendChild(head);row.appendChild(tx);
  return row;
}
/* linha do ranking: p = perfil limpo (com uid), rank = posição (1..N), mineUid = uid do jogador atual */
function rankRow(doc,p,rank,mineUid,fmtN){
  const r=doc.createElement('div');r.className='rkr'+(p.uid===mineUid?' me':'')+(rank<=3?' top'+rank:'');
  r.setAttribute('role','button');r.tabIndex=0;r.dataset.act='prof';r.dataset.arg=p.uid;
  const mk=(c,t)=>{const s=doc.createElement('span');s.className=c;s.textContent=t;return s};
  r.appendChild(mk('rkn',rank===1?'🥇':rank===2?'🥈':rank===3?'🥉':String(rank)));
  r.appendChild(mk('rkc',pubIcon(p.cls)||'✨'));
  r.appendChild(mk('rkname',p.nick));
  r.appendChild(mk('rkl','Nv '+p.lvl));
  r.appendChild(mk('rkp','⚔ '+(fmtN?fmtN(p.cp):String(p.cp))));
  return r;
}
