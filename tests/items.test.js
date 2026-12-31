'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('tipos por classe: armas, mão secundária, chapéu, calça e anel existem', () => {
  const g = loadGame();
  const tipos = (slot) => g.ev(`typesOf("${slot}").map(t=>t.k)`);
  assert.deepEqual(tipos('weapon').sort(), ['axe', 'bow', 'dagger', 'staff', 'sword', 'twig', 'wand']);
  assert.deepEqual(tipos('off').sort(), ['book', 'dagger2', 'orb', 'quiver', 'shield']);
  assert.deepEqual(tipos('helm').sort(), ['hat', 'helm']);
  assert.deepEqual(tipos('pants'), ['pants']); assert.deepEqual(tipos('ring'), ['ring']);
  const cls = (t) => g.ev(`TYPE.${t}.cls`);
  assert.equal(cls('sword'), 'guard'); assert.equal(cls('axe'), 'guard'); assert.equal(cls('shield'), 'guard');
  assert.equal(cls('bow'), 'hunter'); assert.equal(cls('dagger'), 'rogue'); assert.equal(cls('dagger2'), 'rogue'); assert.equal(cls('quiver'), 'hunter');
  for (const t of ['staff', 'wand', 'book', 'orb']) assert.equal(cls(t), 'arcane');
});

test('mkItem gera todos os tipos, com ícone e nome em português por tipo', () => {
  const g = loadGame({ seed: 3 });
  const vistos = new Set();
  for (let i = 0; i < 1200; i++) {
    g.ev(`S.cls=${['"guard"', '"hunter"', '"arcane"'][i % 3]}`);
    const it = g.ev('mkItem(SLOT.weapon,2,5)');
    vistos.add(it.t);
    assert.equal(g.ev(`TYPE.${it.t}.slot`), 'weapon');
  }
  assert.deepEqual([...vistos].sort(), ['bow', 'staff', 'sword']); // com classe, só a arma da classe
  g.ev('S=fresh()');
  g.ev('var A=mkItem(SLOT.weapon,1,3,"staff"),B=mkItem(SLOT.weapon,0,3,"sword"),C=mkItem(SLOT.boots,6,3)');
  assert.equal(g.ev('A.t'), 'staff'); assert.equal(g.ev('itemName(A)'), 'Cajado de Brasa');
  assert.equal(g.ev('itemName(B)'), 'Espada Simples');
  assert.equal(g.ev('itemName(C)'), 'Botas Divinas');
  assert.match(g.ev('slotIconHtml("weapon",A)'), /slot_staff\.png/);
  // tipo inválido para o espaço é ignorado (sorteia dentro do espaço)
  assert.equal(g.ev('TYPE[mkItem(SLOT.weapon,0,1,"shield").t].slot'), 'weapon');
});

test('estatísticas variam por tipo (cajado/varinha têm mágico; escudo tem defesa)', () => {
  const g = loadGame({ seed: 5 });
  assert.ok(g.ev('mkItem(SLOT.weapon,0,5,"staff").st.mag') > 0);
  assert.ok(g.ev('mkItem(SLOT.off,0,5,"shield").st.def') > 0);
  assert.ok(g.ev('mkItem(SLOT.off,0,5,"quiver").st.crit') > 0);
  assert.ok(g.ev('mkItem(SLOT.off,0,5,"orb").st.mag') > 0);
});

test('bônus de 10% quando a classe do herói bate com a do item', () => {
  const g = loadGame({ seed: 7 });
  g.ev('S=fresh();S.lvl=12;var W=mkItem(SLOT.weapon,3,8,"sword");S.items.weapon=W;');
  const base = g.ev('itemPower(W)');
  const atkSem = g.ev('stats(true).atk');
  g.ev("S.cls='arcane'");
  assert.equal(g.ev('itemPower(W)'), base); // classe errada: sem bônus
  g.ev("S.cls='guard'");
  const bonus = g.ev('itemPower(W)');
  assert.ok(Math.abs(bonus / base - 1.1) < 0.01, `${bonus}/${base}`);
  assert.equal(g.ev('clsMatch(W)'), true);
  // qualquer classe pode equipar o item; o atributo de ATQ do item cresce 10% só com a classe certa
  g.ev("S.cls='hunter'");
  const atkHunter = g.ev('stats(true).atk');
  g.ev("S.cls='guard'");
  assert.ok(g.ev('stats(true).atk') > atkHunter * 0.99 && atkSem > 0);
  assert.equal(g.ev('BAL.item.classBonus'), 0.1);
});

test('equipar melhor considera o bônus de classe', () => {
  const g = loadGame({ seed: 8 });
  g.ev("S=fresh();S.lvl=12;S.cls='guard';var A=mkItem(SLOT.weapon,2,5,'staff'),B=mkItem(SLOT.weapon,2,5,'sword');");
  // iguala o poder bruto para isolar o bônus
  g.ev('B.st=JSON.parse(JSON.stringify(A.st));S.inv=[A,B];equipBest();');
  assert.equal(g.ev('S.items.weapon.t'), 'sword');
});

test('fusão mantém o tipo do primeiro item e respeita o espaço', () => {
  const g = loadGame({ seed: 12 });
  g.ev("S=fresh();S.auto=false;S.inv=[mkItem(SLOT.off,1,2,'book'),mkItem(SLOT.off,1,2,'orb'),mkItem(SLOT.off,1,2,'shield')];fuseAll();");
  assert.equal(g.ev('S.inv.length'), 1);
  assert.equal(g.ev('S.inv[0].r'), 2); assert.equal(g.ev('S.inv[0].s'), 'off'); assert.equal(g.ev('S.inv[0].t'), 'book');
});

test('venda e reciclagem funcionam com os novos itens', () => {
  const g = loadGame({ seed: 14 });
  g.ev("S=fresh();S.inv=[mkItem(SLOT.pants,1,4),mkItem(SLOT.ring,4,4)];");
  const ouro = g.ev('S.gold');
  g.ev('sellInv(0)');
  assert.ok(g.ev('S.gold') > ouro); assert.equal(g.ev('S.inv.length'), 1);
  const f = g.ev('S.frags'); g.ev('recycleInv(0,true)');
  assert.equal(g.ev('S.frags'), f + g.ev('BAL.item.recycleFrags[4]'));
});

test('migração v3 -> v4: itens antigos ganham tipo e nada se perde', () => {
  const g = loadGame();
  const v3 = {
    v: 3, gold: 500, crystals: 9, stage: 7, lvl: 5,
    items: { weapon: { s: 'weapon', r: 2, lv: 4, st: { atk: 10, mag: 2 } }, helm: { s: 'helm', r: 1, lv: 2, st: { def: 3 } } },
    enh: { weapon: 2 },
    inv: [{ s: 'boots', r: 0, lv: 1, st: { spd: .02 } }, { s: 'weapon', r: 3, lv: 6, st: { atk: 20 }, lk: 1 }]
  };
  g.ctx.__o = JSON.parse(JSON.stringify(v3));
  const s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.v, 8); assert.equal(g.ev('BAL.version'), 8);
  assert.equal(s.gold, 500); assert.equal(s.crystals, 9); assert.equal(s.enh.weapon, 2);
  assert.equal(s.items.weapon.t, 'staff'); assert.equal(s.items.weapon.st.atk, 10); assert.equal(s.items.helm.t, 'helm');
  assert.equal(s.inv.length, 2); assert.equal(s.inv[0].t, 'boots'); assert.equal(s.inv[1].t, 'staff'); assert.equal(s.inv[1].lk, 1);
  assert.equal(s.bagX, 0); assert.equal(s.tk, 0); assert.deepEqual([...s.log], []);
});

test('sanitize corrige tipo incompatível com o espaço e limita mochila ampliada', () => {
  const g = loadGame();
  g.ctx.__o = { v: 4, bagX: 99, tk: -5, items: { weapon: { s: 'weapon', t: 'shield', r: 1, lv: 1, st: { atk: 3 } } } };
  const s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.items.weapon.t, 'staff');
  assert.equal(s.bagX, g.ev('BAL.shop.bagMax')); assert.equal(s.tk, 0);
});

test('drops por classe: sem classe só arma neutra; com classe weapon/off só do tipo da classe', () => {
  const g = loadGame({ seed: 11 });
  g.ev('S=fresh()');
  for (let i = 0; i < 300; i++) assert.equal(g.ev('mkItem(SLOT.weapon,1,5).t'), 'twig');
  g.ev("S.cls='hunter'");
  const outros = new Set();
  for (let i = 0; i < 3000; i++) {
    assert.equal(g.ev('mkItem(SLOT.weapon,1,5).t'), 'bow'); // Caçador nunca recebe adaga
    assert.equal(g.ev('mkItem(SLOT.off,1,5).t'), 'quiver');
    for (const sl of ['helm', 'ring', 'armor']) outros.add(g.ev(`mkItem(SLOT.${sl},1,5).t`));
  }
  for (const t of ['helm', 'hat', 'ring', 'armor']) assert.ok(outros.has(t), t);
  g.ev("S.cls='guard'");
  const w = new Set(), o = new Set();
  for (let i = 0; i < 1500; i++) { w.add(g.ev('mkItem(SLOT.weapon,1,5).t')); o.add(g.ev('mkItem(SLOT.off,1,5).t')); }
  assert.deepEqual([...w], ['sword']); assert.deepEqual([...o], ['shield']);
  g.ev("S.cls='arcane'");
  assert.equal(g.ev('mkItem(SLOT.weapon,1,5).t'), 'staff'); assert.equal(g.ev('mkItem(SLOT.off,1,5).t'), 'book');
  // pull(): nenhum item sorteado pelo Núcleo foge da regra
  g.ev("S=fresh();S.cls='hunter';S.frags=500;S.inv=[];S.auto=false;pull(10);pull(10);pull(10);pull(10);pull(10)");
  const tipos = g.ev('S.inv.filter(i=>i.s==="weapon"||i.s==="off").map(i=>i.t)');
  assert.ok(tipos.length > 0); for (const t of tipos) assert.ok(t === 'bow' || t === 'quiver', t);
  // o interruptor continua valendo
  g.ev('BAL.drops.classOnly=false');
  const livre = new Set(); for (let i = 0; i < 500; i++) livre.add(g.ev('mkItem(SLOT.weapon,1,5).t'));
  assert.ok(livre.size >= 6);
});

test('herói novo começa com Graveto; escolher classe concede e equipa arma e mão secundária da classe', () => {
  const g = loadGame({ seed: 4 });
  g.ev('S=fresh();applyRaw(null)');
  assert.equal(g.ev('S.items.weapon.t'), 'twig');
  g.ev('S.lvl=10;chooseClass("hunter")');
  assert.equal(g.ev('S.items.weapon.t'), 'bow'); assert.equal(g.ev('S.items.weapon.r'), g.ev('BAL.drops.giftRarity'));
  assert.equal(g.ev('S.inv.filter(i=>i.t==="twig").length'), 1); assert.equal(g.ev('S.cg'), 1);
  assert.ok(g.msg.toasts.some(t => /Arma de classe/.test(t)));
  assert.equal(g.ev('S.items.off.t'), 'quiver'); assert.equal(g.ev('S.items.off.r'), g.ev('BAL.drops.giftRarity'));
  g.ev('S=fresh();S.lvl=10;chooseClass("guard")');
  assert.equal(g.ev('S.items.weapon.t'), 'sword'); assert.equal(g.ev('S.items.off.t'), 'shield');
});

test('migração v4 -> v6: arma e aljava da classe equipadas, nada se perde e só uma vez', () => {
  const g = loadGame({ seed: 2 });
  const v4 = () => ({ v: 4, lvl: 15, cls: 'hunter', stage: 5, best: 5, items: { weapon: { s: 'weapon', t: 'axe', r: 2, lv: 3, st: { atk: 9 } } }, inv: [] });
  g.ctx.__o = v4();
  let s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.v, 8); assert.equal(s.items.weapon.t, 'bow'); assert.equal(s.items.off.t, 'quiver'); assert.equal(s.cg, 1);
  assert.deepEqual([...s.inv.map(i => i.t)], ['axe']); // o machado foi para a mochila
  g.ctx.__o = JSON.parse(JSON.stringify(s)); // já v6: não concede de novo
  s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.items.weapon.t, 'bow'); assert.equal(s.inv.length, 1);
});

test('migração v5 -> v6: Caçador com adaga e sem mão secundária recebe arco e aljava equipados', () => {
  const g = loadGame({ seed: 6 });
  const v5 = () => ({ v: 5, lvl: 15, cls: 'hunter', cg: 1, stage: 5, best: 5,
    items: { weapon: { s: 'weapon', t: 'dagger', r: 2, lv: 3, st: { atk: 9, crit: .01 } } }, inv: [] });
  g.ctx.__o = v5();
  let s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.v, 8); assert.equal(s.items.weapon.t, 'bow'); assert.equal(s.items.off.t, 'quiver');
  assert.deepEqual([...s.inv.map(i => i.t)], ['dagger']);
  // mão secundária de outra classe vai para a mochila; item da classe certa fica
  const o = v5(); o.items.off = { s: 'off', t: 'shield', r: 1, lv: 1, st: { def: 3 } }; g.ctx.__o = o;
  s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.items.off.t, 'quiver'); assert.ok(s.inv.some(i => i.t === 'shield'));
  const k = v5(); k.items.weapon = { s: 'weapon', t: 'bow', r: 1, lv: 1, st: { atk: 5 } };
  k.items.off = { s: 'off', t: 'quiver', r: 1, lv: 1, st: { atk: 2 } }; g.ctx.__o = k;
  s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.inv.length, 0); assert.equal(s.items.weapon.st.atk, 5); assert.equal(s.items.off.st.atk, 2);
  // sem classe: nada é concedido
  g.ctx.__o = { v: 5, lvl: 3 }; s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.inv.length, 0); assert.equal(s.items.off, undefined);
});

test('log de batalha: abates, drops e fase concluída viram linhas (e nenhum toast do combate)', () => {
  const g = loadGame({ seed: 9 });
  g.ev("S=fresh();S.lvl=5;S.stage=1;S.kills=4;spawn();var e=foes[0];kill(e)");
  const tx = g.msg.battle.map(b => b.k);
  assert.ok(tx.includes('kill')); assert.ok(tx.includes('stage'));
  assert.equal(g.msg.toasts.length, 0);
  g.ev("S.stage=1;S.kills=0;heroHp=-1;die(stats())");
  assert.ok(g.msg.battle.some(b => b.k === 'death')); assert.equal(g.msg.toasts.length, 0);
  g.ev("S=fresh();S.frags=3;S.auto=false;pull(1)");
  assert.ok(g.msg.battle.some(b => b.k === 'drop' && /Núcleo/.test(b.h)));
});
