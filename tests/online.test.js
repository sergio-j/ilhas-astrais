'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers');

/* Firestore falso em memória: só o que js/online.js usa. Registra as gravações para os testes conferirem. */
function fakeFs(store, me) {
  const SERVER_TS = { __ts: true };
  const ref = (p) => ({ path: p });
  const sdk = {
    doc: (db, ...a) => ref(a.join('/')),
    collection: (db, c) => ({ coll: c }),
    serverTimestamp: () => SERVER_TS,
    getDoc: async (r) => ({ exists: () => r.path in store, data: () => JSON.parse(JSON.stringify(store[r.path])) }),
    updateDoc: async (r, d) => { if (!(r.path in store)) { const e = new Error('nf'); e.code = 'not-found'; throw e; } Object.assign(store[r.path], d); sdk.writes.push(['update', r.path, d]); },
    runTransaction: async (db, fn) => {
      const w = [];
      const tx = {
        get: async (r) => ({ exists: () => r.path in store, data: () => JSON.parse(JSON.stringify(store[r.path])) }),
        set: (r, d) => w.push(['set', r.path, d]), update: (r, d) => w.push(['update', r.path, d]), delete: (r) => w.push(['delete', r.path])
      };
      const out = await fn(tx);
      for (const [k, p, d] of w) { if (k === 'set') store[p] = d; else if (k === 'update') Object.assign(store[p], d); else delete store[p]; sdk.writes.push([k, p, d]); }
      return out;
    },
    writeBatch: () => { const w = []; return { set: (r, d) => w.push(['set', r.path || 'chatGlobal/auto' + w.length, d]), update: (r, d) => w.push(['update', r.path, d]), commit: async () => { for (const [k, p, d] of w) { if (k === 'set') store[p] = d; else Object.assign(store[p], d); sdk.writes.push([k, p, d]); } } };},
    writes: []
  };
  // addDoc-style: collection() sem id => doc(collection) cria id automático
  const origDoc = sdk.doc; sdk.doc = (db, a, b) => (db && db.coll ? ref(db.coll + '/auto' + Math.random().toString(36).slice(2)) : origDoc(db, a, b));
  return { sdk, net: () => ({ sdk, db: {}, uid: me }) };
}
function onlineGame(store, uid) {
  const g = loadGame({ seed: 3 });
  const f = fakeFs(store, uid);
  g.ctx.__net = f.net; g.ctx.__sdk = f.sdk;
  g.ctx.navigator = { onLine: true };
  g.ev(`var Cloud={net:__net,onAuth(){},info(){return{logged:true}}};var Chat={onTab(){},refreshPlayers(){}};var heroPower_=heroPower;`);
  g.ev(fs.readFileSync(path.join(ROOT, 'js', 'online.js'), 'utf8').replace("'use strict';", '') + ';globalThis.Online=Online');
  g.ev('applyRaw(null);S.lvl=12;S.nick="Espirito1111"');
  return { g, f };
}

test('online: trocar nick reserva nicks/{chave} + players/{uid} juntos e libera o nick antigo', async () => {
  const store = {};
  const { g, f } = onlineGame(store, 'uA');
  let r = await g.ev('Online.changeNick("Arqueira Zé")');
  assert.deepEqual({ ...r }, { ok: true });
  assert.equal(g.ev('S.nick'), 'Arqueira Zé');
  assert.equal(store['nicks/arqueira_ze'].uid, 'uA'); assert.equal(store['nicks/arqueira_ze'].nick, 'Arqueira Zé');
  assert.equal(store['players/uA'].nickKey, 'arqueira_ze'); assert.equal(store['players/uA'].nick, 'Arqueira Zé');
  assert.ok(!('email' in store['players/uA']) && !('displayName' in store['players/uA']));
  // cooldown de 24 h
  r = await g.ev('Online.changeNick("Outro Nome")');
  assert.equal(r.ok, false); assert.match(r.error, /trocar o nick de novo/);
  // passa o tempo: troca libera o antigo
  g.ev('S.nickAt=1');
  r = await g.ev('Online.changeNick("Novo Nick")');
  assert.equal(r.ok, true);
  assert.ok(!('nicks/arqueira_ze' in store)); assert.equal(store['nicks/novo_nick'].uid, 'uA');
  assert.equal(store['players/uA'].nick, 'Novo Nick');
});
test('online: nick já usado por outro jogador falha com mensagem clara e não muda nada', async () => {
  const store = { 'nicks/rival': { uid: 'uB', nick: 'Rival' }, 'players/uB': { nick: 'Rival', nickKey: 'rival' } };
  const { g } = onlineGame(store, 'uA');
  const r = await g.ev('Online.changeNick("RIVAL")'); // mesma chave, outra caixa
  assert.equal(r.ok, false); assert.match(r.error, /já está em uso/);
  assert.equal(g.ev('S.nick'), 'Espirito1111'); assert.equal(store['nicks/rival'].uid, 'uB');
  assert.ok(!('players/uA' in store));
});
test('online: nick padrão em conflito é trocado sozinho ao publicar; chave do jogador não vaza', async () => {
  const store = { 'nicks/espirito1111': { uid: 'uB', nick: 'Espirito1111' } };
  const { g } = onlineGame(store, 'uA');
  assert.equal(await g.ev('Online.publish(true)'), true);
  const nick = g.ev('S.nick');
  assert.notEqual(nick, 'Espirito1111'); assert.match(nick, /^Espirito\d{4}$/);
  assert.equal(store['nicks/' + nick.toLowerCase()].uid, 'uA');
  assert.equal(store['players/uA'].nick, nick);
  assert.equal(store['nicks/espirito1111'].uid, 'uB');
});
test('online: publicar só quando mudou e respeitando o intervalo (60 s); force ignora o intervalo', async () => {
  const store = {};
  const { g, f } = onlineGame(store, 'uA');
  let t = 1e12; g.ctx.Date.now = () => t;
  assert.equal(await g.ev('Online.publish(false)'), true);
  const n0 = f.sdk.writes.length;
  assert.equal(await g.ev('Online.publish(false)'), false); // nada mudou
  g.ev('S.lvl=13');
  t += 10e3; assert.equal(await g.ev('Online.publish(false)'), false); // mudou, mas < 60 s
  assert.equal(f.sdk.writes.length, n0);
  t += 60e3; assert.equal(await g.ev('Online.publish(false)'), true);
  assert.equal(store['players/uA'].lvl, 13);
  g.ev('S.lvl=14'); assert.equal(await g.ev('Online.publish(true)'), true); // ao esconder o app
  assert.equal(store['players/uA'].lvl, 14);
});
test('online: sendChat grava mensagem + lastChat no mesmo lote, filtra palavrão e aplica anti-spam', async () => {
  const store = {};
  const { g, f } = onlineGame(store, 'uA');
  let t = 1e12; g.ctx.Date.now = () => t;
  let r = await g.ev('Online.sendChat("oi galera, que merda de boss")');
  assert.equal(r.ok, true);
  const msgKey = Object.keys(store).find(k => k.startsWith('chatGlobal/'));
  const m = store[msgKey];
  assert.equal(m.uid, 'uA'); assert.equal(m.nick, store['players/uA'].nick); assert.equal(m.text, 'oi galera, que *** de boss'); assert.equal(m.lvl, 12);
  assert.deepEqual(Object.keys(m).sort(), ['cls', 'lvl', 'nick', 'text', 'ts', 'uid']);
  assert.ok(store['players/uA'].lastChat && store['players/uA'].lastChat.__ts);
  t += 1000; r = await g.ev('Online.sendChat("outra")'); assert.equal(r.reason, 'fast');
  t += 4000; r = await g.ev('Online.sendChat("oi galera, que merda de boss")'); assert.equal(r.reason, 'repeat');
  t += 4000; r = await g.ev('Online.sendChat("   ")'); assert.equal(r.reason, 'empty');
  t += 4000; r = await g.ev('Online.sendChat("ok")'); assert.equal(r.ok, true);
  assert.equal(Object.keys(store).filter(k => k.startsWith('chatGlobal/')).length, 2);
});
test('online: sem login nada é enviado e o chat não liga', async () => {
  const g = loadGame({ seed: 3 });
  g.ev(`var Cloud={net(){return null},onAuth(){},info(){return{logged:false}}};var Chat={onTab(){},refreshPlayers(){}}`);
  g.ctx.navigator = { onLine: true };
  g.ev(fs.readFileSync(path.join(ROOT, 'js', 'online.js'), 'utf8').replace("'use strict';", '') + ';globalThis.Online=Online');
  assert.equal(g.ev('Online.ready'), false);
  assert.equal((await g.ev('Online.sendChat("oi")')).reason, 'login');
  assert.equal(await g.ev('Online.publish(true)'), false);
  g.ev('Online.chatSeen()'); assert.equal(g.ev('Online.chat.status'), 'idle');
  assert.equal((await g.ev('Online.ranking(false)')).status, 'off');
});
