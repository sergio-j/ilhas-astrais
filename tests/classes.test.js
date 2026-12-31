'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

/* save v7 típico do usuário: Caçador nível 60 com talentos, arco e aljava */
const v7 = () => ({ v: 7, lvl: 60, xp: 5, cls: 'hunter', cg: 1, tal: { aim: 3, frenzy: 2 }, stage: 70, best: 70, nick: 'Zé_Arco',
  items: { weapon: { s: 'weapon', t: 'bow', r: 2, lv: 9, st: { atk: 40 } }, off: { s: 'off', t: 'quiver', r: 2, lv: 9, st: { atk: 12, hp: 30 } } }, inv: [] });

test('migração v7 -> v8: Caçador nível 60 vira Arqueiro (etapa 1) com a promoção disponível e nada se perde', () => {
  const g = loadGame();
  g.ctx.__o = v7();
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('S.v'), 8); assert.equal(g.ev('S.cls'), 'hunter'); assert.equal(g.ev('S.tier'), 1);
  assert.equal(g.ev('clsName(S.cls,S.tier)'), 'Arqueiro');
  assert.equal(g.ev('canPromote()'), true);
  assert.equal(g.ev('S.tal.aim'), 3); assert.equal(g.ev('S.tal.frenzy'), 2);
  assert.equal(g.ev('S.items.weapon.t'), 'bow'); assert.equal(g.ev('S.items.off.t'), 'quiver'); assert.equal(g.ev('S.lvl'), 60);
  assert.equal(g.ev('S.nick'), 'Zé_Arco');
});

test('migração v7 -> v8: quem está abaixo do 60 não vê promoção; sem classe segue Aventureiro', () => {
  const g = loadGame();
  g.ctx.__o = Object.assign(v7(), { lvl: 40 });
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('S.tier'), 1); assert.equal(g.ev('canPromote()'), false);
  g.ctx.__o = { v: 7, lvl: 5 };
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('S.cls'), ''); assert.equal(g.ev('heroTitleOf(S)'), 'Aventureiro');
  assert.equal(g.ev('canPromote()'), false);
});

test('tier forjado no save é ignorado: etapa 2 exige classe e nível de promoção', () => {
  const g = loadGame();
  g.ctx.__o = Object.assign(v7(), { v: 8, lvl: 59, tier: 2 });
  assert.equal(g.ev('sanitize(migrate(__o)).tier'), 1);
  g.ctx.__o = { v: 8, lvl: 70, cls: '', tier: 2 };
  assert.equal(g.ev('sanitize(migrate(__o)).tier'), 1);
  g.ctx.__o = Object.assign(v7(), { v: 8, tier: 2 });
  assert.equal(g.ev('sanitize(migrate(__o)).tier'), 2);
  g.ctx.__o = Object.assign(v7(), { v: 8, tier: 'x' });
  assert.equal(g.ev('sanitize(migrate(__o)).tier'), 1);
});

test('promoção: só a partir do nível 60, só uma vez, mantém ramo, talentos e equipamento', () => {
  const g = loadGame({ seed: 3 });
  g.ctx.__o = Object.assign(v7(), { lvl: 59 });
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('promote()'), false); assert.equal(g.ev('S.tier'), 1); // 59: não
  g.ev('gainXp(xpNeed(S.lvl))'); // sobe ao 60
  assert.equal(g.ev('S.lvl'), 60); assert.equal(g.ev('needPromo'), true);
  assert.ok(g.msg.battle.some(b => /Promoção disponível/.test(b.h)));
  const before = g.ev('JSON.stringify([S.items,S.tal,tpFree()])');
  assert.equal(g.ev('promote()'), true);
  assert.equal(g.ev('S.tier'), 2); assert.equal(g.ev('S.cls'), 'hunter'); // ramo: Arqueiro -> Caçador
  assert.equal(g.ev('clsName(S.cls,S.tier)'), 'Caçador'); assert.equal(g.ev('needPromo'), false);
  assert.equal(g.ev('JSON.stringify([S.items,S.tal,tpFree()])'), before); // nada some
  assert.equal(g.ev('promote()'), false); assert.equal(g.ev('canPromote()'), false); // só uma vez
  assert.equal(g.ev('S.tier'), 2);
  // ramos: Espadachim -> Cavaleiro, Mago -> Arcanista
  assert.deepEqual(['guard', 'hunter', 'arcane'].map(k => g.ev(`clsName('${k}',1)+'>'+clsName('${k}',2)`)), ['Espadachim>Cavaleiro', 'Arqueiro>Caçador', 'Mago>Arcanista']);
});

test('promoção sem classe ou em etapa 2 não faz nada; custo (se houver) é cobrado', () => {
  const g = loadGame();
  g.ev('S=fresh();S.lvl=70');
  assert.equal(g.ev('promote()'), false);
  g.ctx.__o = v7(); g.ev('S=sanitize(migrate(__o))');
  g.ev('BAL.promo.cost={crystals:50}');
  g.ev('S.crystals=10');
  assert.equal(g.ev('promote()'), false); assert.equal(g.ev('S.tier'), 1);
  g.ev('S.crystals=80');
  assert.equal(g.ev('promote()'), true); assert.equal(g.ev('S.crystals'), 30); assert.equal(g.ev('S.tier'), 2);
});

test('gratuita por padrão (BAL.promo.cost 0)', () => {
  const g = loadGame();
  g.ctx.__o = v7(); g.ev('S=sanitize(migrate(__o));S.crystals=0;S.gold=0');
  assert.equal(g.ev('promoCostOf().length'), 0); assert.equal(g.ev('promote()'), true);
});

test('talentos: os da etapa 2 só depois da promoção; os antigos continuam; respec funciona nas duas etapas', () => {
  const g = loadGame();
  g.ctx.__o = Object.assign(v7(), { tal: { aim: 5, frenzy: 5, evade: 5 } }); g.ev('S=sanitize(migrate(__o))');
  const free = g.ev('tpFree()');
  assert.equal(g.ev("buyTalent('deadeye')"), false); // etapa 2: bloqueado
  assert.ok(g.ev('BAL.cls.hunter.talents2.length') >= 4);
  assert.equal(g.ev('talentList().length'), 6 + g.ev('BAL.talentsAll.length'));
  g.ev('promote()');
  assert.equal(g.ev('talentList().length'), 6 + g.ev('BAL.cls.hunter.talents2.length') + g.ev('BAL.talentsAll.length'));
  assert.equal(g.ev('tpFree()'), free); // pontos mantidos
  assert.equal(g.ev("buyTalent('deadeye')"), true); assert.equal(g.ev('S.tal.deadeye'), 1); assert.equal(g.ev('S.tal.aim'), 5);
  const c0 = g.ev('stats(true).crit');
  g.ev("buyTalent('deadeye')"); assert.ok(g.ev('stats(true).crit') > c0);
  g.ev('S.crystals=1e6');
  assert.equal(g.ev('respec()'), true); assert.equal(g.ev('tpSpent()'), 0); assert.equal(g.ev('S.tier'), 2);
  assert.equal(g.ev('tpFree()'), g.ev('tpTotal()'));
  assert.equal(g.ev("buyTalent('deadeye')"), true); // continua disponível após o respec
});

test('save na etapa 2 com talentos de etapa 2 round-trip; etapa 1 descarta talento de etapa 2 forjado', () => {
  const g = loadGame();
  g.ctx.__o = Object.assign(v7(), { v: 8, tier: 2, tal: { aim: 2, deadeye: 3 } });
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('S.tal.deadeye'), 3);
  g.ctx.__o = Object.assign(v7(), { v: 8, tier: 1, tal: { aim: 2, deadeye: 3 } });
  g.ev('S=sanitize(migrate(__o))');
  assert.equal(g.ev('S.tal.deadeye'), undefined); assert.equal(g.ev('S.tal.aim'), 2);
});

test('bônus da etapa 2 superam os da etapa 1 e as evoluções seguem BAL.evoLv2', () => {
  const g = loadGame();
  for (const k of ['guard', 'hunter', 'arcane']) {
    g.ev(`S=fresh();S.cls='${k}';S.lvl=60;S.tier=1`);
    const s1 = g.ev('stats(true)');
    g.ev('S.tier=2');
    const s2 = g.ev('stats(true)');
    assert.ok(g.ev('powerOf(stats(true))') > 0);
    const key = { guard: 'def', hunter: 'atk', arcane: 'mag' }[k];
    assert.ok(s2[key] > s1[key], k);
  }
  g.ev("S=fresh();S.cls='hunter';S.tier=2;S.lvl=60");
  assert.equal(g.ev('classTier()'), 0); assert.equal(g.ev('classEvoName()'), 'Caçador');
  g.ev('S.lvl=BAL.evoLv2[0]'); assert.equal(g.ev('classEvoName()'), 'Caçador Astral');
  g.ev('S.lvl=BAL.evoLv2[1]'); assert.equal(g.ev('classEvoName()'), 'Arauto da Caça');
  // etapa 1 acima do 60 sem promover continua na última evolução da etapa 1
  g.ev("S.tier=1;S.lvl=80"); assert.equal(g.ev('classTier()'), 2); assert.equal(g.ev('classEvoName()'), 'Olho de Águia');
});

test('regras de drop por classe seguem valendo nas duas etapas e a promoção não troca equipamento', () => {
  const g = loadGame({ seed: 5 });
  g.ctx.__o = v7(); g.ev('S=sanitize(migrate(__o))');
  const eq = g.ev('JSON.stringify(S.items)');
  g.ev('promote()');
  assert.equal(g.ev('JSON.stringify(S.items)'), eq);
  for (let i = 0; i < 30; i++) { assert.equal(g.ev('mkItem(SLOT.weapon,1,5).t'), 'bow'); assert.equal(g.ev('mkItem(SLOT.off,1,5).t'), 'quiver'); }
});

test('XP e nível: teto 99, curva 1..60 inalterada, 60+ crescente, clamp no sanitize', () => {
  const g = loadGame();
  assert.equal(g.ev('BAL.xp.maxLv'), 99);
  for (const l of [1, 10, 30, 59, 60]) assert.equal(g.ev(`xpNeed(${l})`), Math.floor(25 * Math.pow(1.15, l - 1)));
  let prev = 0;
  for (let l = 1; l < 99; l++) { const n = g.ev(`xpNeed(${l})`); assert.ok(n > prev && Number.isFinite(n), 'nível ' + l); prev = n; }
  // razão entre níveis consecutivos acima do 60: sem salto (constante growth2)
  const r = g.ev('xpNeed(80)') / g.ev('xpNeed(79)'); assert.ok(r > 1.14 && r < 1.18);
  g.ctx.__o = { v: 8, lvl: 500 }; assert.equal(g.ev('sanitize(migrate(__o)).lvl'), 99);
  g.ev('S=fresh();S.lvl=98;S.xp=0;gainXp(1e18)');
  assert.equal(g.ev('S.lvl'), 99); assert.equal(g.ev('S.xp'), 0);
  g.ev('gainXp(1e9)'); assert.equal(g.ev('S.lvl'), 99); assert.equal(g.ev('S.xp'), 0);
  // XP por abate: contínuo na fase de corte e cresce mais devagar depois
  const k = n => g.ev(`xpKill(${n},false)`);
  assert.ok(k(71) / k(70) < k(70) / k(69)); assert.ok(k(120) > k(100));
});

test('nomes de exibição: Aventureiro, etapa 1, etapa 2 e id público (<= 12 caracteres)', () => {
  const g = loadGame();
  assert.equal(g.ev('heroTitleOf(fresh())'), 'Aventureiro'); assert.equal(g.ev('HERO_TITLE'), 'Aventureiro');
  assert.deepEqual(['guard', 'hunter', 'arcane'].map(k => g.ev(`clsName('${k}',1)`)), ['Espadachim', 'Arqueiro', 'Mago']);
  assert.deepEqual(['guard', 'hunter', 'arcane'].map(k => g.ev(`clsName('${k}',2)`)), ['Cavaleiro', 'Caçador', 'Arcanista']);
  for (const k of ['guard', 'hunter', 'arcane']) {
    assert.equal(g.ev(`CLS.${k}.evo2.length`), 3); assert.equal(g.ev(`CLS.${k}.evo.length`), 3);
    for (const t of [1, 2]) { g.ev(`S=fresh();S.cls='${k}';S.tier=${t};S.lvl=BAL.promo.lv`); assert.ok(g.ev('pubCls(S)').length <= 12); assert.equal(g.ev(`parsePubCls(pubCls(S)).tier`), t); }
  }
  assert.equal(g.ev('parsePubCls("hunter2").cls'), 'hunter'); assert.equal(g.ev('parsePubCls("xyz")'), null); assert.equal(g.ev('parsePubCls("<b>")'), null); assert.equal(g.ev('parsePubCls("hunter22")'), null);
  assert.equal(g.ev('pubName("hunter2")'), 'Caçador'); assert.equal(g.ev('pubName("hunter")'), 'Arqueiro'); assert.equal(g.ev('pubName("")'), '');
});

test('perfil público: etapa 2 publica o id com sufixo, evo 0..2 e passa pelo limpador', () => {
  const g = loadGame();
  g.ev("S=fresh();S.cls='arcane';S.tier=2;S.lvl=80;S.nick='Merlin_X';S.best=90");
  const p = g.ev('profileFromState(1234)');
  assert.equal(p.cls, 'arcane2'); assert.equal(p.evo, 1); assert.ok(p.cls.length <= 12);
  g.ctx.__p = p;
  assert.equal(g.ev('cleanProfile(__p).cls'), 'arcane2'); assert.equal(g.ev('cleanProfile(__p).lvl'), 80);
  g.ev("S.tier=1;S.lvl=70");
  assert.equal(g.ev('profileFromState(1).cls'), 'arcane'); assert.equal(g.ev('profileFromState(1).evo'), 2);
  assert.equal(g.ev('cleanMsg("1",{uid:"u",nick:"Fulano_1",cls:"hunter2",lvl:99,text:"oi",ts:1}).cls'), 'hunter2');
  assert.equal(g.ev('cleanMsg("1",{uid:"u",nick:"Fulano_1",cls:"zzz",lvl:99,text:"oi",ts:1}).cls'), '');
});
