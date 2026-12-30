# Ilhas Astrais

Jogo idle de RPG em JS puro (sem build, sem dependências). Scripts clássicos globais em `js/`, todo o balanceamento em `BAL` (`js/config.js`). Mudou o formato do save? Suba `BAL.version` e acrescente um passo em `migrate()` (`js/state.js`). O save atual é **v4**.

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

`BAL.types` define cada tipo (espaço, classe preferida, ícone, distribuição de atributos, nome). Guardião: espada, machado, escudo; Caçador: arco, adaga, aljava; Arcanista: cajado, varinha, livro, orbe; elmo/chapéu, armadura, luvas, amuleto, cinto, capa, botas, calça e anel são genéricos. 11 espaços (`BAL.slots.active`). Qualquer um pode equipar qualquer item; se a classe do herói bate com a do item, os atributos dele valem `+BAL.item.classBonus` (10%).

## Loja, cristais e histórico

A aba **Loja** mostra pacotes de cristais (`BAL.shop.packs`, preço em R$ só como dado) com o botão **Comprar desabilitado** ("Pagamentos chegam com a versão online"). Já funcionam: fragmentos (cristais ou ouro), tickets de invocação (usados na aba Habilidades) e ampliação da mochila. Toda movimentação de ouro/cristais/fragmentos/tickets relevante vai para `S.log` (data, tipo, delta, saldo) e aparece em **Histórico** (Loja → Histórico, ou Mais). Não há integração de pagamento.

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
