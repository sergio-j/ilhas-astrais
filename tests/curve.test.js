'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('curva do inimigo: igual à antiga até a fase from e mais suave depois (sem muro exponencial)', () => {
  const g = loadGame();
  const E = g.ev('BAL.enemy'), from = E.from;
  // fases até 'from': fórmula antiga
  for (const s of [1, 10, 50, from]) {
    const k = s - 1;
    assert.ok(Math.abs(g.ev(`enemyFor(${s},false).hp`) / (E.baseHp * Math.pow(E.hpGrowth, k)) - 1) < 1e-9, `hp fase ${s}`);
    assert.ok(Math.abs(g.ev(`enemyFor(${s},false).atk`) / (E.baseAtk * Math.pow(E.atkGrowth, k)) - 1) < 1e-9, `atk fase ${s}`);
  }
  // depois do joelho: continua crescendo (sempre mais forte), porém devagar
  const hp = s => g.ev(`enemyFor(${s},false).hp`);
  assert.ok(hp(from + 1) > hp(from) && hp(250) > hp(200));
  assert.ok(Math.abs(hp(from + 11) / hp(from + 10) - E.hpGrowth2) < 1e-9);
  assert.ok(hp(250) < E.baseHp * Math.pow(E.hpGrowth, 249) / 50);         // muito abaixo da curva antiga
  assert.ok(E.hpGrowth2 > 1.10 && E.atkGrowth2 > 1.10 && E.defGrowth2 > 1.10); // não pode ficar mais fácil que o crescimento do item (1.10)
  // sem 'from' definido, vale a curva antiga
  assert.ok(Math.abs(g.ev('(BAL.enemy.from=1e9,enemyFor(200,false).hp)') / (E.baseHp * Math.pow(E.hpGrowth, 199)) - 1) < 1e-9);
});
