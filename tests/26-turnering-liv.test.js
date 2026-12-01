// Testar v13: turneringar i molnet – inbjudan, lek, start, ❤ Liv med delad räknare, partier, avslut, spellogg, Commander-bord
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
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', KALLE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', OSKAR = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const NAMES = { [ME]: 'Stefan', [KALLE]: 'Kalle', [OSKAR]: 'Oskar' };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.confirm = () => true; w.prompt = () => '';
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  // enkel låtsasdatabas för turneringarna
  let seq = 0; const tours = [], logs = [], saves = [];
  const tid = () => `${String(++seq).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const out = t => ({ ...JSON.parse(JSON.stringify(t)), mine: t.owner === ME, players: t.players.map(p => ({ ...p, name: NAMES[p.id], me: p.id === ME, owner: p.id === t.owner })) });
  w.LV_BACKEND = async (path, o = {}) => {
    const m = o.method || 'GET', b = o.body || {};
    if (path === '/api/state') return { decks: [{ id: 'd1', name: 'Burn', format: 'modern', cards: [], created: 1, updated: 2 }], collection: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, v7: true, v10: true, v11: true, v12: true, v13: true,
      users: [{ id: ME, name: 'Stefan' }, { id: KALLE, name: 'Kalle' }, { id: OSKAR, name: 'Oskar' }], colmeta: {}, profile: { id: ME, name: 'Stefan', email: 'x@y' }, cloud: true, settings: {} };
    if (path === '/api/tournaments' && m === 'GET') return tours.map(out);
    if (path === '/api/tournaments' && m === 'POST') {
      const id = tid(); tours.unshift({ id, owner: ME, name: b.name, kind: b.kind, life: b.life, rounds: b.rounds, status: 'invite', state: {}, ver: 0, created: new Date().toISOString(),
        players: [{ id: ME, status: 'accepted', deck_id: b.deck, deck_name: b.deck ? 'Burn' : '' }, ...b.players.map(x => ({ id: x, status: 'invited', deck_id: null, deck_name: '' }))] });
      return { id };
    }
    const mm = path.match(/^\/api\/tournaments\/([\w-]+)(\/\w+)?$/); const t = mm && tours.find(x => x.id === mm[1]);
    if (mm && mm[2] === '/respond') { const p = t.players.find(x => x.id === ME); p.status = b.accept ? 'accepted' : 'declined'; p.deck_id = b.deck; p.deck_name = b.deck ? 'Burn' : ''; return { ok: true }; }
    if (mm && mm[2] === '/start') { Object.assign(t, { status: 'running', state: b.state, rounds: b.rounds, ver: t.ver + 1 }); return { ver: t.ver }; }
    if (mm && mm[2] === '/log') { logs.push(b); return { added: 2 }; }
    if (mm && !mm[2] && m === 'PUT') { if (b.ver !== t.ver) throw new Error('Turneringen har ändrats av någon annan – laddar om'); saves.push(b); Object.assign(t, { state: b.state, ver: t.ver + 1, status: b.done ? 'done' : 'running', rounds: b.rounds }); return { ver: t.ver }; }
    if (mm && !mm[2] && m === 'DELETE') { tours.splice(tours.indexOf(t), 1); return { ok: true }; }
    return [];
  };
  const sent = [];
  w.LV_CHANNEL = name => { const ch = { name, on: () => ch, subscribe: f => { f && setTimeout(() => f('SUBSCRIBED'), 5); return ch; }, send: m => sent.push({ name, ...m.payload }), unsubscribe: () => {} }; return ch; };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + tourJs + '\n' + startJs + ';window.S = S; window.lifeState = lifeState; window.lifeFinish = lifeFinish; window.cleanShared = cleanShared; window.tourPairPods = tourPairPods; window.notifications = notifications; window.loadTours = loadTours; window.render = render;');
  await sleep(300);

  // --- skapa och bjud in ---
  w.location.hash = '#/matcher/turnering'; await waitFor(() => $('#tNew'));
  ok(/Inga turneringar/.test($('#grp').textContent), 'tom lista');
  $('#tNew').click(); await waitFor(() => $('#tnGo'));
  ok($$('.tour-pick input').length === 2, 'kan bjuda in de två andra i gruppen');
  $(`.tour-pick input[value="${KALLE}"]`).checked = true; $('#tnDeck').value = 'd1';
  $('#tnGo').click(); await waitFor(() => /turnering\/\w/.test(w.location.hash) && $('#tStart'));
  const T = tours[0];
  ok(/Inbjuden/.test($('#grp').textContent) && $('#tStart').disabled, 'Kalle är inbjuden, start väntar på svar');
  // Kalle tackar ja med en lek (i hans telefon)
  T.players[1].status = 'accepted'; T.players[1].deck_name = 'Krenko';
  await w.loadTours(true); w.render(); await waitFor(() => $('#tStart') && !$('#tStart').disabled);
  ok(/Krenko/.test($('#grp').textContent) && !$('#tStart').disabled, 'Kalles svar och lek syns, start går');
  // en annan turnering där jag är inbjuden ger en notis
  tours.push({ id: tid(), owner: OSKAR, name: 'Oskars cup', kind: 'pod', life: 40, rounds: 3, status: 'invite', state: {}, ver: 0, created: new Date().toISOString(),
    players: [{ id: OSKAR, status: 'accepted', deck_id: null, deck_name: '' }, { id: ME, status: 'invited', deck_id: null, deck_name: '' }] });
  await w.loadTours(true);
  ok(w.notifications().some(n => n.isNew && /Oskar bjuder in till Oskars cup/.test(n.text)), 'inbjudan syns som notis');

  // --- start och ❤ Liv ---
  w.render(); await waitFor(() => $('#tStart'));
  $('#tStart').click(); await waitFor(() => $('[data-tlife]'));
  ok(T.status === 'running' && T.state.rounds[0].length === 1 && /Runda 1 av 1/.test($('#grp').textContent), 'startad: en match, en runda');
  ok(/Burn/.test($('#grp').textContent) && /Krenko/.test($('#grp').textContent), 'lekarna visas vid matchen');
  $('[data-tlife]').click(); await waitFor(() => w.location.hash.startsWith('#/liv/'));
  let ls = w.lifeState();
  const myIdx = ls.players.findIndex(p => p.uid === ME);
  ok(ls.players.length === 2 && ls.players.every(p => p.uid) && ls.players[0].life === 20 && ls.tour?.id === T.id && ls.me === myIdx && ls.setup.share, 'livräknaren startar direkt, delad, med båda spelarna');
  ok(T.state.rounds[0][0].room === ls.room, 'räknarens kod sparas i matchen så att motståndaren kan gå med');
  ok(w.cleanShared({ players: [{ name: 'A' }, { name: 'B' }], tour: { id: T.id, r: 0, i: 0 } }).tour?.id === T.id, 'turneringen följer med till motståndarens telefon');
  await w.lifeFinish(String(myIdx)); await waitFor(() => w.location.hash === '#/matcher/turnering/' + T.id);
  let m = T.state.rounds[0][0];
  ok(!m.res && m.g && m.g[0] + m.g[1] === 1 && !m.room, 'parti 1 inräknat, tillbaka i turneringen');
  await waitFor(() => $('[data-tlife]'));
  ok(/Nästa parti/.test($('[data-tlife]').textContent) && /Partier/.test($('#grp').textContent), 'ställning och Nästa parti visas');
  $('[data-tlife]').click(); await waitFor(() => w.location.hash.startsWith('#/liv/'));
  await w.lifeFinish(String(w.lifeState().players.findIndex(p => p.uid === ME))); await waitFor(() => T.state.rounds[0][0].res);
  m = T.state.rounds[0][0];
  ok(m.res === (T.state.players[m.a] === ME ? '2-0' : '0-2'), 'två vunna partier ger matchresultat ' + m.res);
  ok(!w.S.games.length && !saves.some(s => /liv-/.test(JSON.stringify(s))), 'livräknaren loggar inget själv');
  // motståndaren avslutar i sin telefon: här bara tillbaka
  w.lifeState.s = { players: [{ name: 'A', uid: ME }, { name: 'B', uid: KALLE }], tour: { id: T.id, r: 0, i: 0 }, setup: {} };
  const before = saves.length; await w.lifeFinish('0', 'Kalle'); await sleep(50);
  ok(saves.length === before, 'när någon annan trycker vinnare sparar den telefonen, inte denna');

  // --- avsluta ---
  w.location.hash = '#/matcher/turnering/' + T.id; await waitFor(() => $('#tFinish'));
  $('#tFinish').click(); await waitFor(() => logs.length);
  ok(T.status === 'done' && logs[0].round === 0 && logs[0].index === 0, 'avslutad och matchen loggad hos alla');
  await waitFor(() => /vann turneringen/.test($('#grp').textContent));
  ok(/Stefan vann turneringen/.test($('#grp').textContent), 'vinnaren visas');

  // --- Commander-bord ---
  const sizes = n => w.tourPairPods([...Array(n).keys()]).map(x => x.p.length).join('+');
  ok(sizes(4) === '4' && sizes(5) === '5' && sizes(6) === '3+3' && sizes(7) === '4+3' && sizes(9) === '5+4' && sizes(10) === '4+3+3', 'bordsstorlekar: ' + [4, 5, 6, 7, 9, 10].map(sizes).join(', '));
  const P = tours[1]; P.players.find(p => p.id === ME).status = 'accepted';
  Object.assign(P, { status: 'running', ver: 1, state: { players: [OSKAR, ME], rounds: [[{ p: [0, 1], w: null }]] } });
  await w.loadTours(true); w.location.hash = '#/matcher/turnering/' + P.id; await waitFor(() => $('[data-w]'));
  ok(/Bord 1/.test($('#grp').textContent) && $$('[data-w]').length === 3, 'bordet visar vinnarknappar för alla + Ingen');
  $('[data-w="1"]').click(); await waitFor(() => P.state.rounds[0][0].w === 1);
  await waitFor(() => /🏆/.test($('#grp').textContent));
  ok(/Stefan 🏆|Stefan<\/b>.*🏆/.test($('#grp').innerHTML) || /🏆/.test($('#grp').textContent), 'vinnaren vid bordet markeras');
  ok($('.dstand tbody tr td:nth-child(2)').textContent.startsWith('Stefan') && $('.dstand tbody tr td:nth-child(3)').textContent === '3', 'bordsvinst ger 3 poäng');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
