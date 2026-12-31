'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('tabela de habilidades: 22 habilidades, todas as raridades do gacha cobertas', () => {
  const g = loadGame();
  assert.equal(g.ev('BAL.skills.length'), 22);
  assert.equal(g.ev('skillWeights().length'), g.ev('BAL.skillGacha.weights.length'));
  for (const t of ['Dano em área', 'Cura', 'Escudo', 'Buff', 'Debuff']) assert.ok(g.ev('BAL.skills.some(d=>d.t==="' + t + '")'), t);
});

test('início: 1 habilidade (Chuva Astral) e 1 slot', () => {
  const g = loadGame();
  g.ev('S=fresh()');
  assert.equal(g.ev('S.sk.filter(l=>l>0).length'), 1);
  assert.equal(g.ev('S.sk[0]'), 1);
  assert.equal(g.ev('skillSlotsOpen()'), 1);
  assert.equal(g.ev('S.eq[0]'), 0);
});

test('slots desbloqueiam por nível E fase', () => {
  const g = loadGame();
  g.ev('S=fresh();S.lvl=BAL.skillSlots[1].lv;S.best=1');
  assert.equal(g.ev('skillSlotsOpen()'), 1);
  g.ev('S.best=BAL.skillSlots[1].stage');
  assert.equal(g.ev('skillSlotsOpen()'), 2);
  g.ev('S.lvl=60;S.best=999');
  assert.equal(g.ev('skillSlotsOpen()'), g.ev('BAL.skillSlots.length'));
});

test('pesos do gacha de habilidades: frequências seguem BAL', () => {
  const g = loadGame({ seed: 3 });
  g.ev('S=fresh();S.spity=0');
  const N = 20000, cnt = {};
  for (let i = 0; i < N; i++) { g.ev('S.spity=0'); const r = g.ev('skillRollRar()'); cnt[r] = (cnt[r] || 0) + 1; }
  const w = g.ev('skillWeights()'), tot = w.reduce((a, [, x]) => a + x, 0);
  for (const [r, x] of w) assert.ok(Math.abs(cnt[r] / N - x / tot) < 0.015, 'raridade ' + r);
});

test('pity de habilidades garante Épico+ e zera', () => {
  const g = loadGame({ seed: 9 });
  g.ev('S=fresh();S.crystals=1e6');
  g.ev('S.spity=BAL.skillGacha.pityAt-1');
  for (let i = 0; i < 100; i++) { g.ev('S.spity=BAL.skillGacha.pityAt-1'); assert.ok(g.ev('BAL.skills[skillRoll()].r') >= g.ev('BAL.skillGacha.pityMinRar')); }
  g.ev('S.spity=BAL.skillGacha.pityAt-1');
  g.ev('summonSkill(1,"crystals")');
  assert.equal(g.ev('S.spity'), 0);
  // 100 invocações nunca passam do limite sem Épico+
  g.ev('S=fresh();S.crystals=1e9;var run=0,worst=0;for(let i=0;i<300;i++){S.crystals=1e9;var before=S.spity;var r=summonSkill(1,"crystals");if(S.spity===0)run=0;else run++;worst=Math.max(worst,run)}');
  assert.ok(g.ev('worst') < g.ev('BAL.skillGacha.pityAt'));
});

test('duplicata -> cópias -> nível; máximo devolve fragmentos', () => {
  const g = loadGame();
  g.ev('S=fresh()');
  const need = g.ev('skCopiesNeed(1)');
  for (let i = 0; i < need - 1; i++) g.ev('skillGain(0)');
  assert.equal(g.ev('S.sk[0]'), 1); assert.equal(g.ev('S.cp[0]'), need - 1);
  g.ev('skillGain(0)');
  assert.equal(g.ev('S.sk[0]'), 2); assert.equal(g.ev('S.cp[0]'), 0);
  g.ev('S.sk[0]=BAL.skillGacha.maxLv;S.cp[0]=0');
  const f = g.ev('S.frags');
  const r = g.ev('skillGain(0)');
  assert.equal(r.max, true); assert.equal(g.ev('S.sk[0]'), g.ev('BAL.skillGacha.maxLv')); assert.ok(g.ev('S.frags') > f);
});

test('nova habilidade vai para slot livre; equipar troca de lugar', () => {
  const g = loadGame();
  g.ev('S=fresh();S.lvl=60;S.best=999');
  g.ev('S.eq=[0,null,null,null]');
  const r = g.ev('skillGain(2)');
  assert.equal(r.isNew, true);
  assert.equal(g.ev('JSON.stringify(S.eq)'), '[0,2,null,null]');
  g.ev('equipSkill(2,0)');
  assert.equal(g.ev('JSON.stringify(S.eq)'), '[2,0,null,null]');
  assert.equal(g.ev('equipSkill(5,0)'), false); // não possui
  assert.equal(g.ev('equipSkill(0,3)'), true);
  g.ev('S.lvl=1;S.best=1');
  assert.equal(g.ev('equipSkill(0,3)'), false); // slot bloqueado
});

test('invocar cobra o custo certo e falha sem saldo', () => {
  const g = loadGame({ seed: 4 });
  g.ev('S=fresh();S.crystals=0;S.frags=BAL.skillGacha.cost.frags.one-1');
  assert.equal(g.ev('summonSkill(1,"frags")'), null);
  assert.equal(g.ev('S.frags'), g.ev('BAL.skillGacha.cost.frags.one-1'));
  g.ev('S.frags=100');
  const res = g.ev('summonSkill(10,"frags")');
  assert.equal(res.length, 10);
  assert.equal(g.ev('S.frags'), 100 - g.ev('BAL.skillGacha.cost.frags.ten'));
});

test('migração v2 -> v3: habilidades antigas mantidas, 1 equipada por slot aberto', () => {
  const g = loadGame();
  g.ctx.__o = { v: 2, lvl: 12, stage: 8, best: 8, sk: [3, 2, 1] };
  const s = g.ev('sanitize(migrate(__o))');
  assert.equal(s.v, g.ev('BAL.version'));
  assert.deepEqual([...s.sk].slice(0, 3), [3, 2, 1]);
  assert.equal(s.sk.length, g.ev('BAL.skills.length'));
  assert.equal(s.sk.slice(3).every(l => l === 0), true);
  assert.deepEqual([...s.eq], [0, 1, null, null, null, null]); // lvl 12 e fase 8 => 2 slots
  // save v2 padrão (só Chuva Astral)
  g.ctx.__o = { v: 2, sk: [1, 0, 0] };
  assert.deepEqual([...g.ev('sanitize(migrate(__o))').eq], [0, null, null, null, null, null]);
});

test('sanitize de eq rejeita lixo e habilidades não possuídas', () => {
  const g = loadGame();
  g.ctx.__o = { v: 3, lvl: 60, best: 99, stage: 99, sk: [1, 0, 2, 0, 0, 0, 0, 0], eq: [7, 2, 2, 'x'] };
  const s = g.ev('sanitize(migrate(__o))');
  assert.deepEqual([...s.eq], [null, 2, null, null, null, null]);
});

test('combate dispara automaticamente a habilidade equipada', () => {
  const g = loadGame({ seed: 1 });
  g.ev('S=fresh();spawn();foes.forEach(f=>{f.hp=f.max=1e9;f.t=-1e9});heroHp=stats().hp;cds=cdsNew()');
  g.ev('tick(.05)');
  assert.ok(g.ev('cds[0]') > 0, 'Chuva Astral entrou em recarga');
  assert.equal(g.ev('foes.every(f=>f.hp<f.max)'), true);
  // slot vazio: nada dispara
  g.ev('S.eq=[null,null,null,null];cds=cdsNew();foes.forEach(f=>f.hp=f.max);tick(.05)');
  assert.equal(g.ev('cds[0]'), 0);
});

test('habilidades novas aplicam efeitos (veneno, congelar, escudo, buff)', () => {
  const g = loadGame({ seed: 2 });
  g.ev('S=fresh();spawn();foes.forEach(f=>{f.hp=f.max=1e9});setRng(()=>0);var st=stats();castSkill(3,st)');
  assert.equal(g.ev("foes.every(f=>hasFx(f.fx,'poison'))"), true);
  g.ev('castSkill(4,st)');
  assert.equal(g.ev("foes.every(f=>hasFx(f.fx,'freeze'))"), true);
  g.ev('heroFx={};castSkill(5,st)');
  assert.equal(g.ev("hasFx(heroFx,'shield')"), true);
  g.ev('castSkill(7,st)');
  assert.ok(g.ev('buff')>0); assert.ok(g.ev('stats().atk')>g.ev('stats(true).atk'));
});

test('11 espaços ativos; espaço desconhecido é rejeitado', () => {
  const g = loadGame();
  assert.equal(g.ev('SLOTS.length'), 11);
  assert.ok(g.ev('SLOT.off&&SLOT.pants&&SLOT.ring'));
  g.ev('S=fresh()');
  assert.equal(g.ev('cleanItem({s:"xyz",r:1,lv:1,st:{def:3}})'), null);
  assert.equal(g.ev('cleanItem({s:"off",t:"shield",r:1,lv:1,st:{def:3}}).t'), 'shield');
});

test('bloqueio impede vender, reciclar e fundir; Raro+ pede confirmação', () => {
  const g = loadGame({ seed: 6 });
  g.ev('S=fresh();S.inv=[mkItem(SLOTS[0],1,3),mkItem(SLOTS[0],3,3)]');
  g.ev('toggleLock(0)');
  const gold = g.ev('S.gold');
  g.ev('sellInv(0)');
  assert.equal(g.ev('S.inv.length'), 2); assert.equal(g.ev('S.gold'), gold);
  g.ev('sellInv(1)'); // Mágico: só abre confirmação
  assert.equal(g.ev('S.inv.length'), 2);
  g.ev('sellInv(1,true)');
  assert.equal(g.ev('S.inv.length'), 1);
  g.ev('S.inv=[mkItem(SLOTS[0],0,1),mkItem(SLOTS[0],0,1),mkItem(SLOTS[0],0,1)];S.inv[0].lk=1;fuseAll()');
  assert.equal(g.ev('S.inv.length'), 3);
  g.ev('sellCommon()');
  assert.equal(g.ev('S.inv.length'), 1);
});

test('reciclar dá fragmentos e desequipar respeita capacidade', () => {
  const g = loadGame({ seed: 8 });
  g.ev('S=fresh();S.inv=[mkItem(SLOTS[1],4,5)]');
  const f = g.ev('S.frags');
  g.ev('recycleInv(0,true)');
  assert.equal(g.ev('S.frags'), f + g.ev('BAL.item.recycleFrags[4]'));
  g.ev('S.items.weapon=mkItem(SLOTS[0],2,1);S.inv=[];for(let i=0;i<INV_MAX;i++)S.inv.push(mkItem(SLOTS[1],0,1))');
  assert.equal(g.ev('unequip("weapon")'), false);
  g.ev('S.inv.pop()');
  assert.equal(g.ev('unequip("weapon")'), true);
  assert.equal(g.ev('S.items.weapon'), undefined);
});

test('save/load preserva habilidades e bloqueio de itens', () => {
  const g = loadGame({ seed: 5 });
  g.ev('S=fresh();S.sk[3]=2;S.cp[3]=1;S.spity=7;S.lvl=30;S.best=20;S.eq=[3,0,null,null,null,null];S.inv=[mkItem(SLOTS[0],2,2)];S.inv[0].lk=1;save();load()');
  assert.equal(g.ev('S.sk[3]'), 2); assert.equal(g.ev('S.cp[3]'), 1); assert.equal(g.ev('S.spity'), 7);
  assert.equal(g.ev('JSON.stringify(S.eq)'), '[3,0,null,null,null,null]'); assert.equal(g.ev('S.inv[0].lk'), 1);
});

test('habilidades por classe: exclusivas só caem e só equipam para a classe; genéricas valem para todos', () => {
  const g = loadGame({ seed: 4 });
  const excl = g.ev('BAL.skills.map((d,i)=>d.cls?i:-1).filter(i=>i>=0)');
  const gen = g.ev('BAL.skills.map((d,i)=>d.cls?-1:i).filter(i=>i>=0)');
  assert.equal(excl.length, 12); assert.ok(gen.length >= 10);
  for (const [cls, n] of [['guard', 3], ['hunter', 3], ['arcane', 3], ['rogue', 3]]) assert.equal(g.ev(`BAL.skills.filter(d=>d.cls==="${cls}").length`), n);
  // sem classe: só genéricas no gacha
  g.ev('S=fresh();S.cls=""');
  for (let i = 0; i < 400; i++) assert.ok(!g.ev('BAL.skills[skillRoll()].cls'), 'sem classe sorteou exclusiva');
  // cada classe: nunca sorteia a exclusiva de outra, e sorteia todas as suas
  for (const cls of ['guard', 'hunter', 'arcane', 'rogue']) {
    g.ev(`S=fresh();S.cls="${cls}"`);
    const vistos = new Set();
    for (let i = 0; i < 4000; i++) { const id = g.ev('skillRoll()'); vistos.add(id); const c = g.ev(`BAL.skills[${id}].cls`); assert.ok(!c || c === cls, `${cls} sorteou habilidade de ${c}`); }
    for (const id of g.ev(`BAL.skills.map((d,i)=>d.cls==="${cls}"?i:-1).filter(i=>i>=0)`)) assert.ok(vistos.has(id), `${cls} nunca sorteou a sua exclusiva ${id}`);
    // toda raridade do gacha tem ao menos 1 habilidade para a classe (senão o peso some e a garantia quebra)
    assert.equal(g.ev('skillWeights().length'), g.ev('BAL.skillGacha.weights.length'));
  }
});

test('habilidade exclusiva não equipa nem dispara em outra classe', () => {
  const g = loadGame({ seed: 4 });
  const bolt = g.ev('BAL.skills.findIndex(d=>d.k==="bolt")'); // exclusiva do Arcanista
  g.ev(`S=fresh();S.cls="hunter";S.lvl=60;S.best=60;S.sk[${bolt}]=3`);
  assert.equal(g.ev(`equipSkill(${bolt},1)`), false);
  g.ev(`S.eq[1]=${bolt};cds=cdsNew();spawn();foes.forEach(f=>f.hp=f.max)`);
  g.ev('tick(.05)');
  assert.equal(g.ev(`cds[${bolt}]`), 0, 'disparou habilidade de outra classe');
  g.ev('S.cls="arcane"');
  assert.equal(g.ev(`equipSkill(${bolt},2)`), true);
});

test('6 espaços de habilidade: abrem por nível e fase', () => {
  const g = loadGame();
  assert.equal(g.ev('BAL.skillSlots.length'), 6);
  g.ev('S=fresh();S.lvl=99;S.best=999');
  assert.equal(g.ev('skillSlotsOpen()'), 6);
  g.ev('S.lvl=44;S.best=999');
  assert.equal(g.ev('skillSlotsOpen()'), 4);
});

test('efeitos das novas: Impacto de Escudo atordoa, Tiro Venenoso envenena, Meteoro queima', () => {
  const g = loadGame({ seed: 9 });
  for (const [k, status] of [['bash', 'stun'], ['venom', 'poison'], ['meteor', 'burn'], ['gale', 'freeze']]) {
    const id = g.ev(`BAL.skills.findIndex(d=>d.k==="${k}")`);
    assert.equal(g.ev(`BAL.skills[${id}].st.k`), status);
    assert.ok(g.ev(`BAL.skills[${id}].dmg.base`) > 0);
  }
});

test('AUTO desligado: habilidades não disparam sozinhas; ligado dispara; padrão é ligado e persiste', () => {
  const g = loadGame();
  assert.equal(g.ev('S.autoSk'), true, 'padrão ligado');
  g.ev('S.autoSk=false;heroHp=stats().hp;spawn();for(let i=0;i<40;i++){tick(.25);heroHp=stats().hp}');
  assert.equal(g.ev('cds.every(c=>c===0)'), true, 'desligado: nenhuma recarga iniciou');
  g.ev('S.autoSk=true;foes.forEach(f=>{f.hp=f.max=1e15});for(let i=0;i<40;i++){tick(.25);heroHp=stats().hp;if(!foes.length)spawn();foes.forEach(f=>{f.hp=f.max=1e15})}'); // inimigos vivos o tempo todo: skill só dispara com alvo
  assert.equal(g.ev('cds.some(c=>c>0)||castFlash.some(c=>c>0)'), true, 'ligado: a habilidade disparou');
  g.ev('S.autoSk=false;applyRaw(JSON.parse(JSON.stringify(S)))');
  assert.equal(g.ev('S.autoSk'), false, 'desligado persiste no salvar/carregar');
  g.ev('applyRaw({v:BAL.version})');
  assert.equal(g.ev('S.autoSk'), true, 'save sem o campo (antigo) abre ligado');
});

test('disparo manual: só com AUTO desligado, só se pronta, com alvo e sem desperdício', () => {
  const g = loadGame();
  const id = g.ev('BAL.skills.findIndex(d=>d.k==="rain")');
  g.ev('spawn();heroHp=stats().hp');
  assert.equal(g.ev(`manualCast(${id})`), false, 'AUTO ligado não lança manualmente');
  g.ev('S.autoSk=false;cds.fill(0)');
  assert.equal(g.ev(`manualCast(${id})`), true, 'AUTO desligado + pronta + alvo: lança');
  assert.ok(g.ev(`cds[${id}]`) > 0, 'entrou em recarga');
  assert.equal(g.ev(`manualCast(${id})`), false, 'em recarga não lança de novo');
  g.ev('cds.fill(0);foes.length=0');
  assert.equal(g.ev(`manualCast(${id})`), false, 'sem inimigos, skill de dano não lança');
  const buffId = g.ev('BAL.skills.findIndex(d=>d.k==="fury")');
  g.ev(`spawn();cds.fill(0);S.sk[${buffId}]=1;S.eq[1]=${buffId};S.lvl=60;S.best=60`);
  assert.equal(g.ev(`manualCast(${buffId})`), true, 'buff lança');
  g.ev('cds.fill(0)');
  assert.equal(g.ev(`manualCast(${buffId})`), false, 'buff ativo: não desperdiça');
});

test('AUTO: nenhuma habilidade dispara sem inimigo vivo na tela (nem buff, escudo ou cura)', () => {
  const g = loadGame();
  g.ev("S=fresh();S.lvl=60;S.cls='arcane';S.tier=1;clearFoes();heroHp=1");
  for (let id = 0; id < g.ev('BAL.skills.length'); id++) {
    g.ev(`S.sk[${id}]=1`);
    assert.equal(g.ev(`canCast(${id},stats())`), false, 'skill ' + id + ' disparou sem inimigo');
  }
  g.ev('spawn()'); // com inimigo, as de dano voltam a poder disparar
  assert.ok(g.ev('BAL.skills.some((d,i)=>d.dmg&&canCast(i,stats()))'));
});

test('invocação de habilidades: ×50 existe, tem desconto e fragmento custa o mesmo que cristal (1 frag = 3 cristais)', () => {
  const g = loadGame({ seed: 4 });
  const C = g.ev('BAL.skillGacha.cost'), P = g.ev('BAL.skillGacha.pulls'), R = g.ev('BAL.core.fragCrystalCost');
  for (const cur of ['crystals', 'frags', 'tk']) {
    assert.ok(C[cur].fifty < C[cur].one * P.fifty && C[cur].ten <= C[cur].one * P.ten, cur); // pacote maior sai mais barato por puxada
  }
  assert.ok(Math.abs(C.crystals.one - C.frags.one * R) <= 1);  // preço em cristais ≈ preço em fragmentos × taxa de câmbio
  assert.ok(C.frags.one > g.ev('BAL.skillGacha.maxRefund.frags')); // cópia extra devolve menos do que a puxada custa: sem puxada grátis
  g.ev('S=fresh();S.frags=1000');
  const res = g.ev('summonSkill(50,"frags")');
  assert.equal(res.length, 50);
  assert.equal(g.ev('S.frags'), 1000 - C.frags.fifty);
});
