'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

const fresh = () => { const g = loadGame({ seed: 7, now: 1.8e12 }); g.ev('S=fresh();S.best=80;S.stage=80;S.lvl=60'); return g; };

test('missões extras: meta e recompensa crescem por nível e coletar zera o progresso', () => {
  const g = fresh();
  const d0 = g.ev("mqDef(BAL.questExtra.find(q=>q.k==='skill'))");
  assert.equal(d0.g, 20); assert.equal(d0.gem, 8);
  g.ev("S.mq.skill.p=19;claimMq('skill')");                       // incompleta: nada acontece
  assert.equal(g.ev('S.crystals'), 0); assert.equal(g.ev('S.mq.skill.n'), 0);
  g.ev("S.mq.skill.p=25;claimMq('skill')");
  assert.equal(g.ev('S.crystals'), 8); assert.equal(g.ev('S.mq.skill.n'), 1); assert.equal(g.ev('S.mq.skill.p'), 0);
  const d1 = g.ev("mqDef(BAL.questExtra.find(q=>q.k==='skill'))");
  assert.equal(d1.g, 35); assert.equal(d1.gem, 12);
  // teto da meta, recompensa continua subindo
  g.ev("S.mq.skill.n=500");
  assert.equal(g.ev("mqDef(BAL.questExtra.find(q=>q.k==='skill')).g"), 600);
});

test('missões extras contam: habilidade, chefe, Covil, aprimorar e reciclar', () => {
  const g = fresh();
  g.ev('for(const sl of SLOTS)S.items[sl.k]=mkItem(sl,3,50)');
  g.ev("S.gold=1e18;spawn();castSkill(0,stats())");
  assert.equal(g.ev('S.mq.skill.p'), 1);
  g.ev("buyEnh('weapon')"); assert.equal(g.ev('S.mq.enh.p'), 1);
  g.ev("S.gold=0;buyEnh('weapon')"); assert.equal(g.ev('S.mq.enh.p'), 1);   // sem ouro não conta
  g.ev("S.inv=[mkItem(SLOT.weapon,0,5),mkItem(SLOT.weapon,0,5)];recycleItems([0,1])");
  assert.equal(g.ev('S.mq.recycle.p'), 2);
  g.ev("foes.length=0;S.kills=0;spawn();const b=foes[0];b.boss=true;kill(b)");
  assert.equal(g.ev('S.mq.boss.p'), 1);
  g.ev("S.lair=0;lairClear()");
  assert.equal(g.ev('S.mq.lair.p'), 1);
});

test('questList junta a missão principal e as extras; salvar mantém o progresso e lixo é saneado', () => {
  const g = fresh();
  assert.equal(g.ev('questList().length'), 1 + g.ev('BAL.questExtra.length'));
  g.ev("S.mq.boss={n:3,p:2}");
  const o = JSON.stringify(g.ev('JSON.parse(JSON.stringify(S))'));
  g.ev('S=sanitize(migrate(JSON.parse(' + JSON.stringify(o) + ')))');
  assert.equal(g.ev('S.mq.boss.n'), 3); assert.equal(g.ev('S.mq.boss.p'), 2);
  g.ev("S=sanitize(migrate({v:8,mq:{skill:{n:-5,p:'x'},boss:{n:1e9,p:-3}}}))");
  assert.equal(g.ev('S.mq.skill.n'), 0); assert.equal(g.ev('S.mq.skill.p'), 0);
  assert.equal(g.ev('S.mq.boss.n'), 9999); assert.equal(g.ev('S.mq.boss.p'), 0);
  assert.equal(g.ev('S.mq.lair.n'), 0);                            // save antigo: tudo zerado
});
