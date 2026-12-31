'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} !~ ${b}`);
/* RNG roteirizado: devolve os valores na ordem e depois 0.5 */
const script = (g, arr) => { g.ctx.__r = arr.slice(); g.ev('setRng(()=>__r.length?__r.shift():.5)'); };
const dummyFoe = (o) => Object.assign({ hp: 1e9, def: 0, dodge: 0, block: 0, atk: 10, magShare: 0, fx: {}, z: 0, boss: false }, o);
const baseSt = (o) => Object.assign({ atk: 100, mag: 0, crit: 0, pen: 0, dodge: 0, block: 0, ls: 0, def: 0, hp: 1000 }, o);
const strike = (g, st, f) => { g.ctx.__st = st; g.ctx.__f = f; return g.ev('heroStrike(__st,__f)'); };
const fstrike = (g, st, f) => { g.ctx.__st = st; g.ctx.__f = f; return g.ev('foeStrike(__st,__f)'); };

test('dano base sem defesa: atk * (min + r*amp)', () => {
  const g = loadGame();
  script(g, [0.5, 0.5]); // crítico? .5<0 não; variação .5
  const r = strike(g, baseSt(), dummyFoe());
  near(r.dmg, 100 * (0.9 + 0.5 * 0.2));
  assert.equal(r.crit, false);
});

test('crítico multiplica pelo critMult', () => {
  const g = loadGame();
  script(g, [0.0, 0.0]); // crit sorteio 0 < 1 => crit; variação min
  const r = strike(g, baseSt({ crit: 1 }), dummyFoe());
  assert.equal(r.crit, true);
  near(r.dmg, 100 * 2 * 0.9);
});

test('mitigação por defesa e penetração', () => {
  const g = loadGame();
  script(g, [0.9, 0]);
  const semPen = strike(g, baseSt(), dummyFoe({ def: 100 })).dmg;
  script(g, [0.9, 0]);
  const comPen = strike(g, baseSt({ pen: 0.5 }), dummyFoe({ def: 100 })).dmg;
  near(semPen, 100 * 0.9 * (1 - 100 / (100 + 4 * 100)));
  near(comPen, 100 * 0.9 * (1 - 50 / (50 + 4 * 100)));
  assert.ok(comPen > semPen);
});

test('dano mágico mitiga só parte da defesa', () => {
  const g = loadGame();
  script(g, [0.9, 0]);
  const r = strike(g, baseSt({ atk: 0, mag: 100 }), dummyFoe({ def: 100 }));
  near(r.dmg, 100 * 0.9 * (1 - 50 / (50 + 400)));
});

test('esquiva do inimigo causa miss; bloqueio reduz dano', () => {
  const g = loadGame();
  script(g, [0.0]);
  assert.equal(strike(g, baseSt(), dummyFoe({ dodge: 0.3 })).miss, true);
  script(g, [0.9, 0.5, 0.0]); // esquiva falha, sem crit, variação .5, bloqueio sorteia 0 <.4
  const r = strike(g, baseSt(), dummyFoe({ block: 0.4 }));
  assert.equal(r.blocked, true);
  near(r.dmg, 100 * (0.9 + 0.1) * 0.5);
});

test('esquiva e bloqueio do herói contra inimigo', () => {
  const g = loadGame();
  script(g, [0.0]);
  assert.equal(fstrike(g, baseSt({ dodge: 0.2 }), dummyFoe()).miss, true);
  script(g, [0.0]); // sem dodge >0 não consome; bloqueio consome
  const r = fstrike(g, baseSt({ block: 0.5 }), dummyFoe({ atk: 10 }));
  assert.equal(r.blocked, true);
  near(r.dmg, 10 * 0.5);
  const r2 = fstrike(g, baseSt({ def: 0 }), dummyFoe({ atk: 10 }));
  near(r2.dmg, 10);
});

test('dano mágico do inimigo usa defesa reduzida', () => {
  const g = loadGame();
  const r = fstrike(g, baseSt({ def: 40 }), dummyFoe({ atk: 10, magShare: 1 }));
  near(r.dmg, 10 * (1 - 20 / (20 + 40)));
});

test('roubo de vida cura proporcional ao dano e respeita o HP máx', () => {
  const g = loadGame();
  g.ev('heroHp=100');
  script(g, [0.9, 0.0]);
  g.ctx.__st = baseSt({ ls: 0.1, hp: 1000 }); g.ctx.__f = dummyFoe();
  g.ev('hit(__st,__f)');
  near(g.ev('heroHp'), 100 + 100 * 0.9 * 0.1);
  g.ev('heroHp=1000');
  script(g, [0.9, 0.0]);
  g.ev('hit(__st,__f)');
  assert.equal(g.ev('heroHp'), 1000);
});

test('regeneração por segundo no tick', () => {
  const g = loadGame({ seed: 1 });
  g.ev("S.items.belt={s:'belt',r:5,lv:1,st:{regen:0.01}};foes=[];spawnT=99");
  g.ev('heroHp=1');
  g.ev('tick(0)'); // sem inimigos: não avança
  const antes = g.ev('heroHp');
  g.ev('spawnT=0;spawn();foes.forEach(f=>{f.atk=0;f.t=-1e9})');
  g.ev('tick(1)');
  const st = g.ev('stats()');
  const esperado = Math.min(st.hp, antes + st.hp * (0.01 + 0.01) * 1);
  assert.ok(g.ev('heroHp') >= Math.min(esperado, st.hp) - 1e-6 - 40 * 0); // pode ter havido dano 0
  assert.ok(g.ev('heroHp') > antes);
});

test('inimigo ainda entrando (arrAt no futuro) não luta; ao chegar, a luta começa', () => {
  const g = loadGame();
  g.ev('spawn();heroHp=stats().hp');
  const has = g.ev("typeof performance!=='undefined'");
  if (!has) return; // ambiente sem relógio: a espera não se aplica
  g.ev('for(const f of foes)f.arrAt=performance.now()+1e9');
  const hp0 = g.ev('foes.map(f=>f.hp)');
  g.ev('for(let i=0;i<20;i++)tick(.1)');
  assert.deepEqual(g.ev('foes.map(f=>f.hp)'), hp0, 'chegando: sem dano nos inimigos');
  assert.equal(g.ev('heroHp>=stats().hp'), true, 'chegando: sem dano no herói');
  const k0 = g.ev('S.kills');
  g.ev('for(const f of foes)f.arrAt=0;for(let i=0;i<20;i++)tick(.1)');
  assert.ok(g.ev('S.kills') > k0 || g.ev('foes.some(f=>f.hp<f.max)'), 'chegou: a luta começa (dano ou abate)');
});
