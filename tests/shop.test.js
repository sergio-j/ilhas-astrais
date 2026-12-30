'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('pacotes de cristais são só dados: nada os compra', () => {
  const g = loadGame();
  assert.ok(g.ev('BAL.shop.packs.length') >= 3);
  assert.equal(g.ev('BAL.shop.packs.every(p=>p.crystals>0&&p.brl>0)'), true);
  assert.equal(g.ev('typeof shopBuy("cr50")'), 'boolean');
  g.ev('S=fresh();S.crystals=1e6');
  assert.equal(g.ev('shopBuy("cr50")'), false); // não é um item de loja
  assert.equal(g.ev('S.crystals'), 1e6);
  assert.match(g.ev('BAL.shop.payNote'), /versão online/);
});

test('loja: fragmentos por cristais, tickets e log de transações', () => {
  const g = loadGame({ now: 1.8e12 });
  g.ev('S=fresh();S.crystals=200;S.frags=0;');
  assert.equal(g.ev('shopBuy("frag10")'), true);
  assert.equal(g.ev('S.frags'), 12); assert.equal(g.ev('S.crystals'), 170);
  assert.equal(g.ev('shopBuy("tk5")'), true);
  assert.equal(g.ev('S.tk'), 5); assert.equal(g.ev('S.crystals'), 125);
  const log = g.ev('JSON.parse(JSON.stringify(S.log))');
  assert.equal(log.length, 4); // 2 compras: gasto + ganho cada
  assert.deepEqual(log[0], { t: 1.8e12, k: 'shop', c: 'crystals', d: -30, b: 170, n: 'Pacote de Fragmentos' });
  assert.equal(log[1].c, 'frags'); assert.equal(log[1].d, 12); assert.equal(log[1].b, 12);
  assert.equal(log[3].c, 'tk'); assert.equal(log[3].b, 5);
});

test('loja: sem saldo não compra nem registra', () => {
  const g = loadGame();
  g.ev('S=fresh();S.crystals=5;');
  assert.equal(g.ev('shopBuy("frag10")'), false);
  assert.equal(g.ev('S.crystals'), 5); assert.equal(g.ev('S.log.length'), 0); assert.equal(g.ev('S.frags'), g.ev('BAL.start.frags'));
});

test('loja: pacote de fragmentos por ouro escala com a fase', () => {
  const g = loadGame();
  g.ev('S=fresh();S.best=1;');
  const p1 = g.ev('shopPrice(BAL.shop.goods.find(x=>x.id==="fragG")).v');
  g.ev('S.best=20');
  assert.ok(g.ev('shopPrice(BAL.shop.goods.find(x=>x.id==="fragG")).v') > p1 * 5);
  g.ev('S.gold=1e9;S.frags=0');
  assert.equal(g.ev('shopBuy("fragG")'), true);
  assert.equal(g.ev('S.frags'), 5); assert.equal(g.ev('S.log[0].c'), 'gold');
});

test('ampliar mochila: aumenta capacidade, preço sobe e há limite', () => {
  const g = loadGame();
  g.ev('S=fresh();S.crystals=1e6');
  assert.equal(g.ev('invMax()'), 60);
  const c1 = g.ev('shopPrice(BAL.shop.goods.find(x=>x.id==="bag")).v');
  assert.equal(g.ev('shopBuy("bag")'), true);
  assert.equal(g.ev('invMax()'), 70);
  assert.ok(g.ev('shopPrice(BAL.shop.goods.find(x=>x.id==="bag")).v') > c1);
  assert.equal(g.ev('S.log.filter(e=>e.k==="shop").length'), 1); // só o gasto: bagX não é moeda
  for (let i = 0; i < 10; i++) g.ev('shopBuy("bag")');
  assert.equal(g.ev('S.bagX'), g.ev('BAL.shop.bagMax'));
  assert.equal(g.ev('shopBuy("bag")'), false);
  // mochila maior vale para puxadas
  g.ev('S.auto=false;S.frags=100;S.inv=[];for(let i=0;i<60;i++)S.inv.push(mkItem(SLOT.ring,0,1));pull(1)');
  assert.equal(g.ev('S.inv.length'), 61);
});

test('ticket paga invocação de habilidade e entra no histórico', () => {
  const g = loadGame({ seed: 4 });
  g.ev('S=fresh();S.tk=3;S.crystals=0');
  const r = g.ev('summonSkill(1,"tk")');
  assert.equal(r.length, 1); assert.equal(g.ev('S.tk'), 2);
  assert.equal(g.ev('S.log[S.log.length-1].c'), 'tk');
  g.ev('S.tk=0');
  assert.equal(g.ev('summonSkill(1,"tk")'), null);
});

test('histórico: limite, ordem, e missão/chefe/pets registram', () => {
  const g = loadGame({ now: 1.8e12 });
  g.ev('S=fresh();S.crystals=0;');
  for (let i = 0; i < 200; i++) g.ev('logTx("boss","crystals",1)');
  assert.equal(g.ev('S.log.length'), g.ev('BAL.log.max'));
  g.ev('S=fresh();S.qk=99;claimQuest()');
  assert.equal(g.ev('S.log[0].k'), 'quest'); assert.ok(g.ev('S.log[0].d') > 0);
  g.ev('S.crystals=100;buyPet(0)');
  assert.equal(g.ev('S.log[1].k'), 'pet'); assert.equal(g.ev('S.log[1].n'), 'Vaga-lume');
  // save/load preserva o log e sanitize descarta lixo
  g.ev('save();S=fresh();load()');
  assert.equal(g.ev('S.log.length'), 2);
  g.ctx.__o = { v: 4, log: [{ t: 1, k: 'x', c: 'ouro', d: 1, b: 1 }, { t: 5, k: 'shop', c: 'gold', d: -3, b: 7 }, null, 'lixo'] };
  assert.equal(g.ev('sanitize(migrate(__o)).log.length'), 1);
});

test('economia: reciclar nunca devolve >=100% do custo do giro do Núcleo, em nenhum nível do Núcleo', () => {
  const g = loadGame();
  const pull = g.ev('BAL.core.pull1');
  const max = g.ev('CORE_MAX');
  const pityAt = g.ev('PITY_AT'), pityTier = g.ev('PITY_TIER');
  const R = g.ev('BAL.item.recycleFrags');
  const ev = (w, min) => { let tot = 0, s = 0; for (let i = min; i < w.length; i++) { tot += w[i]; s += w[i] * (R[i] || 0); } return s / tot; };
  for (let lv = 1; lv <= max; lv++) {
    const w = g.ev(`coreWeightsAt(${lv})`);
    // nv sem chance na raridade da garantia (nv1): a garantia cai na melhor raridade que existe (ver rollRar)
    const piso = w.slice(pityTier).some((x) => x > 0) ? pityTier : w.map((x) => x > 0).lastIndexOf(true);
    const retorno = (ev(w, 0) * (pityAt - 1) + ev(w, piso)) / pityAt / pull;
    assert.ok(retorno < 0.9, `Núcleo nv${lv}: reciclar devolve ${(retorno * 100).toFixed(0)}% do custo do giro (limite 90%)`);
  }
});

test('garantia (pity) no Núcleo nv1 não entrega a raridade mais alta do jogo', () => {
  const g = loadGame({ seed: 5 });
  g.ev('S.core.lv=1;S.pity=24');
  const w = g.ev('coreWeightsAt(1)');
  const melhor = w.map((x) => x > 0).lastIndexOf(true);
  for (let i = 0; i < 50; i++) assert.ok(g.ev('rollRar()') <= melhor, 'garantia sorteou raridade que o nv1 não tem');
});
