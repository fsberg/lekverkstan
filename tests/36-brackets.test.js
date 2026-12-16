// Commander brackets enligt Wizards uppdatering 14 december 2026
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
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/regler/format', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p) => {
    if (p === '/api/state') return { decks: [], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {} };
    if (p === '/api/cards') return { cards: {}, notFound: [] };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.bracketInfo = bracketInfo; window.isGC = isGC; window.BRACKET_SV = BRACKET_SV;');
  await sleep(300);
  const S = w.S;
  const text = { 'Time Warp': 'Take an extra turn after this one.', 'Temporal Manipulation': 'Take an extra turn after this one.', Armageddon: 'Destroy all lands.' };
  for (const [n, t] of Object.entries(text)) S.cards[n] = { name: n, oracle_text: t };
  const deck = (names, id = 'x') => ({ id, format: 'commander', cards: names.map(name => ({ name, qty: 1, board: 'main' })) });
  const B = names => w.bracketInfo(deck(names)).b;
  ok(w.BRACKET_SV[2] === 'Battlecruiser' && w.BRACKET_SV[3] === 'Clash' && w.BRACKET_SV[4] === 'High-Power' && w.BRACKET_SV[5] === 'Unlimited', 'nya namn');
  ok(w.isGC('Griselbrand') && w.isGC('Mox Opal') && w.isGC('Mana Drain'), 'nya game changers');
  ok(!w.isGC('Consecrated Sphinx') && !w.isGC('Panoptic Mirror') && !w.isGC('Sol Ring'), 'borttagna och Sol Ring räknas inte');
  ok(B(['Sol Ring', 'Forest']) === 2, 'utan game changers: 2');
  ok(B(['Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift']) === 3, '3 game changers: 3');
  ok(B(['Rhystic Study', 'Mana Vault']) === 4, 'snabb mana: 4');
  ok(B(['Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift', 'Smothering Tithe']) === 4, '4 game changers: 4');
  ok(B(['Time Warp']) === 2, 'en extra tur okej');
  ok(B(['Time Warp', 'Temporal Manipulation']) === 4, 'två extra turer: 4');
  ok(B(['Mana Vault', 'Mox Opal', 'Mox Diamond', 'Chrome Mox']) === 5, 'fyra snabb mana: 5');
  ok(B(['Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift', 'Smothering Tithe', 'Necropotence', 'Entomb', 'Mana Drain']) === 5, '7 game changers: 5');
  ok(B(['Armageddon']) === 5, 'massförstörelse av länder: 5');
  S.combos.c = { data: { included: [{ uses: ['A', 'B'] }] } };
  ok(w.bracketInfo(deck(['A', 'B'], 'c')).b === 4, 'tvåkortskombo: 4');

  ok(/High-Power.*Högst 6 game changers/.test(appJs) && /Unlimited/.test(appJs), 'regelsidan har nya brackets');
  ok(!w.errors.length, 'inga fel ' + w.errors.join('; '));
  process.exit(fails ? 1 : 0);
})();
