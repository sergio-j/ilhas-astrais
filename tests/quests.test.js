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

test('aprimorar em lote: ×5, ×10 e Máx somam os custos, respeitam o ouro e contam na missão', () => {
  const g = fresh();
  g.ev('for(const sl of SLOTS)S.items[sl.k]=mkItem(sl,3,50)');
  const c = g.ev('[0,1,2,3,4].map(i=>Math.floor(BAL.item.enhCost*Math.pow(BAL.item.enhGrowth,i))).reduce((a,b)=>a+b,0)');
  assert.equal(g.ev("enhCostN('weapon',5)"), c);
  g.ev('S.gold=0');                                                    // sem ouro: nada acontece
  assert.equal(g.ev("buyEnhN('weapon',5)"), 0); assert.equal(g.ev('S.enh.weapon||0'), 0);
  g.ev(`S.gold=${c + 10};S.mq.enh.p=0`);
  assert.equal(g.ev("buyEnhN('weapon',5)"), 5);
  assert.equal(g.ev('S.enh.weapon'), 5); assert.equal(g.ev('S.gold'), 10); assert.equal(g.ev('S.mq.enh.p'), 5);
  // ouro para 3 níveis: ×10 compra só 3
  g.ev("S.enh.weapon=0;S.gold=enhCostN('weapon',3)+1");
  assert.equal(g.ev("buyEnhN('weapon',10)"), 3); assert.equal(g.ev('S.enh.weapon'), 3);
  // Máx gasta o que der e nunca deixa o ouro negativo
  g.ev("S.enh.weapon=0;S.gold=100000");
  const n = g.ev("enhAfford('weapon')");
  assert.ok(n > 5);
  assert.equal(g.ev("buyEnhN('weapon','max')"), n); assert.ok(g.ev('S.gold') >= 0);
  assert.ok(g.ev('S.gold') < g.ev("enhCost('weapon')"));               // sobrou menos que o próximo nível
  g.ev('S.gold=1e9;S.items.helm=null');                                // slot vazio: não há o que aprimorar
  assert.equal(g.ev("buyEnhN('helm',5)"), 0); assert.equal(g.ev('S.gold'), 1e9);
});

test('aprimorar tudo: gasta no equipado mais barato, nunca passa do ouro e conta na missão', () => {
  const g = fresh();
  g.ev('for(const sl of SLOTS)S.items[sl.k]=mkItem(sl,3,50)');
  const nSlots = g.ev('SLOTS.filter(sl=>S.items[sl.k]).length');
  g.ev('S.gold=0');
  assert.equal(g.ev('enhAllPlan().n'), 0); assert.equal(g.ev('enhAll()'), 0);
  assert.equal(g.ev('enhMinCost()'), g.ev('BAL.item.enhCost'));
  g.ev('S.gold=50000;S.mq.enh.p=0');
  const plan = JSON.parse(JSON.stringify(g.ev('enhAllPlan()')));
  assert.ok(plan.n > nSlots);                                          // dá para subir todo mundo mais de uma vez
  assert.ok(plan.cost <= 50000);
  const lv = Object.values(plan.per);                                  // sobem parelhos: diferença de 1 nível no máximo
  assert.ok(Math.max(...lv) - Math.min(...lv) <= 1);
  assert.equal(g.ev('S.gold'), 50000);                                 // o plano não mexe no estado
  const n = g.ev('enhAll()');
  assert.equal(n, plan.n); assert.equal(g.ev('S.gold'), 50000 - plan.cost); assert.ok(g.ev('S.gold') >= 0);
  assert.equal(g.ev('S.mq.enh.p'), plan.n);
  assert.equal(g.ev('Object.values(S.enh).reduce((a,b)=>a+b,0)'), plan.n);
  g.ev('S.gold=1e9;S.items.helm=null'); const p2 = JSON.parse(JSON.stringify(g.ev('enhAllPlan()')));
  assert.equal(p2.per.helm, undefined);                                // slot vazio não recebe nível
});

test('bolinha de invocação: só acende com recurso novo para uma rodada ×10 e some ao olhar ou gastar', () => {
  const g = fresh();
  const p10 = g.ev('BAL.core.pull10'), c10 = g.ev('BAL.skillGacha.cost.crystals.ten');
  g.ev('S.frags=5000;S.crystals=9999;S.tk=50');                       // saldo alto no início não acende nada
  assert.equal(g.ev('!!summonDot()'), false);
  g.ev(`S.frags=5000+${p10 - 1}`); assert.equal(g.ev('!!summonDot()'), false);
  g.ev(`S.frags=5000+${p10}`);     assert.equal(g.ev('!!summonDot()'), true);
  g.ev('dotSeen()');               assert.equal(g.ev('!!summonDot()'), false);   // abrir a aba apaga
  g.ev(`S.crystals+=${c10}`);      assert.equal(g.ev('!!summonDot()'), true);    // cristais novos também acendem
  g.ev('dotSeen()');
  g.ev('S.frags=100');             assert.equal(g.ev('!!summonDot()'), false);   // gastar não acende
  g.ev(`S.frags=100+${p10}`);      assert.equal(g.ev('!!summonDot()'), true);    // e o saldo menor vira a nova referência
});
