// Testar: Draft borta, Spela-fliken med Turnering, flytt av gammal turnering
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const tourJs = fs.readFileSync(path.join(DOCS, 'tour.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 4000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.confirm = () => true; w.prompt = () => '';
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  // gammal turnering från Draft-fliken
  w.localStorage.setItem('lv-draft', JSON.stringify({ tour: { players: ['A', 'B', 'C'], rounds: 2, pairs: [[{ a: 0, b: 1, res: '2-1' }, { a: 2, b: -1, res: '2-0' }]] } }));
  w.LV_READY = Promise.resolve();
  w.LV_BACKEND = async (path) => {
    if (path === '/api/state') return { decks: [], collection: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, users: [{ id: 'o', name: 'Oskar' }, { id: 'j', name: 'Jonte' }], colmeta: {}, profile: { name: 'Stefan' }, cloud: false, settings: {} };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + tourJs + '\n' + startJs + ';window.S = S;');
  await sleep(300);
  ok(!$$('.top nav a').some(a => /Draft/.test(a.textContent)) && $$('.top nav a').some(a => a.textContent === 'Spela'), 'menyn: Draft borta, Spela finns');
  w.location.hash = '#/draft/plocka'; await waitFor(() => /turnering/.test(w.location.hash));
  ok(w.location.hash === '#/matcher/turnering', 'gammal draft-länk leder till turneringen');
  await waitFor(() => $('#grp'));
  ok($('h1')?.textContent === 'Spela' && $$('.tabs a').some(a => a.textContent === 'Turnering' && a.classList.contains('on')), 'rubrik Spela, fliken Turnering vald');
  ok(/molnversionen/.test($('#grp').textContent), 'lokalt: turneringar kräver molnet');
  w.location.hash = '#/matcher'; await waitFor(() => $('#gm'));
  ok($('h1').textContent.startsWith('Spela'), 'Mina matcher har rubriken Spela');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
