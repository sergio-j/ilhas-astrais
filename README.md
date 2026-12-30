# Ilhas Astrais

Jogo idle de RPG em JS puro (sem build, sem dependências). Scripts clássicos globais em `js/`, todo o balanceamento em `BAL` (`js/config.js`). Mudou o formato do save? Suba `BAL.version` e acrescente um passo em `migrate()` (`js/state.js`). O save atual é **v7** (v7 = nick público).

## Estrutura de pastas

```
index.html            página única (header, cena do idle, faixa de missão, habilidades, atalhos, painel, abas)
css/styles.css        estilos; botões/molduras em imagem só ativam se assets/ui/* existir (classes ui-* em <html>)
js/util.js            helpers e RNG injetável
js/art.js             carregamento de artes (assets/* -> art/*.png -> SVG provisório), ícones e emojis de fallback
js/config.js          BAL (balanceamento), tipos de item (BAL.types), loja (BAL.shop), classes, habilidades
js/storage.js         camada de persistência trocável {load, save, clock} (hoje: localStorage)
js/state.js           estado, migração por versão, sanitize, stats
js/game.js            regras: combate, itens, fusão, loja, histórico, missões, offline
js/social.js          PURO: nick, filtro de palavrões, anti-spam, bloqueados, resumo do perfil (testado)
js/online.js          Firestore: perfil público, nick único, ranking, chat global (usa o SDK de cloud.js)
js/social-ui.js       telas: perfil, edição de nick, ranking, aba Jogadores do chat
js/ui.js              telas, painel, modais, loop
assets/               artes geradas por IA (icons, ui, characters, enemies, backgrounds; sheets/ são folhas-fonte)
art/icons/            SVGs provisórios de ícones (fallback)
sw.js                 service worker (cache-first; mude CACHE_NAME ao mudar ASSETS)
tests/                node --test
backup/, PROMPTS_GEMINI.md   material de trabalho (não usado pelo jogo)
```

Cadeia de arte: `assets/<pasta>/<arquivo>` → `art/<chave>.png` → desenho SVG/emoji provisório. Faltou um arquivo? O jogo continua funcionando com o provisório.

## Rodar

```
python -m http.server 8000
```
Abra http://localhost:8000. (O service worker/PWA só registra em http/https, não em `file://`.)

## Testar

```
npm test        # ou: node --test tests/
```
Usa só `node:test` (Node 20+). Os testes carregam `js/*.js` num `vm` com DOM stub e RNG semeado (`setRng(seeded(n))`). Se mudar o balanceamento, atualize o snapshot da simulação em `tests/sim.test.js`.

## Itens por classe

`BAL.types` define cada tipo (espaço, classe preferida, ícone, distribuição de atributos, nome). Espadachim/Cavaleiro (id `guard`): espada, machado, escudo; Arqueiro/Caçador (`hunter`): arco, adaga, aljava; Mago/Arcanista (`arcane`): cajado, varinha, livro, orbe; elmo/chapéu, armadura, luvas, amuleto, cinto, capa, botas, calça e anel são genéricos. 11 espaços (`BAL.slots.active`). Qualquer um pode equipar qualquer item; se a classe do herói bate com a do item, os atributos dele valem `+BAL.item.classBonus` (10%).

## Classes em duas etapas e nível máximo 99 (v2.0)

- O herói começa **Aventureiro**. No nível `BAL.classLevel` (10) escolhe **Espadachim**, **Arqueiro** ou **Mago** (etapa 1, evoluções nos níveis `BAL.evoLv` = 25 e 45). No nível `BAL.promo.lv` (60) aparece a **promoção** (ação explícita na tela Classe, aviso em modal, ponto no menu Herói e linha no chat de batalha) para **Cavaleiro**, **Caçador** ou **Arcanista** (etapa 2, evoluções em `BAL.evoLv2` = 75 e 90). A promoção é **gratuita** (`BAL.promo.cost`, mude para `{crystals:N}` ou `{gold:N}` para cobrar), acontece uma única vez e mantém talentos, pontos e equipamentos. Acima do nível 60 sem promover o herói continua na etapa 1.
- Ids internos continuam `guard` / `hunter` / `arcane`; `S.tier` (1 | 2) é a etapa. Nomes de exibição: `CLASSES`/`CLS` em `js/config.js` (`n`, `n2`, `evo`, `evo2`); bônus por evolução em `BAL.cls[id].tiers` (etapa 1) e `tiers2` (etapa 2); talentos da etapa 2 em `talents2` (5 por classe, só após a promoção).
- Perfil público/chat/ranking: o campo `cls` leva o id (`hunter`) ou o id + `2` (`hunter2`, máx. 7 caracteres, dentro do limite de 12 do Firestore) e `evo` (0..2) é a evolução dentro da etapa. **Nenhuma mudança em `firestore.rules`.**
- **Nível máximo 99** (`BAL.xp.maxLv`). A curva 1→60 é a de antes; de 60 a 99 cada nível custa `need.growth2` (×1,16) a mais e o XP por abate passa a crescer só `kill.growth2` (3%) por fase depois da fase `kill.from` (70). Metas de calibração e tempos do bot estão no comentário de `BAL.xp`; o bot de progressão está em `tests/sim.test.js`.
- Save **v8**: migração v7→v8 coloca `tier:1` em quem já tem classe (Caçador nível 60 = Arqueiro com promoção disponível).

## Loja, cristais e histórico

A aba **Loja** mostra pacotes de cristais (`BAL.shop.packs`, preço em R$ só como dado) com o botão **Comprar desabilitado** ("Pagamentos chegam com a versão online"). Já funcionam: fragmentos (cristais ou ouro), tickets de invocação (usados na aba Habilidades) e ampliação da mochila. Toda movimentação de ouro/cristais/fragmentos/tickets relevante vai para `S.log` (data, tipo, delta, saldo) e aparece em **Histórico** (Loja → Histórico, ou Mais). Não há integração de pagamento.

## Poder, nick, perfil, ranking e chat global (v1.9)

- **Poder de combate**: um só número — `heroPower()` (`js/game.js`), que usa `powerOf()` com os pesos de `BAL.power`. É o da barra superior, do inventário, do perfil e do ranking.
- **Reciclar tudo** (aba Equipar): escolhe a raridade máxima (padrão Incomum), mostra quantos itens por raridade e o ganho (baixa raridade vira ouro; Raro+ vira fragmentos, valores de `BAL.item`). Nunca recicla bloqueados nem equipados; Raro ou acima exige uma 2ª confirmação com a contagem exata.
- **Nick** (`S.nick`, padrão `Espirito####`; nunca nome/e-mail do Google): 3–16 caracteres, letras (com acento), números, espaço simples, `_` e `-`, filtro de palavrões (`BAL.badWords`), troca a cada 24 h (`BAL.nick.changeMs`). Com login, é reservado na nuvem; sem login vale só no aparelho.
- **Perfil**: toque na foto do herói (ou no nome de alguém no chat/ranking).
- **Ranking de poder**: aba Mais → Ranking (e atalho 🏆 no chat). Top 50, cache de 60 s.
- **Chat global**: aba Jogadores do chat; só liga com login e depois de abrir a aba; desliga com o app escondido. Máx. 200 caracteres, 1 mensagem a cada 3 s, filtro de palavrões, bloqueio local de jogadores.

### Coleções do Firestore

| Coleção | Conteúdo | Quem lê / escreve |
|---|---|---|
| `saves/{uid}` | save completo (privado) | só o dono |
| `players/{uid}` | `nick, nickKey, cls, evo, lvl, stage, cp, equip{11 espaços}, updatedAt, lastChat` (sem e-mail/nome/foto do Google) | lê: qualquer logado; escreve: só o dono (sem delete) |
| `nicks/{nick em minúsculas sem acento, espaço→_}` | `{uid, nick, at}` — garante nick único | lê: logado; cria/atualiza/apaga: só o dono, e só a chave que está em `players/{uid}.nickKey` |
| `chatGlobal/{id}` | `{uid, nick, cls, lvl, text(≤200), ts}` | lê: logado; cria: só com `uid` próprio, `nick` igual ao de `players`, `ts == request.time` e `players/{uid}.lastChat` atualizado no mesmo lote (intervalo mínimo de 2 s por regras); sem editar/apagar |

Consultas: ranking = `players` ordenado por `cp` desc, limite 50 (+ uma contagem para a posição de quem está fora do top 50); chat = `chatGlobal` ordenado por `ts` desc, limite 50 (`onSnapshot`). Índices de campo único já são automáticos. Lembre de ativar o Firestore em modo produção e **publicar as regras** (o jogo não funciona online sem elas):

```
firebase deploy --only firestore:rules
```

**Limitações (sem Cloud Functions, plano Spark):** `cp`, nível, fase e equipamentos vêm do cliente e podem ser forjados por quem editar o código — as regras só validam formato e tetos. Antes de dar recompensa real pelo ranking, valide/recalcule em servidor. O filtro de palavrões, o anti-repetição, o intervalo de troca de nick e o bloqueio de jogadores são só do cliente; a unicidade do nick usa uma chave calculada no cliente (as regras não removem acentos); o conteúdo interno de `equip` não é validado campo a campo. As regras fazem 1–3 leituras extras por gravação (`getAfter`).

## Persistência online (Firebase) — como plugar depois

Todo acesso ao disco passa por `js/storage.js`, com a interface:

```js
{ load(): object|null|Promise, save(state): void|Promise, clock(): number /*ms*/, clear(), flag(nome) }
```

O jogo chama `storage.load()` no boot (com `await`), `storage.save(S)` a cada ~5 s/ao esconder a página e `storage.clock()` para o relógio do ganho offline. Para ir online:

1. Crie o projeto Firebase, ative **Authentication** (anônimo no início; depois Google/e-mail) e **Firestore**. Carregue o SDK modular por `<script type="module">` ou CDN em `index.html` (chaves públicas do app web ficam num arquivo seu, fora do repositório se preferir).
2. Escreva uma implementação e atribua a `storage` antes do boot (por exemplo num `js/storage-firebase.js` carregado depois de `storage.js`):
   - `load()`: `getDoc(doc(db,'players',uid))` → devolva `snap.data().save` (ou `null`).
   - `save(state)`: `setDoc(doc(db,'players',uid),{save:state,updatedAt:serverTimestamp()})` (agrupe/atrase as gravações; mantenha o `localStorage` como cache offline).
   - `clock()`: tempo do **servidor**. Guarde `offset = serverTime - Date.now()` ao carregar (`serverTimestamp()` de um doc de ping ou uma Cloud Function `getTime`) e devolva `Date.now()+offset`.
3. Regras de segurança do Firestore (cada jogador só acessa o próprio documento; nunca confie no cliente para cristais comprados):
   ```
   rules_version = '2';
   service cloud.firestore { match /databases/{db}/documents {
     match /players/{uid} { allow read, write: if request.auth != null && request.auth.uid == uid; }
   } }
   ```
   Para valer dinheiro, mova o saldo de cristais e as compras para uma Cloud Function (webhook do PIX/gateway → grava `players/{uid}/wallet` com regra `allow write: if false` para o cliente) e leia o log de transações de lá.
4. Offline anti-trapaça: com `clock()` do servidor, `applyOffline()` já ignora relógio de aparelho adiantado/atrasado; guarde `last` também no servidor para validar.

Nada disso precisa de dependências ou chaves no estado atual.

## Créditos e licenças

Toda a arte (personagens, inimigos, cenários, ícones e elementos de interface em `assets/`) foi **gerada por IA no Gemini pelo próprio autor do projeto**. O código é do projeto. A fonte Fredoka é carregada do Google Fonts (SIL OFL). A pasta `art/items/` (pixel art de terceiros, licença desconhecida) foi removida do projeto.
