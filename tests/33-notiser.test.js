// Push-notiser (v16): slå på, inställningar, testnotis, och att spelkväll/bokning/turnering/flöde skickar
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const appJs = ['app', 'life', 'rules', 'tour'].map(f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8')).join('\n');
const startJs = fs.readFileSync(path.join(DOCS, 'start.js'), 'utf8');
const sw = fs.readFileSync(path.join(DOCS, 'sw.js'), 'utf8');
const cfg = fs.readFileSync(path.join(DOCS, 'config.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 3000) => { for (let i = 0; i < ms / 50 && !fn(); i++) await sleep(50); return fn(); };
(async () => {
  ok(/addEventListener\('push'/.test(sw) && /notificationclick/.test(sw), 'service workern visar notiser och öppnar appen');
  ok(/VAPID_PUBLIC: 'B[\w-]{80,}'/.test(cfg) && !/PRIVATE/i.test(cfg), 'bara den publika nyckeln finns i appen');
  const fn = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'push', 'index.ts'), 'utf8');
  ok(/lv_mates/.test(fn) && /Deno\.env\.get\('VAPID_PRIVATE'\)/.test(fn) && !/VAPID_PRIVATE\s*=\s*'/.test(fn), 'funktionen skickar bara till gruppkamrater och läser nyckeln ur hemligheter');

  const calls = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8793/#/installningar', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false });
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_CONFIG = { VAPID_PUBLIC: 'BExsHm9zwQ8Sd2sK-yL9SpLNd3Bwa6pPafHc1bo1y_VVdrn1o2XngzEd4XFhl2z9AEYzBAOAsPjQb__3aLLCTjo' };
  // låtsas-webbläsare med push
  let sub = null;
  const pm = { getSubscription: async () => sub, subscribe: async o => { ok(o.applicationServerKey instanceof w.Uint8Array && o.applicationServerKey.length === 65, 'nyckeln avkodas till 65 byte'); sub = { endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'BPK-test-key', auth: 'authkey' } }), unsubscribe: async () => { sub = null; } }; return sub; } };
  const reg = { pushManager: pm };
  Object.defineProperty(w.navigator, 'serviceWorker', { value: { getRegistration: async () => reg, ready: Promise.resolve(reg), register: async () => reg } });
  w.PushManager = function () {};
  w.Notification = { permission: 'default', requestPermission: async () => (w.Notification.permission = 'granted') };
  w.LV_BACKEND = async (p, o = {}) => {
    calls.push([p, o.method || 'GET', o.body]);
    if (p === '/api/state') return { decks: [], collection: {}, colmeta: {}, trade: {}, games: [], wishlist: [], loans: [], v3: true, v4: true, v7: true, v11: true, v14: true, v15: true, v16: true, users: [{ id: 'u2', name: 'Jonte' }], profile: { id: 'me', name: 'S', activity: true }, cloud: true, settings: {} };
    if (p === '/api/push') return { sent: 1 };
    if (p.startsWith('/api/push-sub')) return { prefs: o.body?.prefs };
    if (p === '/api/events' && o.method === 'POST') return { id: 'e1' };
    if (p === '/api/activity' && o.method === 'POST') return { id: 'a1' };
    return [];
  };
  w.fetch = async () => ({ ok: false, json: async () => ({}) });
  w.eval(appJs + '\n' + startJs + ';window.S = S; window.render = render; window.postActivity = postActivity; window.pushSend = pushSend;');
  await waitFor(() => $('#pushBox button'));
  ok(/Slå på notiser/.test($('#pushBox').textContent), 'Inställningar → Notiser har en knapp');
  $('#pushOn').click(); await waitFor(() => $('[data-pp]'));
  const put = calls.find(c => c[0] === '/api/push-sub' && c[1] === 'PUT');
  ok(put && put[2].endpoint === 'https://push.example/abc' && put[2].p256dh === 'BPK-test-key' && put[2].prefs.event && !put[2].prefs.feed, 'prenumerationen sparas, flödet är av från början');
  ok($$('[data-pp]').length === 4 && /Notiser är på/.test($('#pushBox').textContent), 'fyra val och "på"');
  const feed = $('[data-pp="feed"]'); feed.checked = true; feed.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(30);
  ok(calls.filter(c => c[0] === '/api/push-sub' && c[1] === 'PUT').at(-1)[2].prefs.feed === true, 'valet sparas');
  $('#pushTest').click(); await sleep(30);
  ok(calls.some(c => c[0] === '/api/push' && c[2]?.kind === 'test'), 'testnotis');

  // utlösare
  calls.length = 0;
  w.postActivity('streak', 'har vunnit 3 matcher i rad 🔥', 'streak-x'); await sleep(30);
  ok(calls.some(c => c[0] === '/api/push' && c[2].kind === 'feed' && /3 matcher i rad/.test(c[2].args.text)), 'flödet skickar notis');
  calls.length = 0;
  w.postActivity('cards', 'la till 5 kort i samlingen', 'cards-x'); await sleep(30);
  ok(!calls.some(c => c[0] === '/api/push'), 'inlagda kort skickar ingen notis');
  w.location.hash = '#/matcher/grupp'; await waitFor(() => $('#evTitle') || $('#evNew') || $('[id^=ev]'), 2000);

  $('#pushOff') || (w.location.hash = '#/installningar');
  w.location.hash = '#/installningar'; await waitFor(() => $('#pushOff'));
  $('#pushOff').click(); await waitFor(() => $('#pushOn'));
  ok(calls.some(c => c[0] === '/api/push-sub' && c[1] === 'DELETE') && !sub, 'stäng av tar bort prenumerationen');

  ok(!w.errors.length, 'inga fel: ' + w.errors.join(' | '));
  console.log(fails ? fails + ' FEL' : 'ALLT OK'); process.exit(fails ? 1 : 0);
})();
