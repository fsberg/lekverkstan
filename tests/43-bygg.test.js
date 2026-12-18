// Bygg från samlingen: förslag, byta ut kort, ta med kort, bara egna kort och skapa leken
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
const card = (name, type, ci, extra = {}) => ({ name, type_line: type, color_identity: ci, legalities: { commander: 'legal' }, cmc: 2, mana_cost: '{1}{G}', oracle_text: '', eur: 1, ...extra });
const CARDS = {
  'Omnath, Locus of Mana': card('Omnath, Locus of Mana', 'Legendary Creature — Elemental', ['G'], { commander_ok: true }),
  'Llanowar Elves': card('Llanowar Elves', 'Creature — Elf Druid', ['G'], { oracle_text: '{T}: Add {G}.' }),
  'Cultivate': card('Cultivate', 'Sorcery', ['G'], { oracle_text: 'Search your library for up to two basic land cards' }),
  'Beast Within': card('Beast Within', 'Instant', ['G'], { oracle_text: 'Destroy target permanent.' }),
  'Harmonize': card('Harmonize', 'Sorcery', ['G'], { oracle_text: 'Draw three cards.' }),
  'Lightning Bolt': card('Lightning Bolt', 'Instant', ['R']),
  'Rampant Growth': card('Rampant Growth', 'Sorcery', ['G'], { oracle_text: 'Search your library for a basic land card' }),
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/#/bygg', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const puts = [];
  const coll = { 'Omnath, Locus of Mana': 1, 'Llanowar Elves': 1, 'Cultivate': 1, 'Beast Within': 1, 'Harmonize': 1, 'Lightning Bolt': 1 };
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [], collection: coll, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, cloud: true, profile: { id: 'u1', name: 'Test', email: 't@x.se' } };
    if (p === '/api/cards') return { cards: CARDS, notFound: [] };
    if (p === '/api/decks' && o.method === 'POST') return { id: 'nd', name: o.body.name, format: 'commander', cards: [] };
    if (p.startsWith('/api/decks/') && o.method === 'PUT') { puts.push(o.body); return o.body; }
    return [];
  };
  const edh = { container: { json_dict: { cardlists: [{ header: 'Top Cards', cardviews: [
    { name: 'Cultivate', num_decks: 80, potential_decks: 100 }, { name: 'Llanowar Elves', num_decks: 60, potential_decks: 100 }, { name: 'Rampant Growth', num_decks: 70, potential_decks: 100 }] }] } } };
  w.fetch = async u => /edhrec/.test(u) ? { ok: true, json: async () => edh } : { ok: false, json: async () => ({}) };
  w.eval(appJs + '\n' + rd('start') + ';window.S = S; window.viewBuild = viewBuild;');
  await waitFor(() => $('[data-bcmd]'));
  ok($('.bd-cmd') && /4 kort passar/.test($('.bd-cmd').textContent), 'befälhavaren visas som kort med antal passande (Lightning Bolt räknas inte)');
  $('[data-bcmd]').click();
  await waitFor(() => $('#bdMake'));
  const st = () => w.viewBuild.st;
  ok(st().plan.spells.length === 4 && st().plan.missing.includes('Rampant Growth'), 'förslaget har 4 egna kort och föreslår Rampant Growth att skaffa');
  ok(/80 %/.test($('#poolBox').textContent), 'kortpoolen visar EDHREC-andelen i procent (80 %, inte 1 %)');
  $('[data-bx="Harmonize"]').click(); await sleep(30);
  ok(!st().plan.spells.includes('Harmonize') && $('[data-ptog="Harmonize"]')?.textContent === '+', '✕ tar bort kortet och poolen visar + för det');
  ok($('#bdReset'), 'Ångra-knappen syns efter en ändring');
  $('[data-ptog="Harmonize"]').click(); await sleep(30);
  ok(st().plan.spells.includes('Harmonize'), '+ i poolen tar med kortet igen');
  $('#bdBuy').checked = false; $('#bdBuy').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
  ok(st().plan.missing.length === 0 && /platser är tomma/.test($('#bdPlan').textContent), 'utan kort att skaffa blir platserna tomma och det sägs tydligt');
  $('#bdName').value = 'Min Omnath'; $('#bdMake').click();
  await waitFor(() => puts.length);
  const cards = puts[0]?.cards || [];
  ok(cards.some(c => c.board === 'commander' && c.name === 'Omnath, Locus of Mana') && cards.some(c => c.name === 'Forest' && c.qty > 0) && !cards.some(c => c.name === 'Rampant Growth'), 'leken skapas med befälhavare, Forest och utan kort att skaffa');
  ok(w.location.hash === '#/lek/nd', 'man hamnar i den nya leken');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})();
