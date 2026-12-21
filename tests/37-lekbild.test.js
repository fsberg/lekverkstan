// Välj lekens bild själv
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
const U = (k, id) => `https://cards.scryfall.io/${k}/front/a/b/${id}.jpg?1`;
const ID1 = '11111111-1111-1111-1111-111111111111', ID2 = '22222222-2222-2222-2222-222222222222', ID3 = '33333333-3333-3333-3333-333333333333';
(async () => {
  const card = (name, id, type = 'Legendary Creature') => ({ name, type_line: type, image: U('normal', id), thumb: U('small', id), color_identity: [], legalities: { commander: 'legal' }, oracle_text: '', cmc: 3 });
  const cards = { Atraxa: card('Atraxa', ID1), 'Sol Ring': card('Sol Ring', ID2, 'Artifact') };
  const deck = { id: 'd1', name: 'Test', format: 'commander', cards: [{ name: 'Atraxa', qty: 1, board: 'commander' }, { name: 'Sol Ring', qty: 1, board: 'main' }], updated: 1, created: 1 };
  const puts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/lek/d1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [deck], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {} };
    if (p === '/api/cards') return { cards, notFound: [] };
    if (p.startsWith('/api/prints')) return [{ thumb: U('small', ID2), set_name: 'Alpha', released: '1993-08-05', lang: 'en' }, { thumb: U('small', ID3), set_name: 'Commander', released: '2011-06-17', lang: 'en' }, { thumb: U('small', ID3), set_name: 'Dubblett', lang: 'de' }];
    if (p === '/api/decks/d1' && o.method === 'PUT') { puts.push(o.body); return o.body; }
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.deckArt = deckArt;');
  for (let i = 0; i < 60 && !$('#deckMore'); i++) await sleep(50);
  ok(w.deckArt(w.S.decks[0]) === U('art_crop', ID1), 'automatisk bild är befälhavaren');
  $('#deckMore').click(); await sleep(20);
  $('#mCover').click(); await sleep(20);
  const opts = [...d.querySelectorAll('#covBody .cover-opt')];
  ok(opts.length === 2 && /Atraxa/.test(opts[0].textContent), 'korten i leken visas, befälhavaren först');
  opts[1].click(); await sleep(50);
  const prints = [...d.querySelectorAll('#covBody .cover-opt')];
  ok(prints.length === 2 && /1993 · Alpha/.test(prints[0].textContent), 'versioner av Sol Ring, utan dubbletter');
  prints[1].click(); await sleep(500);
  ok(w.deckArt(w.S.decks[0]) === U('art_crop', ID3), 'vald bild används');
  ok(puts.some(b => b.cover === U('art_crop', ID3)), 'bilden sparas');
  ok(!$('.modal:not([hidden])') || !$('#covBody'), 'rutan stängs');
  w.location.hash = '#/lekar'; await sleep(100);
  ok(($('.deck-tile .art')?.getAttribute('style') || '').includes(ID3), 'leklistan visar den valda bilden');
  w.location.hash = '#/lek/d1'; await sleep(100);
  $('#deckMore').click(); await sleep(20); $('#mCover').click(); await sleep(20);
  $('#covReset').click(); await sleep(500);
  ok(w.deckArt(w.S.decks[0]) === U('art_crop', ID1) && puts.at(-1).cover === '', 'tillbaka till automatisk bild');
  // samma kontroll som backend och server
  const src = fs.readFileSync(path.join(DOCS, 'backend.js'), 'utf8');
  const cleanCover = eval('(' + src.match(/const cleanCover = (s => [^\n]+);/)[1] + ')');
  ok(cleanCover(U('art_crop', ID1)) && !cleanCover('https://evil.example/x.jpg') && !cleanCover(U('normal', ID1)), 'bara Scryfall-bilder godkänns');
  ok(!w.errors.length, 'inga fel ' + w.errors.join('; '));
  process.exit(fails ? 1 : 0);
})();
