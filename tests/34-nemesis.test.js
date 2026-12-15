// Ärkenemesis: kort i analysen, favoritoffer, toast + flöde när man slår sin nemesis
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
const G = (d, result, opponents, details) => ({ id: 'g' + d + opponents, deck_name: 'Elfer', played_on: '2026-11-' + String(d).padStart(2, '0'), result, players: 3, opponents, notes: '', details: details || {} });
(async () => {
  const games = [
    G(1, 'loss', 'Jonte (Atraxa), Kalle', { by: 'Jonte' }), G(2, 'loss', 'Jonte, Kalle', { by: 'Jonte' }), G(3, 'win', 'Jonte, Kalle'),
    G(4, 'loss', 'Jonte'), G(5, 'win', 'Kalle'), G(6, 'win', 'Kalle, Spelare 3'), G(7, 'win', 'Lisa'),
  ];
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/matcher/analys', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [], collection: {}, colmeta: {}, trade: {}, games: games.slice().reverse(), wishlist: [], loans: [], v3: true, v14: true, v15: true, profile: { id: 'me', name: 'S', activity: true }, cloud: true, settings: {} };
    if (p === '/api/activity' && o.method === 'POST') { posts.push(o.body); return { id: 'a' }; }
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.rivals = rivals; window.afterGameSaved = afterGameSaved;');
  for (let i = 0; i < 60 && !$('.nemesis'); i++) await sleep(50);
  const card = $('.nemesis');
  ok(card && /Ärkenemesis:\s*Jonte/.test(card.textContent), 'Jonte är ärkenemesis');
  ok(/1\s*–\s*3/.test(card.textContent), 'ställningen 1–3');
  ok(/slagit ut dig 2 gånger/.test(card.textContent), 'utslagen 2 gånger');
  ok(/Favoritoffer:\s*Kalle/.test(card.textContent), 'Kalle är favoritoffer');
  ok(!/Spelare 3/.test(card.textContent), 'platshållarnamn räknas inte');

  const g = G(20, 'win', 'Jonte (Atraxa), Lisa');
  w.S.games.unshift(g); w.afterGameSaved(g); await sleep(30);
  ok(/slog din ärkenemesis Jonte/.test($('#toast')?.textContent || d.body.textContent), 'toast när man slår nemesis');
  ok(posts.some(p => p.kind === 'win' && /ärkenemesis Jonte/.test(p.text)), 'hamnar i aktivitetsflödet');
  posts.length = 0;
  const g2 = G(21, 'win', 'Lisa'); w.S.games.unshift(g2); w.afterGameSaved(g2); await sleep(30);
  ok(!posts.some(p => p.kind === 'win'), 'ingen post för vanlig seger');
  ok(w.rivals([G(1, 'loss', 'A'), G(2, 'loss', 'A')]).nemesis === null, 'kräver minst 3 matcher');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
