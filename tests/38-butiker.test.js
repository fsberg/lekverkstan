// Lager och pris i flera svenska butiker: köplistan, kortrutan och önskelistan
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
  const card = (name, eur) => ({ name, type_line: 'Instant', image: '', color_identity: [], legalities: { commander: 'legal' }, oracle_text: '', cmc: 2, eur });
  const cards = { Counterspell: card('Counterspell', 8), 'Sol Ring': card('Sol Ring', 1), Atraxa: card('Atraxa', 5) };
  const deck = { id: 'd1', name: 'Test', format: 'commander', cards: [{ name: 'Atraxa', qty: 1, board: 'commander' }, { name: 'Counterspell', qty: 1, board: 'main' }, { name: 'Sol Ring', qty: 1, board: 'main' }], updated: 1, created: 1 };
  const shopData = {
    Counterspell: { name: 'Counterspell', shops: ['Alara', 'Manatorsk', "Dragon's Lair", 'Mythic Market'], offers: [
      { shop: 'Alara', title: 'Counterspell [DMR]', set: 'Dominaria Remastered', condition: 'NM', foil: true, price: 69, url: 'https://www.alaragames.se/products/a' },
      { shop: 'Manatorsk', title: 'Counterspell', set: 'Duskmourn Commander', condition: '', foil: false, from: true, price: 85, url: 'https://manatorsk.com/products/x', scry: '4f616706-ec97-4923-bb1e-11a69fbaa1f8' },
      { shop: 'Manatorsk', title: 'Counterspell', set: 'Mystical Archive', condition: '', foil: false, lang: 'Japanese', price: 40, url: 'https://manatorsk.com/products/y' }] },
    'Sol Ring': { name: 'Sol Ring', shops: ['Alara'], offers: [{ shop: "Dragon's Lair", title: 'Sol Ring (499) - TRC', set: 'TRC', condition: '', foil: false, price: 20, url: 'https://dragonslair.se/products/z' }] },
    Atraxa: { name: 'Atraxa', offers: [] },
  };
  const calls = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/lek/d1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [deck], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {} };
    if (p === '/api/cards') return { cards, notFound: [] };
    if (p.startsWith('/api/alara')) { calls.push(p); const n = new URL('http://x' + p).searchParams.get('name'); return { ...shopData[n], at: n === 'Atraxa' ? new Date(Date.now() - 25 * 3600e3).toISOString() : new Date().toISOString() }; }
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.bestOffer = bestOffer; window.cardModal = cardModal; window.render = render;');
  for (let i = 0; i < 60 && !$('#deckMore'); i++) await sleep(50);

  w.S.tab = 'kop'; w.render(); await sleep(50);
  ok(/Kolla lagret i butikerna/.test($('#runAlara')?.textContent || ''), 'knappen gäller alla butiker');
  $('#runAlara').click();
  for (let i = 0; i < 60 && !/Uppdatera lagret/.test($('#runAlara')?.textContent || ''); i++) await sleep(50);
  const row = n => $(`tr[data-name="${n}"]`)?.textContent || '';
  ok(/85/.test(row('Counterspell')) && /Manatorsk/.test(row('Counterspell')) && /från/.test(row('Counterspell')), 'billigaste engelska ej-foil väljs (Manatorsk, från 85 kr)');
  ok(/Dragon's Lair/.test(row('Sol Ring')) && /20/.test(row('Sol Ring')), "Dragon's Lair visas");
  ok(/2 till/.test(row('Counterspell')), 'fler versioner fälls ut');
  const sum = $('.shop-sum')?.textContent || '';
  ok(/Manatorsk: 1 kort/.test(sum) && /Dragon's Lair: 1 kort/.test(sum), 'sammanställning per butik');
  ok(w.bestOffer(shopData.Counterspell).shop === 'Manatorsk', 'japanska och foil väljs inte först');
  w.cardModal('Counterspell'); await sleep(20);
  $('#shopGo').click(); await sleep(50);
  const items = [...d.querySelectorAll('#shopBox .shop-list li')];
  ok(items.length === 3 && /Japanese/.test(items[2].textContent) && /foil/.test(items[0].textContent), 'kortrutan visar alla versioner med foil och språk');
  ok(items[1].getAttribute('data-img')?.includes('4f616706-ec97-4923-bb1e-11a69fbaa1f8'), 'Manatorsk-versionen får rätt bild');
  ok(/i lager hos Alara, Manatorsk, Dragon's Lair, Mythic Market/.test($('#shopBox').textContent), 'butikerna nämns');
  ok(!/fresh/.test(calls.join()), 'appen kan inte tvinga fram en ny hämtning');
  const before = calls.length;
  w.S.tab = 'kop'; w.render(); await sleep(20);
  ok(/högst en gång per dygn/.test(w.document.querySelector('#tab').textContent), 'köplistan förklarar dygnsgränsen');
  $('#runAlara').click(); await sleep(300);
  ok(calls.length === before + 1 && calls.at(-1).includes('Atraxa'), 'Uppdatera frågar bara om kort som är äldre än ett dygn');
  ok(!w.errors.length, 'inga fel ' + w.errors.join('; '));
  process.exit(fails ? 1 : 0);
})();
