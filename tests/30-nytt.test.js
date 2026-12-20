// Filter i samlingen, Regler/Set laddas vid behov, tokens, analys mot motståndare, global sökning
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
  const deck = { id: 'd1', name: 'Svamparna', format: 'commander', updated: 2, cards: [{ name: 'Thelon', qty: 1, board: 'commander' }, { name: 'Thallid', qty: 1, board: 'main' }, { name: 'Bolt', qty: 1, board: 'main' }] };
  const cards = {
    Thelon: { name: 'Thelon', type_line: 'Legendary Creature — Elf', colors: ['G'], color_identity: ['G'], cmc: 4, legalities: {}, commander_ok: true },
    Thallid: { name: 'Thallid', type_line: 'Creature — Fungus', colors: ['G'], color_identity: ['G'], cmc: 1, legalities: {} },
    Bolt: { name: 'Bolt', type_line: 'Instant', colors: ['R'], color_identity: ['R'], cmc: 1, legalities: {} },
    Ring: { name: 'Ring', type_line: 'Artifact', colors: [], color_identity: [], cmc: 1, legalities: {} },
  };
  const games = [
    { id: 'g1', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: '2026-11-01', players: 4, opponents: 'Jonte (Atraxa), Kalle (Krenko)' },
    { id: 'g2', deck_id: 'd1', deck_name: 'Svamparna', result: 'loss', played_on: '2026-11-08', players: 4, opponents: 'Jonte (Atraxa)' },
    { id: 'g3', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: '2026-11-15', players: 3, opponents: 'Kalle (Krenko)' },
  ];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/samling', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p) => {
    if (p === '/api/state') return { decks: [deck], collection: { Thallid: 3, Bolt: 2, Ring: 1, Thelon: 1 }, colmeta: { Thallid: { prints: [{ id: ID(1), set: 'fem', cn: '1', foil: true, qty: 1 }, { id: ID(2), set: 'dmr', cn: '5', foil: false, qty: 1, lang: 'ja' }] } }, trade: {}, games, wishlist: [{ name: 'Ring', qty: 1, checked_at: new Date().toISOString() }], loans: [], v3: true, v4: true, users: [], profile: { id: 'me', name: 'S' }, cloud: true, settings: {} };
    if (p === '/api/cards') return { cards, notFound: [] };
    if (p === '/api/trades') return [{ name: 'Bolt', owner: 'u2', ownerName: 'Jonte', qty: 2 }];
    if (p.startsWith('/api/autocomplete')) return ['Thallid', 'Thallid Omnivore'];
    return [];
  };
  w.fetch = async (url, o) => {
    if (String(url).includes('/cards/collection')) return { ok: true, json: async () => ({ data: [
      { name: 'Thallid', all_parts: [{ component: 'token', name: 'Saproling', type_line: 'Token Creature — Saproling', id: ID(9) }, { component: 'combo_piece', name: 'Thallid', id: ID(8) }] },
      { name: 'Thelon', all_parts: [{ component: 'token', name: 'Saproling', type_line: 'Token Creature — Saproling', id: ID(9) }] },
      { name: 'Bolt' }] }) };
    return { ok: false, json: async () => ({}) };
  };
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.render = render;');
  await waitFor(() => $('#col tbody tr'));
  await sleep(100);
  const rowNames = () => $$('#col tbody tr').map(tr => tr.dataset.name + (tr.dataset.pi !== 'u' ? ':' + tr.dataset.pi : ''));

  // --- filter i samlingen ---
  ok($('#fToggle') && $('#colF').hidden, 'filterknapp finns, panelen stängd');
  $('#fToggle').click(); await sleep(30);
  ok(!$('#colF').hidden, 'panelen öppnas');
  $('[data-fc="R"]').click(); await sleep(30);
  ok(rowNames().join() === 'Bolt', 'röd: bara Bolt ' + rowNames());
  ok(/Filter \(1\)/.test($('#fToggle').textContent) && /Visar 1 av 4/.test($('#colF').textContent), 'knappen visar antal filter och Visar 1 av 4');
  $('[data-fc="C"]').click(); await sleep(30);
  ok(rowNames().sort().join() === 'Bolt,Ring', 'röd eller färglös');
  $('#fClear').click(); await sleep(30);
  $('[data-ft="Creature"]').click(); await sleep(30);
  ok(rowNames().every(n => /^(Thallid|Thelon)/.test(n)), 'typ varelse');
  $('#fClear').click(); await sleep(30);
  $('[data-fv="foil"]').click(); await sleep(30);
  ok(rowNames().join() === 'Thallid:0', 'bara foilversionen ' + rowNames());
  $('[data-fv="utan"]').click(); await sleep(30);
  ok(!rowNames().some(n => n.includes(':')), 'utan version');
  $('#fClear').click(); await sleep(30);
  $('#fLang').value = 'ja'; $('#fLang').dispatchEvent(new w.Event('change')); await sleep(30);
  ok(rowNames().join() === 'Thallid:1', 'japanska');
  $('#fClear').click(); await sleep(30);
  $('#fSet').value = 'fem'; $('#fSet').dispatchEvent(new w.Event('change')); await sleep(30);
  ok(rowNames().join() === 'Thallid:0', 'set FEM');
  $('#fClear').click(); await sleep(30);
  $('#colSort').value = 'set'; $('#colSort').dispatchEvent(new w.Event('change')); await sleep(30);
  ok(rowNames()[0] === 'Thallid:1' && rowNames()[1] === 'Thallid:0', 'sortera på set: DMR före FEM ' + rowNames());

  // --- lägga in kort på löpande band: markören stannar i rutan ---
  const addInp = () => $('#colAdd input');
  addInp().focus(); addInp().value = 'thal'; addInp().dispatchEvent(new w.Event('input'));
  await waitFor(() => !$('#colAdd .suggest').hidden, 2000);
  addInp().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await waitFor(() => w.S.collection.Thallid === 4, 2000);
  await sleep(50);
  ok(w.S.collection.Thallid === 4 && d.activeElement === addInp(), 'efter tillagt kort står markören kvar i rutan');

  // --- global sökning ---
  w.S.trades = null;
  $('#searchBtn').click(); await waitFor(() => $('#gsQ'));
  $('#gsQ').value = 'thal'; $('#gsQ').dispatchEvent(new w.Event('input'));
  await waitFor(() => $$('.gs-list li').length >= 2, 2000);
  const first = $('.gs-list li');
  ok(first && /Thallid/.test(first.textContent) && /Du har 4/.test(first.textContent) && /Svamparna/.test(first.textContent), 'sökning visar antal och lek');
  ok(/Andra kort/.test($('#gsRes').textContent) && /Thallid Omnivore/.test($('#gsRes').textContent), 'kort man inte har från Scryfall');
  $('#gsQ').value = 'bolt'; $('#gsQ').dispatchEvent(new w.Event('input'));
  await waitFor(() => /Jonte byter 2/.test($('#gsRes').textContent), 2000);
  ok(/Jonte byter 2/.test($('#gsRes').textContent), 'visar vem som byter bort kortet');
  $('#gsQ').value = 'ring'; $('#gsQ').dispatchEvent(new w.Event('input'));
  await waitFor(() => /önskelistan/.test($('#gsRes').textContent), 2000);
  ok(/önskelistan/.test($('#gsRes').textContent), 'visar önskelistan');
  $('.gs-list li').click(); await waitFor(() => $('.cd-head'));
  ok(/Ring/.test($('.cd-head').textContent), 'tryck öppnar kortrutan');
  $('[data-close]').click(); await sleep(30);
  d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true })); await sleep(50);
  ok($('#gsQ'), 'snabbtangent /');
  $('[data-close]').click(); await sleep(30);

  // --- tokens ---
  w.location.hash = '#/lek/d1'; await waitFor(() => $('.tabs'));
  w.S.tab = 'tokens'; w.render();
  await waitFor(() => $('.token-grid'));
  ok($$('.token-grid li').length === 1 && /Saproling/.test($('.token-grid').textContent) && /Thallid/.test($('.token-grid').textContent) && /Thelon/.test($('.token-grid').textContent), 'en Saproling, från Thallid och Thelon');
  ok($('#tkPrint') && $('.subtabs [data-tab="tokens"].on'), 'utskriftsknapp och underflik under Mer');
  $('#deckMore').click(); await waitFor(() => $('#mShare'));
  ok($('#mShare'), 'Dela som bild i menyn');
  $('[data-close]').click(); await sleep(30);

  // --- analys ---
  w.location.hash = '#/matcher/analys'; await waitFor(() => $('[data-vs]'));
  ok(/Per bracket/.test($('#app').textContent), 'vinst per bracket');
  const jonte = $('[data-vs="opp"][data-who="Jonte"]');
  ok(jonte, 'Jonte i listan mot motståndare');
  jonte.click(); await waitFor(() => /Mot Jonte/.test($('.modal-box').textContent));
  ok(/1 vinster, 1 förluster av 2 matcher/.test($('.modal-box').textContent), 'matcherna mot Jonte');
  $('[data-close]').click(); await sleep(30);
  $('[data-vs="cmd"][data-who="Krenko"]').click(); await sleep(50);
  ok(/2 vinster, 0 förluster av 2/.test($('.modal-box').textContent), 'mot befälhavaren Krenko');
  $('[data-close]').click(); await sleep(30);

  // --- Köpa: dyr Alara-version hamnar ändå på Cardmarket-listan ---
  w.S.collection.Bolt = 0; w.S.cards.Bolt.eur = 1; w.S.cards.Thallid.eur = 1;
  w.S.collection.Thallid = 0;
  w.S.alara.Bolt = { offers: [{ price: 1200, foil: false, url: 'https://x', condition: 'NM', title: 'Bolt (special)' }] };
  w.S.alara.Thallid = { offers: [{ price: 14, foil: false, url: 'https://y', condition: 'NM', title: 'Thallid' }] };
  w.location.hash = '#/lek/d1'; await waitFor(() => $('.tabs'));
  w.S.tab = 'kop'; w.render(); await waitFor(() => $('#wants'));
  ok(/Bolt/.test($('#wants').value) && /Thallid/.test($('#wants').value), 'som standard: alla kort kvar att köpa på Cardmarket-listan');
  $('#wantsSeg [data-w="0"]').click(); await sleep(30);
  ok(/Bolt/.test($('#wants').value) && !/Thallid/.test($('#wants').value), 'dyr Alara-version (Bolt) på Cardmarket-listan, rimlig (Thallid) hos Alara');
  ok(/Dyrt/.test($('#app').textContent) && /mycket dyrare/.test($('#app').textContent), 'markeras som dyrt');
  ok(!/group=1/.test($('#app').innerHTML), 'Svenska Magic-länken visar alla versioner');
  // önskelistan: alla kort
  $('#wantsSeg [data-w="1"]').click(); await sleep(30);
  ok(/Bolt/.test($('#wants').value) && /Thallid/.test($('#wants').value), 'Alla kort: Thallid med på Cardmarket-listan');
  // beställt
  $('tr[data-name="Bolt"] [data-ord]').click(); await waitFor(() => $('#ordGo'));
  $('#ordShop [data-s="Cardmarket"]').click(); $('#ordGo').click(); await sleep(50);
  ok(/Beställt 1 från/.test($('tr[data-name="Bolt"]').textContent) && /Beställt, väntar på/.test($('#app').textContent), 'Bolt markerad som beställd från Cardmarket');
  ok(!/Bolt/.test($('#wants').value), 'beställt kort är inte med på Cardmarket-listan');
  ok(w.S.decks[0].cards.find(c => c.name === 'Bolt').ord?.from === 'Cardmarket', 'sparas på kortet i leken');
  $('.ord-list [data-arrived]').click(); await sleep(80);
  ok(w.S.collection.Bolt === 1 && !w.S.decks[0].cards.find(c => c.name === 'Bolt').ord, 'Kommit: läggs i samlingen och beställningen tas bort');
  // samma kort från flera ställen: 2 från Tradera och 1 från Cardmarket
  const th = () => w.S.decks[0].cards.find(c => c.name === 'Thallid' && c.board !== 'maybe');
  const thQty = th().qty; th().qty = 3; w.render(); await sleep(30);
  const order = async (shop, q) => { $('tr[data-name="Thallid"] [data-ord]').click(); await waitFor(() => $('#ordGo')); const def = $('#ordQ').value; if (q) $('#ordQ').value = q; $(`#ordShop [data-s="${shop}"]`).click(); $('#ordGo').click(); await sleep(50); return def; };
  await order('Tradera');
  ok(th().ord.q === 3 && !$('tr[data-name="Thallid"] [data-ord]'), 'alla 3 från Tradera');
  $('tr[data-name="Thallid"] [data-ordedit]').click(); await waitFor(() => $('#ordGo')); $('#ordQ').value = 2; $('#ordGo').click(); await sleep(50);
  ok(th().ord.q === 2 && /1 kvar att köpa/.test($('tr[data-name="Thallid"]').textContent) && /1 Thallid/.test($('#wants').value), 'ändrat till 2, en kvar att köpa');
  ok(await order('Cardmarket') === '1', 'föreslår antalet som är kvar');
  ok(th().ord.from === 'Tradera' && th().ord.more?.[0].from === 'Cardmarket' && th().ord.more[0].q === 1 && !/Thallid/.test($('#wants').value), 'båda beställningarna sparas');
  ok(d.querySelectorAll('.ord-list li[data-name="Thallid"]').length === 2, 'en rad per ställe i väntelistan');
  $('tr[data-name="Thallid"] [data-arrived="0"]').click(); await sleep(80);
  ok(w.S.collection.Thallid === 2 && th().ord.from === 'Cardmarket' && th().ord.q === 1 && !th().ord.more, 'Tradera har kommit, Cardmarket väntar');
  $('tr[data-name="Thallid"] [data-unord]').click(); await sleep(50);
  ok(!th().ord, 'ångra tar bort bara den beställningen');
  th().qty = thQty; w.S.collection.Thallid = 0;

  // --- Regler laddas när man öppnar dem (rules.js finns redan här, så den visas direkt) ---
  ok(!/rules\.js|sets\.js/.test([...d.querySelectorAll('script[src]')].map(s => s.src).join()), 'rules.js och sets.js laddas inte vid start');
  ok(/rules\.js/.test(fs.readFileSync(path.join(DOCS, 'sw.js'), 'utf8')), 'men finns i service workerns cache');
  w.location.hash = '#/set'; await sleep(80);
  ok(($('#app').querySelector('.skel[aria-label^="Laddar"]') || /Laddar/.test($('#app').textContent)) && d.querySelector('script[src^="sets.js?v="]'), 'Set: visar Laddar och hämtar sets.js');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
