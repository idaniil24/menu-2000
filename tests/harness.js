// Запуск сайта в jsdom для тестов: node --test tests/menu.test.js (нужен пакет jsdom)
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const SCRIPTS = ['data.js', 'art.js', 'js/calc.js', 'js/planner.js', 'js/state.js', 'js/app.js'];
const SRC = SCRIPTS.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
const BODY = '<!DOCTYPE html><html><body><header><span id="topsub"></span><select id="topweek"></select></header><main id="view"></main><nav><div id="tabs"></div></nav><div id="modal" hidden></div><div id="toast" hidden></div></body></html>';

function boot(opt = {}) {
  const dom = new JSDOM(BODY, { url: opt.url || 'https://example.org/menu/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (opt.storage) for (const [k, v] of Object.entries(opt.storage)) w.localStorage.setItem(k, v);
  w.__MENU_TEST_ON__ = true;
  w.__MENU_TODAY__ = opt.today || '2026-12-21'; // фиксированная «сегодня», чтобы тесты не зависели от даты запуска
  if (opt.syncUrl) w.MENU_SYNC_URL = opt.syncUrl;
  if (opt.fetch) w.fetch = opt.fetch;
  w.confirm = opt.confirm || (() => true);
  w.scrollTo = () => {};
  w.console.error = (...a) => { throw new Error('console.error: ' + a.join(' ')); };
  for (const s of SRC) w.eval(s);
  return { dom, w, T: w.__MENU_TEST__ };
}
const dump = (w) => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
module.exports = { boot, dump, ROOT };
