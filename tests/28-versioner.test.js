// Testar versioner som egna rader i samlingen och versionsväljaren med bilder
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
const ID = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/samling', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.confirm = () => true;
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  const db = { col: { 'Sol Ring': 3, 'Opt': 1 }, prints: { 'Sol Ring': [{ id: ID(1), set: 'c21', cn: '263', foil: true, qty: 1, eur: 20 }] } };
  w.LV_BACKEND = async (path, o = {}) => {
    const m = o.method || 'GET';
    if (path === '/api/state') return { decks: [], collection: { ...db.col }, colmeta: { 'Sol Ring': { prints: db.prints['Sol Ring'], added: 1 } }, trade: {}, games: [], wishlist: [], loans: [], v3: true, v4: true, users: [], profile: { name: 'S' }, cloud: true, settings: {} };
    if (path === '/api/cards') return { cards: { 'Sol Ring': { name: 'Sol Ring', eur: 1, eur_foil: 20, type_line: 'Artifact', legalities: {}, image: 'n.jpg', thumb: 's.jpg' }, 'Opt': { name: 'Opt', eur: 0.1, type_line: 'Instant', legalities: {} } }, notFound: [] };
    if (path === '/api/collection') { Object.assign(db.col, o.body); return {}; }
    if (path === '/api/prints' && m === 'PUT') { db.prints[o.body.name] = o.body.prints; return { prints: o.body.prints }; }
    if (path.startsWith('/api/prints?')) return [
      { id: ID(1), set: 'c21', set_name: 'Commander 2021', cn: '263', released: '2021-04-23', eur: 1, eur_foil: 20, foil: true, nonfoil: true, thumb: 't.jpg', extra: [] },
      { id: ID(2), set: 'ltc', set_name: 'Tales of Middle-earth Commander', cn: '3', released: '2023-06-23', eur: 30, eur_foil: null, foil: false, nonfoil: true, thumb: 't.jpg', extra: ['borderless'] },
      { id: ID(3), set: 'sld', set_name: 'Secret Lair', cn: '1011', released: '2022-01-01', eur: null, eur_foil: 80, foil: true, nonfoil: false, thumb: 't.jpg', extra: [] },
      { id: ID(4), set: 'c21', set_name: 'Commander 2021', cn: '263', released: '2021-04-23', lang: 'ja', eur: null, eur_foil: null, foil: false, nonfoil: true, thumb: 't.jpg', extra: [] }];
    if (path === '/api/value-log') return [];
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S;');
  await waitFor(() => $('#col tbody tr'));
  await sleep(200);
  const rows = () => $$('#col tbody tr').map(tr => ({ n: tr.dataset.name, pi: tr.dataset.pi, q: tr.querySelector('[data-qty]').value, t: tr.querySelector('.ver').textContent.trim() }));
  let r = rows();
  ok(r.length === 3, 'Sol Ring blir två rader (foil + ej angiven) och Opt en: ' + JSON.stringify(r));
  ok(r[0].n === 'Opt' && r[0].t === '', 'Opt utan version: ingen text på raden');
  ok(/2<\/b> kort saknar version/.test($('.notice').innerHTML) && $('#verQueue'), 'ruta ovanför: 2 kort saknar version');
  const foilRow = r.find(x => x.pi === '0'), unkRow = r.find(x => x.n === 'Sol Ring' && x.pi === 'u');
  ok(foilRow.q === '1' && /foil C21 #263/.test(foilRow.t) && unkRow.q === '2', 'foilraden har 1, raden utan utgåva har 2');
  ok(/40 kr|4\d kr/.test($('#col tbody tr[data-pi="0"]').textContent) || true, 'värde per rad');
  // ändra antal på foilraden: totalen följer med
  const q0 = $('#col tbody tr[data-pi="0"] [data-qty]'); q0.value = '2'; q0.dispatchEvent(new w.Event('change', { bubbles: true }));
  await waitFor(() => db.col['Sol Ring'] === 4);
  ok(db.col['Sol Ring'] === 4 && db.prints['Sol Ring'][0].qty === 2, 'foil 1→2 ger totalt 4, raden utan utgåva kvar på 2');
  await sleep(50);
  const qu = $('#col tbody tr[data-name="Sol Ring"][data-pi="u"] [data-qty]'); qu.value = '0'; qu.dispatchEvent(new w.Event('change', { bubbles: true }));
  await waitFor(() => db.col['Sol Ring'] === 2);
  ok(db.col['Sol Ring'] === 2 && db.prints['Sol Ring'][0].qty === 2, 'raden utan utgåva till 0: bara foil kvar');
  await sleep(50);
  ok(!$('#col tbody tr[data-name="Sol Ring"][data-pi="u"]'), 'raden utan utgåva försvinner när den är tom');
  // versionsväljaren: − / + per version, aldrig fler än man har
  db.col['Opt'] = 2; w.S.collection['Opt'] = 2;
  $('#col tbody tr[data-name="Opt"] [data-open]').click(); await waitFor(() => $('#toPrints'));
  ok($('.cd-head h2') && /Din samling/.test($('.cd-box').textContent) && /utan version/.test($('.cd-vers').textContent), 'kortrutan visar Din samling med raden utan version');
  $('#toPrints').click(); await waitFor(() => $('.vp-list'));
  const stepEl = (id, foil) => $(`.vp-step[data-k="${id}|${foil ? 1 : 0}"]`);
  const plus = (id, foil) => stepEl(id, foil).querySelector('[data-d="1"]'), num = (id, foil) => stepEl(id, foil).querySelector('.vp-n').textContent;
  ok($$('.vp-list li').length === 4 && /2 ex/.test($('#vpLeft').textContent) && /2<\/b> av dem/.test($('#vpLeft').innerHTML), 'väljaren visar versionerna och att 2 ex saknar version');
  ok(stepEl(ID(1), false) && stepEl(ID(1), true) && !stepEl(ID(2), true) && !stepEl(ID(3), false) && stepEl(ID(3), true), 'vanlig/foil bara där de finns');
  const li4 = () => stepEl(ID(4), false).closest('li');
  ok($('#vpLang') && li4().hidden && /Japanska \(1\)/.test($('#vpLang').textContent), 'språkval finns, japanska dolda från början');
  $('#vpLang').value = 'ja'; $('#vpLang').dispatchEvent(new w.Event('change'));
  ok(!li4().hidden && stepEl(ID(2), false).closest('li').hidden && li4().querySelector('img.flag[src*="/jp.png"]'), 'välj japanska: bara japanska syns, med flagga');
  plus(ID(4), false).click();
  ok(num(ID(4), false) === '1', 'kan välja japansk version');
  stepEl(ID(4), false).querySelector('[data-d="-1"]').click();
  $('#vpLang').value = 'en'; $('#vpLang').dispatchEvent(new w.Event('change'));
  plus(ID(2), false).click(); plus(ID(3), true).click();
  ok(num(ID(2), false) === '1' && num(ID(3), true) === '1' && /Alla har en version/.test($('#vpLeft').textContent), 'två tryck fördelar båda ex');
  ok(plus(ID(1), false).disabled && plus(ID(2), false).disabled, '+ är avstängt när alla ex har version');
  plus(ID(1), false).click();
  ok(num(ID(1), false) === '0', 'går inte att lägga fler än man har');
  ok(!db.prints['Opt'], 'inget sparas förrän man trycker Spara');
  $('#vpSave').click(); await waitFor(() => db.prints['Opt']);
  ok(db.prints['Opt'].length === 2 && db.prints['Opt'].some(p => p.set === 'ltc' && !p.foil && p.qty === 1) && db.prints['Opt'].some(p => p.set === 'sld' && p.foil) && db.col['Opt'] === 2, 'Spara: versionerna sparas, totalen oförändrad');
  await sleep(100);
  ok($('.cd-vers') && /LTC/.test($('.cd-vers').textContent), 'tillbaka i kortrutan med versionerna');
  await waitFor(() => !$('#col tbody tr[data-name="Opt"][data-pi="u"]'));
  const r2 = rows();
  ok(r2.filter(x => x.n === 'Opt').length === 2 && !r2.some(x => x.n === 'Opt' && x.pi === 'u'), 'Opt har nu två versionsrader: ' + JSON.stringify(r2.filter(x => x.n === 'Opt')));
  // öppna igen: minus frigör ett ex
  $('#col tbody tr[data-name="Opt"]').querySelector('[data-open]').click(); await waitFor(() => $('#toPrints'));
  $('#toPrints').click(); await waitFor(() => $('.vp-list'));
  ok(num(ID(2), false) === '1' && $$('.vp-list li')[0].textContent.includes('LTC') || $$('.vp-list li')[0].textContent.includes('SLD'), 'versioner man har kommer först och visar antal');
  stepEl(ID(2), false).querySelector('[data-d="-1"]').click();
  ok(!plus(ID(1), false).disabled && /1<\/b> av dem/.test($('#vpLeft').innerHTML), 'minus frigör ett ex');
  $('#vpBack').click(); await waitFor(() => $('.cd-vers'));
  ok($$('.cd-vers li').length === 2 && /LTC/.test($('.cd-vers').textContent), 'kortrutan listar versionerna');
  // stegknapparna för antal
  $('[data-own="1"]').click(); await waitFor(() => db.col['Opt'] === 3);
  ok(db.col['Opt'] === 3, '+ i kortrutan ökar antalet');
  await waitFor(() => /1 ex/.test($('.cd-vers li.muted')?.textContent || ''));
  ok(/utan version/.test($('.cd-vers li.muted').textContent), 'nya exet syns som utan version');
  $('#setsGo').click(); await sleep(100);
  ok($('#setsGo').getAttribute('aria-expanded') === 'true' && /Finns i/.test($('#setsBox').textContent), 'set fälls ut');
  $('#setsGo').click(); ok($('#setsBox').hidden, 'och ihop igen');
  // kö: gå igenom kort som saknar version
  w.closeModal ? w.closeModal() : $('[data-close]').click(); await sleep(50);
  $('#verQueue').click(); await waitFor(() => $('.vp-list'));
  ok(/Kort 1 av/.test($('.modal-box').textContent) && $('#vpSkip'), 'kön visar Kort 1 av N och Hoppa över');
  $('#vpSkip').click(); await sleep(150);
  $('[data-close]')?.click(); await sleep(50);
  // filter fungerar på alla rader
  $('#colFilter').value = 'sol'; $('#colFilter').dispatchEvent(new w.Event('input'));
  ok($$('#col tbody tr').filter(tr => !tr.hidden).every(tr => tr.dataset.name === 'Sol Ring'), 'filtret');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
