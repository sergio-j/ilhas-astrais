'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('queimadura causa DoT durante a duração e some', () => {
  const g = loadGame();
  g.ev("var fx={};applyStatus(fx,'burn',10,{});var tot=0;for(let i=0;i<100;i++)tot+=fxTick(fx,.1);");
  const d = g.ev('BAL.status.burn.dur');
  assert.ok(Math.abs(g.ev('tot') - 10 * d) < 0.2);
  assert.equal(g.ev("hasFx(fx,'burn')"), false);
});

test('veneno empilha até o máximo e multiplica o DoT', () => {
  const g = loadGame();
  g.ev("var fx={};for(let i=0;i<5;i++)applyStatus(fx,'poison',2,{});");
  assert.equal(g.ev('fx.poison.n'), g.ev('BAL.status.poison.maxStacks'));
  assert.ok(Math.abs(g.ev('fxTick(fx,1)') - 2 * 3) < 1e-9);
});

test('congelamento reduz a velocidade e expira', () => {
  const g = loadGame();
  g.ev("var fx={};applyStatus(fx,'freeze',0,{});");
  assert.ok(Math.abs(g.ev('slowOf(fx)') - 0.6) < 1e-9);
  g.ev('fxTick(fx,100)');
  assert.equal(g.ev('slowOf(fx)'), 1);
});

test('atordoamento impede ações, expira e dá imunidade temporária', () => {
  const g = loadGame();
  g.ev("var fx={};var a=applyStatus(fx,'stun',0,{});");
  assert.equal(g.ev('a'), true);
  assert.equal(g.ev('isStunned(fx)'), true);
  assert.equal(g.ev("applyStatus(fx,'stun',0,{})"), false); // já atordoado
  g.ev('fxTick(fx,BAL.status.stun.dur+.01)');
  assert.equal(g.ev('isStunned(fx)'), false);
  assert.equal(g.ev("applyStatus(fx,'stun',0,{})"), false); // imune
  g.ev('fxTick(fx,BAL.status.stun.immune+.01)');
  assert.equal(g.ev("applyStatus(fx,'stun',0,{})"), true);
});

test('chefe resiste a controle (duração menor)', () => {
  const g = loadGame();
  g.ev("var a={},b={};applyStatus(a,'stun',0,{});applyStatus(b,'stun',0,{boss:true});");
  assert.ok(Math.abs(g.ev('b.stun.t') - g.ev('a.stun.t') * 0.5) < 1e-9);
});

test('escudo absorve dano antes do HP e expira', () => {
  const g = loadGame();
  g.ev("var fx={};applyStatus(fx,'shield',50,{});");
  assert.equal(g.ev('absorb(fx,20)'), 0);
  assert.equal(g.ev('absorb(fx,60)'), 30);
  assert.equal(g.ev("hasFx(fx,'shield')"), false);
  g.ev("applyStatus(fx,'shield',50,{});fxTick(fx,100)");
  assert.equal(g.ev('absorb(fx,10)'), 10);
});

test('DoT de queimadura derruba o HP de um inimigo no tick', () => {
  const g = loadGame({ seed: 3 });
  g.ev("spawn();foes.forEach(f=>{f.hp=f.max=1e6;f.t=-1e9});applyStatus(foes[0].fx,'burn',100,{});");
  const antes = g.ev('foes[0].hp');
  g.ev('tick(.1)');
  assert.ok(g.ev('foes[0].hp') < antes - 9.9);
});

test('Ilha Vulcânica queima e Pântano envenena o herói', () => {
  const g = loadGame({ seed: 5 });
  for (const [stage, k] of [[21, 'poison'], [31, 'burn']]) {
    g.ev(`S=fresh();S.stage=${stage};heroFx={};foes=[];spawn();var f=foes[0];f.atk=10;`);
    g.ev('var st=stats();setRng(()=>0)'); // sempre acerta (dodge 0) e sempre procura o status
    g.ev('foeAttack(st,f)');
    assert.equal(g.ev(`hasFx(heroFx,'${k}')`), true, k);
  }
});

test('habilidade Chuva Astral aplica queimadura nos inimigos', () => {
  const g = loadGame();
  g.ev("S=fresh();spawn();setRng(()=>0);var st=stats();castSkill(0,st)");
  assert.equal(g.ev("foes.every(f=>f.hp<=0||hasFx(f.fx,'burn'))"), true);
});

test('Brilho Restaurador concede escudo', () => {
  const g = loadGame();
  g.ev('S=fresh();heroFx={};var st=stats();castSkill(1,st)');
  assert.equal(g.ev("hasFx(heroFx,'shield')"), true);
});
