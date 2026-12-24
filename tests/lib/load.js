/* Loads the games' classic scripts into a bare fake window, so engines and levels can be tested in Node without a browser.
     const w = load('assets/js/core.js', 'games/descent/engine.js', 'games/descent/levels.js');  w.PAI, w.DE ... */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../..');

function load(...files) {
  const doc = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute() {}, append() {}, classList: { add() {}, remove() {} } }) };
  const w = { document: doc, console, setTimeout, clearTimeout, performance, URLSearchParams, URL, location: { search: '', href: 'http://localhost/' }, addEventListener() {}, atob, btoa, TextEncoder, TextDecoder };
  w.window = w.self = w; w.globalThis = w;
  vm.createContext(w);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), w, { filename: f });
  return w;
}
module.exports = { load, ROOT };
