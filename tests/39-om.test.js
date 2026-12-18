// Om-sidan (integritet, Wizards Fan Content Policy, stöd-länk) och Radera mitt konto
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
async function boot(donate, hash) {
  const calls = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/' + hash, runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_CONFIG = { DONATE_URL: donate };
  w.LV_BACKEND = async (p, o = {}) => {
    calls.push([p, o.method]);
    if (p === '/api/state') return { decks: [], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, cloud: true, profile: { id: 'u1', name: 'Test', email: 'a@b.se' } };
    if (p === '/api/cards') return { cards: {}, notFound: [] };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S;');
  for (let i = 0; i < 60 && !d.querySelector('#app h1'); i++) await sleep(50);
  return { w, d, calls };
}
(async () => {
  let { w, d, calls } = await boot('', '#/om');
  const txt = d.querySelector('#app').textContent;
  ok(/Om Manakeep/.test(txt) && /unofficial Fan Content permitted under the Fan Content Policy/.test(txt) && /©Wizards of the Coast LLC/.test(txt), 'Om-sidan har Wizards-texten');
  ok(/Supabase/.test(txt) && /Irland/.test(txt) && /Scryfall/.test(txt), 'integritetstexten nämner var datan ligger och tjänsterna');
  ok(!/Stöd Manakeep/.test(txt), 'ingen stöd-knapp utan länk');
  w.location.hash = '#/installningar'; await sleep(100);
  ok(d.querySelector('a[href="#/om"]') && d.querySelector('#delMe'), 'inställningar länkar till Om och har Radera mitt konto');
  // fel e-post → inget raderas
  w.prompt = () => 'fel@x.se';
  d.querySelector('#delMe').click(); await sleep(50);
  ok(!calls.some(c => c[0] === '/api/account'), 'fel e-post raderar inget');
  let reloaded = false; w.alert = () => {};
  w.prompt = () => ' A@B.se ';
  w.localStorage.setItem('lv-theme', '"dark"'); w.localStorage.setItem('annat', '1');
  try { w.location.reload = () => { reloaded = true; }; } catch {}
  d.querySelector('#delMe').click(); await sleep(50);
  ok(calls.some(c => c[0] === '/api/account' && c[1] === 'DELETE'), 'rätt e-post skickar DELETE /api/account');
  ok(w.localStorage.getItem('lv-theme') == null && w.localStorage.getItem('annat') === '1', 'bara appens lagring rensas');
  ok(!w.errors.length, 'inga fel ' + w.errors.join('; '));
  ({ w, d } = await boot('https://ko-fi.com/test', '#/om'));
  ok(d.querySelector('a[href="https://ko-fi.com/test"]'), 'stöd-knappen visas när länken finns');
  ({ w, d } = await boot('javascript:alert(1)', '#/om'));
  ok(!/Stöd Manakeep/.test(d.querySelector('#app').textContent), 'ogiltig länk visas inte');
  // backend: radering anropar lv_delete_me
  const src = fs.readFileSync(path.join(DOCS, 'backend.js'), 'utf8');
  ok(/p === '\/api\/account' && m === 'DELETE'[\s\S]{0,80}rpc\('lv_delete_me'\)/.test(src), 'backend anropar lv_delete_me');
  process.exit(fails ? 1 : 0);
})();
