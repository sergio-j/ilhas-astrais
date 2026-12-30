'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

function run(seed, ticks) {
  const g = loadGame({ seed, now: 1.8e12 });
  g.ev('S=fresh();heroHp=stats().hp;spawn();');
  for (let i = 0; i < ticks; i++) g.ev('tick(.05)');
  return g.ev('JSON.stringify({gold:Math.round(S.gold),total:S.total,stage:S.stage,kills:S.kills,lvl:S.lvl,xp:Math.round(S.xp),hp:Math.round(heroHp),crystals:S.crystals})');
}

test('simulação determinística: mesma semente => mesmo resultado', () => {
  assert.equal(run(42, 4000), run(42, 4000));
});

test('simulação de 4000 ticks (seed 42) tem resultado fixo', () => {
  assert.equal(run(42, 4000), EXPECTED);
});

const EXPECTED = '{"gold":139,"total":34,"stage":1,"kills":1,"lvl":4,"xp":18,"hp":64,"crystals":2}';
