'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

const killWave = (g) => g.ev('for(const f of foes.slice())kill(f)');

test('passar de fase restaura o HP do herói', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=1;S.kills=BAL.stage.killsPerStage-1;spawn();heroHp=1');
  g.ev('kill(foes[0])');
  assert.equal(g.ev('S.stage'), 2);
  assert.equal(g.ev('heroHp'), g.ev('stats().hp'));
});

test('morrer volta uma fase, entra em treino e só avança ao desafiar', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=7;S.kills=3;spawn();heroHp=-1;die(stats())');
  assert.equal(g.ev('S.stage'), 6); assert.equal(g.ev('S.farm'), 1); assert.equal(g.ev('S.chal'), 7); assert.equal(g.ev('S.kills'), 0);
  // treinando: completar as abates da fase NÃO avança
  g.ev('spawn();S.kills=BAL.stage.killsPerStage-1;kill(foes[0])');
  assert.equal(g.ev('S.stage'), 6); assert.equal(g.ev('S.kills'), 0);
  // morrer de novo treinando não desce mais fases
  g.ev('spawn();heroHp=-1;die(stats())');
  assert.equal(g.ev('S.stage'), 6); assert.equal(g.ev('S.chal'), 7);
  // desafiar: vai para a fase em que morreu, com HP cheio
  assert.equal(g.ev('challengeStage()'), true);
  assert.equal(g.ev('S.stage'), 7); assert.equal(g.ev('S.farm'), 0); assert.equal(g.ev('S.chal'), 0);
  assert.equal(g.ev('heroHp'), g.ev('stats().hp'));
  assert.equal(g.ev('challengeStage()'), false); // sem treino pendente, o botão não faz nada
});

test('morrer na fase 1 também pede desafio, sem descer', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=1;spawn();heroHp=-1;die(stats())');
  assert.equal(g.ev('S.stage'), 1); assert.equal(g.ev('S.farm'), 1);
  g.ev('challengeStage()');
  assert.equal(g.ev('S.stage'), 1); assert.equal(g.ev('S.farm'), 0);
});

test('save: treino e fase a desafiar sobrevivem ao salvar; saves antigos abrem fora do treino', () => {
  const g = loadGame();
  g.ev(`applyRaw({stage:5,farm:1,chal:6})`);
  assert.equal(g.ev('S.farm'), 1); assert.equal(g.ev('S.chal'), 6);
  g.ev(`applyRaw({stage:5,chal:9})`); // sem farm: chal é descartado
  assert.equal(g.ev('S.farm'), 0); assert.equal(g.ev('S.chal'), 0);
});
