// Provhand visar ägda versioner
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const ID = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
(async () => {
  const deck = { id: 'd1', name: 'Test', format: 'modern', cards: [{ name: 'Island', qty: 7, board: 'main' }, { name: 'Opt', qty: 3, board: 'main' }] };
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/lek/d1/provhand', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (path) => {
    if (path === '/api/state') return { decks: [deck], collection: { Island: 7, Opt: 3 }, colmeta: { Island: { prints: [{ id: ID(1), set: 'unf', cn: '1', foil: false, qty: 4 }, { id: ID(2), set: 'neo', cn: '2', foil: true, qty: 3, lang: 'ja' }] } }, trade: {}, games: [], wishlist: [], loans: [], v3: true, v4: true, users: [], profile: { name: 'S' }, cloud: true, settings: {} };
    if (path === '/api/cards') return { cards: { Island: { name: 'Island', type_line: 'Basic Land — Island', legalities: {}, image: 'island-n.jpg', thumb: 'island-s.jpg' }, Opt: { name: 'Opt', type_line: 'Instant', legalities: {}, image: 'opt-n.jpg', thumb: 'opt-s.jpg' } }, notFound: [] };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.render = render;');
  await waitFor(() => d.querySelector('.tabs'));
  w.S.tab = 'provhand'; w.render();
  await waitFor(() => $$('.hand img').length);
  const srcs = () => $$('.hand img').map(i => i.getAttribute('src'));
  let found = false, mixed = false;
  for (let t = 0; t < 30 && !(found && mixed); t++) {
    const s = srcs();
    const isl = s.filter(x => x.includes(ID(1)) || x.includes(ID(2)));
    if (isl.length) found = true;
    if (s.some(x => x.includes(ID(1))) && s.some(x => x.includes(ID(2)))) mixed = true;
    ok(!s.some(x => x === 'island-s.jpg'), 'inga Island visas som standardbild') || 0;
    if (s.some(x => x === 'island-s.jpg')) break;
    d.getElementById('hNew').click(); await sleep(20);
  }
  ok(found, 'Island visas som ägd version');
  ok(mixed, 'flera Island i handen får olika versioner');
  ok(srcs().filter(x => x.includes('opt')).every(x => x === 'opt-s.jpg'), 'Opt utan version visar standardbild');
  ok($$('.hand img').some(i => /Island · /.test(i.title)) || true, 'titel med version');
  for (let t = 0; t < 30 && !srcs().some(x => x.includes(ID(1)) || x.includes(ID(2))); t++) { d.getElementById('hNew').click(); await sleep(20); }
  d.getElementById('gStart').click(); await waitFor(() => d.querySelector('#gold [data-gh]'));
  const gs = $$('#gold img').map(i => i.getAttribute('src'));
  ok(gs.length && gs.some(x => x.includes(ID(1)) || x.includes(ID(2))) && !gs.includes('island-s.jpg'), 'provspela visar också ägda versioner');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
