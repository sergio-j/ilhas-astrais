'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('Ladino: escolhível no nível 10, ganha adaga e adaga gêmea, nome e etapa 2 (Assassino)', () => {
  const g = loadGame({ seed: 7 });
  g.ev('S=fresh();S.lvl=10');
  assert.equal(g.ev("chooseClass('rogue')"), true);
  assert.equal(g.ev('S.cls'), 'rogue');
  assert.equal(g.ev('S.items.weapon.t'), 'dagger');
  assert.equal(g.ev('S.items.off.t'), 'dagger2');
  assert.equal(g.ev("clsName('rogue',1)+'>'+clsName('rogue',2)"), 'Ladino>Assassino');
  assert.equal(g.ev('CLASSES.map(c=>c.k).join()'), 'guard,hunter,arcane,rogue');
  assert.equal(g.ev("pubName('rogue2')"), 'Assassino');
});

test('Ladino: teto de velocidade de ataque maior que o das outras classes, e maior na etapa 2', () => {
  const g = loadGame({ seed: 7 });
  g.ev("S=fresh();S.lvl=99;S.cls='rogue';S.tier=1;S.tal={}");
  g.ev('S.items.weapon=mkItem(SLOT.weapon,6,50,"dagger");S.items.weapon.st.spd=9'); // velocidade enorme: só o teto segura
  const t1 = g.ev('stats(true).spd');
  assert.ok(t1 > 1 + g.ev('BAL.hero.spdCap') && t1 <= 1 + 4 + 1e-9, 'etapa 1: ' + t1);
  g.ev('S.tier=2');
  const t2 = g.ev('stats(true).spd');
  assert.ok(t2 > t1 && t2 <= 1 + 6 + 1e-9, 'etapa 2: ' + t2);
  g.ev("S.cls='hunter';S.tier=1;S.items.weapon=mkItem(SLOT.weapon,6,50,'bow');S.items.weapon.st.spd=9");
  assert.ok(g.ev('stats(true).spd') <= 1 + g.ev('BAL.hero.spdCap') + 1e-9, 'outras classes seguem no teto antigo');
});

test('Ladino só dropa adaga e adaga gêmea; talentos gerais entram na lista de qualquer classe', () => {
  const g = loadGame({ seed: 7 });
  g.ev("S=fresh();S.lvl=30;S.cls='rogue';S.frags=900;S.inv=[];S.auto=false;for(let i=0;i<30;i++)pull(10)");
  const tipos = g.ev("S.inv.filter(i=>i.s==='weapon'||i.s==='off').map(i=>i.s+':'+i.t)");
  assert.ok(tipos.length > 0, 'nenhuma arma/mão secundária sorteada');
  for (const t of tipos) assert.ok(t === 'weapon:dagger' || t === 'off:dagger2', 'tipo fora da classe: ' + t);
  const keys = g.ev('talentList().map(t=>t.k)');
  for (const k of ['swift', 'g_might', 'g_gold', 'g_gem']) assert.ok(keys.includes(k), k);
  for (const c of ['guard', 'hunter', 'arcane']) {
    g.ev(`S=fresh();S.lvl=30;S.cls='${c}'`);
    assert.ok(g.ev('talentList().some(t=>t.k==="g_might")'), c);
  }
});

test('talentos gerais: ouro, XP e cristais sobem com os pontos', () => {
  const g = loadGame({ seed: 11 });
  g.ev("S=fresh();S.lvl=60;S.cls='guard';S.tal={g_gold:10,g_lore:10,g_gem:10}");
  const b = g.ev('classBonus()');
  assert.ok(Math.abs(b.goldM - 0.5) < 1e-9 && Math.abs(b.xpM - 0.4) < 1e-9);
  assert.ok(Math.abs(b.crystalCh - 0.03) < 1e-9 && Math.abs(b.crystalM - 0.5) < 1e-9);
  // o mesmo chefe rende mais cristais e ouro com os talentos
  g.ev("S=fresh();S.lvl=60;S.cls='guard';S.stage=50;clearFoes();foes=[{boss:1,gold:100,name:'B',hp:0,max:1,fx:{},w:100,right:6,z:0}];kill(foes[0])");
  const semT = g.ev('S.crystals');
  g.ev("S=fresh();S.lvl=60;S.cls='guard';S.stage=50;S.tal={g_gem:10};clearFoes();foes=[{boss:1,gold:100,name:'B',hp:0,max:1,fx:{},w:100,right:6,z:0}];kill(foes[0])");
  assert.ok(g.ev('S.crystals') > semT, 'cristais do chefe: ' + semT + ' -> ' + g.ev('S.crystals'));
});
