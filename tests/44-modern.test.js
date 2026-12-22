// Modern: bygg en metalek ur samlingen och jämför en Modern-lek med metan under Förbättra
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
const card = (name, type, extra = {}) => ({ name, type_line: type, color_identity: ['R'], legalities: { commander: 'legal', modern: 'legal' }, cmc: 1, mana_cost: '{R}', oracle_text: '', eur: 2, image: 'https://cards.scryfall.io/normal/front/x.jpg', ...extra });
const CARDS = {
  'Lightning Bolt': card('Lightning Bolt', 'Instant'), 'Goblin Guide': card('Goblin Guide', 'Creature — Goblin'),
  'Monastery Swiftspear': card('Monastery Swiftspear', 'Creature — Human Monk'), 'Lava Spike': card('Lava Spike', 'Sorcery'),
  'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki': card('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Enchantment — Saga', { eur: 10 }),
  "Urza's Saga": card("Urza's Saga", "Enchantment Land — Urza's Saga"),
  'Smash to Smithereens': card('Smash to Smithereens', 'Instant'), 'Skewer the Critics': card('Skewer the Critics', 'Sorcery'),
  'Ragavan, Nimble Pilferer': card('Ragavan, Nimble Pilferer', 'Legendary Creature — Monkey', { eur: 40 }),
};
const META = { updated: '2026-12-14', source: 'MTGTop8', period: 'senaste två månaderna', archetypes: [
  { name: 'Burn', share: 6, group: 'AGGRO', lists: 4, url: 'https://www.mtgtop8.com/archetype?a=1', main: [
    ['Lightning Bolt', 4, 1], ['Goblin Guide', 4, 1], ['Monastery Swiftspear', 4, 1], ['Lava Spike', 4, 1], ['Fable of the Mirror-Breaker', 4, .75], ['Mountain', 40, 1], ['Skewer the Critics', 3, .25]],
    side: [['Smash to Smithereens', 3, 1], ['Mountain', 12, 1]] },
  { name: 'Ragavan Aggro', share: 12, group: 'AGGRO', lists: 4, url: 'https://www.mtgtop8.com/archetype?a=2', main: [["Urza's Saga", 4, 1], ['Ragavan, Nimble Pilferer', 4, 1], ['Skewer the Critics', 36, 1], ['Mountain', 20, 1]], side: [['Smash to Smithereens', 15, 1]] }] };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/#/bygg', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const puts = [], wish = [];
  const coll = { 'Lightning Bolt': 4, 'Goblin Guide': 2, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki': 1 };
  const deck = { id: 'm1', name: 'Mitt Burn', format: 'modern', cards: [{ name: 'Lightning Bolt', qty: 4, board: 'main' }, { name: 'Goblin Guide', qty: 4, board: 'main' }, { name: 'Shock', qty: 4, board: 'main' }, { name: 'Mountain', qty: 20, board: 'main' }] };
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [deck], collection: coll, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, cloud: true, profile: { id: 'u1', name: 'Test', email: 't@x.se' } };
    if (p === '/api/cards') return { cards: CARDS, notFound: [] };
    if (p === '/api/wishlist' && o.method === 'PUT') { wish.push(o.body); return { ...o.body, id: 'w' + wish.length }; }
    if (p === '/api/decks' && o.method === 'POST') return { id: 'nd', name: o.body.name, format: o.body.format, cards: [] };
    if (p.startsWith('/api/decks/') && o.method === 'PUT') { puts.push(o.body); return o.body; }
    return [];
  };
  w.fetch = async u => /modern-meta/.test(u) ? { ok: true, json: async () => JSON.parse(JSON.stringify(META)) } : { ok: false, json: async () => ({}) };
  w.eval(appJs + '\n' + rd('start') + ';window.S = S; window.viewBuild = viewBuild; window.metaList = metaList; window.render = render;');
  await waitFor(() => $('#bdFmt'));
  $('[data-fmt="modern"]').click();
  await waitFor(() => $('[data-arch]'));
  ok($$('[data-arch]')[0]?.dataset.arch === 'Burn', 'sorterat efter vad man har: Burn först');
  ok(/har 7 av 20 kort/.test($('[data-arch="Burn"]').textContent), 'Burn: 4 Bolt + 2 Guide + 1 Fable = 7 av 20 kort utan basländer (Fable hittas på framsidan)');
  const ml = w.metaList(META.archetypes[0]);
  ok(ml.reduce((s, r) => s + r[1], 0) === 60 && !ml.some(r => r[0] === 'Skewer the Critics' && r[1] > 0), 'typlistan blir exakt 60 kort');
  $('[data-ms="meta"]').click(); await sleep(20);
  ok($$('[data-arch]')[0]?.dataset.arch === 'Ragavan Aggro', 'Mest spelad sorterar på metaandel');
  $('[data-arch="Burn"]').click();
  await waitFor(() => $('#bdMake'));
  ok(/saknar 2/.test($('#bdPlan').textContent) && /✓ har/.test($('#bdPlan').textContent), 'listan visar vad man har och vad som saknas');
  $('#bdWish').click();
  await waitFor(() => wish.length >= 4);
  ok(wish.some(x => x.name === 'Monastery Swiftspear' && x.qty === 4) && !wish.some(x => x.name === 'Mountain' || x.name === 'Lightning Bolt'), 'saknade kort hamnar på önskelistan, inte basländer eller det man har');
  $('#bdMake').click();
  await waitFor(() => puts.length);
  const c = puts[0]?.cards || [];
  ok(c.filter(x => x.board === 'main').reduce((s, x) => s + x.qty, 0) === 60 && c.some(x => x.board === 'side' && x.name === 'Smash to Smithereens') && c.some(x => x.name === 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'), 'leken skapas med 60 kort, sidolek och samlingens namn på Fable');
  ok(w.location.hash === '#/lek/nd', 'man hamnar i den nya leken');
  // Förbättra-fliken för en Modern-lek
  w.location.hash = '#/lek/m1'; await sleep(50);
  w.S.tab = 'forbattra'; w.render();
  await waitFor(() => /Jämför med metan/.test($('#upPlan')?.textContent || ''));
  const up = $('#upPlan')?.textContent || '';
  ok(/Liknar mest Burn/.test(up), 'leken känns igen som Burn');
  ok(/Monastery Swiftspear/.test(up) && /Shock/.test(up), 'visar kort metan spelar som saknas, och ovanliga val');
  // startsidan: veckans toppkort ur samma meta
  w.location.hash = '#/'; await waitFor(() => $('.tc-card'));
  const tc = $$('.tc-card');
  ok(tc.length === 6 && tc[0].dataset.popen === 'Skewer the Critics' && /i 75 % av metan/.test(tc[0].textContent), 'toppkorten viktas med lekarnas andel av metan');
  ok(!tc.some(b => /Mountain|Urza/.test(b.dataset.popen)) && /du har 4/.test(tc.find(b => b.dataset.popen === 'Lightning Bolt')?.textContent || ''), 'toppkorten: inga länder, och det syns vad man har');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})();
