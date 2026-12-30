'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('pesos do Núcleo somam 100% em todos os níveis', () => {
  const g = loadGame();
  for (let lv = 1; lv <= g.ev('CORE_MAX'); lv++) {
    g.ctx.__lv = lv;
    const sum = g.ev('corePct(__lv)').reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 100) < 1e-9, 'nível ' + lv);
  }
});

test('pity garante Mágico+ na puxada configurada', () => {
  const g = loadGame({ seed: 11 });
  g.ev('S=fresh();S.auto=false;S.core.lv=2;S.pity=PITY_AT-1'); // nv2: primeiro nível em que Mágico tem chance (no nv1 a garantia cai na melhor raridade existente)
  for (let i = 0; i < 200; i++) assert.ok(g.ev('rollRar()') >= g.ev('PITY_TIER'));
  g.ev('S.frags=100;S.pity=PITY_AT-1;pull(1)');
  assert.equal(g.ev('S.pity'), 0);
  assert.ok(g.ev('S.inv[0].r') >= g.ev('PITY_TIER'));
});

test('sem pity, raridades baixas aparecem; sequência de 24 puxadas contém Mágico+ ao menos 1 vez em 25', () => {
  const g = loadGame({ seed: 7 });
  g.ev('S=fresh();S.frags=1000;S.auto=false;S.core.lv=2');
  let max = 0;
  for (let i = 0; i < 25; i++) { g.ev('pull(1)'); }
  assert.ok(g.ev('Math.max(...S.inv.map(i=>i.r))') >= g.ev('PITY_TIER'));
  assert.ok(g.ev('S.inv.some(i=>i.r<PITY_TIER)'));
});

test('estatísticas secundárias só em raridade alta', () => {
  const g = loadGame({ seed: 2 });
  const sec = ['dodge', 'block', 'pen', 'ls', 'regen'];
  for (let r = 0; r < 8; r++) {
    for (let i = 0; i < 30; i++) {
      g.ctx.__r = r;
      const it = g.ev('mkItem(SLOTS[__r%SLOTS.length],__r,5)');
      const n = Object.keys(it.st).filter(k => sec.includes(k) || (k === 'mag' && it.s !== 'weapon')).length;
      if (r < 3) assert.equal(Object.keys(it.st).filter(k => sec.includes(k)).length, 0, 'r' + r);
      else assert.ok(Object.keys(it.st).some(k => sec.includes(k) || k === 'mag'), 'r' + r);
    }
  }
});

test('offline: concede, respeita teto e nada se o relógio voltou', () => {
  const now = 1.8e12;
  const g = loadGame({ now, seed: 1 });
  const gain = h => { g.ev(`S=fresh();S.last=${now}-${h}*3600e3;`); const ouro = g.ev('S.gold'); g.ev('applyOffline()'); return g.ev('S.gold') - ouro; };
  const um = gain(1);
  assert.ok(um > 0);
  assert.ok(Math.abs(um - g.ev('offlineGain(3600).g')) / um < 1e-6);
  const cap = gain(100), cap8 = g.ev('offlineGain(BAL.offline.capHours*3600).g');
  assert.ok(Math.abs(cap - cap8) / cap8 < 1e-6);
  g.ev(`S=fresh();S.last=${now}+3600e3;`);
  g.ev('applyOffline()');
  assert.equal(g.ev('S.gold'), 0);
  assert.equal(g.ev('S.crystals'), 0);
  g.ev(`S=fresh();S.last=${now}-30e3;`); // abaixo do mínimo
  g.ev('applyOffline()');
  assert.equal(g.ev('S.gold'), 0);
});

test('migração: save v0 legado e v1 chegam à versão atual', () => {
  const g = loadGame();
  const v0 = { gems: 7, candles: 3, lamp: { lv: 4, xp: 0 }, stage: 5 };
  g.ctx.__o = JSON.parse(JSON.stringify(v0));
  const s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.crystals, 7); assert.equal(s.frags, 3); assert.equal(s.core.lv, 4); assert.equal(s.stage, 5);
  assert.equal(s.v, g.ev('BAL.version')); assert.equal(s.lvl, 1); assert.equal(s.cls, '');
  g.ctx.__o = { v: 1, gold: 123, crystals: 2 };
  const m = g.ev('migrate(__o)');
  assert.equal(m.v, g.ev('BAL.version')); assert.equal(m.lvl, 1); assert.equal(JSON.stringify(m.tal), '{}');
});

test('sanitize limita talentos/classe e rejeita lixo', () => {
  const g = loadGame();
  g.ctx.__o = { v: 2, lvl: 12, cls: 'guard', tal: { bulwark: 99, ironskin: 99, nope: 5 }, gold: 'abc', stage: -4, xp: NaN };
  const s = g.ev('sanitize(migrate(__o))');
  const pontos = g.ev('tpTotalAt(12)');
  assert.equal(Object.values(s.tal).reduce((a, b) => a + b, 0), pontos);
  assert.ok(s.tal.bulwark <= 5); assert.equal(s.gold, 0); assert.equal(s.stage, 1); assert.equal(s.xp, 0);
  g.ctx.__o = { v: 2, lvl: 3, cls: 'guard', tal: { bulwark: 3 } }; // classe antes do nível: ignorada
  assert.equal(g.ev('sanitize(migrate(__o))').cls, '');
  g.ctx.__o = { v: 2, lvl: 20, cls: 'xyz' };
  assert.equal(g.ev('sanitize(migrate(__o))').cls, '');
});

test('save/load round-trip preserva itens com secundárias', () => {
  const g = loadGame({ seed: 9 });
  g.ev("S=fresh();S.items.weapon=mkItem(SLOT.weapon,6,10);S.lvl=15;S.cls='hunter';S.tal={aim:2};save();var A=S.items.weapon;S=fresh();load();");
  const canon = it => JSON.stringify({ s: it.s, r: it.r, lv: it.lv, st: Object.fromEntries(Object.keys(it.st).sort().map(k => [k, it.st[k]])) });
  g.ctx.__c = canon;
  assert.equal(g.ev('__c(S.items.weapon)'), g.ev('__c(A)'));
  assert.equal(g.ev('S.cls'), 'hunter'); assert.equal(g.ev('S.tal.aim'), 2);
});

test('XP, nível, classe, talentos e redefinição com custo crescente', () => {
  const g = loadGame({ seed: 4 });
  g.ev('S=fresh();needClass=false');
  g.ev('while(S.lvl<BAL.classLevel)gainXp(xpNeed(S.lvl));');
  assert.equal(g.ev('S.lvl'), g.ev('BAL.classLevel'));
  assert.equal(g.ev('needClass'), true);
  assert.equal(g.ev("chooseClass('arcane')"), true);
  assert.equal(g.ev("chooseClass('guard')"), false);
  assert.equal(g.ev('tpFree()'), 1);
  assert.equal(g.ev("buyTalent('flames')"), true);
  assert.equal(g.ev("buyTalent('flames')"), false); // sem pontos
  const c1 = g.ev('respecCost()');
  g.ev('S.crystals=1e6');
  assert.equal(g.ev('respec()'), true);
  assert.equal(g.ev('tpFree()'), 1);
  assert.ok(g.ev('respecCost()') > c1);
  // evolução por nível
  g.ev('S.lvl=BAL.evoLv[1]');
  assert.equal(g.ev('classEvoName()'), 'Sábio Primordial');
});

test('bônus de classe afetam stats', () => {
  const g = loadGame();
  g.ev('S=fresh();S.lvl=10');
  const base = g.ev('stats(true)');
  g.ev("S.cls='arcane'");
  const arc = g.ev('stats(true)');
  assert.ok(arc.mag > base.mag);
  g.ev("S.cls='guard'");
  const gd = g.ev('stats(true)');
  assert.ok(gd.def > base.def && gd.block > 0 && gd.hp > base.hp);
  g.ev("S.cls='hunter'");
  const ht = g.ev('stats(true)');
  assert.ok(ht.spd > base.spd && ht.crit > base.crit);
});

test('mapeamento de ícones cobre todos os tipos e espaços', () => {
  const g = loadGame();
  for (const t of g.ev('TYPE_LIST.map(t=>t.k)')) {
    g.ctx.__t = t;
    assert.match(g.ev('TYPE[__t].ia'), /^slot_[a-z]+$/);
    assert.ok(g.ev('SLOT[TYPE[__t].slot]'), t);
  }
  for (const sl of g.ev('SLOTS.map(s=>s.k)')) { g.ctx.__s = sl; assert.ok(g.ev('typesOf(__s).length') >= 1, sl); assert.match(g.ev('SLOT[__s].ia'), /^slot_/); }
});
