'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

const T0 = 1.8e12;
const mk = (seed) => {
  const g = loadGame({ seed: seed || 5, now: T0 });
  g.ev('S=fresh();S.best=80;S.stage=80;S.lvl=60');
  return g;
};
/* limpa a onda atual do Covil matando todos os monstros */
const J = (x) => JSON.stringify(x);
const clearWave = (g) => g.ev('for(const f of foes.slice())kill(f)');

test('18 cartas: 6 mundos x [comum, rara, épica], efeitos em % e fragmentos 20/40/120', () => {
  const g = mk();
  assert.equal(g.ev('NCARDS'), 18);
  assert.equal(J(g.ev('BAL.cards.need')), J([20, 40, 120]));
  assert.equal(g.ev('cardRar(0)'), 0); assert.equal(g.ev('cardRar(1)'), 1); assert.equal(g.ev('cardRar(2)'), 2);
  assert.equal(g.ev('cardWing(17)'), 5);
  // cada carta casa com o sprite da ordem PX_MON, e os efeitos usam só chaves conhecidas de bônus
  for (let i = 0; i < 18; i++) {
    assert.equal(g.ev(`CARDS[${i}].k`), g.ev(`PX_MON[${Math.floor(i / 3)}][${i % 3}]`), 'sprite da carta ' + i);
    const eff = g.ev(`CARDS[${i}].eff`);
    for (const k of Object.keys(eff)) { assert.ok(g.ev(`BLBL.${k}!==undefined`), 'chave ' + k); assert.ok(eff[k] > 0 && eff[k] <= 0.1, 'carta fraca/ok: ' + k); }
  }
  // épica vale mais que a comum do mesmo mundo (soma dos bônus)
  const sum = (i) => Object.values(g.ev(`CARDS[${i}].eff`)).reduce((a, b) => a + b, 0);
  assert.ok(sum(2) > sum(0));
});

test('chaves: começam cheias, gastar inicia a regeneração e o teto vale', () => {
  const g = mk();
  const cap = g.ev('BAL.lair.keys.cap'), per = g.ev('BAL.lair.keys.regenSec');
  assert.equal(g.ev('lairKeys()'), cap);
  assert.equal(g.ev('lairSpend(1)'), true);
  assert.equal(g.ev('lairKeys()'), cap - 1);
  g.ev(`Date.now=()=>${T0 + per * 1000 * 1.5}`);                 // 1,5 período depois: +1 chave
  assert.equal(g.ev('lairKeys()'), cap);
  g.ev('S.lk={n:0,t:Date.now()}');
  assert.equal(g.ev('lairSpend(1)'), false);                       // sem chave não gasta
  g.ev(`Date.now=()=>${T0 + per * 1000 * 1.5 + per * 1000 * 3.2}`);
  assert.equal(g.ev('lairKeys()'), 3);
  g.ev(`Date.now=()=>${T0 + per * 1000 * 1000}`);                  // muito depois: nunca passa do teto
  assert.equal(g.ev('lairKeys()'), cap);
  g.ev(`Date.now=()=>${T0 - 5e6}`);                                 // relógio voltou: não ganha chave de graça
  g.ev('S.lk={n:2,t:Date.now()+9e9}');
  assert.equal(g.ev('lairKeys()'), 2);
});

test('Covil: onda gasta 1 chave, não mexe em fase/ouro/XP e rola fragmentos da carta do andar', () => {
  const g = mk();
  g.ev('BAL.lair.drop[0].p=1;BAL.lair.drop[0].min=2;BAL.lair.drop[0].max=2;BAL.lair.drop[0].full=0;BAL.lair.stone.p=0;BAL.lair.stone.pity=1e9');
  const cap = g.ev('BAL.lair.keys.cap');
  g.ev('S.kills=2;S.gold=7;S.xp=3');
  assert.equal(g.ev('lairEnter(0)'), true);
  g.ev('spawn()');                                              // 1ª onda nasce
  assert.equal(g.ev('lairKeys()'), cap - 1);
  assert.equal(g.ev('foes.length'), 3);                         // comum: 3 monstros
  assert.equal(g.ev('foes.every(f=>f.lair&&f.fix===0&&f.z===0)'), true);
  clearWave(g);
  assert.equal(g.ev('S.cf[0]'), 2);
  assert.equal(g.ev('S.stage'), 80); assert.equal(g.ev('S.kills'), 2); assert.equal(g.ev('S.gold'), 7); assert.equal(g.ev('S.xp'), 3);
  // 10 ondas x 2 fragmentos = 20: a carta sai e o contador zera
  for (let i = 0; i < 9; i++) { g.ev('spawn()'); clearWave(g); }
  assert.equal(g.ev('S.cards[0]'), 1); assert.equal(g.ev('S.cf[0]'), 0);
  // carta já obtida: não rola mais fragmentos desse andar
  g.ev('spawn()'); clearWave(g);
  assert.equal(g.ev('S.cf[0]'), 0);
});

test('Covil: chefe aparece sozinho, andar trancado e sem chave não entram', () => {
  const g = mk();
  assert.equal(g.ev('lairEnter(17)'), true);                    // best 80: mundo 6 (fase 51+) aberto
  g.ev('spawn()');
  assert.equal(g.ev('foes.length'), 1); assert.equal(g.ev('foes[0].boss'), true);
  g.ev('lairExit()');
  g.ev('S.best=5;S.stage=5');
  assert.equal(g.ev('lairEnter(3)'), false);                    // mundo 2 só a partir da fase 11
  g.ev('S.best=80;S.lk={n:0,t:Date.now()}');
  assert.equal(g.ev('lairEnter(0)'), false);
});

test('Covil: sem chave volta à campanha; 2 derrotas seguidas encerram', () => {
  const g = mk();
  g.ev('S.lk={n:1,t:Date.now()}');
  g.ev('lairEnter(0);spawn()');                                 // gasta a única chave
  clearWave(g);
  g.ev('spawn()');                                              // sem chave: sai do Covil
  assert.equal(g.ev('S.lair'), -1);
  assert.ok(g.ev('foes.length') >= 1);                          // e a campanha spawnou
  g.ev('S=fresh();S.best=80;S.stage=80;S.lvl=60;lairEnter(2);spawn()');
  const st = g.ev('stats()');
  g.ev('die(stats())'); assert.equal(g.ev('S.lair'), 2); assert.equal(g.ev('S.lloss'), 1);
  assert.equal(g.ev('S.stage'), 80);                            // morrer no Covil não desce fase nem entra em treino
  assert.equal(g.ev('S.farm'), 0);
  g.ev('spawn();die(stats())'); assert.equal(g.ev('S.lair'), -1);
  assert.ok(st.hp > 0);
});

test('pedra de slot: respeita o teto guardado e a garantia (pity)', () => {
  const g = mk();
  g.ev('BAL.lair.stone.p=0;BAL.lair.stone.pity=3;BAL.lair.stone.hold=2;BAL.lair.drop[0].p=0;BAL.lair.drop[0].full=0');
  for (let i = 0; i < 2; i++) g.ev('lairRoll(0)');
  assert.equal(g.ev('S.stones'), 0);
  g.ev('lairRoll(0)'); assert.equal(g.ev('S.stones'), 1);       // 3ª onda sem pedra: garantida
  for (let i = 0; i < 30; i++) g.ev('lairRoll(0)');
  assert.equal(g.ev('S.stones'), 2);                            // teto = hold, não acumula pilhas
});

test('slots: abrir gasta pedra, carta precisa ser sua, limite de cópias e bônus em %', () => {
  const g = mk();
  g.ev('for(const sl of SLOTS)S.items[sl.k]=mkItem(sl,3,50)');
  const base = g.ev('stats(true).hp');
  g.ev("S.cards[0]=1;S.stones=3"); // Brotinho: +2% de vida
  assert.equal(g.ev("sockOpen(S.items.helm)"), true);
  assert.equal(g.ev('S.stones'), 2);
  assert.equal(g.ev("sockSet(S.items.helm,0,5)"), false);       // carta que não tem
  assert.equal(g.ev("sockSet(S.items.helm,0,0)"), true);
  const hp1 = g.ev('stats(true).hp');
  const lv = g.ev('BAL.hero.lvStat*(S.lvl-1)');
  assert.ok(Math.abs(hp1 / base - (1 + lv + 0.02) / (1 + lv)) < 1e-9, 'hpM +2%: ' + hp1 / base);
  // 3 cópias valem; a 4ª recusa
  g.ev("sockOpen(S.items.helm);sockOpen(S.items.armor)");       // helm: 2 slots, armor: 1
  assert.equal(g.ev("sockSet(S.items.helm,1,0)"), true);
  assert.equal(g.ev("sockSet(S.items.armor,0,0)"), true);
  assert.equal(g.ev('S.stones'), 0);
  assert.equal(g.ev("sockOpen(S.items.armor)"), false);          // sem pedra
  g.ev('S.stones=1;sockOpen(S.items.armor)');
  assert.equal(g.ev("sockSet(S.items.armor,1,0)"), false);       // 4ª cópia
  assert.ok(Math.abs(g.ev('stats(true).hp') / base - (1 + lv + 0.06) / (1 + lv)) < 1e-9);
  // máximo de 2 slots por item
  g.ev('S.stones=1');
  assert.equal(g.ev("sockOpen(S.items.helm)"), false);
});

test('item com slot é protegido em massa; venda unitária pede confirmação e guarda o layout para refazer', () => {
  const g = mk();
  g.ev("S.cards[0]=1;S.stones=2");
  g.ev("const a=mkItem(SLOT.weapon,0,5),b=mkItem(SLOT.weapon,0,5);S.inv=[a,b];S.items.weapon=mkItem(SLOT.weapon,1,9);sockOpen(a);sockSet(a,0,0)");
  assert.equal(g.ev('recyclePlan(9).n'), 1);                    // só o item sem slot entra no "reciclar tudo"
  g.ev('sellCommon()');
  assert.equal(g.ev('S.inv.length'), 1);                        // o com slot ficou
  g.ev('sellInv(0)');
  assert.equal(g.ev('S.inv.length'), 1);                        // sem confirmar: não vende
  assert.ok(g.msg.modals.length > 0);
  g.ev('sellInv(0,true)');
  assert.equal(g.ev('S.inv.length'), 0);
  assert.equal(J(g.ev('S.cr.weapon')), J({ n: 1, c: [0] }));
  // refazer slots no item novo: gasta 1 pedra por slot e repõe a carta
  g.ev("S.stones=1;const w=S.items.weapon");
  assert.equal(g.ev('sockRedo(w)'), true);
  assert.equal(g.ev('S.stones'), 0);
  assert.equal(J(g.ev('w.cs')), J([0]));
  assert.equal(g.ev("S.cr.weapon===undefined"), true);
});

test('salvar/carregar mantém cartas, andar, chaves e slots; lixo é saneado', () => {
  const g = mk();
  g.ev("S.cards[4]=1;S.cf[5]=7;S.stones=2;S.sp=4;S.lair=6;S.lloss=1;S.lk={n:9,t:Date.now()}");
  g.ev("S.items.weapon=mkItem(SLOT.weapon,2,10);S.items.weapon.cs=[4,-1]");
  const o = g.ev('JSON.parse(JSON.stringify(S))');
  g.ev('S=sanitize(migrate(JSON.parse(' + JSON.stringify(JSON.stringify(o)) + ')))');
  assert.equal(g.ev('S.cards[4]'), 1); assert.equal(g.ev('S.cf[5]'), 7); assert.equal(g.ev('S.stones'), 2);
  assert.equal(g.ev('S.lair'), 6); assert.equal(g.ev('S.lk.n'), 9);
  assert.equal(J(g.ev('S.items.weapon.cs')), J([4, -1]));
  // lixo: andar inválido, cartas de menos, fragmentos acima do necessário, carta que não possui no slot
  g.ev("S=sanitize(migrate({v:8,lair:99,cards:[1],cf:[999,999],stones:99,lk:{n:1e9,t:-5},items:{weapon:{s:'weapon',t:'dagger',r:1,lv:3,st:{atk:5},cs:[7,3,9]}}}))");
  assert.equal(g.ev('S.lair'), -1);
  assert.equal(g.ev('S.cf[1]'), g.ev('BAL.cards.need[1]-1'));
  assert.equal(g.ev('S.stones'), g.ev('BAL.lair.stone.hold'));
  assert.equal(g.ev('S.lk.n'), g.ev('BAL.lair.keys.cap'));
  assert.equal(J(g.ev('(S.items.weapon&&S.items.weapon.cs)||[]')), J([-1, -1]));
  // save antigo, sem nada disso: começa com as chaves cheias
  g.ev("S=sanitize(migrate({v:8,gold:5}))");
  assert.equal(g.ev('S.lk.n'), g.ev('BAL.lair.keys.cap')); assert.equal(g.ev('S.cards.length'), 18);
});

test('offline com o Covil ligado: ondas limitadas por tempo e chaves, com o drop rolado', () => {
  const g = mk();
  g.ev('BAL.lair.drop[0].p=1;BAL.lair.drop[0].min=1;BAL.lair.drop[0].max=1;BAL.lair.drop[0].full=0;BAL.lair.stone.p=0;BAL.lair.stone.pity=1e9');
  g.ev('S.best=12;S.stage=12;S.lvl=99;S.lair=0;S.lk={n:5,t:Date.now()}'); // andar fácil: o herói de teste sobrevive
  const html = g.ev('lairOffline(8*3600)');
  assert.match(html, /5 ondas/);
  assert.equal(g.ev('S.cf[0]'), 5);
  assert.equal(g.ev('lairKeys()'), 0);
  assert.match(g.ev('lairOffline(8*3600)'), /Sem chaves/);
  // pouco tempo: poucas ondas
  g.ev('S.lk={n:36,t:Date.now()}');
  const w = g.ev('(()=>{const b=S.lc;lairOffline(30);return S.lc-b})()');
  assert.ok(w >= 1 && w <= 4, 'ondas em 30 s: ' + w);
});

test('Mago: talentos de sifão devolvem vida de habilidades e de status, com teto', () => {
  const g = mk();
  g.ev("S.cls='arcane';S.lvl=99;S.tier=2;S.tal={siphon:5,drain:6}");
  const ls = g.ev('stats(true).lsSk');
  assert.ok(Math.abs(ls - (5 * 0.006 + 6 * 0.008)) < 1e-9, 'lsSk ' + ls);
  assert.ok(ls <= g.ev('BAL.hero.cap.lsSk'));
  // habilidade de dano cura uma fração do dano causado
  g.ev('S.tal={siphon:5};spawn();heroHp=1');
  const dmgSkill = g.ev("BAL.skills.findIndex(s=>s.dmg&&s.cls==='arcane')");
  g.ev(`S.sk[${dmgSkill}]=3;castSkill(${dmgSkill},stats())`);
  assert.ok(g.ev('heroHp') > 1, 'curou com a habilidade');
  // sem o talento não cura
  g.ev('S.tal={};spawn();heroHp=1');
  g.ev(`castSkill(${dmgSkill},stats())`);
  assert.equal(g.ev('heroHp'), 1);
  // veneno/queimadura do inimigo também devolve vida
  g.ev('S.tal={siphon:5};spawn();heroHp=1;foes[0].fx={burn:{t:5,dps:1e6}};tick(0.5)');
  assert.ok(g.ev('heroHp') > 1, 'curou com o dano de status');
});

test('Covil: dificuldade FIXA por andar, não acompanha a melhor fase', () => {
  const g = loadGame();
  const ref = i => g.ev(`lairRefStage(${i})`);
  const antes = [0, 1, 2, 3, 8, 17].map(ref);
  assert.deepEqual(antes, [1, 3, 5, 11, 25, 55]);         // 10*mundo + 1 + {0,2,4}
  g.ev('S.best=343');
  assert.deepEqual([0, 1, 2, 3, 8, 17].map(ref), antes);  // mesma dificuldade com a melhor fase em 343
  const hp1 = g.ev('lairEnemy(0).hp');
  g.ev('S.best=5');
  assert.equal(g.ev('lairEnemy(0).hp'), hp1);
});
