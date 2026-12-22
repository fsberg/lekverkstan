// Veckans prisraketer: uträkningen i scripts/price-movers.mjs och rutan på startsidan
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const DOCS = path.join(__dirname, '..', 'docs');
const rd = f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 4000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const DATE = '2026-12-21';
// pris per dag: f(antal dagar sedan DATE)
const hist = (f, days = 40) => { const h = {}; for (let n = 0; n < days; n++) { const v = f(n); if (v != null) h[new Date(Date.parse(DATE + 'T12:00Z') - n * 864e5).toISOString().slice(0, 10)] = v; } return h; };
(async () => {
  const { movers, priceEntries, csvRows } = await import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'price-movers.mjs')).href);
  const m = movers([
    { name: 'Raket', hist: hist(n => n < 5 ? 10 : 5) }, { name: 'Raket', hist: hist(n => n < 5 ? 40 : 30) },
    { name: 'Ras', hist: hist(n => n < 5 ? 4 : 8) },
    { name: 'Spik', hist: hist(n => n === 0 ? 50 : 5) },
    { name: 'Ny', hist: hist(n => n < 5 ? 3 : 20, 12) },
    { name: 'Billig', hist: hist(n => n < 5 ? .2 : .05) },
    { name: 'Nytryck', hist: hist(() => 20) }, { name: 'Nytryck', hist: hist(() => 2, 4) },
  ], DATE);
  ok(m.up.length === 1 && m.up[0].name === 'Raket' && m.up[0].pct === 100 && m.up[0].now === 10, 'upp: billigaste tryckningen räknas, en dags topp och ören gör det inte');
  ok(m.down.length === 1 && m.down[0].name === 'Ras' && m.down[0].pct === -50, 'ner: nysläppta kort och nya tryckningar räknas inte');
  const id = i => `0000000${i}-0000-0000-0000-000000000000`;
  const json = JSON.stringify({ meta: { date: DATE }, data: { [id(1)]: { paper: { a: { b: 1 } } }, [id(2)]: {}, [id(3)]: { paper: { c: 3 } } } });
  for (const size of [1, 7, 50, 9999]) {
    const got = []; for await (const e of priceEntries((async function* () { for (let i = 0; i < json.length; i += size) yield json.slice(i, i + size); })())) got.push(e);
    ok(got.length === 3 && got[0][1].paper.a.b === 1 && got[2][1].paper.c === 3, `prisfilen läses rätt i bitar om ${size} tecken`);
  }
  const rows = []; for await (const r of csvRows((async function* () { yield 'a,b\n"x ""y'; yield '"", z",'; yield '"rad\n2"\n'; })())) rows.push(r);
  ok(JSON.stringify(rows) === JSON.stringify([['a', 'b'], ['x "y", z', 'rad\n2']]), 'CSV med citattecken och radbrytningar');

  const DATA = { updated: DATE, from: '2026-12-14', up: [{ name: 'Griselbrand', now: 13, old: 6, pct: 117 }, { name: 'Okänt', now: 5, old: 3, pct: 67 }], down: [{ name: 'Raffine', now: 3.5, old: 5, pct: -30 }] };
  const boot = async okFetch => {
    const dom = new JSDOM(fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8'), { url: 'http://localhost/#/', runScripts: 'dangerously', pretendToBeVisual: true });
    const w = dom.window; w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
    w.errors = []; w.addEventListener('error', e => w.errors.push(e.message)); w.LV_READY = Promise.resolve();
    w.LV_BACKEND = async p => p === '/api/state' ? { decks: [], collection: { Griselbrand: 2 }, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, cloud: true, profile: { id: 'u1', name: 'Test' } }
      : p === '/api/cards' ? { cards: { Griselbrand: { name: 'Griselbrand', type_line: 'Creature', color_identity: ['B'], legalities: {}, image: 'https://cards.scryfall.io/normal/g.jpg' } }, notFound: ['Okänt', 'Raffine'] } : [];
    w.fetch = async u => okFetch && /price-movers/.test(u) ? { ok: true, json: async () => DATA } : { ok: false, json: async () => ({}) };
    w.eval(['app', 'life', 'rules', 'tour', 'start'].map(rd).join('\n'));
    await waitFor(() => w.document.querySelector('.home-links')); await sleep(200);
    return w;
  };
  let w = await boot(true); let $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  await waitFor(() => $('.tc-card'));
  ok($$('.tc-card').length === 2 && /\+117 %/.test($('.tc-card').textContent) && /du har 2/.test($('.tc-card').textContent), 'startsidan visar uppgången och att man har kortet');
  $('[data-mv="down"]').click(); await sleep(20);
  ok($$('.tc-card').length === 1 && /−30 %/.test($('.tc-card').textContent) && $('[data-mv="down"]').classList.contains('on'), 'Ner visar korten som sjunkit');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  w = await boot(false);
  ok(!$('.top-cards') && $('.news') && !w.errors.length, 'utan prisfil döljs rutan och resten av startsidan visas');
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})();
