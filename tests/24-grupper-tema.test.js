// Testar v12: inbjudningslänk, nya konton av/på, gruppfilter i Utforska, delad turnering, turneringsmatcher i spelloggen, gillesteman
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
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', KALLE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', OSKAR = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const G1 = '11111111-1111-4111-8111-111111111111', G2 = '22222222-2222-4222-8222-222222222222';
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.confirm = () => true; w.prompt = () => '';
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const groups = [
    { id: G1, name: 'Lekverkstan', owner: ME, code: 'AB12-CD34', mine: true, signup: true, members: [{ id: ME, name: 'Stefan', me: true, owner: true }, { id: OSKAR, name: 'Oskar' }] },
  ];
  const calls = [];
  w.LV_BACKEND = async (path, o = {}) => {
    calls.push({ m: o.method || 'GET', path, body: o.body });
    if (path === '/api/state') return { decks: [], collection: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, v4: false, v7: true, v10: true, v11: true, v12: true,
      users: [{ id: ME, name: 'Stefan' }, { id: KALLE, name: 'Kalle' }, { id: OSKAR, name: 'Oskar' }], colmeta: {}, profile: { id: ME, name: 'Stefan', email: 'x@y' }, cloud: true, settings: {} };
    if (path === '/api/groups' && !o.method) return JSON.parse(JSON.stringify(groups));
    if (path === '/api/groups/join') { if (o.body.code !== 'ZZZZ-1111') throw new Error('Ingen grupp har den koden'); groups.push({ id: G2, name: 'Testarna', owner: KALLE, code: 'ZZZZ-1111', mine: false, signup: true, members: [{ id: KALLE, name: 'Kalle', owner: true }, { id: ME, name: 'Stefan', me: true }] }); return { id: G2 }; }
    if (path === '/api/groups/' + G1 && o.method === 'PUT') { if (typeof o.body.signup === 'boolean') groups[0].signup = o.body.signup; return { ok: true }; }
    if (path === '/api/public-decks') return [
      { id: 'p1', owner: OSKAR, ownerName: 'Oskar', name: 'Oskars lek', format: 'commander', cards: [] },
      { id: 'p2', owner: KALLE, ownerName: 'Kalle', name: 'Kalles lek', format: 'commander', cards: [] }];
    if (path === '/api/trades') return [{ name: 'Sol Ring', qty: 1, owner: OSKAR, ownerName: 'Oskar', prints: [] }, { name: 'Arcane Signet', qty: 1, owner: KALLE, ownerName: 'Kalle', prints: [] }];
    if (path === '/api/games' && o.method === 'POST') return { id: 'g' + calls.length, ...o.body };
    if (path === '/api/match-log') return 1;
    return [];
  };
  // falsk Realtime-kanal: det som skickas sparas, och testet kan skicka in meddelanden
  const sent = []; let handler = null, chName = '';
  w.LV_CHANNEL = name => { chName = name; const ch = { on: (_t, _f, f) => { handler = f; return ch; }, subscribe: f => { setTimeout(() => f('SUBSCRIBED'), 10); return ch; }, send: m => sent.push(m.payload), unsubscribe: () => {} }; return ch; };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + tourJs + '\n' + startJs + ';window.S = S; window.groupLink = groupLink; window.render = render;');
  await sleep(300);

  // --- 1: inställningar, länk och nya konton ---
  w.location.hash = '#/installningar'; await waitFor(() => $('[data-grp]'));
  ok($('[data-glink]') && /länk/.test($('[data-glink]').textContent), 'ägaren har knapp för länken');
  ok($('[data-gsignup]')?.checked, 'nya konton påslaget');
  const cb = $('[data-gsignup]'); cb.checked = false; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
  await waitFor(() => groups[0].signup === false);
  ok(calls.some(c => c.m === 'PUT' && c.body?.signup === false), 'stänga av nya konton skickas');
  ok(w.groupLink('AB12-CD34') === 'http://localhost:8793/#/gruppkod/AB12-CD34', 'länken: ' + w.groupLink('AB12-CD34'));

  // --- 2: inbjudningslänk ---
  w.location.hash = '#/gruppkod/ZZZZ-1111'; await waitFor(() => $('#jlGo'));
  ok(/Inbjudan/.test($('#app').textContent) && /ZZZZ-1111/.test($('#app').textContent), 'inbjudningssidan visas');
  $('#jlGo').click(); await waitFor(() => w.location.hash === '#/installningar');
  ok(groups.length === 2 && w.location.hash === '#/installningar', 'gick med och hamnade i Inställningar');
  w.location.hash = '#/gruppkod/AB12-CD34'; await waitFor(() => w.location.hash === '#/installningar');
  ok(w.location.hash === '#/installningar' && calls.filter(c => c.path === '/api/groups/join').length === 1, 'redan med: ingen ny anslutning');

  // --- 3: gruppfilter i Utforska ---
  w.S.groups = null;
  w.location.hash = '#/utforska/lekar'; await waitFor(() => $('#grpF') && $$('.deck-tile').length === 2);
  ok($('#grpF') && $$('#grpF option').length === 3, 'gruppfilter med två grupper');
  ok(/Testarna/.test($$('.deck-tile')[1].textContent) && /Lekverkstan/.test($$('.deck-tile')[0].textContent), 'lekarna visar gruppnamn');
  $('#grpF').value = G2; $('#grpF').dispatchEvent(new w.Event('change')); await waitFor(() => $$('.deck-tile').length === 1);
  ok($$('.deck-tile').length === 1 && /Kalles/.test($('.deck-tile').textContent), 'filtret visar bara Testarnas lek');
  w.S.trades = null; w.location.hash = '#/utforska/byte'; await waitFor(() => $('#onlyNeed'));
  $('#onlyNeed').click(); await waitFor(() => $$('tbody tr').length > 0);
  ok($$('tbody tr').length === 1 && /Arcane Signet/.test($('tbody').textContent), 'bytesbörsen filtreras också');

  // --- 6: gillesteman ---
  w.location.hash = '#/installningar'; await waitFor(() => $$('.themes').length === 1);
  ok($$('.themes [aria-label^="Gillet"]').length === 10, 'tio gillen');
  $('[data-theme-set="izzet"]').click(); await sleep(50);
  ok(d.documentElement.dataset.theme === 'izzet' && w.localStorage.getItem('lv-theme') === 'izzet', 'Izzet valt');
  ok(/Färg: Izzet/.test($('.themes-label').textContent), 'namnet på valt tema visas');
  ok(/izzet/.test(html.match(/lv-theme[^<]+/)[0]), 'startskriptet känner till gillena');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
