'use strict';
/* ============ PERSISTÊNCIA TROCÁVEL ============
   Todo acesso a localStorage do jogo passa por aqui. Interface:
     load()        -> objeto salvo (ou null). Pode devolver Promise (versão online); o boot dá await.
     save(state)   -> grava o estado (fire-and-forget; pode devolver Promise).
     clock()       -> "agora" em ms. Local: Date.now(). Online: tempo do SERVIDOR (anti-trapaça no offline).
   Extras (opcionais): clear() apaga o save; flag(nome) lê um interruptor de depuração.
   Para trocar por Firebase veja a seção "Persistência online" do README: basta atribuir outra
   implementação com essa interface a `storage` antes de js/state.js rodar (ou em boot). */
const STORAGE_KEY='ilhas-astrais-v1';
const STORAGE_OLD_KEYS=['reino-dos-esporos-v3']; // saves do nome antigo são migrados na carga
const localStore={
  load(){
    try{
      let r=localStorage.getItem(STORAGE_KEY);
      if(!r)for(const k of STORAGE_OLD_KEYS){r=localStorage.getItem(k);if(r)break}
      return r?JSON.parse(r):null;
    }catch(e){return null}
  },
  save(state){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}catch(e){}},
  clock(){return Date.now()},
  clear(){try{localStorage.removeItem(STORAGE_KEY);for(const k of STORAGE_OLD_KEYS)localStorage.removeItem(k)}catch(e){}},
  flag(n){try{return localStorage.getItem(n)}catch(e){return null}},
  setFlag(n,v){try{localStorage.setItem(n,String(v))}catch(e){}} // preferência local pequena (ex.: velocidade 2x); não vai para o save nem para a nuvem
};
let storage=localStore;
