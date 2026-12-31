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
  assert.equal(g.ev("questList().filter(x=>!/^[dw]:/.test(x.id)).length"), 1 + g.ev('BAL.questExtra.length'));   // as diárias entram na mesma lista, com id d:...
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

test('Códex: cada abate conta no monstro certo (campanha e Covil) e o save antigo ganha só o que o progresso garante', () => {
  const g = fresh();
  g.ev('S.cx=Array(18).fill(0)');
  g.ev('cxKill({z:2,mi:1})'); g.ev('cxKill({z:2,mi:1})'); g.ev('cxKill({z:5,mi:2,boss:true})');
  g.ev('cxKill({z:3,fix:0,lair:1})'); g.ev('cxKill({})'); g.ev('cxKill({z:9,mi:0})');   // sem identidade ou fora do mapa: ignora
  assert.equal(g.ev('S.cx[2*3+1]'), 2); assert.equal(g.ev('S.cx[5*3+2]'), 1); assert.equal(g.ev('S.cx[3*3+0]'), 1);
  assert.equal(g.ev('S.cx.reduce((a,b)=>a+b,0)'), 4);
  // o spawn marca o índice do monstro igual ao que a tela desenha: 1.º da onda = 1, 2.º = 0, chefe = 2
  g.ev('S.stage=3;S.kills=0;spawn()');
  const mi = g.ev('foes.map(f=>f.mi)'); assert.deepEqual(JSON.parse(JSON.stringify(mi)), [1, 0, 1].slice(0, mi.length));
  // save sem códex (antigo): fase 25 = mundos 1 e 2 concluídos, mundo 3 (fases 21-30) ainda sem chefe passado
  const old = g.ev("sanitize({best:25,stage:25,lvl:30})");
  const cx = JSON.parse(JSON.stringify(old.cx));
  assert.deepEqual(cx.slice(0, 6), [1, 1, 1, 1, 1, 1]); assert.deepEqual(cx.slice(6, 9), [0, 0, 0]);
  const old2 = JSON.parse(JSON.stringify(g.ev("sanitize({best:28,stage:28,lvl:30})").cx));  // chefe da fase 25 já passou
  assert.deepEqual(old2.slice(6, 9), [0, 0, 1]);
  assert.ok(JSON.parse(JSON.stringify(g.ev("sanitize({best:200,stage:200,lvl:90})").cx)).every(n => n === 1));   // além do 60: tudo visto
  // save com códex: não mexe no que veio
  const kept = JSON.parse(JSON.stringify(g.ev("sanitize({best:200,cx:[5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7]})").cx));
  assert.equal(kept[0], 5); assert.equal(kept[1], 0); assert.equal(kept[17], 7);
});

test('missões diárias: contam, pagam uma vez, bônus só com todas e reiniciam no dia seguinte', () => {
  const g = fresh();
  g.ev('storage.clock=()=>1.8e12');                                              // relógio fixo
  g.ev('S.crystals=0');
  const L0 = g.ev('dailyList()'); assert.equal(L0.length, g.ev('BAL.daily.list.length') + 1);
  g.ev("dqBump('kill',49)"); assert.equal(g.ev("dailyList()[0].ok"), false);
  g.ev("dqBump('kill',5)"); assert.equal(g.ev("dailyList()[0].p"), 50);          // trava na meta
  assert.equal(g.ev("dailyList()[0].ok"), true);
  g.ev("claimDaily('kill')"); assert.equal(g.ev('S.crystals'), 5);
  g.ev("claimDaily('kill')"); assert.equal(g.ev('S.crystals'), 5);                // não paga duas vezes
  assert.equal(g.ev("claimAny('d:skill')"), undefined); assert.equal(g.ev('S.crystals'), 5);  // sem progresso: nada
  g.ev("claimDaily('bonus')"); assert.equal(g.ev('S.crystals'), 5);               // bônus exige todas coletadas
  // as outras contam pelos ganchos do jogo
  g.ev("mqBump('skill',30);mqBump('boss');mqBump('enh',5);dqBump('pull',5)");
  for (const k of ['skill', 'boss', 'pull', 'enh']) g.ev(`claimAny('d:${k}')`);
  assert.equal(g.ev('S.crystals'), 5 + 5 + 8 + 6 + 4);
  assert.equal(g.ev("dailyList().find(x=>x.id==='d:bonus').ok"), true);
  assert.ok(g.ev("questList().some(x=>x.id==='d:bonus')"));                      // pronto: aparece na barra e nos avisos
  g.ev("claimAny('d:bonus')"); assert.equal(g.ev('S.crystals'), 5 + 5 + 8 + 6 + 4 + 25);
  g.ev("claimAny('d:bonus')"); assert.equal(g.ev('S.crystals'), 53);               // uma vez só
  assert.ok(!g.ev("questList().some(x=>x.id.startsWith('d:'))"));                // tudo coletado: some da lista do topo
  // dia seguinte: zera
  g.ev('storage.clock=()=>1.8e12+864e5+1000');
  assert.equal(g.ev("dailyList()[0].p"), 0); assert.equal(g.ev("dailyList()[0].done"), false);
  // relógio voltando atrás não reinicia nem apaga o dia de hoje
  g.ev("dqBump('kill',10)"); g.ev('storage.clock=()=>1.8e12'); assert.equal(g.ev("dailyList()[0].p"), 10);
  // save: progresso e coletadas sobrevivem, lixo é saneado
  const back = g.ev("sanitize(JSON.parse(JSON.stringify(S)))"); assert.equal(back.dq.p.kill, 10);
  const bad = g.ev("sanitize({dq:{d:'x',p:{kill:99999,skill:-3},c:{kill:1},b:1}})").dq;
  assert.equal(bad.p.kill, 50); assert.equal(bad.p.skill, 0); assert.equal(bad.c.kill, 1);
});

test('missões semanais: contam junto com as diárias, pagam uma vez, bônus e reinício na segunda-feira', () => {
  const g = fresh();
  g.ev('storage.clock=()=>1.8e12');                          // 15/01/2027 (sexta, ~meio-dia UTC)
  g.ev('S.crystals=0');
  const wk = g.ev('weekKey()'), dk = g.ev('dayKey()');
  assert.equal(wk, Math.floor((dk + 3) / 7));
  assert.equal(g.ev('weeklyList().length'), g.ev('BAL.weekly.list.length') + 1);
  g.ev("dqBump('kill',50)");                                  // um evento conta nas duas listas
  assert.equal(g.ev("dailyList()[0].p"), 50); assert.equal(g.ev("weeklyList()[0].p"), 50);
  g.ev("mqBump('lair',12);mqBump('recycle',30)");              // só existem na semanal
  assert.equal(g.ev("weeklyList().find(x=>x.id==='w:lair').ok"), true);
  assert.equal(g.ev("dailyList().some(x=>x.id==='d:lair')"), false);
  g.ev("claimAny('w:lair')"); assert.equal(g.ev('S.crystals'), 20);
  g.ev("claimAny('w:lair')"); assert.equal(g.ev('S.crystals'), 20);               // uma vez só
  g.ev("claimAny('w:kill')"); assert.equal(g.ev('S.crystals'), 20);               // 50/500: nada
  // completa tudo e coleta o bônus semanal
  for (const q of JSON.parse(JSON.stringify(g.ev('BAL.weekly.list')))) g.ev(`S.wq.p.${q.k}=${q.g}`);
  for (const q of JSON.parse(JSON.stringify(g.ev('BAL.weekly.list')))) g.ev(`claimAny('w:${q.k}')`);
  const soma = g.ev('BAL.weekly.list.reduce((a,q)=>a+q.gem,0)');
  assert.equal(g.ev('S.crystals'), soma);
  g.ev("claimAny('w:bonus')"); assert.equal(g.ev('S.crystals'), soma + 60);
  g.ev("claimAny('w:bonus')"); assert.equal(g.ev('S.crystals'), soma + 60);
  // dentro da mesma semana (dia seguinte) nada reinicia; a diária sim
  g.ev('storage.clock=()=>1.8e12+864e5');
  assert.equal(g.ev('weekKey()'), wk);                    // sexta -> sábado: mesma semana
  assert.equal(g.ev("weeklyList()[0].done"), true); assert.equal(g.ev("dailyList()[0].p"), 0);
  // 7 dias depois é outra semana: zera
  g.ev('storage.clock=()=>1.8e12+7*864e5');
  assert.equal(g.ev("weeklyList()[0].done"), false); assert.equal(g.ev("weeklyList()[0].p"), 0);
  // tempo restante até o reinício: entre 0 e 7 dias
  const left = g.ev('wqLeft()'); assert.ok(left > 0 && left <= 7 * 86400);
  // save: sanea lixo
  const bad = g.ev("sanitize({wq:{d:3,p:{kill:1e9,lair:-5},c:{kill:1},b:1}})").wq;
  assert.equal(bad.p.kill, 500); assert.equal(bad.p.lair, 0); assert.equal(bad.c.kill, 1); assert.equal(bad.b, 1);
});

test('login diário: sequência de 7 dias, perde um dia = volta ao dia 1, uma coleta por dia', () => {
  const g = fresh();
  const T0 = 1.8e12; g.ev(`storage.clock=()=>${T0}`); g.ev('S.crystals=0;S.frags=0');
  const D = JSON.parse(JSON.stringify(g.ev('BAL.login.days')));
  const at = d => g.ev(`storage.clock=()=>${T0 + d * 864e5}`);
  assert.equal(g.ev('loginInfo().ready'), true); assert.equal(g.ev('loginInfo().pos'), 0);
  assert.equal(g.ev('claimLogin()'), true);
  assert.equal(g.ev('S.crystals'), D[0].c); assert.equal(g.ev('S.lg.n'), 1);
  assert.equal(g.ev('claimLogin()'), false); assert.equal(g.ev('S.crystals'), D[0].c);       // já coletou hoje
  assert.equal(g.ev('loginInfo().ready'), false);
  at(1); assert.equal(g.ev('loginInfo().pos'), 1); g.ev('claimLogin()');                      // dia 2: fragmentos
  assert.equal(g.ev('S.frags'), D[1].f); assert.equal(g.ev('S.lg.n'), 2);
  for (let d = 2; d <= 6; d++) { at(d); g.ev('claimLogin()') }                               // até o dia 7
  assert.equal(g.ev('S.lg.n'), 7);
  assert.equal(g.ev('S.crystals'), D.reduce((a, r) => a + r.c, 0));
  assert.equal(g.ev('S.frags'), D.reduce((a, r) => a + r.f, 0));
  at(7); assert.equal(g.ev('loginInfo().pos'), 0); g.ev('claimLogin()');                      // ciclo recomeça, sequência segue contando
  assert.equal(g.ev('S.lg.n'), 8);
  at(9); assert.equal(g.ev('loginInfo().pos'), 0); assert.equal(g.ev('loginInfo().streak'), 0); // faltou um dia: volta ao dia 1
  g.ev('claimLogin()'); assert.equal(g.ev('S.lg.n'), 1);
  // relógio voltando atrás não deixa coletar de novo
  const c = g.ev('S.crystals'); at(5); assert.equal(g.ev('claimLogin()'), false); assert.equal(g.ev('S.crystals'), c);
  // save
  const back = g.ev('sanitize(JSON.parse(JSON.stringify(S))).lg'); assert.equal(back.n, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(g.ev("sanitize({lg:{d:'x',n:-4}}).lg"))), { d: 0, n: 0 });
});

test('tutorial: avança só pelo evento certo, pula login indisponível, dá o presente uma única vez e respeita saves antigos', () => {
  const g = fresh();
  const N = g.ev('tutN()'), steps = JSON.parse(JSON.stringify(g.ev('BAL.tutorial.steps')));
  assert.equal(g.ev('S.tut'), 0); assert.equal(g.ev('S.tr'), 0);
  assert.equal(steps.length, N);
  for (const st of steps) { assert.ok(st.t && st.x, st.id); if (st.ev) assert.ok(st.sel, 'passo com evento precisa de destaque: ' + st.id) }
  g.ev('S.crystals=0;S.frags=0');
  g.ev("tutEvent('pull')"); assert.equal(g.ev('S.tut'), 0);                    // passo 0 não tem evento: ignora
  g.ev('tutAdvance();tutAdvance()');                                           // hello, res
  assert.equal(g.ev('tutCur().id'), 't-summon');
  g.ev("tutEvent('tab:gear')"); assert.equal(g.ev('tutCur().id'), 't-summon'); // evento de outro passo não conta
  g.ev("tutEvent('tab:summon')"); assert.equal(g.ev('tutCur().id'), 'pull');
  g.ev("tutEvent('pull')");
  for (const e of ['tab:gear']) g.ev(`tutEvent('${e}')`);
  g.ev('tutAdvance()');                                                        // gear (botão Entendi)
  g.ev("tutEvent('tab:skills')"); g.ev('tutAdvance()');                         // skills
  g.ev("tutEvent('tab:quests')");
  assert.equal(g.ev('tutCur().id'), 'quests');                                 // login pronto: o passo aparece
  g.ev("claimLogin()");                                                        // o próprio ato de coletar conclui o passo
  assert.equal(g.ev('tutCur().id'), 'end');
  const R = JSON.parse(JSON.stringify(g.ev('BAL.tutorial.reward'))), cr0 = g.ev('S.crystals'), fr0 = g.ev('S.frags');
  g.ev('tutAdvance()');
  assert.equal(g.ev('S.tut'), N); assert.equal(g.ev('tutCur()'), null);
  assert.equal(g.ev('S.crystals'), cr0 + R.crystals); assert.equal(g.ev('S.frags'), fr0 + R.frags); assert.equal(g.ev('S.tr'), 1);
  // rever o tutorial não paga de novo
  g.ev('tutRestart()'); assert.equal(g.ev('S.tut'), 0);
  g.ev('tutFinish(true)'); assert.equal(g.ev('S.crystals'), cr0 + R.crystals);
  // pular não dá presente
  const h = fresh(); h.ev('S.crystals=0');
  h.ev('tutFinish(false)'); assert.equal(h.ev('S.tut'), N); assert.equal(h.ev('S.crystals'), 0); assert.equal(h.ev('S.tr'), 0);
  // login já coletado hoje: o passo do login é pulado
  const k = fresh(); k.ev('claimLogin()'); k.ev('S.tut=' + steps.findIndex(s => s.id === 't-quests'));
  k.ev("tutEvent('tab:quests')"); assert.equal(k.ev('tutCur().id'), 'end');
  // saves: antigo (sem campo) = sem tutorial e sem presente; novo vazio = tutorial; lixo é limitado
  assert.equal(g.ev("sanitize({total:50,lvl:9,best:4}).tut"), N); assert.equal(g.ev("sanitize({total:50,lvl:9,best:4}).tr"), 1);
  assert.equal(g.ev("sanitize({}).tut"), 0); assert.equal(g.ev("sanitize({}).tr"), 0);
  assert.equal(g.ev("sanitize({tut:9999,tr:'x'}).tut"), N); assert.equal(g.ev("sanitize({tut:-3}).tut"), 0);
});
