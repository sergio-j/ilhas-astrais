'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadGame } = require('./helpers');

test('herói pixel: pasta por classe, etapa e gênero', () => {
  const g = loadGame();
  const dir = (cls, tier, gender) => g.ev(`S.cls=${JSON.stringify(cls)};S.tier=${tier};S.gender=${JSON.stringify(gender)};pxHeroDir()`);
  assert.equal(dir('', 1, 'm'), 'aventureiro_m');
  assert.equal(dir('', 1, ''), 'aventureiro_m'); // sem escolha = masculino
  assert.equal(dir('guard', 1, 'f'), 'espadachim_f');
  assert.equal(dir('guard', 2, 'm'), 'cavaleiro_m');
  assert.equal(dir('hunter', 1, 'f'), 'arqueiro_f');
  assert.equal(dir('hunter', 2, 'm'), 'cacador_m');
  assert.equal(dir('arcane', 1, 'm'), 'mago_m');
  assert.equal(dir('arcane', 2, 'f'), 'arcanista_f');
});

test('todos os quadros do herói e dos inimigos existem em disco', () => {
  const g = loadGame();
  for (const c of ['guard', 'hunter', 'arcane', '']) for (const t of [1, 2]) for (const s of ['m', 'f']) {
    const d = g.ev(`S.cls=${JSON.stringify(c)};S.tier=${t};S.gender='${s}';pxHeroDir()`);
    for (const f of ['parado', 'andar_a', 'andar_b', 'atk_prep', 'atk_golpe']) assert.ok(fs.existsSync(`assets/characters/pixel/${d}/e_${f}.png`), `${d}/${f}`);
  }
  for (const z of g.ev('PX_MON')) assert.equal(z.length, 3);
  for (const m of g.ev('PX_MON.flat()')) for (const f of ['parado', 'andar_a', 'andar_b', 'atk', 'dano']) assert.ok(fs.existsSync(`assets/enemies/pixel/${m}/e_${f}.png`), `${m}/${f}`);
  for (const r of ['crit', 'normal', 'cura']) for (const c of '0123456789kmbt') assert.ok(fs.existsSync(`assets/ui/dano/${r}/${c}.png`), `${r}/${c}`);
});

test('números pixel: inteiro até 99.999, depois K; acima de 1 bilhão cai no texto', () => {
  const g = loadGame();
  assert.equal(g.ev('pxNum(7)'), '7');
  assert.equal(g.ev('pxNum(12345.9)'), '12345');
  assert.equal(g.ev('pxNum(987654)'), '987K');
  assert.equal(g.ev('pxNum(2.5e6)'), '2M'); assert.equal(g.ev('pxNum(999999999)'), '999M');
  assert.equal(g.ev('pxNum(2.5e9)'), '2B'); assert.equal(g.ev('pxNum(7.3e11)'), '730B');
  assert.equal(g.ev('pxNum(2.5e12)'), '2T'); assert.equal(g.ev('pxNum(9.99e14)'), '999T');
  assert.equal(g.ev('pxNum(2.5e15)'), null); // acima de 999T: sem glifo, cai no texto
  assert.equal(g.ev('pxNum(-3)'), null);
});

test('gênero: salva só m/f e saves antigos abrem sem escolha', () => {
  const g = loadGame();
  g.ev(`applyRaw({gender:'f'})`); assert.equal(g.ev('S.gender'), 'f');
  g.ev(`applyRaw({gender:'xyz'})`); assert.equal(g.ev('S.gender'), '');
  g.ev('applyRaw({})'); assert.equal(g.ev('S.gender'), '');
});
