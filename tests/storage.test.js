'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('storage local: interface load/save/clock e chave do save', () => {
  const g = loadGame({ now: 1.8e12 });
  assert.equal(g.ev('typeof storage.load+typeof storage.save+typeof storage.clock'), 'functionfunctionfunction');
  assert.equal(g.ev('storage.load()'), null);
  assert.equal(g.ev('storage.clock()'), 1.8e12);
  g.ev('S=fresh();S.gold=77;save()');
  assert.ok(g.store['ilhas-astrais-v1']);
  assert.equal(JSON.parse(g.store['ilhas-astrais-v1']).gold, 77);
  assert.equal(g.ev('storage.load().gold'), 77);
  g.ev('storage.clear()');
  assert.equal(g.ev('storage.load()'), null);
});

test('storage: save corrompido e chave antiga', () => {
  const g = loadGame();
  g.store['ilhas-astrais-v1'] = '{nao eh json';
  assert.equal(g.ev('storage.load()'), null);
  g.ev('load()');
  assert.equal(g.ev('S.stage'), 1);
  delete g.store['ilhas-astrais-v1'];
  g.store['reino-dos-esporos-v3'] = JSON.stringify({ gems: 3, stage: 6 });
  g.ev('load()');
  assert.equal(g.ev('S.crystals'), 3); assert.equal(g.ev('S.stage'), 6);
});

test('implementação trocável: o jogo usa storage.save e storage.clock', () => {
  const g = loadGame({ now: 1.8e12 });
  g.ev(`var saved=[];var T=2.5e12;storage={load(){return {v:4,gold:9,last:T-7200e3}},save(s){saved.push(JSON.stringify(s))},clock(){return T}};`);
  g.ev('load()');
  assert.equal(g.ev('S.gold'), 9);
  g.ev('applyOffline()'); // 2h de relógio do "servidor" => ganho offline
  assert.ok(g.ev('S.gold') > 9);
  assert.equal(g.ev('S.last'), 2.5e12);
  assert.equal(g.ev('saved.length'), 1); // applyOffline salva
  g.ev('save()');
  assert.equal(g.ev('saved.length'), 2);
  assert.equal(g.ev('S.last'), 2.5e12);
  assert.equal(g.store['ilhas-astrais-v1'], undefined); // nada foi para o localStorage
});

test('nenhum código do jogo fora de storage.js acessa localStorage', () => {
  const fs = require('node:fs'), path = require('node:path');
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js'))) {
    if (f === 'storage.js' || f === 'cloud.js' || f === 'online.js') continue; // cloud.js: metadados da conta/cópias; online.js: só a lista local de bloqueados (nunca o save)
    assert.ok(!/localStorage/.test(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')), f);
  }
});

test('art/items removida do projeto e sem referências', () => {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..');
  assert.ok(!fs.existsSync(path.join(root, 'art', 'items')));
  for (const f of ['sw.js', 'index.html', 'css/styles.css', ...fs.readdirSync(path.join(root, 'js')).map(x => 'js/' + x)]) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/art\/items|ITEM_ICONS|pxImg/.test(t), f);
  }
});
