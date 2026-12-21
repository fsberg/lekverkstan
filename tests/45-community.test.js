// Egna anteckningar i lekarna och community: inlägg, svar, event, kortsök och spelarsök
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const rd = f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8');
const appJs = ['app', 'life', 'rules', 'tour'].map(rd).join('\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 4000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const card = name => ({ name, type_line: 'Artifact', color_identity: [], legalities: { commander: 'legal' }, cmc: 1, mana_cost: '{1}', oracle_text: '', eur: 2, image: 'https://cards.scryfall.io/normal/front/x.jpg' });
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/#/lek/d1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.confirm = () => true;
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const deck = { id: 'd1', name: 'Goblins', format: 'commander', notes: 'Publik text', public: true, cards: [{ name: 'Sol Ring', qty: 1, board: 'main' }] };
  const calls = [], notes = [], posts = [], profile = { id: 'u1', name: 'Test', email: 't@x.se', community: false };
  const other = '22222222-2222-2222-2222-222222222222';
  w.LV_BACKEND = async (p, o = {}) => {
    calls.push([p, o.method || 'GET', o.body]);
    if (p === '/api/state') return { decks: [deck], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, v4: true, v20: true, cloud: true, profile };
    if (p === '/api/cards') return { cards: { 'Sol Ring': card('Sol Ring') }, notFound: [] };
    if (p === '/api/deck-notes' && o.method === 'POST') { const n = { id: 'n' + notes.length, deck: o.body.deck, body: o.body.body, created: new Date().toISOString() }; notes.push(n); return n; }
    if (p === '/api/deck-notes') return [{ id: 'nx', deck: 'annan', body: 'Annan lek', created: '2026-12-01T10:00:00Z' }];
    if (p === '/api/posts' && o.method === 'POST') { const x = { id: 'p' + posts.length, owner: 'u1', ...o.body, created: new Date().toISOString() }; posts.push(x); return x; }
    if (p === '/api/posts') return { admin: false, posts: [{ id: 'q1', owner: other, ownerName: 'Lisa', kind: 'wanted', body: 'Söker Sol Ring', card: 'Sol Ring', created: '2026-12-19T10:00:00Z', replies: [] }] };
    if (/^\/api\/posts\/q1\/reply$/.test(p)) return { id: 'r1', post: 'q1', owner: 'u1', body: o.body.body, created: new Date().toISOString() };
    if (p.startsWith('/api/community/cards')) return [{ owner: other, player: 'Lisa', name: 'Sol Ring', qty: 2, prints: [], mate: false }];
    if (p.startsWith('/api/community/players')) return [{ user_id: other, name: 'Lisa', decks: 1, trades: 2 }];
    if (p === '/api/community/player/' + other) return { id: other, name: 'Lisa', decks: [{ id: 'pd', owner: other, ownerName: 'Lisa', name: 'Lisas lek', format: 'commander', cards: [{ name: 'Sol Ring', qty: 1, board: 'main' }], updated: Date.now() }], trades: [{ name: 'Sol Ring', qty: 2 }] };
    if (p === '/api/profile') { Object.assign(profile, o.body); return { name: o.body.name }; }
    if (p === '/api/bookings' && o.method === 'POST') return { id: 'b1', seller: o.body.seller, name: o.body.name, qty: o.body.qty, status: 'requested', mine: true, updated: new Date().toISOString() };
    if (p.startsWith('/api/decks/') && o.method === 'PUT') return o.body;
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + rd('start') + ';window.S = S; window.render = render;');
  await waitFor(() => $('#app .tabs'));
  // --- anteckningar ---
  const notesTab = [...$$('#app a, #app button')].find(a => a.textContent.trim() === 'Anteckningar');
  ok(!!notesTab, 'fliken Anteckningar finns i leken');
  w.S.tab = 'anteckningar'; w.render();
  await waitFor(() => $('#dnNew'));
  ok(/Inga anteckningar/.test($('#app').textContent) && $('#notes').value === 'Publik text', 'tom lista (andra lekars anteckningar syns inte) och beskrivningen finns kvar');
  $('#dnNew').value = 'Behöver mer removal'; $('#dnAdd').click();
  await waitFor(() => $('.dn-list li'));
  ok(notes[0]?.deck === 'd1' && /Behöver mer removal/.test($('.dn-list').textContent), 'anteckningen sparas på leken och visas');
  // --- community-flödet ---
  w.location.hash = '#/community'; await waitFor(() => $('.post'));
  ok(/Lisa/.test($('.post').textContent) && /Söker/.test($('.post').textContent), 'inlägg från andra visas med namn och typ');
  ok($('#app h1').textContent === 'Community' && [...$$('#app .tabs a')].map(a => a.textContent.trim()).join('|') === 'Flöde|Spelgrupp|Lekar|Byten|Spelare' && $('#app .tabs a.on')?.textContent === 'Flöde' && $('.subtabs a.on')?.textContent === 'Alla inlägg', 'en flikrad under Community, Flöde först');
  const f = $('.post [data-reply]'); f.querySelector('input').value = 'Jag har en!';
  f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => /Jag har en!/.test($('.post-replies')?.textContent || ''));
  ok(/Jag har en!/.test($('.post-replies')?.textContent || ''), 'svar läggs till');
  $('#pcBody').value = 'Hej alla!'; $('#pcGo').click();
  await waitFor(() => posts.length);
  ok(posts[0]?.kind === 'post' && posts[0]?.body === 'Hej alla!', 'nytt inlägg publiceras');
  // event
  w.location.hash = '#/community/event'; await waitFor(() => $('#pcAt'));
  $('#pcBody').value = 'Draft'; $('#pcAt').value = '2027-01-10T18:00'; $('#pcPlace').value = 'Alara'; $('#pcGo').click();
  await waitFor(() => posts.length > 1);
  ok(posts[1]?.kind === 'event' && posts[1]?.event_at === '2027-01-10T18:00' && posts[1]?.place === 'Alara', 'event med tid och plats');
  await waitFor(() => /Draft/.test($('#cm').textContent));
  ok(/Draft/.test($('#cm .grid > div').textContent), 'eventet visas bland kommande');
  // spelarsök
  w.location.hash = '#/community/spelare'; await waitFor(() => $('#cpQ'));
  await waitFor(() => $('.cp-list'));
  ok(/Lisa/.test($('.cp-list').textContent) && calls.some(c => c[0] === '/api/community/players') && /valt att synas/.test($('#cm').textContent), 'listan visar de som valt att synas, utan sökning');
  const nCalls = calls.length;
  $('#cpQ').value = 'L'; $('#cpGo').click(); await sleep(50);
  ok(!calls.slice(nCalls).some(c => c[0].startsWith('/api/community/players')), 'sök kräver minst 2 tecken');
  $('#cpQ').value = 'Li'; $('#cpGo').click();
  await waitFor(() => $('#cpClear'));
  ok(/Lisa/.test($('.cp-list').textContent), 'sökning hittar spelaren');
  ok(calls.some(c => c[0] === '/api/community/players?q=Li') && $('#cpClear'), 'sökningen går till servern och kan rensas');
  $('[data-commvis]').click(); await sleep(50);
  ok(profile.community === true, 'man kan välja att synas i community');
  w.location.hash = '#/community/spelare/' + other;
  await waitFor(() => $('[data-cpbook]'));
  ok(/Lisas lek/.test($('#cm').textContent) && /Sol Ring/.test($('#cm').textContent), 'spelarsidan visar publika lekar och kort till byte');
  $('[data-cpbook]').click(); await waitFor(() => $('#bkGo'));
  $('#bkGo').click(); await waitFor(() => calls.some(c => c[0] === '/api/bookings' && c[1] === 'POST'));
  ok(calls.find(c => c[0] === '/api/bookings' && c[1] === 'POST')[2].seller === other, 'man kan fråga om byte hos någon utanför gruppen');
  w.location.hash = '#/publik/pd'; await waitFor(() => /Lisas lek/.test($('#app h1')?.textContent || ''));
  ok($('.dh-back')?.getAttribute('href') === '#/community/spelare/' + other, 'lek från community öppnas, tillbaka går till spelaren');
  // kortsök
  w.location.hash = '#/community/kort'; await waitFor(() => $('#ccSearch input'));
  $('[data-ccq]')?.click();
  await waitFor(() => $('[data-ccbook]'));
  ok(/Lisa/.test($('#ccRes').textContent), 'kortsök visar vem som har kortet till byte');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})();
