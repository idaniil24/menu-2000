// Запуск сайта в jsdom для тестов: node tests/run.js (нужен пакет jsdom, см. tests/README.md)
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const SRC = ['data.js', 'art.js', 'app.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
const BODY = '<!DOCTYPE html><html><body><div id="tabs"></div><div id="weekbar"></div><main id="view"></main><div id="modal" hidden></div><div id="toast" hidden></div></body></html>';

function boot(opt = {}) {
  const dom = new JSDOM(BODY, { url: opt.url || 'https://example.org/menu/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (opt.storage) for (const [k, v] of Object.entries(opt.storage)) w.localStorage.setItem(k, v);
  w.__MENU_TEST_ON__ = true;
  if (opt.syncUrl) w.MENU_SYNC_URL = opt.syncUrl;
  if (opt.fetch) w.fetch = opt.fetch;
  w.console.error = (...a) => { throw new Error('console.error: ' + a.join(' ')); };
  for (const s of SRC) w.eval(s);
  return { dom, w, T: w.__MENU_TEST__ };
}
const dump = (w) => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
module.exports = { boot, dump, ROOT };
