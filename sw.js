// Service worker: cache-first simples para Ilhas Astrais.
// Mude CACHE_NAME ao alterar arquivos em ASSETS para forçar atualização.
const CACHE_NAME = 'ilhas-astrais-v3.21.0';

const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/util.js',
  './js/art.js',
  './js/config.js',
  './js/social.js',
  './js/chat.js',
  './js/storage.js',
  './js/state.js',
  './js/game.js',
  './js/lair.js',
  './js/lair-ui.js',
  './js/audio.js',
  './js/fx.js',
  './js/cloud.js',
  './js/online.js',
  './js/social-ui.js',
  './js/ui.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png'
];
// Artes (todas opcionais: se um arquivo faltar, o precache dele só avisa e o jogo usa o desenho provisório).
const add = (dir, names, ext) => names.forEach((n) => ASSETS.push(`./assets/${dir}/${n}.${ext || 'png'}`));
add('icons', ['slot_weapon','slot_helm','slot_armor','slot_gloves','slot_amulet','slot_belt','slot_cape','slot_boots','slot_pants','slot_staff','slot_book','slot_bow','slot_dagger','slot_axe','slot_shield','slot_wand','slot_ring','slot_hat','slot_quiver','slot_orb','gold','crystal','fragment','core','menu_hero','menu_equip','menu_pets','menu_skills','menu_quests']);
add('ui/cartas', ['moldura_0','moldura_1','moldura_2']);
add('icons', ['pedra_slot','chave_covil','covil','frag_carta','soquete','carta_verso']);
add('ui', ['btn_green','btn_blue','btn_gray','btn_red','btn_purple','panel_frame','btn_close','lock','notif_dot','slot_frame']);
add('ui2', ['panel_parchment','panel_wood','ribbon_title','btn_green','btn_blue','btn_gold','btn_red','btn_close','slot_round','slot_square','tabbar','tab_active']);
add('characters', ['hero_novato','hero_guardiao','hero_cacador','hero_arcanista','pet0','pet1','pet2','pet3']);
add('enemies', ['enemy0','enemy1','enemy2','enemy3','boss0','boss1','boss2','boss3']);
add('backgrounds', ['bg0','bg1','bg2','bg3'], 'jpg');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // Adiciona um a um: um arquivo ausente não impede o precache dos demais.
      Promise.all(
        ASSETS.map((url) =>
          cache.add(new Request(url,{cache:'reload'})).catch((err) => console.warn('[sw] falha no precache:', url, err))
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('ilhas-astrais-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isCode = /\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isCode) {
    // código: rede primeiro (sempre a versão nova), cache só se estiver offline
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' }).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match(event.request).then((c) => c || caches.match('index.html')))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
