'use strict';
/* ============ BALANCEAMENTO ============
   Único lugar com números de balanceamento. Mudou algo que afeta saves antigos
   (formato/escala)? Incremente BAL.version e acrescente um passo em migrate() (state.js). */
const BAL={
  version:8,                       // versão do esquema do save (S.v)
  classLevel:10,                   // nível do herói em que escolhe a classe
  evoLv:[25,45],                   // ETAPA 1 (Espadachim/Arqueiro/Mago): níveis das evoluções 2 e 3 (a 1ª vem ao escolher)
  evoLv2:[75,90],                  // ETAPA 2 (Cavaleiro/Caçador/Arcanista): níveis das evoluções 2 e 3 (a 1ª vem ao promover)
  promo:{lv:60,cost:{crystals:0}}, // promoção (etapa 1 -> 2): nível mínimo e custo. Decisão: GRATUITA (cost 0) para não travar quem já chegou ao 60; ponha {crystals:N} ou {gold:N} para cobrar
  hero:{baseAtk:5,baseHp:80,baseCrit:.05,critCap:.75,spdCap:1.5,spdCapCls:{rogue:[4,6]}, // teto de vel. de ataque por classe (rogue: [etapa 1, etapa 2] = 5 e 7 golpes/s)
    regenPct:.01,lvStat:.03, // lvStat: +% ATQ/HP por nível acima do 1
    cap:{dodge:.5,block:.5,pen:.6,ls:.25,lsSk:.1}}, // regen: fração do HP máx por segundo
  combat:{
    critMult:2,                    // dano do crítico
    dmgVar:[.9,.2],                // dano = atk*(min+rand*amp)
    foeAtkInterval:1.2,            // s entre ataques de cada inimigo
    defK:4,                        // mitigação = def/(def+defK*atkInimigo)
    blockReduce:.5,minDmg:1,                // bloqueio bem-sucedido reduz o dano em 50%
    magicDefPct:.5,                // fração da defesa que vale contra dano mágico
    maxDt:.1,                      // teto do passo de simulação (s)
    spawnDelay:.45,                // s até nova onda
    deathDelay:1,                  // s após derrota
    waveMax:{upTo3:1,upTo9:2,more:3}, // máx. de inimigos por onda conforme a fase
    multiFoe:{hp:.85,atk:.6}       // fator por inimigo quando há 2+
  },
  enemy:{
    baseHp:30,baseAtk:5,baseGold:4,
    hpGrowth:1.17,atkGrowth:1.14,goldGrowth:1.16, // por fase
    baseDef:1.5,defGrowth:1.14,
    /* A partir da fase 'from' o inimigo cresce menos por fase (antes: 1.17/1.14/1.14 para sempre, enquanto o item só cresce 1.10 por nível: o abate dobrava a cada ~11 fases e virava muro).
       Herói-modelo (itens no nível da fase, sem talentos/habilidades), 1º abate >10 s: Mítico+0 fase 104 (antes 97) · Mítico+40 186 (134) · Eterno+40 201 (146) · Eterno+80 220 (156).
       Eterno+80 na fase 185: 3 s por abate (antes 56 s). Fases 1-90 não mudam. Re-simular antes de mexer: ver tests/curve.test.js */
    from:90,hpGrowth2:1.135,atkGrowth2:1.12,defGrowth2:1.12,
    zone:{dodge:[0,.04,.06,.02,.02,.02],block:[0,.05,0,.08,.02,.03],magic:[0,.5,.2,.4,.3,.2]}, // por zona: esquiva, bloqueio, fração do ataque que é mágica
    boss:{hp:6,atk:1.5,gold:8,def:1.3}
  },
  /* XP até o nível 99. Curva do nível 1 ao 60 inalterada (need = base*growth^(l-1)); do 60 em diante cada nível extra multiplica por growth2.
     Abates: kill = base*growth^(fase-1) até a fase kill.from; depois só growth2 por fase (senão o XP por abate explodiria e os níveis 60+ viriam de graça).
     METAS DE CALIBRAÇÃO (bot de progressão em tests/sim.test.js: joga sozinho, puxa Núcleo, aprimora, recicla, compra talentos; é um jogador "ideal", o humano é bem mais lento):
       Passo do bot de 0,1 s: Nv10 ~4 min · Nv30 ~8 min · Nv60 ~19 min · Nv70 ~25 min · Nv80 ~44 min · Nv90 ~3,4 h · Nv99 ~19 h (semente 7).
       (o teste usa passo de 0,25 s, mais rápido de rodar: Nv60 ~16 min · Nv90 ~2,5 h · Nv99 ~13 h.)
       Por nível: 1->60 ~19 s; 60->70 ~36 s; 70->80 ~2 min; 80->90 ~9 min; 90->99 ~1,7 h. Cada nível custa ~16% mais XP que o anterior (sem muro),
       e o XP por abate cresce só 3%/fase depois da fase 70 (o poder do jogador desacelera nessa faixa; sem isso os níveis 60+ viriam de graça). */
  xp:{maxLv:99,need:{base:25,growth:1.15,from:60,growth2:1.16},kill:{base:3,growth:1.13,boss:6,from:70,growth2:1.03}},
  status:{
    burn:{dur:4,dps:.35},          // dps = fração de (ATQ+MAG) da fonte por segundo
    poison:{dur:6,dps:.18,maxStacks:3},
    freeze:{dur:3,slow:.4},        // reduz velocidade em 40%
    stun:{dur:1.2,immune:3},       // atordoado perde ataques; imune por 'immune' s depois
    shield:{dur:8},
    bossMult:{stun:.5,freeze:.5},  // chefes resistem a controle
    foeDotMult:.5,                 // DoT de inimigos no herói (fator sobre o ATQ deles)
    zone:[{k:'stun',ch:.10},{k:'freeze',ch:.25},{k:'poison',ch:.30},{k:'burn',ch:.30}], // status por zona
    bossChMult:1.5
  },
  talent:{perLevel:1,respec:{base:20,growth:1.5}}, // respec custa cristais: base*growth^(vezes já feitas)
  stage:{killsPerStage:5,bossEvery:5,bossKillsNeeded:4,zones:6,stagesPerZone:10},
  drop:{
    crystalChance:.06,             // chance de cristal por inimigo comum
    bossCrystalBase:2,bossCrystalStageDiv:5, // chefe: base + floor(fase/div)
    fragsPerStage:1,fragsPerBoss:3,fragsBossDiv:10 // Fragmentos de Núcleo ao concluir a fase; chefe: fragsPerBoss + floor(fase/fragsBossDiv)
  },
  start:{frags:8},
  drops:{
    classOnly:true,                // com classe: arma/mão secundária só do tipo da classe; demais espaços: tipos da classe ou sem classe. Sem classe: arma só do tipo inicial
    starterWeapon:'twig',          // arma neutra do herói sem classe (única que dropa antes da classe)
    classWeapon:{guard:'sword',hunter:'bow',arcane:'staff',rogue:'dagger'}, // único tipo de ARMA que dropa (e é concedido ao escolher a classe)
    classOff:{guard:'shield',hunter:'quiver',arcane:'book',rogue:'dagger2'},  // único tipo de MÃO SECUNDÁRIA (slot 'off') que dropa (e é concedido ao escolher a classe)
    giftRarity:1,                  // raridade da arma de classe concedida (0 comum, 1 incomum)
    migrateGift:true               // saves antigos com classe e sem arma dela ganham 1 arma (uma vez)
  },
  slots:{active:['weapon','helm','armor','gloves','amulet','belt','cape','boots','pants','off','ring']}, // espaços de equipamento ativos (definidos em SLOT_DEFS); 'off' = mão secundária
  core:{                           // Núcleo Astral (gacha)
    maxLv:40,pityAt:25,pityTier:3, // pity: Mágico+ (índice 3)
    pull1:1,pull10:10,             // custo em fragmentos
    fragCrystalCost:3,             // cristais por 1 fragmento
    fragGold:{kills:6,growth:1.1,windowH:24}, // ouro por 1 fragmento: 'kills' abates do inimigo comum da melhor fase; sobe ×growth a cada troca e volta ao normal após windowH horas
    costLv1:300,costBase:700,costGrowth:1.6,
    tbl:[[80,15,5,0],[73.5,17,8,1.5],[68,20,10,2]], // pesos comum..mágico nos níveis 1-3
    late:{common:{base:68,slope:4.5,min:6},unc:{base:20,slope:1.2,max:30},rare:{base:10,slope:1.2,max:26},magic:{base:2,slope:.9,max:20}},
    high:[[.8,5],[.6,10],[.4,16],[.25,24]], // [peso por nível, nível inicial] épico..eterno
    unlockLv:[1,1,1,2,6,11,17,25]
  },
  item:{
    invMax:60,lvGrowth:1.1,jitter:[.92,.16],
    classBonus:.1,                   // +10% nos atributos do item quando a classe preferida dele é a do herói
    extraRarity:2,extraW:{crit:.5,spd:.5,other:.35},
    secondary:{minRarity:3,every:2,max:3,rarStep:.35,jitter:[.9,.2], // 1 secundário no Mágico, +1 a cada 'every' raridades
      base:{dodge:.012,block:.015,pen:.012,ls:.006,regen:.0006},magW:.5},
    enhCost:50,enhGrowth:1.4,enhBonus:.1,enhBatchMax:500,
    sellMult:1.5,sellLvGrowth:1.05,sellCommonMaxRar:1,
    fuseCount:3,
    confirmSellRar:2,                // Raro+ pede confirmação ao vender/reciclar
    // fragmentos ao reciclar, por raridade (0 = não recicla, vende por ouro). CALIBRADO: o retorno médio por giro do Núcleo
    // fica em ~8% (Núcleo nv5) a ~68% (nv40) do custo de 1 fragmento, nunca >=100% (senão o gacha vira loop infinito de graça).
    // Se mudar a tabela de chances (core.tbl/late/high) ou pull1, recalcule esse retorno.
    recycleFrags:[0,0,0,1,1,1,2,2]
  },
  power:{atk:5,hp:.2,def:3,crit:2000,spd:1500,mag:4,dodge:1500,block:1200,pen:1500,ls:3000,regen:30000}, // pesos do "poder"
  pet:{enabled:false,dpsPerLv:.2,lvCostDiv:2}, // enabled:false = companheiros DESLIGADOS (sem sprite na cena, sem dano, sem aba); os dados no save ficam guardados
  skills:[ // habilidades automáticas (id = índice). r = índice em RAR. Valor = base + perLv*nível. cd em s.
    {k:'rain',a:'sk_rain',t:'Dano em área',n:'Chuva Astral',i:'☄️',r:0,cd:8,dmg:{base:4,perLv:.4},st:{k:'burn',ch:.5}},                                // x (ATQ+mágico) em todos; chance de queimar
    {k:'heal',a:'sk_heal',t:'Cura',n:'Brilho Restaurador',i:'💚',r:1,cd:15,heal:{base:.35,perLv:.03},shield:{base:.2,perLv:0},castBelow:.65}, // fração do HP máx
    {k:'fury',a:'sk_fury',t:'Buff',n:'Fúria Elemental',i:'🔥',r:2,cd:20,buff:{base:.6,perLv:.05,dur:6}},                                       // bônus de ATQ
    {k:'toxic',a:'sk_toxic',t:'Debuff',n:'Nuvem Tóxica',i:'☠️',r:1,cd:12,dmg:{base:1,perLv:.1},st:{k:'poison',ch:1}},                             // debuff: envenena todos
    {k:'frost',a:'sk_frost',t:'Debuff',n:'Geada Estelar',i:'❄️',r:2,cd:14,dmg:{base:2.5,perLv:.25},st:{k:'freeze',ch:.8}},                         // dano + congela
    {k:'ward',a:'sk_ward',t:'Escudo',n:'Barreira Astral',i:'🛡️',r:0,cd:18,shield:{base:.3,perLv:.03}},                                          // escudo de fração do HP máx
    {k:'nova',a:'sk_nova',t:'Dano em área',n:'Supernova',i:'💥',r:4,cd:22,dmg:{base:9,perLv:.9},st:{k:'burn',ch:1}},                                   // dano em área enorme
    {k:'bless',a:'sk_bless',t:'Buff',n:'Bênção Estelar',i:'🌟',r:5,cd:28,heal:{base:.25,perLv:.02},shield:{base:.25,perLv:.02},buff:{base:.9,perLv:.08,dur:8}},
    // ---- novas (ids 8+: sempre ACRESCENTAR no fim, os saves guardam nível/cópias por índice) ----
    // GENÉRICAS (sem 'cls'): servem para qualquer classe, inclusive o Aventureiro.
    {k:'focus',a:'sk_focus',t:'Buff',n:'Foco de Batalha',i:'👁️',r:1,cd:22,buff:{base:.4,perLv:.04,dur:6}},
    {k:'pulse',a:'sk_pulse',t:'Dano em área',n:'Pulso Astral',i:'🌀',r:1,cd:10,dmg:{base:3,perLv:.3}},
    // EXCLUSIVAS: 'cls' = id interno da classe (guard/hunter/arcane), vale nas duas etapas. Só caem no gacha e só equipam para essa classe.
    {k:'bash',a:'sk_bash',cls:'guard',t:'Dano + atordoa',n:'Impacto de Escudo',i:'🔰',r:2,cd:13,dmg:{base:3,perLv:.3},st:{k:'stun',ch:.6}},
    {k:'oath',a:'sk_oath',cls:'guard',t:'Cura + escudo',n:'Juramento de Ferro',i:'⚔️',r:4,cd:20,heal:{base:.2,perLv:.02},shield:{base:.35,perLv:.03},castBelow:.7},
    {k:'titan',a:'sk_titan',cls:'guard',t:'Escudo + buff',n:'Titã Inabalável',i:'🗿',r:5,cd:30,shield:{base:.5,perLv:.04},buff:{base:.5,perLv:.05,dur:8}},
    {k:'volley',a:'sk_volley',cls:'hunter',t:'Dano em área',n:'Chuva de Flechas',s:'Flechas',i:'🏹',r:1,cd:8,dmg:{base:3.5,perLv:.35}},
    {k:'venom',a:'sk_venom',cls:'hunter',t:'Dano + veneno',n:'Tiro Venenoso',i:'🐍',r:2,cd:12,dmg:{base:2,perLv:.2},st:{k:'poison',ch:1}},
    {k:'mark',a:'sk_mark',cls:'hunter',t:'Buff',n:'Marca do Predador',i:'🎯',r:4,cd:24,buff:{base:1,perLv:.08,dur:6}},
    {k:'bolt',a:'sk_bolt',cls:'arcane',t:'Dano + atordoa',n:'Raio Arcano',i:'⚡',r:2,cd:11,dmg:{base:3.5,perLv:.35},st:{k:'stun',ch:.5}},
    {k:'gale',a:'sk_gale',cls:'arcane',t:'Dano + congela',n:'Tempestade Gélida',i:'🌨️',r:4,cd:15,dmg:{base:4,perLv:.4},st:{k:'freeze',ch:.7}},
    {k:'meteor',a:'sk_meteor',cls:'arcane',t:'Dano em área',n:'Meteoro Primordial',i:'☄️',r:5,cd:26,dmg:{base:11,perLv:1.1},st:{k:'burn',ch:1}},
    {k:'shadowstrike',a:'sk_shadowstrike',cls:'rogue',t:'Dano + veneno',n:'Golpe Sombrio',s:'Sombrio',i:'🗡️',r:2,cd:8,dmg:{base:4,perLv:.4},st:{k:'poison',ch:.8}},
    {k:'smoke',a:'sk_smoke',cls:'rogue',t:'Buff',n:'Bomba de Fumaça',s:'Fumaça',i:'💨',r:2,cd:18,buff:{base:.7,perLv:.06,dur:6}},
    {k:'bladedance',a:'sk_bladedance',cls:'rogue',t:'Dano em área',n:'Dança das Lâminas',s:'Lâminas',i:'⚔️',r:4,cd:16,dmg:{base:7,perLv:.7}}
  ],
  skillGacha:{
    maxLv:10,
    weights:[[0,50],[1,28],[2,15],[4,6],[5,1]],       // [índice de raridade (RAR), peso]
    pityAt:30,pityMinRar:4,                            // a cada pityAt invocações sem Épico+ (índice RAR 4+), a próxima é garantida
    pulls:{one:1,ten:10,fifty:50},
    cost:{crystals:{one:6,ten:54,fifty:255},frags:{one:2,ten:18,fifty:85},tk:{one:1,ten:10,fifty:48}}, // 1 fragmento = 3 cristais (BAL.core.fragCrystalCost): os dois preços batem; ×10 e ×50 têm desconto
    copies:{base:2,step:1},                            // cópias p/ subir de Nv n -> n+1: base + (n-1)*step
    maxRefund:{frags:1}                                // cópia extra de skill no nível máx. devolve fragmentos
  },
  skillSlots:[{lv:1,stage:1},{lv:8,stage:5},{lv:20,stage:15},{lv:35,stage:30},{lv:45,stage:35},{lv:60,stage:50}], // 6 slots; slot desbloqueia com nível E fase (melhor)
  ui:{melee:{classes:['','guard','rogue'],speed:230,back:300,gap:-14}, // classes corpo a corpo andam até o 1º inimigo (px/s; gap<0 = sobrepõe a borda)
    pixelHero:true,  pixelFoes:true, pixelNums:true, // true = o herói da cena usa a folha pixel art (assets/characters/pixel/aventureiro) em vez da arte antiga
    projectiles:false, // false = sem flecha/orbe/corte voando até o alvo (só o número de dano e um brilho curto no impacto); true religa
    castFlash:.5,
    proj:{minMs:200,maxMs:300,msPerPx:.35,baseMs:170,stagger:70,max:14,volley:[1,2,3,4,5,6]}, // projéteis do herói: duração (ms) = base+dist*msPerPx limitada a min..max; stagger = atraso entre disparos no mesmo quadro; volley = flechas visuais do Arqueiro por evolução (etapa 1: 0..2; etapa 2: 3..5)
    slashMs:170},                  // golpe curto do Guardião
  chat:{max:80,heightPx:84,heightSmallPx:52}, // linhas máx. do log de batalha; altura da área de rolagem (px)
  // missões extras: cada uma é independente, tem a própria meta crescente (base + nível*add, até cap) e paga cristais (gem + nível*gemAdd)
  questExtra:[
    {k:'skill',  t:'Usar habilidades',            ic:'✨',base:20, add:15,cap:600, gem:8, gemAdd:4},
    {k:'boss',   t:'Derrotar chefes',             ic:'👑',base:2,  add:1, cap:60,  gem:12,gemAdd:6},
    {k:'lair',   t:'Limpar ondas do Covil',       ic:'🗼',base:3,  add:2, cap:90,  gem:15,gemAdd:6},
    {k:'enh',    t:'Aprimorar equipamentos',      ic:'🔨',base:3,  add:3, cap:90,  gem:6, gemAdd:3},
    {k:'recycle',t:'Reciclar equipamentos',       ic:'♻️',base:10, add:8, cap:300, gem:6, gemAdd:3},
  ],
  /* missões diárias: reiniciam à meia-noite do relógio do aparelho. g = meta, gem = cristais. bonus = cristais ao coletar todas. */
  daily:{list:[
    {k:'kill',t:'Abater monstros',ic:'⚔️',g:50,gem:5},
    {k:'skill',t:'Usar habilidades',ic:'✨',g:30,gem:5},
    {k:'boss',t:'Derrotar um chefe',ic:'👑',g:1,gem:8},
    {k:'pull',t:'Fazer invocações',ic:'🌀',g:5,gem:6},
    {k:'enh',t:'Aprimorar equipamentos',ic:'🔨',g:5,gem:4}],
    bonus:{gem:25}},
  /* missões semanais: reiniciam na segunda-feira (relógio do aparelho); mesmas chaves de contagem das diárias, mais Covil e reciclagem */
  weekly:{list:[
    {k:'kill',t:'Abater monstros',ic:'⚔️',g:500,gem:15},
    {k:'skill',t:'Usar habilidades',ic:'✨',g:300,gem:15},
    {k:'boss',t:'Derrotar chefes',ic:'👑',g:8,gem:25},
    {k:'pull',t:'Fazer invocações',ic:'🌀',g:40,gem:20},
    {k:'enh',t:'Aprimorar equipamentos',ic:'🔨',g:40,gem:12},
    {k:'lair',t:'Limpar ondas do Covil',ic:'🗼',g:12,gem:20},
    {k:'recycle',t:'Reciclar equipamentos',ic:'♻️',g:30,gem:10}],
    bonus:{gem:60}},
  /* bônus de login: sequência de 7 dias (c = cristais, f = fragmentos). Perdeu um dia: volta ao dia 1. Depois do dia 7 recomeça o ciclo. */
  login:{days:[{c:5,f:0},{c:0,f:5},{c:8,f:0},{c:0,f:10},{c:12,f:0},{c:0,f:15},{c:30,f:20}]},
  codex:{tiers:[10,100,1000]},
  /* tutorial guiado: cada passo destaca um elemento (sel). 'ev' = evento do jogo que conclui o passo (sem 'ev' = botão Entendi).
     tab = aba onde o passo é mostrado (o jogo leva o jogador até lá); nodim = sem escurecer a tela; skip = pula o passo se não fizer sentido.
     No texto: {h} horas offline, {c} cristais e {f} fragmentos do presente. */
  tutorial:{reward:{crystals:20,frags:10},steps:[
    {id:'hello',tab:'hunt',sel:'#scene',t:'Bem-vindo a Ilhas Astrais!',x:'Seu herói luta sozinho: ataca, usa habilidades e ganha ouro e experiência enquanto você faz outras coisas.'},
    {id:'res',tab:'hunt',sel:'.hi .rs',t:'Seus recursos',x:'Ouro melhora equipamentos e talentos. Cristais pagam invocações e itens especiais. Fragmentos de Núcleo são gastos para invocar equipamentos.'},
    {id:'t-summon',sel:'[data-tab=summon]',ev:'tab:summon',t:'Primeiro equipamento',x:'Toque em Invocar para conseguir seu primeiro equipamento. Você já tem fragmentos para isso.'},
    {id:'pull',tab:'summon',sel:'[data-act=pull]',ev:'pull',t:'Invocar',x:'Toque em Puxar ×1 para invocar um equipamento.'},
    {id:'t-gear',sel:'[data-tab=gear]',ev:'tab:gear',t:'Veja o que ganhou',x:'Agora toque em Equipar.'},
    {id:'gear',tab:'gear',sel:'.doll',t:'Seus equipamentos',x:'Itens melhores são equipados sozinhos. Toque em um item para aprimorá-lo com ouro, ou use "Equipar melhores" e "Aprimorar tudo" para ir mais rápido.'},
    {id:'t-skills',tab:'gear',sel:'.eqseg [data-go=skills]',ev:'tab:skills',t:'Habilidades',x:'Toque em Habilidades, aqui em Equipar, para ver as suas.'},
    {id:'skills',tab:'skills',nodim:true,t:'Habilidades em combate',x:'Elas disparam sozinhas. Novas habilidades vêm da Invocação, na seção de Habilidades, e você equipa até 6. Na Caçada, o botão AUTO liga e desliga o uso automático.'},
    {id:'t-quests',sel:'[data-tab=quests]',ev:'tab:quests',t:'Missões',x:'Missões e o login diário dão cristais todo dia. Toque em Missões.'},
    {id:'quests',tab:'quests',sel:'[data-act=claimlg]',ev:'login',skip:'noLogin',t:'Login diário',x:'Toque para coletar o prêmio de hoje. Volte todo dia para manter a sequência.'},
    {id:'end',t:'Tudo pronto!',x:'Seu herói continua treinando por até {h} horas com o jogo fechado. No ☰ ficam Covil, Códex, Ranking e Ajustes. Presente de boas-vindas: {c} cristais e {f} fragmentos.',btn:'Receber presente'}
  ]},                       // abates por monstro que valem 1, 2 e 3 estrelas
  quest:{rewardBase:10,rewardPerLv:8,kills:{base:5,add:4,cap:120},stage:{base:3,add:6},pulls:{mul:3,cap:60}}, // metas lineares com teto: a meta de abates antiga dobrava a cada ciclo e passava de 1h de jogo
  offline:{mult:.5,capHours:8,minSec:60},
  recycleAll:{defaultMaxRar:1},    // 'Reciclar tudo': raridade máxima pré-selecionada (índice RAR; 1 = Incomum). Raridade >= item.confirmSellRar exige 2ª confirmação
  nick:{min:3,max:16,changeMs:86400000,prefix:'Espirito',digits:4}, // nick público: tamanho, intervalo mínimo entre trocas (24 h), nick padrão = prefixo + dígitos
  social:{chatMax:200,chatMinGapMs:3000,chatLoad:50,rankTop:50,rankCacheMs:60000,profileCacheMs:30000,publishMinMs:60000,blockMax:200,cpMax:9e15},
  // palavrões básicos (PT-BR/EN), sem acento, minúsculas. Palavras com 5+ letras casam dentro de um termo; as curtas só como termo inteiro.
  badWords:['porra','caralho','puta','putaria','putinha','putaquepariu','merda','merdinha','buceta','boceta','viado','viadinho','cuzao','cuzinho','arrombado','foder','fodase','foda','fdp','pqp','vsf','bosta','punheta','corno','cacete','otario','babaca','retardado','fuck','fucker','fucking','shit','bitch','cunt','dick','pussy','nigger','nigga','faggot','fag','asshole','bastard','whore','slut','rape','nazi']
};

/* ============ classes ============
   Ids internos (guard/hunter/arcane) são os mesmos nas duas ETAPAS (S.tier 1|2): etapa 1 = Espadachim/Arqueiro/Mago (escolha no nível
   BAL.classLevel), etapa 2 = Cavaleiro/Caçador/Arcanista (promoção no nível BAL.promo.lv). Nomes de exibição: CLASSES abaixo.
   tiers[i]: bônus TOTAL da evolução i da etapa 1 (substitui a anterior). tiers2[i]: idem para a etapa 2 (já inclui/supera a última da etapa 1).
   Talentos: eff é por rank. talents2 = talentos extras que só existem na etapa 2 (os da etapa 1 continuam valendo depois da promoção).
   Chaves: atkM hpM defM magM (multiplicadores), defA (flat), magAtk (fração do ATQ vira dano mágico),
   spdA critA dodgeA blockA penA lsA regenA (somados), cdR (recarga), dotM, durM, shieldM,
   burnCh poisonCh freezeCh stunCh (chance ao acertar), stunBlk (chance de atordoar ao bloquear). */
BAL.cls={
  guard:{tiers:[{defM:.25,defA:3,hpM:.15,blockA:.08},{defM:.45,defA:8,hpM:.3,blockA:.14,regenA:.003},{defM:.7,defA:16,hpM:.5,blockA:.2,regenA:.006,shieldM:.5}],
    tiers2:[{defM:.9,defA:24,hpM:.65,blockA:.24,regenA:.008,shieldM:.7},{defM:1.1,defA:34,hpM:.8,blockA:.28,regenA:.01,shieldM:.9,stunBlk:.05},{defM:1.4,defA:48,hpM:1,blockA:.32,regenA:.013,shieldM:1.2,stunBlk:.1}],
    talents:[{k:'bulwark',n:'Baluarte',max:5,eff:{hpM:.04}},{k:'ironskin',n:'Pele de Ferro',max:5,eff:{defM:.05}},{k:'shieldwall',n:'Muralha',max:5,eff:{blockA:.02}},{k:'vigor',n:'Vigor',max:5,eff:{regenA:.001}},{k:'aegis',n:'Égide',max:5,eff:{shieldM:.15}},{k:'bash',n:'Golpe de Escudo',max:5,eff:{stunBlk:.05}}],
    talents2:[{k:'fortress',n:'Fortaleza',max:6,eff:{hpM:.05}},{k:'bastion',n:'Bastião',max:6,eff:{defM:.06}},{k:'rampart',n:'Paredão',max:6,eff:{blockA:.015}},{k:'oath',n:'Juramento Real',max:6,eff:{regenA:.0015}},{k:'sanct',n:'Santuário',max:6,eff:{shieldM:.2}}]},
  hunter:{tiers:[{spdA:.12,critA:.06,atkM:.05},{spdA:.22,critA:.1,atkM:.12,dodgeA:.05},{spdA:.35,critA:.16,atkM:.2,dodgeA:.1,penA:.1}],
    tiers2:[{spdA:.42,critA:.2,atkM:.3,dodgeA:.13,penA:.14},{spdA:.5,critA:.24,atkM:.42,dodgeA:.16,penA:.18,lsA:.02},{spdA:.6,critA:.3,atkM:.6,dodgeA:.2,penA:.22,lsA:.04}],
    talents:[{k:'aim',n:'Mira',max:5,eff:{critA:.015}},{k:'frenzy',n:'Frenesi',max:5,eff:{spdA:.03}},{k:'evade',n:'Esquiva',max:5,eff:{dodgeA:.02}},{k:'fangs',n:'Presas',max:5,eff:{penA:.03}},{k:'venom',n:'Veneno',max:5,eff:{poisonCh:.08}},{k:'thirst',n:'Sede de Caça',max:5,eff:{lsA:.01}}],
    talents2:[{k:'deadeye',n:'Olho de Águia',max:6,eff:{critA:.02}},{k:'rapid',n:'Rajada',max:6,eff:{spdA:.03}},{k:'piercing',n:'Flecha Perfurante',max:6,eff:{penA:.035}},{k:'shadow',n:'Passo Sombrio',max:6,eff:{dodgeA:.02}},{k:'bloodhunt',n:'Caça Sangrenta',max:6,eff:{lsA:.012}}]},
  arcane:{tiers:[{magAtk:.35,magM:.1,burnCh:.08},{magAtk:.6,magM:.25,burnCh:.12,freezeCh:.08,cdR:.1},{magAtk:.9,magM:.45,burnCh:.16,freezeCh:.12,cdR:.2,dotM:.3,durM:.25}],
    tiers2:[{magAtk:1.1,magM:.7,burnCh:.2,freezeCh:.15,cdR:.25,dotM:.45,durM:.3},{magAtk:1.3,magM:1,burnCh:.24,freezeCh:.18,cdR:.3,dotM:.65,durM:.4,stunCh:.04},{magAtk:1.6,magM:1.4,burnCh:.28,freezeCh:.22,cdR:.35,dotM:.9,durM:.5,stunCh:.08}],
    talents:[{k:'flames',n:'Chamas',max:5,eff:{burnCh:.04}},{k:'frost',t:'Debuff',n:'Geada',max:5,eff:{freezeCh:.04}},{k:'power',n:'Poder Arcano',max:5,eff:{magM:.06}},{k:'mastery',n:'Maestria',max:5,eff:{cdR:.04}},{k:'corrode',n:'Corrosão',max:5,eff:{dotM:.1}},{k:'daze',n:'Atordoar',max:5,eff:{stunCh:.02}},{k:'siphon',n:'Sifão Arcano',t:'Sustain',max:5,eff:{lsSk:.006}}],
    talents2:[{k:'cosmos',n:'Cosmos',max:6,eff:{magM:.08}},{k:'inferno',n:'Inferno',max:6,eff:{burnCh:.05}},{k:'glacier',n:'Era Glacial',max:6,eff:{freezeCh:.05}},{k:'timewarp',n:'Dobra Temporal',max:6,eff:{cdR:.04}},{k:'ruin',n:'Ruína',max:6,eff:{dotM:.12}},{k:'drain',n:'Dreno Arcano',t:'Sustain',max:6,eff:{lsSk:.008}}]},
  rogue:{tiers:[{spdA:.25,critA:.08,dodgeA:.04},{spdA:.5,critA:.13,dodgeA:.07,atkM:.04},{spdA:.85,critA:.2,dodgeA:.1,penA:.08,atkM:.1}],
    tiers2:[{spdA:1.1,critA:.26,dodgeA:.13,penA:.12,atkM:.18},{spdA:1.4,critA:.32,dodgeA:.16,penA:.16,lsA:.02,atkM:.28},{spdA:1.8,critA:.4,dodgeA:.2,penA:.2,lsA:.04,atkM:.4}],
    talents:[{k:'swift',n:'Rapidez',max:5,eff:{spdA:.04}},{k:'keen',n:'Gume Afiado',max:5,eff:{critA:.02}},{k:'shadowstep',n:'Passo de Sombra',max:5,eff:{dodgeA:.02}},{k:'sunder',n:'Lacerar',max:5,eff:{penA:.03}},{k:'venomblade',n:'Lâmina Venenosa',max:5,eff:{poisonCh:.08}},{k:'bloodlust',n:'Sede de Sangue',max:5,eff:{lsA:.01}}],
    talents2:[{k:'tempest',n:'Tempestade',max:6,eff:{spdA:.05}},{k:'deadly',n:'Letal',max:6,eff:{critA:.025}},{k:'phantom',n:'Fantasma',max:6,eff:{dodgeA:.02}},{k:'rend',n:'Dilacerar',max:6,eff:{penA:.035}},{k:'reaper',n:'Ceifador',max:6,eff:{lsA:.012}}]}
};
/* talentos GERAIS: valem para todas as classes (a partir da escolha da classe) e absorvem os pontos que sobram. goldM/xpM/crystalM = multiplicadores
   de ouro, XP e cristais de chefe; crystalCh = chance extra de cristal por inimigo comum. */
BAL.talentsAll=[
  {k:'g_might',g:1,n:'Força Bruta',max:20,eff:{atkM:.04,magM:.04}},
  {k:'g_vital',g:1,n:'Constituição',max:15,eff:{hpM:.04}},
  {k:'g_armor',g:1,n:'Couraça',max:15,eff:{defM:.04}},
  {k:'g_edge',g:1,n:'Olho Clínico',max:10,eff:{critA:.004}},
  {k:'g_pierce',g:1,n:'Perfuração',max:10,eff:{penA:.01}},
  {k:'g_gold',g:1,n:'Fortuna',max:10,eff:{goldM:.05}},
  {k:'g_lore',g:1,n:'Sabedoria',max:10,eff:{xpM:.04}},
  {k:'g_gem',g:1,n:'Faro de Cristais',max:10,eff:{crystalCh:.003,crystalM:.05}}
];

/* ============ tipos de item (por classe) ============
   slot = espaço; cls = classe preferida (+BAL.item.classBonus); ia = ícone; g = gênero do nome. */
BAL.types={
  twig:{slot:'weapon',starter:true,n:'Graveto',g:'m',ia:'slot_weapon'}, // arma neutra inicial (sem classe)
  sword:{slot:'weapon',cls:'guard',n:'Espada',g:'f',ia:'slot_weapon',dist:{atk:1,hp:.25,def:.35,mag:.15}},
  axe:{slot:'weapon',cls:'guard',n:'Machado',g:'m',ia:'slot_axe',dist:{atk:1.15,hp:.3,def:.1}},
  bow:{slot:'weapon',cls:'hunter',n:'Arco',g:'m',ia:'slot_bow',dist:{atk:1,crit:.25,hp:.2,def:.1},extra:'spd'},
  dagger:{slot:'weapon',cls:'rogue',n:'Adaga',g:'f',ia:'slot_dagger',dist:{atk:.75,crit:.4,def:.15},extra:'spd'},
  staff:{slot:'weapon',cls:'arcane',n:'Cajado',g:'m',ia:'slot_staff',dist:{atk:.4,mag:1,hp:.25,def:.2}},
  wand:{slot:'weapon',cls:'arcane',n:'Varinha',g:'f',ia:'slot_wand',dist:{atk:.45,mag:.85,crit:.15,hp:.15},extra:'spd'},
  helm:{slot:'helm',n:'Elmo',g:'m',ia:'slot_helm'},
  hat:{slot:'helm',n:'Chapéu',g:'m',ia:'slot_hat'},  // variação visual do elmo (mesmos atributos)
  armor:{slot:'armor',n:'Armadura',g:'f',ia:'slot_armor'},
  gloves:{slot:'gloves',n:'Luvas',g:'fp',ia:'slot_gloves'},
  amulet:{slot:'amulet',n:'Amuleto',g:'m',ia:'slot_amulet'},
  belt:{slot:'belt',n:'Cinto',g:'m',ia:'slot_belt'},
  cape:{slot:'cape',n:'Capa',g:'f',ia:'slot_cape'},
  boots:{slot:'boots',n:'Botas',g:'fp',ia:'slot_boots'},
  pants:{slot:'pants',n:'Calça',g:'f',ia:'slot_pants'},
  shield:{slot:'off',cls:'guard',n:'Escudo',g:'m',ia:'slot_shield',dist:{def:2,hp:1.2},sec:['block','regen','dodge']},
  dagger2:{slot:'off',cls:'rogue',n:'Adaga Gêmea',g:'f',ia:'slot_dagger',dist:{atk:.55,crit:.35,hp:.15},sec:['pen','dodge','ls'],extra:'spd'},
  quiver:{slot:'off',cls:'hunter',n:'Aljava',g:'f',ia:'slot_quiver',dist:{atk:.5,crit:.3,hp:.2},sec:['pen','dodge','ls'],extra:'spd'},
  book:{slot:'off',cls:'arcane',n:'Livro',g:'m',ia:'slot_book',dist:{mag:1,hp:.5,def:.3},sec:['mag','regen','ls']},
  orb:{slot:'off',cls:'arcane',n:'Orbe',g:'m',ia:'slot_orb',dist:{mag:.8,atk:.3,hp:.3},sec:['mag','pen','regen']},
  ring:{slot:'ring',n:'Anel',g:'m',ia:'slot_ring'}
};
/* ============ loja, cristais e histórico ============
   Pagamentos reais NÃO existem nesta versão: preços em R$ são só dados. */
BAL.shop={
  payNote:'Pagamentos chegam com a versão online',
  packs:[ // pacotes de cristais (brl = preço em reais, só informativo)
    {id:'cr50',n:'Punhado de Cristais',crystals:50,brl:4.9},
    {id:'cr130',n:'Bolsa de Cristais',crystals:130,brl:9.9,tag:'+30%'},
    {id:'cr350',n:'Baú de Cristais',crystals:350,brl:24.9,tag:'+40%'},
    {id:'cr800',n:'Cofre de Cristais',crystals:800,brl:49.9,tag:'+60%'},
    {id:'cr1800',n:'Tesouro Astral',crystals:1800,brl:99.9,tag:'+80%'}
  ],
  bagStep:10,bagMax:6,
  goods:[ // cost: uma moeda; número fixo ou {base,growth,by} (by: 'best' = fase máx., 'bag' = ampliações já feitas)
    {id:'frag10',n:'Pacote de Fragmentos',d:'+12 Fragmentos de Núcleo',give:{frags:12},cost:{crystals:30}},
    {id:'frag50',n:'Caixa de Fragmentos',d:'+60 Fragmentos de Núcleo',give:{frags:60},cost:{crystals:140}},
    {id:'fragG',n:'Fragmentos de Ouro',d:'+5 Fragmentos (preço sobe com a fase)',give:{frags:5},cost:{gold:{base:120,growth:1.16,by:'best'}}},
    {id:'tk5',n:'Tickets de Invocação ×5',d:'Invocam habilidades sem gastar cristais',give:{tk:5},cost:{crystals:45}},
    {id:'tk12',n:'Tickets de Invocação ×12',d:'Pacote econômico',give:{tk:12},cost:{crystals:100}},
    {id:'bag',n:'Ampliar mochila',d:'+10 espaços de item',give:{bagX:1},cost:{crystals:{base:25,growth:1.6,by:'bag'}},limit:'bag'}
  ]
};
BAL.log={max:120};
const LOG_CUR=['gold','crystals','frags','tk']; // moedas que entram no histórico (tk = tickets de invocação)
const TXL={shop:'Loja',quest:'Missão',boss:'Chefe',pet:'Companheiro',respec:'Talentos',frag:'Troca de fragmentos',summon:'Invocação',offline:'Offline',promo:'Promoção'};

/* ============ dados ============ */
const ICON={gold:'🪙',crystal:'💎',frag:'💠',core:'🌀',tk:'🎟️'};
/* ---- Cartas, Covil e Pedras de slot ----
   18 cartas = 1 por monstro, na ordem dos andares do Covil: [comum, rara, épica(chefe)] x 6 mundos (mesma ordem de PX_MON em art.js; k = nome do sprite).
   eff usa as mesmas chaves de classBonus (atkM hpM defM magM critA spdA penA lsA regenA cdR dotM shieldM goldM xpM), somadas ao bônus da classe.
   Meta de ritmo (todas as chaves num só andar): carta comum ~1/3 de dia, rara ~2 dias, épica ~7 dias; as 18 em ~2 meses. */
BAL.cards={maxSock:2,maxCopies:3,need:[20,40,120],list:[
  {k:'brotinho',n:'Brotinho',eff:{hpM:.02}},{k:'cogumelo',n:'Cogumelo',eff:{atkM:.036}},{k:'ent',n:'Ent Guardião',eff:{hpM:.04,defM:.04}},
  {k:'esqueleto',n:'Esqueleto',eff:{atkM:.02}},{k:'morcego',n:'Morcego de Cinzas',eff:{critA:.012}},{k:'golem',n:'Golem do Eclipse',eff:{defM:.04,penA:.03}},
  {k:'sapo',n:'Sapo de Bruma',eff:{lsA:.004}},{k:'libelula',n:'Libélula do Lodo',eff:{regenA:.0015}},{k:'rainha',n:'Rainha da Névoa',eff:{lsA:.008,regenA:.002}},
  {k:'lagarto',n:'Lagarto de Brasa',eff:{magM:.02}},{k:'fogofatuo',n:'Fogo-fátuo',eff:{dotM:.05}},{k:'colosso',n:'Colosso Ígneo',eff:{atkM:.04,magM:.04}},
  {k:'lobo',n:'Lobo de Geada',eff:{defM:.02}},{k:'nevasca',n:'Espírito da Nevasca',eff:{cdR:.02}},{k:'urso',n:'Urso Imperador',eff:{hpM:.04,shieldM:.08}},
  {k:'escorpiao',n:'Escorpião de Cristal',eff:{spdA:.02}},{k:'redemoinho',n:'Espírito do Redemoinho',eff:{goldM:.05}},{k:'esfinge',n:'Esfinge Ancestral',eff:{xpM:.05,spdA:.03}}
]};
BAL.lair={
  keys:{cap:36,regenSec:2400},         // chaves: teto e segundos por chave (36/dia); cada onda do Covil gasta 1
  refOff:[0,2,4],                      // dificuldade FIXA do andar: fase de referência = 10*mundo + 1 + deslocamento (comum, rara, chefe). Não sobe com o progresso: a carta comum continua fácil de farmar
  wave:[3,3,1],                        // monstros por onda (comum, rara, chefe)
  stopLosses:2,                        // derrotas seguidas que encerram o modo Covil
  drop:[                               // por onda limpa: p = chance de fragmentos (min..max); full = chance da carta inteira
    {p:.60,min:1,max:3,full:.02},
    {p:.30,min:1,max:2,full:.005},
    {p:.30,min:1,max:1,full:.0015}],
  stone:{p:.011,pity:180,hold:3},      // pedra de slot: chance por onda, garantia após 'pity' ondas sem pedra, máx. guardadas
  offClearSec:9                        // segundos de uma onda no cálculo offline
};
const ZONES=['Ilha das Folhas','Ruínas Sombrias','Pântano Flutuante','Ilha Vulcânica','Picos Gélidos','Dunas Celestes'];
const MON=['Broto Espinhoso','Morcego de Cinzas','Sapo de Bruma','Golem de Brasa','Lobo de Geada','Escorpião de Cristal'];
const BOSS=['Guardião Raiz','Senhor do Eclipse','Rainha da Névoa','Colosso Ígneo','Urso Imperador','Esfinge Ancestral'];
const RAR=[{n:'Comum',c:'#9aa3ad',m:1},{n:'Incomum',c:'#4cc36a',m:1.7},{n:'Raro',c:'#3d8bff',m:2.8},{n:'Mágico',c:'#b05cff',m:4.6},{n:'Épico',c:'#ff9a2e',m:7.5},{n:'Lendário',c:'#ff4d5e',m:12},{n:'Mítico',c:'#ff5fc4',m:20},{n:'Eterno',c:'#ffe14d',m:35}];
const ADJ={m:['Simples','de Brasa','Rúnico','Radiante','Ancestral','Celestial','Divino','Eterno'],f:['Simples','de Brasa','Rúnica','Radiante','Ancestral','Celestial','Divina','Eterna'],fp:['Simples','de Brasa','Rúnicas','Radiantes','Ancestrais','Celestiais','Divinas','Eternas']}; // adjetivos por gênero/número
const CORE_MAX=BAL.core.maxLv,PITY_AT=BAL.core.pityAt,PITY_TIER=BAL.core.pityTier,INV_MAX=BAL.item.invMax;
const SLOT_DEFS=[ // todos os espaços conhecidos; BAL.slots.active decide quais existem no jogo. ia = ícone em assets/icons
  {k:'weapon',n:'Arma',ic:'⚔️',ia:'slot_weapon'},
  {k:'helm',n:'Elmo',ic:'⛑️',ia:'slot_helm'},
  {k:'armor',n:'Armadura',ic:'🛡️',ia:'slot_armor'},
  {k:'gloves',n:'Luvas',ic:'🧤',ia:'slot_gloves'},
  {k:'amulet',n:'Amuleto',ic:'📿',ia:'slot_amulet'},
  {k:'belt',n:'Cinto',ic:'🪢',ia:'slot_belt'},
  {k:'cape',n:'Capa',ic:'🧣',ia:'slot_cape'},
  {k:'boots',n:'Botas',ic:'👢',ia:'slot_boots'},
  {k:'pants',n:'Calça',ic:'👖',ia:'slot_pants'},
  {k:'off',n:'Mão secundária',ic:'🔰',ia:'slot_shield'},
  {k:'ring',n:'Anel',ic:'💍',ia:'slot_ring'}
];
const SLOTS=SLOT_DEFS.filter(x=>BAL.slots.active.includes(x.k));
const SLOT=Object.fromEntries(SLOT_DEFS.map(x=>[x.k,x]));
/* Tipos de item (tabela em BAL.types). Cada tipo pertence a um espaço; cls = classe preferida (bônus BAL.item.classBonus).
   dist/sec/extra opcionais: substituem DIST/SECP/EXTRA do espaço. g = gênero do nome (m, f, fp). */
const TYPE=Object.fromEntries(Object.entries(BAL.types).map(([k,v])=>[k,Object.assign({k},v)]));
const TYPE_LIST=Object.values(TYPE);
const typesOf=slot=>TYPE_LIST.filter(t=>t.slot===slot);
const defType=slot=>slot==='weapon'?'staff':typesOf(slot)[0].k; // saves antigos: a arma única era um cajado
const itemCls=it=>(TYPE[it.t]&&TYPE[it.t].cls)||'';
const STATB={atk:1.5,hp:15,def:.8,crit:.006,spd:.02,mag:1.2};
const STATL={atk:'ATQ',hp:'Vida',def:'Defesa',crit:'Crítico',spd:'Velocidade',mag:'Dano mágico',dodge:'Esquiva',block:'Bloqueio',pen:'Penetração',ls:'Roubo de vida',regen:'Regeneração'};
const STATO=['hp','atk','def','crit','spd','mag','dodge','block','pen','ls','regen'];
const SECP={weapon:['pen','mag','ls'],helm:['mag','regen','dodge'],armor:['block','regen','pen'],gloves:['pen','ls','dodge'],amulet:['mag','ls','regen'],belt:['block','regen','ls'],cape:['dodge','block','mag'],boots:['dodge','regen','pen'],pants:['dodge','block','regen'],off:['block','regen','dodge'],ring:['ls','pen','regen']}; // pool de secundárias por espaço
const DIST={weapon:{atk:1,hp:.25,def:.25,mag:.3},helm:{def:.7,hp:.4},armor:{hp:1,def:.3},gloves:{atk:.5,crit:1},amulet:{atk:.55,hp:.35},belt:{hp:.6,def:.3},cape:{def:.6,hp:.35},boots:{spd:1,hp:.3},pants:{def:.6,hp:.55},off:{def:.8,hp:.5},ring:{atk:.4,crit:.45}};
const EXTRA={weapon:'crit',helm:'atk',armor:'atk',gloves:'spd',amulet:'crit',belt:'atk',cape:'atk',boots:'def',pants:'atk',off:'atk',ring:'spd'};
const PETS=[ // Companheiros; cost em cristais, mult = fração do ATQ do herói por segundo
  {n:'Vaga-lume',cost:5,mult:.25,d:'Pisca e dá choques constantes.'},
  {n:'Coruja Rúnica',cost:25,mult:.45,d:'Dispara runas sem parar.'},
  {n:'Raposa de Brasa',cost:100,mult:.8,d:'Rápida e furiosa.'},
  {n:'Dragãozinho de Cristal',cost:400,mult:1.4,d:'Sopra fagulhas cristalinas.'}
];
const SKILLS=BAL.skills;
const pc0=x=>Math.round(x*100);
/* descrição de uma habilidade no nível l (texto montado dos campos de BAL.skills) */
function skillDesc(d,l){
  const v=o=>o.base+o.perLv*l,p=[];
  if(d.dmg)p.push(`Causa ${pc0(v(d.dmg))}% de dano em todos os inimigos`);
  if(d.st)p.push(`${pc0(d.st.ch)}% de chance de aplicar ${STATUS_NAME[d.st.k]}`);
  if(d.heal)p.push(`Cura ${pc0(v(d.heal))}% do HP máx`);
  if(d.shield)p.push(`Escudo de ${pc0(v(d.shield))}% do HP máx`);
  if(d.buff)p.push(`+${pc0(v(d.buff))}% de ATQ por ${d.buff.dur}s`);
  return p.join('. ')+'.';
}
const SKILL_TYPE=d=>d.t;

/* n/ic/evo = etapa 1; n2/ic2/evo2 = etapa 2 (evo[i]: nome por evolução; a [0] é o nome da própria classe) */
const CLASSES=[
  {k:'guard',n:'Espadachim',ic:'⚔️',n2:'Cavaleiro',ic2:'🛡️',d:'Defesa e bloqueio. Resiste ao que vier e protege com escudos.',d2:'Armadura pesada e escudos reforçados: o baluarte da linha de frente.',evo:['Espadachim','Lâmina Rúnica','Mestre Espadachim'],evo2:['Cavaleiro','Cavaleiro Celestial','Lorde Imortal']},
  {k:'hunter',n:'Arqueiro',ic:'🏹',n2:'Caçador',ic2:'🦅',d:'Velocidade e crítico. Atira rápido, esquiva e envenena.',d2:'Mira letal e saraivadas: caça qualquer presa em movimento.',evo:['Arqueiro','Atirador Astral','Olho de Águia'],evo2:['Caçador','Caçador Astral','Arauto da Caça']},
  {k:'arcane',n:'Mago',ic:'🔮',n2:'Arcanista',ic2:'🌌',d:'Magia, área e status. Queima, congela e atordoa.',d2:'Domínio arcano total: magia devastadora e recarga acelerada.',evo:['Mago','Mestre Rúnico','Sábio Primordial'],evo2:['Arcanista','Arcanista Primordial','Arquimago Eterno']},
  {k:'rogue',n:'Ladino',ic:'🗡️',n2:'Assassino',ic2:'🥷',d:'Velocidade absurda e críticos em cascata. Golpes rápidos e esquiva.',d2:'Uma tempestade de lâminas: dezenas de golpes críticos por segundo.',evo:['Ladino','Gatuno','Mestre das Sombras'],evo2:['Assassino','Lâmina Fantasma','Ceifador Silencioso']}
];
const CLS=Object.fromEntries(CLASSES.map(c=>[c.k,c]));
const STATUS_ICON={burn:'🔥',poison:'☠️',freeze:'❄️',stun:'💫',shield:'🛡️'};
const STATUS_NAME={burn:'Queimadura',poison:'Veneno',freeze:'Congelamento',stun:'Atordoamento',shield:'Escudo'};
const BLBL={atkM:'ATQ',hpM:'Vida',defM:'Defesa',magM:'Dano mágico',defA:'Defesa',magAtk:'ATQ como mágico',spdA:'Vel. ataque',critA:'Crítico',dodgeA:'Esquiva',blockA:'Bloqueio',penA:'Penetração',lsA:'Roubo de vida',lsSk:'Vida roubada de habilidades e status',regenA:'Regen. de HP/s',cdR:'Recarga rápida',dotM:'Dano de status',durM:'Duração de status',shieldM:'Escudos',burnCh:'Chance de queimar',poisonCh:'Chance de envenenar',freezeCh:'Chance de congelar',stunCh:'Chance de atordoar',stunBlk:'Atordoar ao bloquear',goldM:'Ouro',xpM:'XP',crystalM:'Cristais de chefe',crystalCh:'Chance de cristal'};
