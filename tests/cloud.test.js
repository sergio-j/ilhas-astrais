'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers');

function cloudGame() {
  const g = loadGame();
  g.ctx.navigator = { onLine: true };
  g.ev(fs.readFileSync(path.join(ROOT, 'js', 'cloud.js'), 'utf8').replace("'use strict';", '') + ';globalThis.Cloud=Cloud');
  return g;
}
const L = (o) => Object.assign({ lvl: 10, stage: 5, best: 5, empty: false }, o);
const C = (o) => Object.assign({ rev: 3, dev: 'B', data: '{}', lvl: 12, stage: 8 }, o);
const run = (g, l, c, f) => g.ctx.Cloud.decide(l, c, f);

test('cloud: carregar o arquivo não acessa rede nem quebra', () => {
  const g = cloudGame();
  assert.equal(g.ev('typeof Cloud.decide'), 'function');
  assert.equal(g.ev('Cloud.info().logged'), false);
});
test('decide: sem doc na nuvem', () => {
  const g = cloudGame();
  assert.equal(run(g, L(), null, { mode: 'login' }), 'upload');
  assert.equal(run(g, L({ empty: true }), null, { mode: 'login' }), 'noop');
});
test('decide: local vazio adota a nuvem', () => {
  const g = cloudGame();
  assert.equal(run(g, L({ empty: true }), C(), { mode: 'login', dev: 'A' }), 'adopt');
});
test('decide: login com progresso nos dois lados e diferentes = conflito; iguais = noop', () => {
  const g = cloudGame();
  assert.equal(run(g, L(), C(), { mode: 'login', dev: 'A' }), 'conflict');
  assert.equal(run(g, L(), C(), { mode: 'login', dev: 'A', same: true }), 'noop');
});
test('decide: retomada — outro aparelho avançou', () => {
  const g = cloudGame();
  assert.equal(run(g, L(), C({ rev: 5 }), { mode: 'resume', dev: 'A', baseRev: 3, dirty: false }), 'adopt');
  assert.equal(run(g, L(), C({ rev: 5 }), { mode: 'resume', dev: 'A', baseRev: 3, dirty: true }), 'conflict');
  assert.equal(run(g, L(), C({ rev: 3 }), { mode: 'resume', dev: 'A', baseRev: 3, dirty: false }), 'noop');
  assert.equal(run(g, L(), C({ rev: 3 }), { mode: 'resume', dev: 'A', baseRev: 3, dirty: true }), 'upload');
});
test('decide: push não sobrescreve outro aparelho; rev do mesmo aparelho pode gravar', () => {
  const g = cloudGame();
  assert.equal(run(g, L(), C({ rev: 5 }), { mode: 'push', dev: 'A', baseRev: 3, dirty: true }), 'conflict');
  assert.equal(run(g, L(), C({ rev: 5, dev: 'A' }), { mode: 'push', dev: 'A', baseRev: 3, dirty: true }), 'upload');
  assert.equal(run(g, L(), C({ rev: 3 }), { mode: 'push', dev: 'A', baseRev: 3, dirty: true }), 'upload');
});
test('summarize: detecta save vazio/novo', () => {
  const g = cloudGame();
  assert.equal(g.ev('Cloud.summarize(fresh()).empty'), true);
  assert.equal(g.ev('(()=>{const s=fresh();s.lvl=5;return Cloud.summarize(s).empty})()'), false);
  assert.equal(g.ev('(()=>{const s=fresh();s.stage=3;return Cloud.summarize(s).empty})()'), false);
});
