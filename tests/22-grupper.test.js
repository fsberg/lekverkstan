// Testar: grupper under Inställningar, Hitta kort borta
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
const waitFor = async (fn, ms = 4000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.confirm = () => true; w.prompt = () => 'Nytt namn';
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_READY = Promise.resolve();
  const groups = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Lekverkstan', owner: 'me', code: 'AB12-CD34', mine: true,
    members: [{ id: 'me', name: 'Stefan', me: true, owner: true }, { id: 'o', name: 'Oskar' }, { id: 'j', name: 'Jonte' }] }];
  const calls = [];
  w.LV_BACKEND = async (path, o = {}) => {
    calls.push((o.method || 'GET') + ' ' + path + (o.body ? ' ' + JSON.stringify(o.body) : ''));
    if (path === '/api/state') return { decks: [{ id: 'd1', name: 'Test', format: 'commander', cards: [], created: 1, updated: 1 }], collection: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, v7: true, v11: true, users: [], colmeta: {}, profile: { name: 'Stefan', email: 'x@y' }, cloud: true, settings: {} };
    if (path === '/api/groups' && !o.method) return groups;
    if (path === '/api/groups/join') { if (o.body.code !== 'ZZZZ-1111') throw new Error('Ingen grupp har den koden'); groups.push({ id: '22222222-2222-4222-8222-222222222222', name: 'Testarna', owner: 'x', code: '', mine: false, members: [{ id: 'x', name: 'Kalle', owner: true }, { id: 'me', name: 'Stefan', me: true }] }); return { id: 'x' }; }
    if (path === '/api/groups/11111111-1111-4111-8111-111111111111/kick') { groups[0].members = groups[0].members.filter(m => m.id !== o.body.user); return { ok: true }; }
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S;');
  await sleep(300);
  w.location.hash = '#/lek/d1'; await waitFor(() => $('.tabs'));
  ok($('.tabs') && !$$('.tabs button').some(b => /Hitta kort/.test(b.textContent)), 'Hitta kort finns inte bland flikarna: ' + $$('.tabs button').map(b => b.textContent).join(','));
  w.location.hash = '#/matcher/grupp'; await waitFor(() => $('[data-grp]'));
  ok($('[data-grp]') && /Lekverkstan/.test($('#groups').textContent) && /AB12-CD34/.test($('#groups').textContent), 'gruppen visas med kod');
  ok(/Oskar/.test($('#groups').textContent) && $$('[data-gkick]').length === 2, 'medlemmar + ta bort-knappar för de andra');
  $('[data-gkick="o"]').click(); await waitFor(() => !/Oskar/.test($('#groups').textContent));
  ok(!/Oskar/.test($('#groups').textContent), 'Oskar borttagen');
  $('#gJoin').value = 'fel'; $('#gJoinGo').click(); await sleep(100);
  ok(groups.length === 1, 'fel kod ger inget');
  $('#gJoin').value = 'ZZZZ-1111'; $('#gJoinGo').click(); await waitFor(() => /Testarna/.test($('#groups').textContent));
  ok(/Testarna/.test($('#groups').textContent) && /Lämna spelgruppen/.test($('#groups').textContent), 'gått med i Testarna, kan lämna');
  ok(calls.filter(c => c.startsWith('GET /api/state')).length >= 2, 'användarlistan hämtas om');
  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
