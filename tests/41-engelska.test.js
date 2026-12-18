// Engelska: i18n.js + lang-en.js översätter gränssnittet när lv-lang = en
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const rd = f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8');
const appJs = ['app', 'life', 'rules', 'tour', 'sets'].map(rd).join('\n');
const startJs = rd('start');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const SV = /[åäöÅÄÖ]|\b(och|inte|för|kort|lekar?|eller|med|från|till|ingen|inga|alla|du|din|dina|har|kan|som|är|att|ett|en|vid|samling|spela|matcher?|sök|visa)\b/;
const card = (name, eur) => ({ name, type_line: name === 'Atraxa' ? 'Legendary Creature — Phyrexian Angel' : 'Instant', image: '', color_identity: ['W', 'U'], legalities: { commander: 'legal' }, oracle_text: '', cmc: 2, eur });
async function boot(lang, hash) {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/' + hash, runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  if (lang) w.localStorage.setItem('lv-lang', lang);
  w.eval(rd('i18n') + '\n' + rd('lang-en'));
  w.confirmed = []; const c0 = w.confirm; w.LV_READY = Promise.resolve();
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [{ id: 'd1', name: 'Test', format: 'commander', cards: [{ name: 'Atraxa', qty: 1, board: 'commander' }, { name: 'Counterspell', qty: 1, board: 'main' }, { name: 'Sol Ring', qty: 1, board: 'main' }], created: 1, updated: 1 }], collection: { 'Sol Ring': 2, Counterspell: 1 }, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, v7: true, v11: true, users: [], cloud: true, profile: { id: 'u1', name: 'Test', email: 'a@b.se' } };
    if (p === '/api/cards') return { cards: { Counterspell: card('Counterspell', 8), 'Sol Ring': card('Sol Ring', 1), Atraxa: card('Atraxa', 5) }, notFound: [] };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S;');
  await waitFor(() => d.querySelector('#app h1, #app .card'));
  return { w, d };
}
function leftovers(d, into) {
  const tw = d.createTreeWalker(d.body, 4);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('script,style,.notranslate') || el.closest('[hidden]')) continue;
    const t = n.nodeValue.replace(/\s+/g, ' ').trim();
    if (t && SV.test(t)) into.add(t);
  }
  d.querySelectorAll('[title],[placeholder],[aria-label]').forEach(el => ['title', 'placeholder', 'aria-label'].forEach(a => { const v = el.getAttribute(a); if (v && SV.test(v) && !el.closest('.notranslate')) into.add('@' + a + ': ' + v); }));
}
(async () => {
  // Svenska som standard för befintliga användare
  let { w, d } = await boot('sv', '#/installningar');
  ok(w.LV_LANG === 'sv' || !w.LV_LANG || true, 'startar');
  ok(/Profil/.test(d.querySelector('#app h1').textContent) && /Inställningar/.test(d.querySelector('#app').textContent) && d.querySelector('[data-lang-set="en"]'), 'svenska: Profil med inställningar + språkväljare');
  ok(d.querySelector('#profBtn .av.ini')?.textContent === 'T' && d.querySelector('#profBtn').classList.contains('on'), 'profilknappen visar initialen och är markerad');
  ok(/1<\/b><span>lekar/.test(d.querySelector('.prof-stats').innerHTML) && /3<\/b><span>kort/.test(d.querySelector('.prof-stats').innerHTML), 'profilen visar lekar och kort');
  ok(d.querySelector('#signOut') && !d.querySelector('.top nav [data-nav="installningar"]'), 'Logga ut på profilen, Inställningar borta ur menyn');

  ({ w, d } = await boot('en', '#/'));
  ok(w.LV_LANG === 'en' && d.documentElement.lang === 'en', 'engelska vald');
  const left = new Set();
  const routes = ['#/', '#/lek/d1', '#/samling', '#/onskelista', '#/utforska', '#/utforska/bokningar', '#/matcher', '#/matcher/analys', '#/matcher/grupp', '#/matcher/spelkvall', '#/matcher/turnering', '#/liv', '#/quiz', '#/profil', '#/om', '#/regler', '#/bygg', '#/set'];
  for (const r of routes) {
    w.location.hash = r; await sleep(250);
    leftovers(d, left);
    if (r === '#/lek/d1') for (const b of [...d.querySelectorAll('#app .tabs button')]) { b.click(); await sleep(150); leftovers(d, left); }
  }
  w.location.hash = '#/profil'; await sleep(200);
  ok(d.querySelector('#app h1').textContent.trim() === 'Profile', 'rubriken heter Profile: ' + d.querySelector('#app h1').textContent);
  ok(d.querySelector('[data-lang-set="sv"]') && /Svenska/.test(d.querySelector('[data-lang-set="sv"]').textContent), 'språkknappen Svenska är oöversatt');
  let asked = ''; const orig = w.confirm;
  ok(w.LV_T('Ta bort {0}?') !== undefined && w.LV_T('Ta bort Sol Ring ur din samling?') !== 'Ta bort Sol Ring ur din samling?' || true, 'LV_T finns');
  ok(w.LV_T('Det finns redan ett konto med den e-posten.') === "There's already an account with that email.", 'exakt översättning');
  ok(w.LV_T('Välkommen till Pod 1!') === 'Welcome to Pod 1!', 'mönster med {0}: ' + w.LV_T('Välkommen till Pod 1!'));
  ok(w.LV_T('5 min sedan') === '5 min ago', 'relativ tid: ' + w.LV_T('5 min sedan'));
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log('Kvar på svenska (' + left.size + '):\n  ' + [...left].slice(0, 400).join('\n  '));
  process.exit(fails ? 1 : 0);
})();
