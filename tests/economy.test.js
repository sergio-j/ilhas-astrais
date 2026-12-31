'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('chefe dá mais fragmentos conforme a fase; fase comum continua dando 1', () => {
  const g = loadGame();
  const frag = (stage, boss) => {
    g.ev(`S=fresh();S.stage=${stage};S.kills=BAL.stage.killsPerStage-1;S.frags=0;spawn();foes[0].boss=${boss};kill(foes[0]);`);
    return g.ev('S.frags');
  };
  assert.equal(frag(5, true), g.ev('BAL.drop.fragsPerBoss') + Math.floor(5 / g.ev('BAL.drop.fragsBossDiv')));
  assert.equal(frag(100, true), g.ev('BAL.drop.fragsPerBoss') + 10);
  assert.ok(frag(170, true) > frag(20, true));
  assert.equal(frag(100, false), g.ev('BAL.drop.fragsPerStage'));
});

test('treinando (farm) continua sem dar fragmentos de fase', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=100;S.farm=1;S.chal=101;S.kills=BAL.stage.killsPerStage-1;S.frags=0;spawn();foes[0].boss=true;kill(foes[0])');
  assert.equal(g.ev('S.frags'), 0);
});

test('câmbio ouro→fragmento: cobra o preço, sobe a cada troca e não gasta sem ouro', () => {
  const g = loadGame({ now: 1e12 });
  g.ev('S=fresh();S.best=50;S.gold=1e30;S.frags=0');
  const c0 = g.ev('fragGoldCost()');
  assert.equal(c0, Math.floor(g.ev('enemyFor(50,false).gold') * g.ev('BAL.core.fragGold.kills')));
  assert.equal(g.ev('buyFragsGold()'), true);
  assert.equal(g.ev('S.frags'), 1); assert.equal(g.ev('S.gold'), 1e30 - c0);
  const c1 = g.ev('fragGoldCost()');
  assert.equal(c1, Math.floor(c0 * g.ev('BAL.core.fragGold.growth')));
  g.ev('buyFragsGold()'); g.ev('buyFragsGold()');
  assert.ok(g.ev('fragGoldCost()') > c1 && g.ev('S.fxN') === 3);
  g.ev('S.gold=0');
  assert.equal(g.ev('buyFragsGold()'), false); assert.equal(g.ev('S.frags'), 3);
  assert.equal(g.ev('S.log.filter(e=>e.k==="frag"&&e.c==="gold").length'), 3);
});

test('o preço do câmbio volta ao normal depois da janela', () => {
  const g = loadGame({ now: 1e12 });
  g.ev('S=fresh();S.best=50;S.gold=1e30');
  const base = g.ev('fragGoldCost()');
  g.ev('buyFragsGold();buyFragsGold()');
  assert.ok(g.ev('fragGoldCost()') > base);
  g.ev('S.fxAt-=BAL.core.fragGold.windowH*3.6e6+1'); // janela vencida
  assert.equal(g.ev('fragGoldCost()'), base);
  g.ev('buyFragsGold()');
  assert.equal(g.ev('S.fxN'), 1); // recomeçou a contagem
});

test('o câmbio é salvo e sanitizado', () => {
  const g = loadGame({ now: 1e12 });
  g.ev('S=fresh();S.best=50;S.gold=1e30;buyFragsGold();buyFragsGold()');
  const fx = g.ev('JSON.stringify([sanitize(JSON.parse(JSON.stringify(S))).fxN,sanitize(JSON.parse(JSON.stringify(S))).fxAt===S.fxAt])');
  assert.equal(fx, '[2,true]');
  assert.equal(g.ev('sanitize({fxN:"x",fxAt:-5}).fxN'), 0);
  assert.equal(g.ev('sanitize({fxN:3,fxAt:-5}).fxAt'), 0);
});
