'use strict';
/* Carrega os scripts clássicos do jogo num contexto vm com DOM stub (sem ui.js). */
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

function stubEl() {
  const el = new Proxy(function () {}, {
    get(_, k) {
      if (k === 'classList') return { add() {}, remove() {}, contains() { return false; }, toggle() {} };
      if (k === 'style' || k === 'dataset') return {};
      if (k === 'children') return [];
      if (k === 'clientWidth') return 420;
      if (k === Symbol.toPrimitive) return () => '';
      return stubEl();
    },
    set() { return true; },
    apply() { return stubEl(); }
  });
  return el;
}

/* opts.seed: semente do RNG; opts.now: Date.now fixo (ms) */
function loadGame(opts) {
  opts = opts || {};
  const store = {};
  const messages = { toasts: [], modals: [], battle: [] };
  const sandbox = {
    console, Math, JSON, Object, Array, Number, String, Date: class extends Date {},
    setTimeout: () => 0, clearTimeout() {},
    document: { documentElement: { classList: { add() {} } }, querySelector: () => stubEl(), querySelectorAll: () => [], createElement: () => stubEl(), addEventListener() {} },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    Image: function () {},
    performance: { now: () => 0 },
    __store: store, __msg: messages
  };
  if (opts.now) { const n = opts.now; sandbox.Date.now = () => n; }
  const ctx = vm.createContext(sandbox);
  // stubs do que normalmente vem de ui.js
  vm.runInContext(`
    var dirty=true;
    function uiEnemy(){} function hurtAnim(){} function flt(){} function sockHtml(){return ''} function pxFoeUrl(){return ''}
    function toast(t){__msg.toasts.push(t)} function modal(h){__msg.modals.push(h)} function closeModal(){}
    function render(){}
    var Chat={battle(h,k){__msg.battle.push({h:h,k:k})}};
  `, ctx);
  for (const f of ['util', 'art', 'config', 'social', 'storage', 'state', 'game', 'lair']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  }
  if (opts.seed !== undefined) vm.runInContext(`setRng(seeded(${opts.seed}))`, ctx);
  const ev = code => vm.runInContext(code, ctx);
  return { ctx, ev, store, msg: messages };
}
module.exports = { loadGame, ROOT };
