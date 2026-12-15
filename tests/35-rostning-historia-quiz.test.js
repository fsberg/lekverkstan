// Bordsröstning (34), lekens historia (38) och quiz (45)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules', 'tour'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };

const CARDS = {};
const mk = (n, eur, set, text) => { CARDS[n] = { name: n, eur, image: 'https://cards.scryfall.io/' + n.replace(/\W/g, '') + '.jpg', oracle_text: text, type_line: 'Creature', color_identity: ['G'], cmc: 2, mana_cost: '{1}{G}' }; };
mk('Llanowar Elves', 0.3, 'Dominaria', '{T}: Add {G}.');
mk('Sol Ring', 2, 'Commander Masters', '{T}: Add {C}{C}.');
mk('Rhystic Study', 30, 'Prophecy', 'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.');
mk('Cultivate', 0.5, 'Magic 2011', 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.');
mk('Smothering Tithe', 15, 'Ravnica Allegiance', 'Whenever an opponent draws a card, that player may pay {2}. If they don\'t, you create a Treasure token.');
mk('Beast Within', 1, 'Dissension', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.');
mk('Eternal Witness', 3, 'Fifth Dawn', 'When Eternal Witness enters, you may return target card from your graveyard to your hand.');
mk('Craterhoof Behemoth', 60, 'Avacyn Restored', 'Haste. When Craterhoof Behemoth enters, creatures you control gain trample and get +X/+X until end of turn.');

(async () => {
  const deck = { id: 'd1', name: 'Elfer', format: 'commander', created: '2026-09-01T10:00:00Z', cards: Object.keys(CARDS).map(n => ({ name: n, qty: 1, board: 'main' })),
    log: [{ d: '2026-11-10', c: { 'Craterhoof Behemoth': 1, 'Cultivate': -1 } }, { d: '2026-10-01', c: { 'Rhystic Study': 1 } }] };
  const G = (i, d, result, extra = {}) => ({ id: 'g' + i, deck_id: 'd1', deck_name: 'Elfer', played_on: d, result, players: 4, opponents: 'Jonte, Kalle, Lisa', notes: '', details: {}, ...extra });
  const games = [G(1, '2026-09-05', 'loss'), G(2, '2026-09-12', 'win'), G(3, '2026-09-13', 'win'), G(4, '2026-09-20', 'win', { details: { min: 95 } }), G(5, '2026-10-02', 'loss'),
    G(6, '2026-10-03', 'win', { details: { mvp: 'S', mvpMe: true, play: 'Craterhoof för 40' } }), ...Array.from({ length: 5 }, (_, i) => G(10 + i, '2026-11-1' + i, i % 2 ? 'win' : 'loss'))];
  const calls = [], posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/lek/d1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p, o = {}) => {
    calls.push([p, o.method || 'GET', o.body]);
    if (p === '/api/state') return { decks: [deck], collection: Object.fromEntries(Object.keys(CARDS).map(n => [n, 1])), colmeta: Object.fromEntries(Object.entries(CARDS).map(([n]) => [n, { prints: [{ id: n, set: 'x', set_name: { 'Llanowar Elves': 'Dominaria', 'Sol Ring': 'Commander Masters', 'Rhystic Study': 'Prophecy', 'Cultivate': 'Magic 2011', 'Smothering Tithe': 'Ravnica Allegiance' }[n] || 'Fifth Dawn', qty: 1, thumb: '' }] }])), trade: {}, games: games.slice().reverse(), wishlist: [], loans: [], v3: true, v7: true, v14: true, v15: true, users: [{ id: 'u2', name: 'Jonte' }], profile: { id: 'me', name: 'S', activity: true }, cloud: true, settings: {} };
    if (p === '/api/cards') return { cards: Object.values(CARDS), notFound: [] };
    if (p === '/api/value-log') return [{ day: '2026-12-01', value_eur: 100, cards: 8, prices: Object.fromEntries(Object.entries(CARDS).map(([n, c]) => [n, c.eur])) }, { day: '2026-09-10', value_eur: 80, cards: 8, prices: Object.fromEntries(Object.entries(CARDS).map(([n, c]) => [n, c.eur / 2])) }];
    if (p === '/api/activity' && o.method === 'POST') { posts.push(o.body); return { id: 'a' }; }
    if (p === '/api/activity') return [{ owner: 'u2', kind: 'win', key: 'quiz-' + w.isoWeek(), text: 'fick 7/10 i veckans quiz 🎯', created: new Date().toISOString() }];
    if (p.startsWith('/api/games/') && o.method === 'PUT') return { ...games[0], id: p.split('/').pop(), details: o.body.details };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.tableVote = tableVote; window.isoWeek = isoWeek; window.quizQuestions = quizQuestions; window.render = render; window.detText = detText; window.readDetails = readDetails; window.viewQuiz = viewQuiz;');
  await waitFor(() => $('[data-sub="historia"], [data-tab="historia"]') || /Historia/.test(d.body.textContent));
  for (const k of Object.keys(CARDS)) w.S.cards[k] = CARDS[k];

  // ---- historia ----
  w.S.tab = 'historia'; w.render(); await waitFor(() => $('.timeline'));
  await sleep(100); w.render(); await waitFor(() => $('.timeline'));
  const tl = $('.timeline')?.textContent || '';
  ok(/Leken skapades/.test(tl) && /2026-09-01/.test(tl), 'skapad-datum');
  ok(/Första matchen/.test(tl) && /Första segern/.test(tl) && /match nummer 2/.test(tl), 'första match och seger');
  ok(/Match nummer 10/.test(tl), 'milstolpe 10 matcher');
  ok(/Bästa sviten:\s*3 segrar i rad/.test(tl), 'bästa sviten');
  ok(/Största segern:\s*mot 3 andra/.test(tl), 'största segern');
  ok(/Längsta matchen:\s*95 min/.test(tl), 'längsta matchen');
  ok(/Ändrad:\s*1 in, 1 ut/.test(tl) && /\+Craterhoof Behemoth/.test(tl), 'ändringar');
  ok(/Du gjorde matchens snyggaste spel/.test(tl) && /Craterhoof för 40/.test(tl), 'bordsröst i historien');
  ok(/Värde/.test(tl) && /2026-09-10/.test(tl), 'första värdemätningen');
  const items = $$('.timeline li .muted.small').map(e => e.textContent).filter(x => /^\d{4}-/.test(x));
  ok(items.join() === items.slice().sort().join(), 'i datumordning');
  ok(/gammal/.test($('.stats').textContent) && /\+/.test($('.stats').textContent), 'statistik med värdeökning');

  // ---- bordsröstning ----
  const g = { ...games[0], id: 'gNew', details: { place: 1, min: 40 } };
  w.S.games.unshift(g);
  w.tableVote(g, ['S', 'Jonte', 'Kalle'], 0); await waitFor(() => $('.vote-btn'));
  ok($$('.vote-btn').length === 3 && $('#voteGo').disabled, 'tre spelare, Klar är låst');
  $('[data-vote="1"]').click(); $('[data-vote="2"]').click();
  ok($('#voteGo').disabled && /Lika/.test($('#voteGo').textContent), 'lika röster: en till');
  $('[data-vote="1"]').click();
  ok(!$('#voteGo').disabled && $('[data-vote="1"]').classList.contains('lead'), 'Jonte leder');
  $('#voteUndo').click(); ok($('#voteGo').disabled, 'ångra senaste');
  $('[data-vote="1"]').click();
  $('#votePlay').value = 'Cyclonic Rift i sista sekund';
  $('#voteGo').click(); await sleep(50);
  const put = calls.find(c => c[0] === '/api/games/gNew' && c[1] === 'PUT');
  ok(put && put[2].details.mvp === 'Jonte' && !put[2].details.mvpMe && put[2].details.min === 40 && put[2].details.play === 'Cyclonic Rift i sista sekund', 'sparar MVP och behåller detaljer');
  ok(posts.some(p => /^mvp-gNew$/.test(p.key) && /Jonte gjorde matchens snyggaste spel – Cyclonic Rift/.test(p.text)), 'hamnar i flödet');
  ok(/⭐ Jonte gjorde snyggaste spelet: Cyclonic Rift/.test(w.detText(w.S.games[0].details)), 'syns i spelloggen');

  // ---- quiz ----
  const qs = w.quizQuestions(10);
  ok(qs.length === 10, '10 frågor: ' + qs.length);
  ok(new Set(qs.map(q => q.q)).size >= 3, 'flera sorters frågor');
  ok(qs.every(q => q.opts.length === 4 && q.opts.includes(q.right) && new Set(q.opts).size === 4), 'fyra unika svar där ett är rätt');
  const tq = qs.find(q => q.text);
  ok(!tq || !tq.text.includes(tq.right), 'kortnamnet döljs i texten');
  w.location.hash = '#/quiz'; await waitFor(() => $('#qzGo'));
  await waitFor(() => /7\/10/.test($('.quiz-board')?.textContent || ''));
  ok(/Jonte/.test($('.quiz-board')?.textContent || ''), 'veckans topplista visar gruppen');
  $('#qzGo').click();
  for (let i = 0; i < 10; i++) {
    await waitFor(() => $('[data-qo]'));
    const q = w.viewQuiz.st.qs[w.viewQuiz.st.i];
    const k = i < 8 ? q.opts.indexOf(q.right) : q.opts.findIndex(o => o !== q.right);
    $(`[data-qo="${k}"]`).click(); await waitFor(() => $('#qzNext'));
    if (i === 0) ok($('.quiz-opt.right'), 'rätt svar markeras');
    $('#qzNext').click();
  }
  await waitFor(() => $('#qzGo'));
  ok(/8\/10/.test(d.body.textContent) && /personbästa/.test(d.body.textContent), 'resultat 8/10 och personbästa');
  ok(posts.some(p => p.key === 'quiz-' + w.isoWeek() && /8\/10/.test(p.text)), 'veckans bästa postas');
  ok(/Du/.test($('.quiz-board').textContent) && $('.quiz-board li b').textContent === '8/10', 'du leder topplistan');
  const n = posts.length; $('#qzGo').click();
  for (let i = 0; i < 10; i++) { await waitFor(() => $('[data-qo]')); const q = w.viewQuiz.st.qs[w.viewQuiz.st.i]; $(`[data-qo="${q.opts.findIndex(o => o !== q.right)}"]`).click(); await waitFor(() => $('#qzNext')); $('#qzNext').click(); }
  await waitFor(() => $('#qzGo'));
  ok(posts.length === n, 'sämre resultat postas inte');
  ok(!calls.some(c => c[0] === '/api/push' && /quiz/.test(c[2]?.args?.text || '')), 'quizet skickar ingen push');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
