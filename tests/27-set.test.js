// Testar Set-fliken: setlistan, korten i ett set, filter, samlingsmarkering, lägg till
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const setsJs = fs.readFileSync(path.join(DOCS, 'sets.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const card = (name, cn, rarity, eur, extra = {}) => ({ id: `${String(cn).padStart(8, '0')}-0000-4000-8000-000000000000`, name, collector_number: String(cn), rarity, prices: { eur: eur == null ? null : String(eur), eur_foil: '9.00' }, image_uris: { small: 's.jpg', normal: 'n.jpg' }, type_line: 'Creature — Elf', ...extra });
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.confirm = () => true;
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  const puts = [], calls = [];
  w.LV_BACKEND = async (path, o = {}) => {
    if (path === '/api/state') return { decks: [], collection: { 'Llanowar Elves': 2 }, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, v4: true, users: [], profile: { name: 'S' }, cloud: true, settings: {} };
    if (path === '/api/cards') return { cards: {}, notFound: [] };
    if (path === '/api/collection') { puts.push(o.body); return {}; }
    if (path === '/api/prints') return { prints: o.body.prints };
    if (path.startsWith('/api/prints?')) return [{ id: 'p1', set: 'dsk', set_name: 'Duskmourn', cn: '12', released: '2024-09-27', eur: 1, extra: [] }, { id: 'p2', set: 'dsk', set_name: 'Duskmourn', cn: '301', released: '2024-09-27', eur: 3, extra: ['borderless'] }, { id: 'p3', set: 'lea', set_name: 'Alpha', cn: '1', released: '1993-08-05', eur: 500, extra: [] }];
    if (path === '/api/wishlist') return { name: o.body.name, qty: o.body.qty };
    return [];
  };
  w.fetch = async url => {
    calls.push(url);
    if (url.endsWith('/sets')) return { ok: true, status: 200, json: async () => ({ data: [
      { code: 'tst', name: 'Testset', set_type: 'expansion', released_at: '2025-01-01', card_count: 4, icon_svg_uri: 'i.svg' },
      { code: 'tcm', name: 'Test Commander', set_type: 'commander', released_at: '2025-02-01', card_count: 100 },
      { code: 'ttk', name: 'Tokens', set_type: 'token', released_at: '2025-01-01', card_count: 10 },
      { code: 'dig', name: 'Digital', set_type: 'expansion', digital: true, released_at: '2025-01-01', card_count: 10 }] }) };
    if (url.includes('page=2')) return { ok: true, status: 200, json: async () => ({ data: [card('Shivan Dragon', 10, 'rare', 5), card('Island', 250, 'common', 0.1), card('Llanowar Elves', 300, 'common', 1)], has_more: false }) };
    if (url.includes('cards/search')) return { ok: true, status: 200, json: async () => ({ data: [card('Llanowar Elves', 2, 'common', 0.2), card('Black Lotus', 1, 'mythic', 900)], has_more: true, next_page: 'https://api.scryfall.com/cards/search?page=2' }) };
    return { ok: false, status: 500, json: async () => ({}) };
  };
  w.eval(appJs + '\n' + setsJs + '\n' + startJs + ';window.S = S; window.render = render;');
  await sleep(300);

  ok($('[data-nav=set]')?.getAttribute('href') === '#/set', 'Set finns i menyn');
  w.location.hash = '#/set'; await waitFor(() => $('.set-tile'));
  ok($('[data-nav=set]').classList.contains('on'), 'menyn markerar Set');
  ok($$('.set-tile').length === 1 && /Testset/.test($('.set-tile').textContent), 'vanliga set visas, token/digitala döljs');
  $('[data-t=commander]').click(); await sleep(20);
  ok($$('.set-tile').length === 1 && /Test Commander/.test($('.set-tile').textContent), 'Commander-filtret');
  $('[data-t=alla]').click(); $('#setQ').value = 'tst'; $('#setQ').dispatchEvent(new w.Event('input')); await sleep(20);
  ok($$('.set-tile').length === 1, 'sök på setkod');

  w.location.hash = '#/set/tst'; await waitFor(() => $('.set-grid'));
  ok($$('.set-grid li').length === 5, 'alla kort laddade över två sidor');
  ok($$('.set-grid li')[0].textContent.includes('#1') && $$('.set-grid li')[4].textContent.includes('#300'), 'sorterat på nummer');
  ok(/Du har\s*1\s*av 4/.test($('#setHave').textContent.replace(/<[^>]+>/g, '')), 'räknare: ' + $('#setHave').textContent);
  ok(!$$('.set-grid li.have').length && $$('.set-grid li.other').length === 1 && $('.set-grid li.other .set-own').textContent === '2?', 'kort med okänd utgåva: streckad markering på bara en version');
  ok(/#2(?!\d)/.test($('.set-grid li.other').textContent) && $('.set-grid li.other .set-own').textContent === '2?', 'markeringen sitter på första versionen');
  $('[data-own=saknas]').click(); await sleep(20);
  ok($$('.set-grid li').length === 3 && !$$('.set-grid li.other').length, 'bara kort jag saknar');
  $('[data-own=alla]').click();
  $('#sfMin').value = '50'; $('#sfMin').dispatchEvent(new w.Event('input')); await sleep(260);
  ok($$('.set-grid li').length === 2, 'värde minst 50 kr (Lotus + Shivan): ' + $$('.set-grid li').length);
  $('#sfMin').value = ''; $('#sfMin').dispatchEvent(new w.Event('input'));
  $('#sfFrom').value = '2'; $('#sfFrom').dispatchEvent(new w.Event('input'));
  $('#sfTo').value = '10'; $('#sfTo').dispatchEvent(new w.Event('input')); await sleep(260);
  ok($$('.set-grid li').length === 2, 'nummer 2–10');
  $('#sfFrom').value = ''; $('#sfFrom').dispatchEvent(new w.Event('input')); $('#sfTo').value = ''; $('#sfTo').dispatchEvent(new w.Event('input'));
  $('#sfQ').value = 'drag'; $('#sfQ').dispatchEvent(new w.Event('input')); await sleep(260);
  ok($$('.set-grid li').length === 1, 'namnfilter');
  $('#sfQ').value = ''; $('#sfQ').dispatchEvent(new w.Event('input'));
  $('#sfSort').value = 'varde'; $('#sfSort').dispatchEvent(new w.Event('change')); await sleep(260);
  ok(/#1\b/.test($$('.set-grid li')[0].textContent), 'sortera på värde: Lotus först');
  $('[data-v=lista]').click(); await sleep(20);
  ok($$('#setRes tbody tr').length === 5, 'listvy');
  // lägg till Shivan
  const shivan = $$('#setRes tbody tr').find(tr => /Shivan/.test(tr.textContent));
  shivan.querySelector('[data-add]').click(); await waitFor(() => w.S.collection['Shivan Dragon']);
  ok(w.S.collection['Shivan Dragon'] === 1 && w.S.colmeta['Shivan Dragon'].prints[0].cn === '10', 'lägg till sparar kortet med just den utgåvan');
  await sleep(50);
  ok(/Du har\s*2\s*av 4/.test($('#setHave').textContent), 'räknaren uppdateras');
  $$('#setRes tbody tr').find(tr => /Lotus/.test(tr.textContent)).querySelector('[data-wish]').click(); await waitFor(() => w.S.wishlist.length);
  ok(w.S.wishlist[0]?.name === 'Black Lotus', 'önskelista');
  $('[data-v=bilder]').click(); await sleep(20);
  ok($$('.set-grid li.have').length === 1 && /Shivan/.test($('.set-grid li.have img').alt) && $('.set-grid li.have .set-own').textContent === '1', 'tillagd utgåva får hel grön markering');
  // har man angett en utgåva från ett annat set märks inget här
  w.S.colmeta['Llanowar Elves'] = { prints: [{ id: 'x', set: 'm19', cn: '1', qty: 2 }] }; w.render(); await waitFor(() => $('.set-grid'));
  ok(!$$('.set-grid li.other').length && /Du har\s*1\s*av 4/.test($('#setHave').textContent), 'kort med utgåva från annat set räknas inte här');
  w.S.colmeta['Llanowar Elves'] = { prints: [] }; w.render(); await waitFor(() => $('.set-grid'));
  // vilka set finns kortet i
  $('.set-grid li.have img').click(); await waitFor(() => $('#setsGo'));
  $('#setsGo').click(); await waitFor(() => $('.in-sets'));
  ok($$('.in-sets li').length === 2 && /DSK/.test($$('.in-sets li')[0].textContent) && /#12, #301/.test($$('.in-sets li')[0].textContent) && $('.in-sets a').getAttribute('href') === '#/set/dsk', 'kortfönstret listar set, nyaste först, med länk');
  $('.in-sets a').click(); await sleep(400);
  ok(w.document.getElementById('modal').hidden, 'länken stänger fönstret');
  const n = calls.filter(u => u.includes('cards/search')).length;
  w.location.hash = '#/set'; await waitFor(() => $('.set-tile'));
  ok(/2<\/b> \/ 4 kort/.test($('#setList').innerHTML), 'setlistan visar 2 / 4 för setet man tittat på');
  w.location.hash = '#/set/tst'; await waitFor(() => $('#setRes table, .set-grid'));
  ok(calls.filter(u => u.includes('cards/search')).length === n, 'korten hämtas inte igen');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
