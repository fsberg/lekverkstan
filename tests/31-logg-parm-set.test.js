// Ändringslogg per lek, matchdetaljer, pärmvy, värdeutveckling, göra klart ett set, kortpool
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules', 'sets'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const ID = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const day = off => new Date(Date.now() + off * 864e5).toISOString().slice(0, 10);
(async () => {
  const deck = { id: 'd1', name: 'Svamparna', format: 'commander', updated: 2, log: [{ d: day(-10), c: { Thallid: 1 } }],
    cards: [{ name: 'Thelon', qty: 1, board: 'commander' }, { name: 'Thallid', qty: 1, board: 'main' }, { name: 'Bolt', qty: 1, board: 'main' }] };
  const card = (name, type, colors, extra = {}) => ({ name, type_line: type, colors, color_identity: colors, cmc: 1, legalities: { commander: 'legal' }, eur: 1, ...extra });
  const cards = {
    Thelon: card('Thelon', 'Legendary Creature — Elf', ['G'], { commander_ok: true, cmc: 4 }),
    Thallid: card('Thallid', 'Creature — Fungus', ['G']),
    Bolt: card('Bolt', 'Instant', ['R']),
    Ring: card('Ring', 'Artifact', []),
    Growth: card('Growth', 'Sorcery', ['G']),
    Forest: card('Forest', 'Basic Land — Forest', []),
  };
  for (let i = 1; i <= 20; i++) cards['Elf ' + i] = card('Elf ' + i, 'Creature — Elf', ['G']);
  const collection = { Thallid: 3, Bolt: 2, Ring: 1, Thelon: 1, Growth: 1 };
  for (let i = 1; i <= 20; i++) collection['Elf ' + i] = 1;
  const games = [
    { id: 'g1', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: day(-20), players: 4, opponents: 'Jonte, Kalle', details: {} },
    { id: 'g2', deck_id: 'd1', deck_name: 'Svamparna', result: 'loss', played_on: day(-5), players: 4, opponents: 'Jonte (Atraxa), Kalle', details: { place: 3, by: 'Jonte', round: 7, how: 'befal' } },
    { id: 'g3', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: day(-2), players: 3, opponents: 'Kalle', details: { place: 1 } },
  ];
  const valueLog = [{ day: day(0), value_eur: 60, cards: 20, prices: { Ring: 10, Bolt: 2 } }, { day: day(-8), value_eur: 40, cards: 19, prices: { Ring: 4, Bolt: 2 } }];
  const puts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/lek/d1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.HTMLElement.prototype.scrollIntoView = () => {};
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [deck], collection, colmeta: { Thallid: { prints: [{ id: ID(1), set: 'tst', cn: '1', foil: true, qty: 1 }] }, Growth: { prints: [{ id: ID(7), set: 'xyz', cn: '9', foil: false, qty: 1 }] } }, trade: {}, games, wishlist: [], loans: [], v3: true, v4: true, v7: true, v14: true, users: [], profile: { id: 'me', name: 'S' }, cloud: true, settings: {} };
    if (p === '/api/cards') return { cards, notFound: [] };
    if (p === '/api/value-log') return o.method === 'PUT' ? valueLog[0] : valueLog;
    if (p === '/api/trades') return [];
    if (p.startsWith('/api/decks/') && o.method === 'PUT') { puts.push(JSON.parse(JSON.stringify(o.body))); return o.body; }
    if (p === '/api/games' && o.method === 'POST') return { id: 'g9', ...o.body };
    if (p === '/api/trade') return {};
    return [];
  };
  const setCards = [
    { id: ID(1), name: 'Thallid', collector_number: '1', rarity: 'common', prices: { eur: '0.20' }, type_line: 'Creature' },
    { id: ID(2), name: 'Growth', collector_number: '2', rarity: 'common', prices: { eur: '0.10' }, type_line: 'Sorcery' },
    { id: ID(3), name: 'Big Mythic', collector_number: '3', rarity: 'mythic', prices: { eur: '30.00' }, type_line: 'Creature' },
    { id: ID(4), name: 'Small Rare', collector_number: '4', rarity: 'rare', prices: { eur: '1.00' }, type_line: 'Creature' },
  ];
  w.fetch = async url => {
    url = String(url);
    if (url.includes('/cards/search')) return { ok: true, json: async () => ({ data: setCards, has_more: false }) };
    if (url.includes('/sets')) return { ok: true, json: async () => ({ data: [{ code: 'tst', name: 'Testset', released_at: '2020-01-01', set_type: 'expansion', card_count: 4, icon_svg_uri: '' }] }) };
    return { ok: false, json: async () => ({}) };
  };
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.render = render; window.saveDeckSoon = saveDeckSoon; window.applyOp = applyOp; window.lifeDetails = lifeDetails;');
  await waitFor(() => $('.tabs'));
  await sleep(100);

  // --- ändringslogg ---
  ok($('.subtabs, .tabs') && w.S.decks[0].log.length === 1, 'leken har en loggad ändring från förut');
  const dk = w.S.decks[0];
  dk.cards.push({ name: 'Growth', qty: 1, board: 'main' }); w.saveDeckSoon(dk);
  dk.cards = dk.cards.filter(c => c.name !== 'Bolt'); w.saveDeckSoon(dk);
  dk.cards.push({ name: 'Ring', qty: 1, board: 'maybe' }); w.saveDeckSoon(dk);
  await sleep(450);
  const today = dk.log[0];
  ok(today.d === day(0) && today.c.Growth === 1 && today.c.Bolt === -1 && !('Ring' in today.c), 'dagens ändringar slås ihop, kanske räknas inte: ' + JSON.stringify(today));
  ok(puts.at(-1)?.log?.[0]?.c?.Growth === 1, 'loggen skickas med när leken sparas');
  dk.cards.push({ name: 'Bolt', qty: 1, board: 'main' }); w.saveDeckSoon(dk); await sleep(10);
  ok(!('Bolt' in dk.log[0].c), 'ta bort och lägga tillbaka samma dag tar ut varandra');
  w.S.tab = 'logg'; w.render(); await sleep(30);
  ok(/Ändringar/.test($('#app').textContent) && /\+1 Growth/.test($('#app').textContent), 'fliken Ändringar visar +1 Growth');
  ok(/2 matcher: 1 V – 1 F/.test($('#app').textContent.replace(/\s+/g, ' ')), 'matcher efter ändringen för tio dagar sedan räknas (g2 förlust, g3 vinst): ' + $$('.chlog li').map(li => li.textContent.replace(/\s+/g, ' ')).join(' | '));
  ok(/Innan loggen/.test($('#app').textContent), 'matcher före loggen visas för sig');
  ok(/Thallid/.test($('#app').textContent) && /Nya kort/.test($('#app').textContent), 'nya kort och hur det gått');

  // --- matchdetaljer ---
  w.location.hash = '#/matcher'; await waitFor(() => $('#gSave'));
  ok($('.gdet') && $('#gPlace'), 'formuläret har "Mer om matchen"');
  $('#gOpp').value = 'Jonte (Atraxa), Kalle (Krenko)'; $('#gOpp').dispatchEvent(new w.Event('input'));
  ok($$('#gByList option').map(o => o.value).join() === 'Jonte,Kalle', 'utslagen av föreslår motståndarna');
  $('#gRes [data-r="loss"]').click();
  $('#gPlace').value = '4'; $('#gBy').value = 'Jonte'; $('#gRound').value = '5'; $('#gHow').value = 'liv';
  let posted; const orig = w.LV_BACKEND; w.LV_BACKEND = async (p, o) => { if (p === '/api/games') posted = o.body; return orig(p, o); };
  $('#gSave').click(); await waitFor(() => posted);
  ok(posted.details?.place === 4 && posted.details.by === 'Jonte' && posted.details.round === 5 && posted.details.how === 'liv', 'detaljerna sparas: ' + JSON.stringify(posted.details));
  w.LV_BACKEND = orig;
  await sleep(50);
  ok(/utslagen av Jonte/.test($('#app').textContent), 'listan visar detaljerna');
  w.location.hash = '#/matcher/analys'; await waitFor(() => /Hur du åker ut/.test($('#app').textContent));
  const out = [...$$('.card')].find(c => /Hur du åker ut/.test(c.textContent))?.textContent.replace(/\s+/g, ' ') || '';
  ok(/Slår ut dig oftast/.test(out) && /Jonte\s*2 gånger/.test(out), 'Jonte slår ut dig oftast: ' + out.slice(0, 160));
  ok(/Snittplacering 2,7/.test(out), 'snittplacering (3+1+4)/3');

  // --- livräknaren: utslagsordning ---
  const s = { players: [{ name: 'Jag', life: 3, poison: 0, cmd: {} }, { name: 'Jonte', life: 40, poison: 0, cmd: {} }, { name: 'Kalle', life: 2, poison: 0, cmd: {} }] };
  w.applyOp(s, { id: 'a', k: 'life', p: 2, d: -2 });
  w.applyOp(s, { id: 'b', k: 'cmd', p: 0, j: 1, d: 21 });
  const det = w.lifeDetails(s, '1', 0);
  ok(det.place === 2 && det.by === 'Jonte' && det.how === 'befal' && det.order.join() === 'Kalle,Jag', 'livräknaren: ordning, placering och befälhavarskada: ' + JSON.stringify(det));
  w.applyOp(s, { id: 'c', k: 'life', p: 2, d: 5 });
  ok(s.out.length === 1, 'den som får tillbaka liv är med igen');

  // --- pärmvy ---
  w.location.hash = '#/samling'; await waitFor(() => $('#colMode'));
  $('#colMode [data-mode="parm"]').click(); await sleep(30);
  ok($$('.b-page').length === 2 && $$('.b-page li:not(.b-empty)').length === 18, 'två sidor med 9 platser var');
  ok(/Bläddra/.test($('.binder-nav').textContent), 'bläddring finns');
  $('[data-bpage="1"]').click(); await sleep(30);
  ok(/Sida 3/.test($('.binder-nav').textContent), 'bläddra till sida 3');
  ok($('.b-page li.foil-slot[data-bopen="Thallid"]'), 'foilversionen av Thallid markerad');
  $('#colSort').value = 'farg'; $('#colSort').dispatchEvent(new w.Event('change')); await sleep(30);
  const order = $$('.b-page li[data-bopen]').map(li => li.dataset.bopen);
  ok(order[0] === 'Bolt' && /Elf|Thallid|Thelon|Growth/.test(order[1]) && !order.includes('Ring'), 'sortering på färg: röd, gröna, färglös sist: ' + order.slice(0, 3));
  $('.b-page li[data-bopen]').click(); await waitFor(() => $('.cd-head'));
  ok($('.cd-head'), 'tryck på en plats öppnar kortrutan');
  $('[data-close]').click(); await sleep(20);
  $('#colMode [data-mode="tabell"]').click(); await sleep(20);

  // --- värdeutveckling ---
  await waitFor(() => $('#valPer'), 2000);
  ok($('#valPer') && /Bra att byta bort/.test($('#valCard').textContent) && /Ring/.test($('#valCard').textContent), 'Ring har stigit och föreslås till byte');
  ok(/prisändringar/.test($('#valCard').textContent), 'prisändring utan nya kort');
  $('#valCard [data-totrade="Ring"]').click(); await sleep(50);
  ok(w.S.trade.Ring === 1, 'Till byte sparar');

  // --- göra klart ett set ---
  w.location.hash = '#/set/tst'; await waitFor(() => $('#setDone') && !$('#setDone').hidden, 4000);
  const sd = () => $('#setDone').textContent.replace(/\s+/g, ' ');
  ok(/saknas 3 av 4/.test(sd()), 'version ur setet: 3 saknas (bara Thallid har version här): ' + sd().slice(0, 120));
  $('#sdMode [data-m="any"]').click(); await sleep(20);
  ok(/saknas 2 av 4/.test(sd()), 'vilken version som helst: Growth räknas också');
  $('#sdMax').value = '50'; $('#sdMax').dispatchEvent(new w.Event('change')); await sleep(20);
  ok(/saknas 1 av 4/.test(sd()), 'högst 50 kr tar bort den mytiska');

  // --- kortpool ---
  w.location.hash = '#/bygg'; await waitFor(() => $('[data-bcmd]'));
  ok(/Thelon/.test($('[data-bcmd]').textContent) && /\d+/.test($('[data-bcmd] .muted').textContent), 'befälhavare visar antal passande kort');
  $('[data-bcmd]').click(); await waitFor(() => $('#poolBox'), 4000);
  const pool = $('#poolBox').textContent;
  ok(/Lägg till fler ur samlingen/.test(pool) && /Elf 1/.test(pool) && /Growth/.test(pool) && !/Bolt/.test(pool), 'poolen har gröna och färglösa kort, inte röda');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
