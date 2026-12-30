'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers');

const G = (opts) => loadGame(opts || { seed: 1 });
const ok = (g, n) => g.ev(`validateNick(${JSON.stringify(n)}).ok`);

/* ---------- poder ---------- */
test('poder: powerOf é pura e usa só BAL.power; heroPower é o único número (barra, inventário, perfil)', () => {
  const g = G();
  assert.equal(g.ev('powerOf({})'), 0);
  assert.equal(g.ev('powerOf({atk:10})'), 10 * g.ev('BAL.power.atk'));
  assert.equal(g.ev('powerOf({atk:1,hp:100,foo:9999})'), g.ev('BAL.power.atk + 100*BAL.power.hp')); // chave desconhecida não conta
  const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  assert.ok(/\$\('#power'\)\.textContent=fmt\(heroPower\(\)\)/.test(ui)); // barra superior
  assert.ok(/fmt\(heroPower\(\)\)/.test(ui.slice(ui.indexOf('function gearHtml'))));
  const so = fs.readFileSync(path.join(ROOT, 'js', 'social-ui.js'), 'utf8'), on = fs.readFileSync(path.join(ROOT, 'js', 'online.js'), 'utf8');
  assert.ok(/profileFromState\(heroPower\(\)\)/.test(so) && /profileFromState\(heroPower\(\)\)/.test(on)); // perfil e nuvem usam o mesmo cp
  g.ev('S.lvl=20;S.items.weapon=mkItem(SLOT.weapon,3,5)');
  assert.equal(g.ev('profileFromState(heroPower()).cp'), g.ev('heroPower()'));
});

/* ---------- nick ---------- */
test('nick: tamanho, caracteres, espaços e acentos', () => {
  const g = G();
  assert.equal(ok(g, 'abc'), true);
  assert.equal(ok(g, 'ab'), false);
  assert.equal(ok(g, 'a'.repeat(16)), true);
  assert.equal(ok(g, 'a'.repeat(17)), false);
  assert.equal(ok(g, 'João da Mata'), true);
  assert.equal(ok(g, 'Ação_2-x'), true);
  assert.equal(ok(g, ' Maria'), false);
  assert.equal(ok(g, 'Maria '), false);
  assert.equal(ok(g, 'Ma  ria'), false);
  assert.equal(ok(g, 'Ma\tria'), false);
  assert.equal(ok(g, 'ana<b>'), false);
  assert.equal(ok(g, 'ana!!'), false);
  assert.equal(ok(g, 'ana@x.com'), false);
  assert.equal(ok(g, '😀😀😀'), false);
  assert.equal(ok(g, 42), false);
  assert.equal(ok(g, null), false);
  assert.match(g.ev('validateNick("ab").error'), /3 a 16/);
});
test('nick: palavrões (PT/EN) com leetspeak simples; sem falso positivo em palavras comuns', () => {
  const g = G();
  for (const bad of ['porra', 'P0rr4', 'caralho', 'C4r4lh0', 'puta', 'Puta123', 'pUuuTa', 'fuck', 'fvck'.replace('v', 'u'), 'Sh1t', 'b1tch', 'f0d4s3', 'x_merda_x', 'p u t a'])
    assert.equal(ok(g, bad), false, bad);
  for (const good of ['Computador', 'Pastor', 'Corporal', 'Assassino', 'Classe Rara', 'Arqueiro', 'Espirito1234', 'Raposa', 'Dickens'.slice(0, 3) + 'ky', 'Mauro'])
    assert.equal(ok(g, good), true, good);
});
test('filtro de texto: troca por *** só o termo impróprio', () => {
  const g = G();
  assert.equal(g.ev('filterText("oi pessoal, que merda de boss")'), 'oi pessoal, que *** de boss');
  assert.equal(g.ev('filterText("p0rr4 né")'), '*** né');
  assert.equal(g.ev('filterText("Shit happens, bitch!")'), '*** happens, ***!');
  assert.equal(g.ev('filterText("olá, bom dia")'), 'olá, bom dia');
  assert.equal(g.ev('filterText("computador e corporal")'), 'computador e corporal');
});
test('nick: chave única sem acento/maiúscula e nick padrão', () => {
  const g = G();
  assert.equal(g.ev('nickKey("João Silva")'), 'joao_silva');
  assert.equal(g.ev('nickKey("JOAO_SILVA")'), 'joao_silva');
  assert.equal(g.ev('nickKey("Ação")'), 'acao');
  for (let i = 0; i < 20; i++) {
    const n = g.ev('defaultNick()');
    assert.match(n, /^Espirito\d{4}$/);
    assert.equal(ok(g, n), true);
  }
});
test('nick: S.nick nasce padrão, migra v6->v7, nunca é nome/e-mail e sanitize rejeita nick inválido', () => {
  const g = G();
  g.ev('applyRaw(null)');
  assert.match(g.ev('S.nick'), /^Espirito\d{4}$/);
  g.ev('applyRaw({v:6,lvl:3})');
  assert.match(g.ev('S.nick'), /^Espirito\d{4}$/); assert.equal(g.ev('S.nickAt'), 0); assert.equal(g.ev('S.v'), 8);
  g.ev('applyRaw({v:7,nick:"Zé Ninja",nickAt:5})');
  assert.equal(g.ev('S.nick'), 'Zé Ninja'); assert.equal(g.ev('S.nickAt'), 5);
  g.ev('applyRaw({v:7,nick:"<script>",nickAt:"x"})');
  assert.match(g.ev('S.nick'), /^Espirito\d{4}$/); assert.equal(g.ev('S.nickAt'), 0);
  g.ev('applyRaw({v:7,nick:"porra"})');
  assert.match(g.ev('S.nick'), /^Espirito\d{4}$/);
  const j = fs.readFileSync(path.join(ROOT, 'js', 'online.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'js', 'social.js'), 'utf8');
  assert.ok(!/displayName|\.email|photoURL/.test(j)); // nada da conta Google no perfil público
});
test('nick: limite de troca (24 h, valor no BAL)', () => {
  const g = G();
  assert.equal(g.ev('BAL.nick.changeMs'), 24 * 3600e3);
  assert.equal(g.ev('canChangeNick(0,1e12).ok'), true); // nunca trocou
  assert.equal(g.ev('canChangeNick(1e12,1e12+1000).ok'), false);
  assert.equal(g.ev('canChangeNick(1e12,1e12+1000).waitMs'), 24 * 3600e3 - 1000);
  assert.equal(g.ev('canChangeNick(1e12,1e12+24*3600e3).ok'), true);
  assert.equal(g.ev('fmtWait(90*60000)'), '1 h 30 min');
});

/* ---------- escape / sanitização / XSS ---------- */
test('esc escapa HTML', () => {
  const g = G();
  assert.equal(g.ev(`esc('<img src=x onerror="a()">&\\'\`')`), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;&#96;');
  assert.equal(g.ev('esc(null)'), '');
});
/* DOM falso que FALHA se alguém usar innerHTML */
function fakeDoc() {
  const mk = (tag) => {
    const el = { tag, children: [], dataset: {}, className: '', _t: '', attrs: {} };
    Object.defineProperty(el, 'innerHTML', { set() { throw new Error('innerHTML proibido para dados de jogadores'); }, get() { return ''; } });
    Object.defineProperty(el, 'outerHTML', { set() { throw new Error('outerHTML proibido'); } });
    Object.defineProperty(el, 'textContent', { set(v) { el._t = String(v); }, get() { return el._t + el.children.map(c => c.textContent).join(''); } });
    el.appendChild = (c) => { el.children.push(c); return c; };
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    return el;
  };
  return { createElement: mk };
}
const EVIL = '<img src=x onerror=alert(1)><script>alert(2)</script>';
test('XSS: linha de chat usa só textContent (nick e texto malignos viram texto puro)', () => {
  const g = G();
  g.ctx.__doc = fakeDoc();
  g.ctx.__m = g.ev(`cleanMsg('1',{uid:'u1',nick:'Hacker',cls:'<b>',lvl:'9<script>',text:${JSON.stringify(EVIL)},ts:1700000000000})`);
  assert.ok(g.ctx.__m, 'mensagem com HTML no texto é aceita como texto');
  const row = g.ev('msgRow(__doc,__m,false)');
  assert.ok(row.textContent.includes(EVIL.replace(/[\u0000-\u001f]/g, ' ')));
  assert.equal(g.ctx.__m.cls, ''); // classe inválida descartada
  // nick inválido (HTML) vira "Jogador" antes de chegar ao DOM
  g.ctx.__m2 = g.ev(`cleanMsg('2',{uid:'u2',nick:${JSON.stringify(EVIL)},text:'oi',lvl:1,ts:1})`);
  assert.equal(g.ctx.__m2.nick, 'Jogador');
  assert.equal(g.ev('msgRow(__doc,__m2,true).className'), 'cl cm own');
  assert.equal(g.ev('cleanMsg("3",{uid:"u",text:"   "})'), null);
  assert.equal(g.ev('cleanMsg("3",{uid:"",text:"x"})'), null);
  assert.equal(g.ev('cleanMsg("3",{uid:"u",text:5})'), null);
  assert.equal(g.ev(`cleanMsg("4",{uid:"u",text:${JSON.stringify('x'.repeat(500))}}).text.length`), 200);
});
test('XSS: linha do ranking e perfil limpo (cleanProfile) não carregam HTML', () => {
  const g = G();
  g.ctx.__doc = fakeDoc();
  g.ctx.__p = g.ev(`(()=>{const p=cleanProfile({nick:${JSON.stringify(EVIL)},cls:'<b>x</b>',evo:99,lvl:1e9,stage:-4,cp:'1e20',equip:{weapon:{t:'bow',r:99,lv:3,e:2,st:{atk:'12',zz:5,hp:-3}},helm:{t:'<b>',r:1,lv:1},'<x>':{t:'bow'}}});p.uid='u<1>';return p})()`);
  assert.equal(g.ctx.__p.nick, 'Jogador');
  assert.equal(g.ctx.__p.cls, ''); assert.equal(g.ctx.__p.evo, 2); assert.equal(g.ctx.__p.lvl, g.ev('BAL.xp.maxLv')); assert.equal(g.ctx.__p.stage, 1);
  assert.equal(g.ctx.__p.cp, g.ev('BAL.social.cpMax'));
  assert.deepEqual(Object.keys(g.ctx.__p.equip), ['weapon']);
  const w = g.ctx.__p.equip.weapon;
  assert.equal(w.r, 7); assert.deepEqual(Object.keys(w.st), ['atk']); assert.equal(w.st.atk, 12);
  const row = g.ev('rankRow(__doc,__p,5,"me",fmt)');
  assert.equal(row.dataset.arg, 'u<1>'); // dataset não interpreta HTML
  g.ctx.__q = g.ev(`Object.assign(cleanProfile({nick:'Valido_1',cls:'hunter',lvl:5,stage:3,cp:100,equip:{}}),{uid:'me'})`);
  assert.match(g.ev('rankRow(__doc,__q,1,"me",fmt).className'), /rkr me top1/);
  assert.equal(g.ev('cleanProfile(null)'), null);
  assert.equal(g.ev('cleanProfile("x")'), null);
});

/* ---------- anti-spam do chat ---------- */
test('chatGate: vazio, longo, intervalo ≥ 3 s, repetição e filtro', () => {
  const g = G();
  assert.equal(g.ev('BAL.social.chatMinGapMs'), 3000);
  const gate = (st, txt, now) => { g.ctx.__g = st; return g.ev(`chatGate(__g,${JSON.stringify(txt)},${now})`); };
  assert.equal(gate({}, '   ', 10000).reason, 'empty');
  assert.equal(gate({}, 'x'.repeat(201), 10000).reason, 'long');
  assert.equal(gate({}, 'x'.repeat(200), 10000).ok, true);
  assert.equal(gate({ lastAt: 9000 }, 'oi', 10000).reason, 'fast');
  assert.equal(gate({ lastAt: 9000 }, 'oi', 10000).waitMs, 2000);
  assert.equal(gate({ lastAt: 7000 }, 'oi', 10000).ok, true);
  assert.equal(gate({ lastAt: 1000, lastText: 'Oi Gente' }, 'oi  gente', 10000).reason, 'repeat');
  assert.equal(gate({ lastAt: 1000, lastText: 'oi' }, 'tchau', 10000).ok, true);
  assert.equal(gate({}, 'que merda\n\tcara', 10000).text, 'que *** cara');
});

/* ---------- bloqueio ---------- */
test('bloqueio: alterna, ignora lixo e respeita o máximo', () => {
  const g = G();
  assert.deepEqual([...g.ev('toggleBlock([],"a")')], ['a']);
  assert.deepEqual([...g.ev('toggleBlock(["a","b"],"a")')], ['b']);
  assert.deepEqual([...g.ev('toggleBlock(["a"],"")')], ['a']);
  assert.deepEqual([...g.ev('toggleBlock(null,"a")')], ['a']);
  assert.deepEqual([...g.ev('toggleBlock([1,"a"],"b")')], ['a', 'b']);
  const n = g.ev('(()=>{let l=[];for(let i=0;i<BAL.social.blockMax+20;i++)l=toggleBlock(l,"u"+i);return l.length})()');
  assert.equal(n, g.ev('BAL.social.blockMax'));
});

/* ---------- resumo público ---------- */
test('profileFromState: 11 espaços, números, sem dados da conta; cabe nos limites das regras', () => {
  const g = G({ seed: 7 });
  g.ev('S.lvl=30;S.cls="hunter";S.nick="Zé Ninja";for(const sl of SLOTS)S.items[sl.k]=mkItem(sl,4,10)');
  const p = g.ev('profileFromState(heroPower())');
  assert.equal(p.nick, 'Zé Ninja'); assert.equal(p.nickKey, 'ze_ninja'); assert.equal(p.cls, 'hunter'); assert.equal(p.evo, 1);
  assert.equal(Object.keys(p.equip).length, 11);
  assert.ok(Number.isInteger(p.cp) && p.cp > 0);
  assert.deepEqual(Object.keys(p).sort(), ['cls', 'cp', 'equip', 'evo', 'lvl', 'nick', 'nickKey', 'stage']);
  for (const it of Object.values(p.equip)) for (const v of Object.values(it.st)) assert.ok(Number.isFinite(v));
  assert.ok(JSON.stringify(p).length < 6000);
  const back = g.ev(`cleanProfile(${JSON.stringify(p)})`);
  assert.equal(back.cp, p.cp); assert.equal(Object.keys(back.equip).length, 11);
});

/* ---------- reciclar tudo ---------- */
function bag(g, items) {
  g.ctx.__it = items;
  g.ev('S.inv=__it.map(([s,r,lv,lk])=>{const it=mkItem(SLOT[s],r,lv||1);if(lk)it.lk=1;return it});S.items={};S.gold=0;S.frags=0');
}
test('reciclar tudo: seleção por raridade, ignora bloqueados e equipado; total = soma do valor individual', () => {
  const g = G();
  bag(g, [['helm', 0], ['armor', 0], ['boots', 1], ['gloves', 1, 3, 1], ['ring', 2], ['cape', 3], ['pants', 5]]);
  assert.equal(g.ev('BAL.recycleAll.defaultMaxRar'), 1);
  let P = g.ev('recyclePlan(BAL.recycleAll.defaultMaxRar)');
  assert.equal(P.n, 3); assert.deepEqual([...P.idx], [0, 1, 2]); assert.equal(P.byRar[0], 2); assert.equal(P.byRar[1], 1); assert.equal(P.rare, 0);
  assert.equal(P.frags, 0);
  const gold = g.ev('S.inv.slice(0,3).reduce((a,it)=>a+sellVal(it),0)');
  assert.ok(gold > 0 && Math.abs(P.gold - gold) < 1e-9);
  P = g.ev('recyclePlan(3)');
  assert.equal(P.n, 5); assert.equal(P.rare, 2);
  assert.equal(P.frags, g.ev('BAL.item.recycleFrags[2]+BAL.item.recycleFrags[3]'));
  // equipado nunca entra (mesmo que o mesmo objeto esteja na mochila por defeito)
  g.ev('S.items.helm=S.inv[0]');
  assert.equal(g.ev('recyclePlan(1).n'), 2);
});
test('reciclar tudo: executa, credita ganho, protege raros com confirmação por contagem e registra no chat de batalha', () => {
  const g = G();
  bag(g, [['helm', 0], ['armor', 1], ['gloves', 1, 3, 1], ['ring', 2], ['cape', 3]]);
  const gold = g.ev('recyclePlan(1).gold');
  let r = g.ev('recycleAll(1)');
  assert.equal(r.done, true); assert.equal(r.result.n, 2);
  assert.equal(g.ev('S.inv.length'), 3); assert.equal(g.ev('S.inv.some(i=>i.lk)'), true);
  assert.ok(Math.abs(g.ev('S.gold') - gold) < 1e-9);
  assert.ok(g.msg.battle.some(b => /Reciclou 2 itens/.test(b.h)));
  assert.ok(g.msg.toasts.some(t => /reciclados/.test(t)));
  // Raro+ sem confirmação: nada acontece
  const before = g.ev('S.inv.length');
  r = g.ev('recycleAll(3)');
  assert.equal(r.need, 'rare'); assert.equal(g.ev('S.inv.length'), before);
  r = g.ev('recycleAll(3,1)'); // contagem errada
  assert.equal(r.need, 'rare'); assert.equal(g.ev('S.inv.length'), before);
  const f0 = g.ev('S.frags');
  r = g.ev('recycleAll(3,2)'); // contagem exata (2 raros: raro e mágico)
  assert.equal(r.done, true);
  assert.equal(g.ev('S.frags') - f0, g.ev('BAL.item.recycleFrags[2]+BAL.item.recycleFrags[3]'));
  assert.equal(g.ev('S.inv.length'), 1); assert.equal(g.ev('S.inv[0].lk'), 1); // sobrou só o bloqueado
  assert.equal(g.ev('recycleAll(7)'), null); // nada para reciclar
});
test('reciclar individual e em massa usam o mesmo ganho (recycleYield/BAL)', () => {
  const g = G();
  bag(g, [['ring', 3], ['ring', 3]]);
  g.ev('recycleInv(0,true)');
  const one = g.ev('S.frags');
  assert.equal(one, g.ev('BAL.item.recycleFrags[3]'));
  g.ev('recycleAll(3,1)');
  assert.equal(g.ev('S.frags'), one + g.ev('BAL.item.recycleFrags[3]'));
});

/* ---------- regras do Firestore (conferência estática; a sintaxe real só o CLI valida) ---------- */
test('firestore.rules: saves mantido e coleções novas sem delete/atualização indevidos', () => {
  const r = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  assert.match(r, /match \/saves\/\{uid\}/); assert.match(r, /900000/);
  for (const c of ['players', 'nicks', 'chatGlobal']) assert.match(r, new RegExp(`match /${c}/`));
  assert.match(r, /allow update, delete: if false/); // chat sem editar/apagar
  assert.match(r, /request\.auth\.uid == uid/);
  assert.match(r, /request\.resource\.data\.ts == request\.time/);
  assert.match(r, /text\.size\(\) <= 200/);
  assert.equal((r.match(/\{/g) || []).length, (r.match(/\}/g) || []).length);
  assert.equal((r.match(/\(/g) || []).length, (r.match(/\)/g) || []).length);
  assert.ok(!/allow (read|write)[^;]*: if true/.test(r));
});
