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

// v3.2: ao passar de fase o HP é restaurado => o herói sobrevive mais (antes: 34 abates)
const EXPECTED = '{"gold":159,"total":39,"stage":1,"kills":2,"lvl":4,"xp":33,"hp":68,"crystals":3}';

/* ---------- bot de progressão: joga sozinho do Nv 1 ao 99 (calibra BAL.xp; veja as metas no comentário de BAL.xp) ---------- */
const BOT = `
var __bot={cls:'hunter',prom:0};
function botAct(){
  if(S.farm)challengeStage(); // morreu: o bot desafia de novo na hora
  if(!S.cls&&S.lvl>=BAL.classLevel)chooseClass(__bot.cls);
  if(canPromote()&&promote())__bot.prom=1;
  if(S.cls){const ks=talentList().map(t=>t.k);for(let i=0;i<8;i++)buyTalent(ks[i%ks.length])}
  if(S.inv.length>=invMax()-12){recycleAll(2,recyclePlan(2).rare)}
  while(S.frags>=10&&S.inv.length<invMax()-12)pull(10);
  while(S.frags>=1&&S.inv.length<invMax()-3)pull(1);
  if(S.gold>=coreCost()&&S.core.lv<CORE_MAX){upgradeCore();upgradeCore()}
  for(const sl of SLOTS)if(S.items[sl.k]&&S.gold>=enhCost(sl.k)&&(S.core.lv>=CORE_MAX||enhCost(sl.k)<coreCost()*.3))buyEnh(sl.k);
  for(let i=PETS.length-1;i>=0;i--){const c=S.pets[i]?petLvlCost(i):PETS[i].cost;if(S.crystals>=c){buyPet(i);break}}
  if(S.crystals>=100)summonSkill(1,'crystals');
  {const q=questDef(S.qn);if(q.p()>=q.g)claimQuest()}
  fuseAll();equipBest();
}`;
/* devolve {marks:{nível:horas simuladas}, lvl, promoted} */
function playBot(seed, maxHours, dt) {
  const g = loadGame({ seed, now: 1.8e12 });
  g.ev('S=fresh();ensureStarter();heroHp=stats().hp;spawn();' + BOT);
  const marks = {}, want = [10, 30, 60, 70, 80, 90, 99];
  let t = 0, last = 1, n = 0;
  const every = Math.round(1 / dt);
  while (t < maxHours * 3600) {
    g.ev(`tick(${dt})`); t += dt;
    if (++n % every === 0) g.ev('botAct()');
    const lv = g.ev('S.lvl');
    if (lv !== last) { last = lv; if (want.includes(lv) && !marks[lv]) marks[lv] = +(t / 3600).toFixed(2); if (lv >= 99) break; }
  }
  return { marks, lvl: g.ev('S.lvl'), tier: g.ev('S.tier'), g };
}

test('bot de progressão chega ao nível 99 (Arqueiro -> Caçador) e a curva segue as metas de calibração', () => {
  const r = playBot(7, 60, .25);
  console.log('# tempo simulado do bot (h):', JSON.stringify(r.marks));
  assert.equal(r.lvl, 99); assert.equal(r.tier, 2);
  const m = r.marks;
  assert.ok(m[10] < m[30] && m[30] < m[60] && m[60] < m[70] && m[70] < m[80] && m[80] < m[90] && m[90] < m[99]);
  assert.ok(m[60] < 1.5, 'nível 60 em ~20 min do bot'); // 1->60 rápido (inalterado)
  // 60->99 é claramente mais longo POR NÍVEL do que 1->60, e não vira um muro (≤ 60 h do bot)
  assert.ok((m[99] - m[60]) / 39 > 8 * (m[60] / 59), '60->99 mais longo por nível');
  assert.ok(m[99] < 60, 'sem muro: 99 em menos de 60 h do bot');
  assert.equal(r.g.ev('S.xp'), 0); // no teto o XP não acumula
});
