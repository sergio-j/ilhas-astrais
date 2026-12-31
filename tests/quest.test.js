'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('missão de abates: cresce de forma linear e tem teto (não passa de 1h em fases altas)', () => {
  const g = loadGame();
  const kills = n => g.ev(`questDef(${n}).g`);       // n % 3 === 0 -> missão de abates
  assert.equal(kills(0), 5);
  assert.ok(kills(3) > kills(0) && kills(30) > kills(3));
  for (const n of [90, 300, 3000, 30000]) assert.ok(kills(n) <= g.ev('BAL.quest.kills.cap'), `n=${n}`);
  assert.equal(kills(30000), g.ev('BAL.quest.kills.cap'));
});

test('missão do Núcleo: também tem teto', () => {
  const g = loadGame();
  assert.ok(g.ev('questDef(3000*3+2).g') <= g.ev('BAL.quest.pulls.cap'));
});
