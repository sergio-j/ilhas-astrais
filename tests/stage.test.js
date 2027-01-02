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

test('morrer volta uma fase a cada derrota, entra em treino e só avança ao desafiar', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=7;S.kills=3;spawn();heroHp=-1;die(stats())');
  assert.equal(g.ev('S.stage'), 6); assert.equal(g.ev('S.farm'), 1); assert.equal(g.ev('S.chal'), 7); assert.equal(g.ev('S.kills'), 0);
  // treinando: completar as abates da fase NÃO avança
  g.ev('spawn();S.kills=BAL.stage.killsPerStage-1;kill(foes[0])');
  assert.equal(g.ev('S.stage'), 6); assert.equal(g.ev('S.kills'), 0);
  // morrer de novo treinando desce mais uma fase (se morre ali, morreria sempre); a fase do desafio continua guardada
  g.ev('spawn();heroHp=-1;die(stats())');
  assert.equal(g.ev('S.stage'), 5); assert.equal(g.ev('S.chal'), 7);
  g.ev('spawn();S.stage=1;heroHp=-1;die(stats())'); assert.equal(g.ev('S.stage'), 1); // não desce de 1
  g.ev('S.stage=5');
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

test('treino em qualquer fase alcançada (chefes antigos): farmAt respeita limites e o desafio volta à fase original', () => {
  const g = loadGame();
  g.ev('S=fresh();S.stage=343;S.best=343');
  assert.equal(g.ev('farmAt(343)'), false);   // já está nela
  assert.equal(g.ev('farmAt(344)'), false);   // além da melhor fase
  assert.equal(g.ev('farmAt(0)'), false);
  assert.equal(g.ev('farmAt(340)'), true);    // fase de chefe (múltiplo de 5)
  assert.equal(g.ev('S.stage'), 340); assert.equal(g.ev('S.farm'), 1); assert.equal(g.ev('S.chal'), 343);
  // na fase de chefe, com treino, o chefe aparece depois dos abates necessários e conta para a missão de chefes
  g.ev('S.kills=BAL.stage.bossKillsNeeded;spawn()');
  assert.equal(g.ev('foes.length'), 1); assert.equal(g.ev('!!foes[0].boss'), true);
  g.ev('S.mq=S.mq||{};');
  const antes = g.ev('dailyList().find(x=>x.id==="d:boss").p');
  g.ev('kill(foes[0])');
  assert.equal(g.ev('dailyList().find(x=>x.id==="d:boss").p'), antes + 1);
  assert.equal(g.ev('S.stage'), 340);         // treinando: não avança
  assert.equal(g.ev('farmAt(335)'), true); assert.equal(g.ev('S.stage'), 335); assert.equal(g.ev('S.chal'), 343);
  assert.equal(g.ev('farmAt(343)'), true);    // >= fase do desafio = desafiar
  assert.equal(g.ev('S.farm'), 0); assert.equal(g.ev('S.stage'), 343);
});

test('mapa de caçada: treinar num chefe antigo e voltar ao desafio (farmAt)', () => {
  const g = loadGame({ seed: 7 });
  g.ev('S.best=343;S.stage=343;S.farm=0;S.lair=-1');
  assert.equal(g.ev('zoneOf(340)'), 3); // Ilha Vulcânica
  assert.equal(g.ev('farmAt(340)'), true);
  assert.equal(g.ev('S.stage'), 340);
  assert.equal(g.ev('S.chal'), 343);
  assert.equal(g.ev('farmAt(343)'), true); // n >= chal volta ao desafio
  assert.equal(g.ev('S.farm'), 0);
  assert.equal(g.ev('farmAt(344)'), false); // nunca passa da melhor fase
});
