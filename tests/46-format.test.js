// Fler format: regler för lekens storlek, antal ex, befälhavare och tillåtna kort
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
const L = (o = {}) => ({ commander: 'legal', modern: 'legal', standard: 'legal', pioneer: 'legal', legacy: 'legal', vintage: 'legal', pauper: 'legal', standardbrawl: 'legal', paupercommander: 'legal', oathbreaker: 'legal', ...o });
const card = (name, type, leg, extra = {}) => ({ name, type_line: type, color_identity: ['R'], legalities: L(leg), cmc: 1, mana_cost: '{R}', oracle_text: '', eur: 1, image: '', commander_ok: /Legendary.*Creature/.test(type), ...extra });
const CARDS = { 'Lightning Bolt': card('Lightning Bolt', 'Instant', { standard: 'not_legal', pioneer: 'not_legal', standardbrawl: 'not_legal' }),
  'Black Lotus': card('Black Lotus', 'Artifact', { vintage: 'restricted', legacy: 'banned', commander: 'banned', modern: 'not_legal' }, { color_identity: [] }),
  'Krenko, Mob Boss': card('Krenko, Mob Boss', 'Legendary Creature — Goblin'), 'Mountain': card('Mountain', 'Basic Land — Mountain', {}, { color_identity: [] }),
  'Chandra, Torch of Defiance': card('Chandra, Torch of Defiance', 'Legendary Planeswalker — Chandra') };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const posted = [];
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [{ id: 'd0', name: 'Gammal', format: 'commander', cards: [] }], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, v20: true, cloud: true, profile: { id: 'u1', name: 'Test' } };
    if (p === '/api/cards') return { cards: CARDS, notFound: [] };
    if (p === '/api/decks' && o.method === 'POST') { posted.push(o.body); return { id: 'n1', name: o.body.name, format: o.body.format, cards: [] }; }
    if (p.startsWith('/api/decks/')) return o.body;
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + rd('start') + ';window.S = S; window.deckIssues = deckIssues; window.parseList = parseList; window.exportText = exportText; window.fmtChoices = fmtChoices;');
  await waitFor(() => w.S.profile);
  Object.assign(w.S.cards, CARDS);
  const iss = (format, cards) => w.deckIssues({ format, cards }).map(x => x[0] + ':' + x[1]).join(' | ');
  const main = (n, q) => ({ name: n, qty: q, board: 'main' });
  let r = iss('standard', [main('Lightning Bolt', 4), main('Mountain', 56)]);
  ok(/Lightning Bolt är inte tillåten i Standard/.test(r), 'Standard: Lightning Bolt är inte tillåten');
  r = iss('pioneer', [main('Mountain', 40)]);
  ok(/40 kort i huvudleken \(minst 60\)/.test(r), 'Pioneer: minst 60 kort');
  r = iss('vintage', [main('Black Lotus', 1), main('Mountain', 59)]);
  ok(/ser laglig ut för Vintage/.test(r), 'Vintage: 1 Black Lotus (begränsad) är okej');
  r = iss('vintage', [main('Black Lotus', 2), main('Mountain', 58)]);
  ok(/begränsat i Vintage, max 1/.test(r), 'Vintage: 2 begränsade kort är fel');
  r = iss('legacy', [main('Black Lotus', 1), main('Mountain', 59)]);
  ok(/bannad i Legacy/.test(r), 'Legacy: Black Lotus bannad');
  r = iss('brawl', [{ name: 'Krenko, Mob Boss', qty: 1, board: 'commander' }, main('Mountain', 59)]);
  ok(/ser laglig ut för Brawl/.test(r), 'Brawl: befälhavare + 59 = 60 kort');
  r = iss('brawl', [{ name: 'Krenko, Mob Boss', qty: 1, board: 'commander' }, main('Mountain', 98)]);
  ok(/99 av 60 kort/.test(r), 'Brawl: 99 kort är för många');
  r = iss('oathbreaker', [{ name: 'Chandra, Torch of Defiance', qty: 1, board: 'commander' }, { name: 'Lightning Bolt', qty: 1, board: 'commander' }, main('Mountain', 58)]);
  ok(/ser laglig ut för Oathbreaker/.test(r), 'Oathbreaker: planeswalker + signaturbesvärjelse godkänns');
  r = iss('casual', [main('Black Lotus', 9)]);
  ok(/Fritt format/.test(r) && !/bad/.test(r), 'Fritt: inga regler');
  ok(w.parseList('4 Lightning Bolt\n\n2 Mountain', 'pauper').some(c => c.board === 'side'), 'import: tom rad = sidolek även i Pauper');
  ok(/^Commander\n1 Krenko/.test(w.exportText({ format: 'brawl', cards: [{ name: 'Krenko, Mob Boss', qty: 1, board: 'commander' }, main('Mountain', 59)] })), 'export: Brawl får Commander-rubrik');
  // ny lek i Pioneer
  w.location.hash = '#/lekar'; await waitFor(() => $('#newDeck')); $('#newDeck').click();
  await waitFor(() => $('#ndFmt'));
  ok([...$('#ndFmt').options].map(o => o.textContent).join(',').includes('Pioneer'), 'formatlistan har fler format');
  $('#ndFmt').value = 'pioneer'; $('#nd-name').value = 'Pio'; $('#nd-ok').click();
  await waitFor(() => posted.length);
  ok(posted[0]?.format === 'pioneer', 'ny lek skapas i Pioneer');
  // utan v20 bara Commander och Modern
  w.S.v20 = false;
  ok(w.fmtChoices().join() === 'commander,modern', 'utan databasuppdateringen går bara Commander och Modern att välja');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})();
