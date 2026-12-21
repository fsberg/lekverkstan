// Kom igång-listan för nya användare, spelgruppssidan utan grupp och märken på profilen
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
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const groups = [], puts = [];
  w.LV_BACKEND = async (p, o = {}) => {
    if (p === '/api/state') return { decks: [], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], settings: {}, v3: true, v7: true, v11: true, v12: true, users: [], cloud: true, profile: { id: 'u9', name: '', email: 'ny@x.se' } };
    if (p === '/api/cards') return { cards: {}, notFound: [] };
    if (p === '/api/groups' && !o.method) return groups;
    if (p === '/api/groups' && o.method === 'POST') { groups.push({ id: 'g1', name: o.body.name, owner: 'u9', code: 'AB12-CD34', mine: true, members: [{ id: 'u9', name: 'Nisse', me: true, owner: true }] }); return groups[0]; }
    if (p === '/api/profile') { puts.push(o.body); return {}; }
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + rd('start') + ';window.S = S;');
  await waitFor(() => $('.onboard'));
  ok($('.onboard') && /0 av 4 klart/.test($('.onboard').textContent), 'Kom igång visas med 4 steg');
  ok($('#modal').hidden, 'ingen namn-popup vid start');
  $('#obName').value = 'Nisse'; $('#obNameOk').click();
  await waitFor(() => /1 av 4 klart/.test($('.onboard')?.textContent || ''));
  ok(puts[0]?.name === 'Nisse' && /1 av 4 klart/.test($('.onboard').textContent) && $('[data-ob="deck"]'), 'namnet sparas och nästa steg är en lek');
  ok($('#profBtn .av.ini')?.textContent === 'N', 'profilknappen visar initialen');

  w.location.hash = '#/matcher/grupp'; await waitFor(() => $('#gNew'));
  const txt = $('#app').textContent;
  ok(/Spela med kompisarna/.test(txt) && !/Topplista/.test(txt) && !/Spelkvällar/.test(txt) && !/Märken/.test(txt), 'utan grupp: bara förklaring och skapa/gå med');
  $('#gName').value = 'Torsdagsgänget'; $('#gNew').click();
  await waitFor(() => /Spelkvällar/.test($('#app').textContent));
  ok(/Spelkvällar/.test($('#app').textContent) && /Topplista/.test($('#app').textContent), 'med grupp: hela sidan visas');

  w.location.hash = '#/profil'; await waitFor(() => $('#prof-badges'));
  ok($('#prof-badges') && $('#prof-badges').tagName === 'DETAILS' && !$('#prof-badges').open, 'märken på profilen, hopfällda');
  $('[data-jump="prof-badges"]').click();
  ok($('#prof-badges').open, 'märkes-siffran öppnar märkena');

  w.location.hash = '#/'; await sleep(200);
  ok(/2 av 4 klart/.test($('.onboard')?.textContent || ''), 'spelgruppen räknas som klar');
  ok(/Nyheter/.test($('#app').textContent) && $('.bottom-nav [data-nav="hem"]').classList.contains('on') && $('.home-links a[href="#/lekar"]'), 'Hem: nyheter och genvägar');
  ok(!$('[data-nav=hem] .badge'), 'nyhetsmärket försvinner när man sett startsidan');
  $('#obHide').click(); await sleep(50);
  ok(!$('.onboard') && w.localStorage.getItem('lv-onboard') === 'done', 'Dölj tar bort listan');
  w.location.hash = '#/lekar'; await sleep(150);
  ok($$count(d, '#app a[href="#/bygg"]') === 1 && $('#newDeck') && /Mina lekar/.test($('#app h1').textContent), 'Lekar på egen sida, Bygg från samlingen en gång');
  // menyerna: Kompisar samlar spelgrupp, publika lekar och byten; Spela har bara spelandet
  ok($('.top nav [data-nav="kompisar"]') && !$('.top nav [data-nav="utforska"]') && $('.bottom-nav [data-nav="kompisar"]') && !$('.bottom-nav [data-nav="set"]'), 'Kompisar i menyerna, Set ur flikraden');
  w.location.hash = '#/utforska/forslag'; await sleep(150);
  ok(/Community/.test($('#app h1').textContent) && /^(Flöde\|)?Spelgrupp\|Lekar\|Byten(\|Spelare)?$/.test([...d.querySelectorAll('#app .tabs a')].map(a => a.textContent.trim()).join('|')) && $('.subtabs a.on')?.textContent === 'Förslag', 'Community-flikar med Byten-underflikar');
  ok($('.bottom-nav [data-nav="kompisar"]').classList.contains('on'), 'Community markerad i flikraden');
  w.location.hash = '#/liv'; await sleep(150);
  ok([...d.querySelectorAll('#app .tabs a')].map(a => a.textContent.trim()).join('|') === 'Livräknare|Matcher|Turnering', 'Spela: Livräknare, Matcher, Turnering');
  w.location.hash = '#/matcher'; await sleep(150);
  ok($('details.glog') && $('details.glog').open, 'utan matcher är logga-formuläret öppet');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  process.exit(fails ? 1 : 0);
})();
function $$count(d, s) { return d.querySelectorAll(s).length; }
