// Aktivitetsflöde, märken, gruppens rekord och säsonger (v15)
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
const now = new Date(), q = Math.floor(now.getMonth() / 3);
const inQ = (back, day) => { const d = new Date(now.getFullYear(), q * 3 - back * 3, day + 1); return d.toISOString().slice(0, 10); };
(async () => {
  const deck = { id: 'd1', name: 'Svamparna', format: 'commander', updated: 2, cards: [{ name: 'Thallid', qty: 1, board: 'main' }] };
  const cards = { Thallid: { name: 'Thallid', type_line: 'Creature — Fungus', colors: ['G'], color_identity: ['G'], cmc: 1, legalities: {}, eur: 1 } };
  const myGames = [
    { id: 'g1', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: inQ(0, 1), players: 4, opponents: 'Jonte', created: '1' },
    { id: 'g2', deck_id: 'd1', deck_name: 'Svamparna', result: 'win', played_on: inQ(0, 2), players: 4, opponents: 'Jonte', created: '2' },
  ];
  // topplistan: Jonte vann förra säsongen, Kalle leder nu
  const lb = [
    { player: 'Jonte', deck_name: 'Atraxa', played_on: inQ(1, 3), result: 'win', players: 4, opponents: 'Kalle', details: { min: 95 } },
    { player: 'Jonte', deck_name: 'Atraxa', played_on: inQ(1, 3), result: 'win', players: 4, opponents: 'Kalle', details: { min: 30 } },
    { player: 'Jonte', deck_name: 'Atraxa', played_on: inQ(1, 3), result: 'win', players: 5, opponents: 'Kalle', details: {} },
    { player: 'Kalle', deck_name: 'Krenko', played_on: inQ(1, 3), result: 'loss', players: 4, opponents: 'Jonte', details: { min: 41 } },
    { player: 'Kalle', deck_name: 'Krenko', played_on: inQ(0, 4), result: 'win', players: 4, opponents: 'Jonte', details: { min: 22 } },
  ];
  let activity = [{ id: 'a1', owner: 'u2', kind: 'deck', text: 'byggde en ny lek: Atraxa', created: new Date(Date.now() - 3 * 3600e3).toISOString() }];
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.localStorage.setItem('lv-badges-seen', JSON.stringify([]));
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [deck], collection: { Thallid: 3 }, colmeta: {}, trade: {}, games: myGames, wishlist: [], loans: [], v3: true, v4: true, v7: true, v14: true, v15: true, users: [{ id: 'u2', name: 'Jonte' }], profile: { id: 'me', name: 'S', share: true, activity: true }, cloud: true, settings: {} };
    if (p === '/api/cards') return { cards, notFound: [] };
    if (p === '/api/leaderboard') return lb;
    if (p === '/api/activity') { if (o.method === 'POST') { posts.push(o.body); return { id: 'x', owner: 'me', ...o.body, created: new Date().toISOString() }; } return activity; }
    if (p === '/api/games' && o.method === 'POST') return { id: 'g9', created: '9', ...o.body };
    if (p === '/api/decks' && o.method === 'POST') return { id: 'd9', name: o.body.name, format: 'commander', cards: [] };
    if (p === '/api/profile') return { name: 'S' };
    if (p === '/api/events') return [];
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.render = render; window.setOwned = setOwned; window.seasonOf = seasonOf;');
  await waitFor(() => w.S.decks.length && Object.keys(w.S.cards).length);
  await sleep(150);

  // --- märken: första segern var redan "sedd"? Nej, listan var tom, så den räknas som ny ---
  ok(posts.some(p => p.kind === 'badge' && /Första segern/.test(p.text)), 'nytt märke postas i flödet: ' + posts.map(p => p.text).join(' | '));
  ok(/Nytt märke/.test(d.body.textContent), 'och visas som notis');
  posts.length = 0;

  // --- tredje segern i rad ---
  w.location.hash = '#/matcher'; await waitFor(() => $('#gSave'));
  $('#gSave').click(); await waitFor(() => posts.some(p => p.kind === 'streak'));
  ok(posts.find(p => p.kind === 'streak')?.text === 'har vunnit 3 matcher i rad 🔥' && posts.find(p => p.kind === 'streak').key === 'streak-' + inQ(0, 1), 'tre i rad postas, med nyckel från första segern');
  ok(posts.some(p => p.kind === 'badge' && /Het/.test(p.text)), 'märket Het (3 i rad)');

  // --- kort i samlingen: en rad per dag ---
  posts.length = 0;
  await w.setOwned('Thallid', 6); await sleep(20);
  ok(!posts.some(p => p.kind === 'cards'), 'tre kort postas inte än');
  await w.setOwned('Thallid', 9); await sleep(20);
  const cp = posts.find(p => p.kind === 'cards');
  ok(cp && cp.text === 'la till 6 kort i samlingen' && cp.key.startsWith('cards-'), 'sex kort samma dag postas: ' + cp?.text);

  // --- grupp-sidan ---
  w.location.hash = '#/matcher/grupp'; await waitFor(() => $('.feed') && $('#seasonSeg'), 4000);
  ok(/Jonte/.test($('.feed').textContent) && /byggde en ny lek: Atraxa/.test($('.feed').textContent) && /3 tim sedan/.test($('.feed').textContent), 'flödet visar Jontes nya lek');
  ok($('#shareAct').checked, 'dela-rutan är på');
  const cur = w.seasonOf(new Date().toISOString().slice(0, 10));
  ok($(`#seasonSeg [data-season="${cur}"].on`), 'pågående säsong vald');
  const top = () => $$('#grpL table')[0].textContent;
  ok(/Kalle/.test(top()) && !/Jonte/.test(top().split('Kalle')[0]), 'Kalle leder säsongen');
  ok(/Säsongsvinnare/.test($('#grpL').textContent) && /🏆\s*Jonte/.test($('#grpL').textContent), 'Jonte vann förra säsongen');
  // kompisar i spelgruppen som inte delar sina matcher nämns i stället för att bara saknas
  w.S.groups = [{ id: 'g1', name: 'G', members: [{ id: 'me', name: 'S', me: true }, { id: 'u2', name: 'Jonte' }, { id: 'u3', name: 'Oskar' }] }];
  w.render(); await waitFor(() => $('#seasonSeg'), 4000);
  ok(/Oskar/.test($('#grpL').textContent) && /syns inte här än/.test($('#grpL').textContent) && !/Jonte\s+syns inte/.test($('#grpL').textContent), 'Oskar som inte delar nämns, Jonte som delar gör det inte');
  $('#seasonSeg [data-season="alla"]').click(); await sleep(20);
  ok(/^\s*1\s*Jonte/.test($$('#grpL tbody tr')[0].textContent), 'Alla: Jonte först');
  const rec = [...$$('.records tr')].map(tr => tr.textContent.replace(/\s+/g, ' '));
  ok(rec.some(r => /Längsta match\s*Jonte\s*95 min/.test(r)) && rec.some(r => /Snabbaste seger\s*Kalle\s*22 min/.test(r)) && rec.some(r => /i rad\s*Jonte\s*3 i rad/.test(r)), 'rekord: ' + rec.join(' | '));
  const badges = $$('.badge-tile.got').map(b => b.textContent);
  ok(badges.some(t => /Första segern/.test(t)) && badges.some(t => /Het/.test(t)), 'mina märken: ' + badges.length);
  ok(/Spelgruppen/.test($('#grpL').textContent) && /👑/.test($('#grpL').textContent), 'Jonte har Kung av bordet (vann mot 4 andra)');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
