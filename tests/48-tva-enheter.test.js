// Två enheter mot samma databas (riktiga app.js + backend.js, låtsas-Supabase): inget får skrivas över eller tappas.
// Även: befälhavarregler, datum efter midnatt, säkerhetskopia med anteckningar, utloggning med notiser.
process.env.TZ = 'Europe/Stockholm';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const rd = f => fs.readFileSync(path.join(DOCS, f + '.js'), 'utf8');
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8').replace(/<script src=[^>]*><\/script>/g, '');
const backend = rd('backend').replace('await loadSupabase()', 'window.FAKE_SB');
const appJs = ['app', 'life', 'rules', 'tour', 'start'].map(rd).join('\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
const waitFor = async (fn, ms = 6000) => { for (let i = 0; i < ms / 20 && !fn(); i++) await sleep(20); return fn(); };
const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
// jsonb sorterar om fälten: kort nyckel först
const jsonb = x => Array.isArray(x) ? x.map(jsonb) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, jsonb(x[k])])) : x;

function makeDb() {
  let tick = 0, ids = 0;
  const now = () => `2026-12-22T10:00:${String(Math.floor(tick / 1000) % 60).padStart(2, '0')}.${String(++tick % 1000).padStart(3, '0')}123+00:00`;
  const t = { lv_decks: [], lv_collection: [], lv_games: [], lv_profiles: [{ user_id: U, display_name: 'Test', share_games: false, share_wants: false, share_activity: false, community: false }], lv_deck_notes: [], lv_push_subs: [], lv_value_log: [], lv_wishlist: [], lv_loans: [] };
  const db = { t, delay: () => 0, dropReply: 0, writes: 0, log: [] };
  db.addDeck = d => { const r = { id: `dddddddd-0000-4000-8000-${String(++ids).padStart(12, '0')}`, owner: U, name: 'Lek', format: 'modern', notes: '', cards: [], versions: [], log: [], public: false, built: false, cover: null, created: now(), updated: now(), ...jsonb(d) }; t.lv_decks.push(r); return r; };
  db.from = table => {
    const q = { op: 'select', f: [], body: null, ret: false, one: 0 };
    const run = async () => {
      await sleep(db.delay());
      if (db.missing?.includes(table)) return { data: null, error: { message: 'relation does not exist' } };
      const rows = t[table] || (t[table] = []);
      const hit = r => q.f.every(([k, v]) => r[k] === v);
      let out;
      if (q.op === 'select') out = q.lim === 0 ? [] : rows.filter(hit);
      else if (q.op === 'update') { out = rows.filter(hit); for (const r of out) { Object.assign(r, jsonb(q.body)); if (table === 'lv_decks') r.updated = now(); db.writes++; } db.log.push([table, 'update', out.length]); }
      else if (q.op === 'delete') { out = rows.filter(hit); t[table] = rows.filter(r => !hit(r)); db.log.push([table, 'delete', out.length]); }
      else {
        out = (Array.isArray(q.body) ? q.body : [q.body]).map(b => {
          if (table === 'lv_decks') return db.addDeck(b);
          const r = { id: `eeeeeeee-0000-4000-8000-${String(++ids).padStart(12, '0')}`, owner: U, created: now(), ...jsonb(b) }; rows.push(r); return r;
        }); db.log.push([table, q.op, out.length, clone(q.body)]);
      }
      out = clone(out);
      if (q.op === 'update' && db.dropReply > 0) { db.dropReply--; return { data: null, error: { message: 'Failed to fetch' } }; }
      if (q.one) { if (!out.length && q.one === 1) return { data: null, error: { message: 'no rows' } }; return { data: out[0] ?? null, error: null }; }
      return { data: q.op === 'select' || q.ret ? out : null, error: null };
    };
    const p = {
      select() { if (q.op !== 'select') q.ret = true; return p; }, insert(b) { q.op = 'insert'; q.body = b; return p; }, upsert(b) { q.op = 'upsert'; q.body = b; return p; },
      update(b) { q.op = 'update'; q.body = clone(b); return p; }, delete() { q.op = 'delete'; return p; },
      eq(k, v) { q.f.push([k, v]); return p; }, limit(n) { q.lim = n; return p; }, single() { q.one = 1; return p; }, maybeSingle() { q.one = 2; return p; },
      then(a, b) { return run().then(a, b); },
    };
    for (const k of ['order', 'gt', 'neq', 'in', 'range']) p[k] = () => p;
    return p;
  };
  return db;
}
const CARD = (name, type, extra = {}) => ({ object: 'card', name, type_line: type, colors: [], color_identity: [], legalities: { commander: 'legal', modern: 'legal' }, cmc: 1, oracle_text: '', prices: { eur: '1' }, ...extra });
async function device(db, hash = '#/lekar') {
  const dom = new JSDOM(html, { url: 'https://manakeep.se/' + hash, runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window; w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false }); w.confirm = () => true; w.alert = () => {};
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_CONFIG = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
  w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: [], not_found: [] }) });
  const auth = { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: { id: U, email: 't@x.se' } } } }), getUser: async () => ({ data: { user: { id: U, email: 't@x.se' } } }), signOut: async () => { w.signedOut = true; } };
  w.FAKE_SB = { createClient: () => ({ auth, from: db.from, rpc: async () => ({ data: [], error: null }), realtime: { setAuth() {} }, functions: { invoke: async () => ({ data: {} }) }, channel: () => ({ on() {}, subscribe() {} }) }) };
  w.eval(backend); w.eval(appJs + ';window.T = { S, saveDeckSoon, canCommand, localDay, backupData, downloadBackup, restorePlan, runRestore, addToDeck, api };');
  await waitFor(() => w.T.S.cloud); await sleep(30);
  return w;
}
const q = (deck, name, board = 'main') => deck.cards.filter(c => c.name === name && c.board === board).reduce((a, c) => a + c.qty, 0);
const idle = async () => { await sleep(420); for (let i = 0; i < 3; i++) await sleep(30); };

(async () => {
  const C = (name, qty = 1, board = 'main', x = {}) => ({ name, qty, board, ...x });
  let db = makeDb();
  const A0 = db.addDeck({ name: 'A', cards: [C('Bolt', 4), C('Guide', 2), C('Shock', 1)] }), B0 = db.addDeck({ name: 'B', cards: [C('Opt', 4)] });
  const row = id => db.t.lv_decks.find(d => d.id === id);
  let pc = await device(db), mob = await device(db);
  const dk = (w, id) => w.T.S.decks.find(d => d.id === id);
  const set = (w, id, name, n) => { const d = dk(w, id), c = d.cards.find(x => x.name === name); if (!n) d.cards = d.cards.filter(x => x !== c); else if (c) c.qty = n; else d.cards.push({ name, qty: n, board: 'main' }); w.T.saveDeckSoon(d); };

  // 0. start: alla delar är på, och en gammal databas stänger bara av det som saknas
  const st = await pc.T.api('/api/state');
  ok(['v3', 'v4', 'v6', 'v7', 'v8', 'v10', 'v11', 'v12', 'v13', 'v14', 'v15', 'v16', 'v17', 'v20'].every(k => st[k] === true), 'full databas: alla delar är påslagna');
  { const od = makeDb(); od.missing = ['lv_posts', 'lv_tournaments', 'lv_push_subs']; const x = await device(od), s = x.T.S;
    ok(s.v12 && !s.v13 && s.v15 && !s.v16 && s.v17 && !s.v20, 'saknade tabeller stänger bara av sin egen del'); x.close();
    const td = makeDb(); td.delay = () => 30; const y = await device(td); const t0 = Date.now(); await y.T.api('/api/state'); const ms = Date.now() - t0;
    ok(ms < 150, `läget läses i en omgång (${ms} ms med 30 ms per fråga)`); y.close(); }

  // 1. två lekar i snabb följd
  set(pc, A0.id, 'Bolt', 3); set(pc, B0.id, 'Opt', 2); await idle();
  ok(q(row(A0.id), 'Bolt') === 3 && q(row(B0.id), 'Opt') === 2, 'två lekar inom 350 ms: båda sparas');

  // 2. mobilen har legat öppen sedan innan: dess ändring får inte skriva över datorns
  set(pc, A0.id, 'Ragavan', 4); set(pc, A0.id, 'Shock', 0); dk(pc, A0.id).notes = 'från datorn'; await idle();
  set(mob, A0.id, 'Guide', 4); await idle();
  let r = row(A0.id);
  ok(q(r, 'Ragavan') === 4 && q(r, 'Guide') === 4 && q(r, 'Shock') === 0 && q(r, 'Bolt') === 3 && r.notes === 'från datorn', 'gammal flik: båda enheternas ändringar finns kvar');
  const m = dk(mob, A0.id);
  ok(q(m, 'Ragavan') === 4 && q(m, 'Shock') === 0 && m.notes === 'från datorn' && /ihopslagna/.test(mob.document.querySelector('#toast').textContent), 'mobilen visar det ihopslagna läget och säger till');
  ok(!(m.log || []).some(e => e.c.Ragavan < 0) && r.log[0].c.Ragavan === 4 && r.log[0].c.Guide === 2 && r.log.length === 1, 'ändringsloggen räknar inte den andra enhetens kort som mina');
  set(mob, A0.id, 'Bolt', 1); await idle(); set(pc, A0.id, 'Bolt', 2); await idle();
  ok(q(row(A0.id), 'Bolt') === 2 && q(row(A0.id), 'Guide') === 4 && q(row(A0.id), 'Ragavan') === 4, 'samma kort på båda: den senaste gäller, resten orört');

  // 3. svaret tappas på vägen: ändringen läggs inte på två gånger
  db.dropReply = 1; set(pc, B0.id, 'Opt', 3); await idle();
  set(pc, B0.id, 'Opt', 4); await idle();
  ok(q(row(B0.id), 'Opt') === 4 && row(B0.id).cards.length === 1, 'tappat svar: inget räknas dubbelt');

  // 4. bara kryssrutan Ihopbyggd från en gammal flik
  set(pc, B0.id, 'Brainstorm', 2); await idle();
  await mob.T.api('/api/decks/' + B0.id, { method: 'PUT', body: { built: true } });
  ok(row(B0.id).built === true && q(row(B0.id), 'Brainstorm') === 2 && q(dk(mob, B0.id), 'Brainstorm') === 2, 'Ihopbyggd från gammal flik: korten är kvar');
  // flera sparningar i kö när en krock upptäcks
  set(pc, B0.id, 'Ponder', 1); await idle();
  db.delay = () => 40;
  { const d = dk(mob, B0.id); d.cards.push(C('Duress', 1)); const p1 = mob.T.api('/api/decks/' + d.id, { method: 'PUT', body: d }); d.cards.push(C('Consider', 1)); const p2 = mob.T.api('/api/decks/' + d.id, { method: 'PUT', body: d }); await p1; await p2; }
  db.delay = () => 0;
  ok(['Ponder', 'Duress', 'Consider', 'Brainstorm'].every(n => q(row(B0.id), n) > 0 && q(dk(mob, B0.id), n) > 0), 'sparningar i kö vid en krock: alla kort finns kvar');

  // 5. appen läggs undan direkt efter ändringen
  { const before = db.writes; set(pc, B0.id, 'Opt', 1); pc.dispatchEvent(new pc.Event('pagehide')); await sleep(40);
    ok(db.writes === before + 1 && q(row(B0.id), 'Opt') === 1, 'stängs appen sparas ändringen direkt'); await idle(); ok(db.writes === before + 1, 'och bara en gång'); }

  // 6. borttagen på en annan enhet
  await pc.T.api('/api/decks/' + B0.id, { method: 'DELETE' });
  let err = ''; await mob.T.api('/api/decks/' + B0.id, { method: 'PUT', body: { built: false } }).catch(e => { err = e.message; });
  ok(/finns inte längre/.test(err) && !row(B0.id), 'borttagen lek: tydligt fel, och den kommer inte tillbaka');

  // 7. slump: tre enheter ändrar olika kort med olika fördröjning. Allt ska finnas kvar och alla ska till slut visa samma sak
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 6; round++) {
    db = makeDb(); const D = db.addDeck({ cards: Array.from({ length: 12 }, (_, i) => C('K' + i, 2)) });
    const dev = [await device(db), await device(db), await device(db)], want = {};
    for (let i = 0; i < 12; i++) want['K' + i] = 2;
    db.delay = () => rnd() * 60;
    for (let k = 0; k < 18; k++) {
      const n = Math.floor(rnd() * 3), i = n + 3 * Math.floor(rnd() * 6), v = Math.floor(rnd() * 5); // varje enhet har sina egna kort
      set(dev[n], D.id, 'K' + i, v); want['K' + i] = v; await sleep(rnd() * 250);
    }
    await sleep(900);
    const got = db.t.lv_decks[0], bad = Object.keys(want).filter(n => q(got, n) !== want[n]);
    const dup = new Set(got.cards.map(c => c.name)).size !== got.cards.length;
    if (bad.length || dup || dev.some(w => w.errors.length)) ok(false, `slump ${round}: fel på ${bad.map(n => `${n} ${q(got, n)}≠${want[n]}`).join(', ')} ${dup ? 'dubbletter' : ''} ${dev.map(w => w.errors).join()}`);
    dev.forEach(w => w.close());
  }
  ok(true, 'slumptest klart: 6 omgångar med tre enheter');

  // 8. befälhavare
  const cc = pc.T.canCommand;
  ok(cc({ type_line: 'Legendary Creature — Elf' }) && cc({ type_line: 'Legendary Artifact — Vehicle' }) && cc({ type_line: 'Legendary Enchantment — Background' }) && cc({ type_line: 'Legendary Planeswalker — X', oracle_text: 'X can be your commander.' }), 'varelse, fordon, Background och planeswalker med texten godkänns');
  ok(!cc({ type_line: 'Creature — Elf' }) && !cc({ type_line: 'Legendary Artifact — Equipment // Legendary Creature — Demon' }) && !cc({ type_line: 'Legendary Planeswalker — X' }) && cc({ type_line: 'Legendary Planeswalker — X' }, 'brawl') && !cc(undefined), 'bara framsidan räknas, planeswalkers bara i Brawl');

  // 9. datum
  ok(pc.T.localDay(new Date(2026, 11, 22, 0, 30)) === '2026-12-22' && pc.T.localDay(new Date(2026, 0, 5, 23, 59)) === '2026-01-05', 'kvart i ett på natten är det rätt dag');

  // 10. säkerhetskopia: anteckningar, bild och publik följer med, och hamnar på rätt lek
  db = makeDb();
  const cover = 'https://cards.scryfall.io/art_crop/front/a/b/abcdefab-0000-4000-8000-000000000000.jpg';
  const K = db.addDeck({ name: 'Kopia', cards: [C('Bolt', 4)], public: true, cover });
  db.t.lv_deck_notes.push({ id: 'n1', owner: U, deck: K.id, body: 'Mer removal', created: '2026-11-01T10:00:00+00:00' });
  let w = await device(db); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = () => {};
  await w.T.downloadBackup();
  const file = clone(w.T.backupData());
  ok(file.deckNotes.length === 1 && file.decks[0].public === true && file.decks[0].cover === cover, 'kopian har anteckningar, lekbild och publik');
  ok(w.T.restorePlan(file).notes.length === 0, 'finns allt redan läggs inget till');
  db = makeDb(); w = await device(db); w.T.S.deckNotes = [];
  await w.T.runRestore(w.T.restorePlan(file), () => {});
  const nd = db.t.lv_decks[0], nn = db.t.lv_deck_notes[0];
  ok(nd.public && nd.cover === cover && q(nd, 'Bolt') === 4 && nn.deck === nd.id && nn.body === 'Mer removal' && Date.parse(nn.created) === Date.parse('2026-11-01T10:00:00Z'), 'inläst på tomt konto: leken, bilden och anteckningen med rätt datum');
  w = await device(db); w.T.S.deckNotes = clone(db.t.lv_deck_notes);
  const again = w.T.restorePlan(file); ok(!again.decks.length && !again.notes.length, 'läses filen in igen blir det inga dubbletter');
  const old = clone(file); delete old.deckNotes; ok(w.T.restorePlan(old).notes.length === 0, 'gamla kopior utan anteckningar går fortfarande att läsa in');

  // 11. utloggning stänger av notiserna på enheten
  let unsub = false; const sub = { endpoint: 'https://push.example/1', unsubscribe: async () => { unsub = true; } };
  Object.defineProperty(w.navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) } });
  db.t.lv_push_subs.push({ endpoint: sub.endpoint, owner: U });
  w.location.hash = '#/profil'; await waitFor(() => w.document.querySelector('#signOut'));
  w.document.querySelector('#signOut').click(); await waitFor(() => w.signedOut);
  ok(unsub && !db.t.lv_push_subs.length && w.signedOut, 'utloggning: notiserna stängs av och sedan loggas man ut');
  ok(!pc.errors.length && !mob.errors.length, 'inga fel: ' + [...pc.errors, ...mob.errors].join(' | '));
  console.log(fails ? `   ${fails} FEL` : '');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('❌ krasch', e); process.exit(1); });
