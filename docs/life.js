// Manakeep – livräknare, delad räknare och tärningar (laddas efter app.js)
'use strict';

// ---------- livräknare ----------
// Lokalt: en telefon mitt på bordet. Delad (molnläge): alla ansluter med en kod och ser samma räknare.
// Ändringar skickas som tillägg (+1, −3 …) över Supabase Realtime, så de kan komma i vilken ordning som helst.
const LIFE_KEY = 'lv-life';
const CID = Math.random().toString(36).slice(2, 10); // den här fliken
function lifeState() {
  if (!lifeState.s) { try { lifeState.s = JSON.parse(localStorage.getItem(LIFE_KEY)); } catch {} }
  return lifeState.s;
}
function saveLife() { try { localStorage.setItem(LIFE_KEY, JSON.stringify(lifeState.s)); } catch {} }
async function wakeLock(on) {
  try {
    if (on && !wakeLock.l && navigator.wakeLock) { wakeLock.l = await navigator.wakeLock.request('screen'); wakeLock.l.addEventListener('release', () => (wakeLock.l = null)); }
    if (!on && wakeLock.l) { await wakeLock.l.release(); wakeLock.l = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && location.hash.startsWith('#/liv') && lifeState()?.players) wakeLock(true); });
const isOut = (p, s) => p.life <= 0 || p.poison >= 10 || s.players.some((_, j) => (p.cmd[j] || 0) >= 21);
const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const shared = ['setup', 'start', 'players', 'seats', 'starter', 'marks', 'tour'];
// räknare per spelare, markörer som en spelare i taget har, och vanliga tokens
const CTRS = [['energy', '⚡', 'Energi'], ['exp', '✦', 'Erfarenhet'], ['rad', '☢', 'Rad'], ['tax', '🔁', 'Befälhavarskatt']];
const MARKS = [['monarch', '👑', 'Monark', 'Drar ett extra kort i slutet av sin tur. Den som gör stridsskada på monarken tar över.'], ['initiative', '🏰', 'Initiativ', 'Utforskar Undercity. Den som gör stridsskada på den som har initiativet tar över.']];
const TOKENS = ['Treasure', 'Food', 'Clue', 'Blood', 'Soldier 1/1', 'Zombie 2/2', 'Goblin 1/1', 'Saproling 1/1', 'Spirit 1/1', 'Beast 3/3', 'Elf Warrior 1/1', 'Thopter 1/1'];
const cleanTok = v => String(v ?? '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);

// ---- delad räknare ----
const room = { ch: null, code: '', peers: new Map() }; // peers: annan flik -> senast hörd
const livePeers = () => [...room.peers.values()].filter(t => Date.now() - t < 60000).length;
function roomSend(msg) { room.ch?.send({ type: 'broadcast', event: 'm', payload: { ...msg, from: CID } }); }
function roomJoin(code) {
  if (!window.LV_CHANNEL) return false;
  if (room.code === code && room.ch) return true;
  roomLeave();
  room.code = code; room.peers = new Map();
  clearInterval(room.ping); room.ping = setInterval(() => { roomSend({ t: 'ping' }); updateRoomBar(); }, 20000);
  // ny anslutning: ta emot de andras läge om någon svarar (vi kan ha missat ändringar)
  const s = lifeState(); if (s?.players) { s.synced = false; saveLife(); }
  room.ch = window.LV_CHANNEL('lv-life-' + code);
  room.ch.on('broadcast', { event: 'm' }, ({ payload }) => roomMsg(payload));
  room.ch.subscribe(st => {
    if (st === 'SUBSCRIBED') { room.err = false; roomSend({ t: 'hello' }); }
    else if ((st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') && !room.err) { room.err = true; toast('Kunde inte ansluta till den delade räknaren – kolla nätet', 4000); }
    updateRoomBar();
  });
  return true;
}
function roomLeave() { clearInterval(room.ping); if (room.ch) { try { room.ch.unsubscribe(); } catch {} } room.ch = null; room.code = ''; }
// allt som kommer från andra telefoner tvättas: rätt typer, rimliga gränser
const num = (v, lo, hi, d = 0) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
function cleanShared(st) {
  if (!st || !Array.isArray(st.players) || st.players.length < 2 || st.players.length > 6) return null;
  const n = st.players.length;
  const players = st.players.map((p, i) => ({
    name: String(p?.name || `Spelare ${i + 1}`).slice(0, 20), uid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p?.uid) ? p.uid : undefined, life: num(p?.life, -999, 9999, 40), poison: num(p?.poison, 0, 99),
    cmd: Object.fromEntries(Object.entries(p?.cmd || {}).filter(([j]) => /^\d$/.test(j) && +j < n).map(([j, v]) => [j, num(v, 0, 999)])),
    ctr: Object.fromEntries(Object.entries(p?.ctr || {}).filter(([k]) => CTRS.some(c => c[0] === k)).map(([k, v]) => [k, num(v, 0, 999)]).filter(([, v]) => v)),
    tok: Object.fromEntries(Object.entries(p?.tok || {}).slice(0, 12).map(([k, v]) => [cleanTok(k), num(v, 0, 999)]).filter(([k, v]) => k && v)),
  }));
  const marks = Object.fromEntries(MARKS.map(([k]) => [k, Number.isInteger(st.marks?.[k]) && st.marks[k] >= 0 && st.marks[k] < n ? st.marks[k] : null]));
  const setup = { n, life: num(st.setup?.life, 1, 999, 40), names: players.map(p => p.name), deck: '', share: true };
  const seats = Object.fromEntries(Object.entries(st.seats || {}).filter(([j]) => /^\d$/.test(j) && +j < n).map(([j, v]) => [j, String(v).slice(0, 20)]));
  // turneringsparti: { id, r, i } följer med så att alla telefoner vet att resultatet hör till turneringen
  const tour = st.tour && /^[0-9a-f-]{36}$/.test(st.tour.id) ? { id: st.tour.id, r: num(st.tour.r, 0, 7), i: num(st.tour.i, 0, 99) } : undefined;
  return { setup, start: num(st.start, 0, 9e15, Date.now()), players, seats, starter: st.starter == null ? undefined : num(st.starter, 0, n - 1), marks, tour };
}
function applyOp(s, op) {
  if (!op || typeof op.id !== 'string' || !['life', 'poison', 'cmd', 'ctr', 'tok', 'mark'].includes(op.k)) return false;
  op = { id: op.id.slice(0, 40), k: op.k, p: num(op.p, 0, 5, -1), d: num(op.d, -999, 999), j: op.j == null ? undefined : num(op.j, 0, 5), n: op.k === 'tok' ? cleanTok(op.n) : undefined };
  if ((op.k === 'tok' && !op.n) || (op.k === 'ctr' && !CTRS[op.j]) || (op.k === 'mark' && !MARKS[op.j])) return false;
  s.applied = s.applied || [];
  if (s.applied.includes(op.id)) return false;
  s.applied.push(op.id); if (s.applied.length > 400) s.applied.splice(0, 100);
  const p = s.players[op.p]; if (!p) return false;
  if (op.k === 'life') p.life += op.d;
  else if (op.k === 'poison') p.poison = Math.max(0, p.poison + op.d);
  else if (op.k === 'cmd') { p.cmd[op.j] = Math.max(0, (p.cmd[op.j] || 0) + op.d); p.life -= op.d; }
  else if (op.k === 'ctr') { const c = p.ctr = p.ctr || {}, k = CTRS[op.j][0]; c[k] = Math.max(0, (c[k] || 0) + op.d); if (!c[k]) delete c[k]; }
  else if (op.k === 'tok') {
    const t = p.tok = p.tok || {};
    if (!(op.n in t) && Object.keys(t).length >= 12) return true;
    t[op.n] = Math.max(0, (t[op.n] || 0) + op.d); if (!t[op.n]) delete t[op.n];
  } else if (op.k === 'mark') { const m = s.marks = s.marks || {}, k = MARKS[op.j][0]; if (op.d > 0) m[k] = op.p; else if (m[k] === op.p) m[k] = null; }
  if (op.k === 'life' || op.k === 'poison' || op.k === 'cmd') trackOut(s, op);
  return true;
}
// vem som åkt ut och i vilken ordning (sparas i matchens detaljer): { p, how, by }
function trackOut(s, op) {
  const p = s.players[op.p], out = s.out = Array.isArray(s.out) ? s.out : [];
  const cmd21 = Object.entries(p.cmd || {}).find(([, v]) => v >= 21);
  const dead = p.life <= 0 || p.poison >= 10 || !!cmd21, i = out.findIndex(x => x.p === op.p);
  if (dead && i < 0) out.push({ p: op.p, how: cmd21 ? 'befal' : p.poison >= 10 ? 'gift' : 'liv', by: cmd21 ? +cmd21[0] : op.k === 'cmd' ? op.j : undefined });
  else if (!dead && i >= 0) out.splice(i, 1);
}
// matchdetaljer för spelaren på plats me
function lifeDetails(s, w, me, min) {
  const out = s.out || [], n = s.players.length, names = out.map(x => s.players[x.p]?.name || '');
  const d = { order: names, ...(min > 0 ? { min } : {}) };
  if (w !== 'draw' && +w === me) d.place = 1;
  const i = out.findIndex(x => x.p === me);
  if (i >= 0) { d.place = n - i; d.how = out[i].how; if (out[i].by != null && out[i].by !== me && s.players[out[i].by]) d.by = s.players[out[i].by].name; }
  return d;
}
// en ändring härifrån: gör den direkt och skicka den till de andra
function lifeOp(p, k, d, j, n) {
  const s = lifeState();
  const op = { id: CID + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), p, k, d, j, n };
  if (k === 'cmd') { const before = s.players[p].cmd[j] || 0; op.d = Math.max(0, before + d) - before; if (!op.d) return; }
  if (k === 'ctr' && d < 0 && !s.players[p].ctr?.[CTRS[j][0]]) return;
  if (k === 'tok') { op.n = cleanTok(n); if (!op.n || (d < 0 && !s.players[p].tok?.[op.n])) return; }
  if (k === 'mark') op.d = s.marks?.[MARKS[j][0]] === p ? 0 : 1; // tryck igen = ta bort
  applyOp(s, op); saveLife();
  if (k === 'life' || k === 'cmd') lifeFx(s.room ? s.me : null, p, k === 'cmd' ? -op.d : op.d, k === 'cmd');
  if (s.room) roomSend({ t: 'op', op });
}
function roomMsg(m) {
  const s = lifeState();
  if (!s || m.from === CID) return;
  room.peers.set(String(m.from).slice(0, 20), Date.now());
  if (m.t === 'ping') return updateRoomBar();
  if (m.t === 'hello') {
    if (s.players && s.room === room.code) roomSend({ t: 'state', to: m.from, state: Object.fromEntries(shared.map(k => [k, s[k]])), applied: s.applied || [] });
    return updateRoomBar();
  }
  if (m.t === 'state' && m.to === CID) {
    const st = cleanShared(m.state);
    if (s.synced || !st) return;
    // egen lek och plats behålls, startlivet följer med för Börja om
    Object.assign(s, st, { setup: { ...st.setup, deck: s.setup?.deck || '' }, applied: (Array.isArray(m.applied) ? m.applied : []).filter(x => typeof x === 'string').slice(-400), synced: true }); clearDeltas(); saveLife();
    if (s.me == null || !s.players[s.me]) return location.hash.startsWith('#/liv') ? render() : null;
    return lifeRedraw();
  }
  if (!s.players || s.room !== room.code) return;
  if (m.t === 'op') {
    if (!applyOp(s, m.op)) return;
    saveLife(); lifeRedraw();
    if (m.op.k === 'life' || m.op.k === 'cmd') {
      const src = Object.entries(s.seats || {}).find(([, v]) => v === String(m.from).slice(0, 20))?.[0];
      const d = num(m.op.d, -999, 999);
      lifeFx(src == null ? null : +src, num(m.op.p, 0, 5), m.op.k === 'cmd' ? -d : d, m.op.k === 'cmd');
    }
    return;
  }
  if (m.t === 'dice') {
    const n = s.players.length, r = m.res || {};
    if (!Array.isArray(r.rolls) || r.rolls.length !== n) return;
    const rolls = r.rolls.map(x => (Array.isArray(x) ? x : []).slice(0, 10).map(v => num(v, 1, 20, 1)));
    const win = Number.isInteger(r.win) && r.win >= 0 && r.win < n ? r.win : -1; if (win < 0 || !rolls.every(x => x.length)) return;
    return lifeDice({ rolls, win }, m.by ? String(m.by).slice(0, 20) : '');
  }
  if (m.t === 'seat') {
    const i = num(m.p, 0, 5, -1); if (!s.players[i]) return;
    s.seats = s.seats || {}; s.seats[i] = String(m.from).slice(0, 20);
    if (m.name && !s.players[i].uid) s.players[i].name = String(m.name).slice(0, 20);
    saveLife(); return lifeRedraw();
  }
  if (m.t === 'reset') { const st = cleanShared(m.state); if (!st) return; Object.assign(s, st, { setup: { ...st.setup, deck: s.setup?.deck || '' }, applied: [] }); clearDeltas(); saveLife(); toast('Matchen började om'); return lifeRedraw(); }
  if (m.t === 'end') return lifeFinish(m.win === 'draw' ? 'draw' : m.win == null ? null : String(num(m.win, 0, 5)), m.by ? String(m.by).slice(0, 20) : '');
}
// effekter i delad räknare: skada flyger från den som gör den till den som tar den, liv lyser grönt
const fxCalm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function fxPulse(pl, cls) {
  if (!pl) return;
  pl.classList.remove('hitfx', 'healfx'); void pl.offsetWidth; pl.classList.add(cls);
  clearTimeout(pl.fxT); pl.fxT = setTimeout(() => pl.classList.remove(cls), 900);
}
function fxCenter(pl) { const r = ($('.lifeval', pl) || pl).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function fxSparks(x, y, heal) {
  if (fxCalm() || !document.body.animate) return;
  for (let k = 0; k < 9; k++) {
    const e = document.createElement('div'); e.className = 'fx-spark' + (heal ? ' heal' : '');
    e.style.left = x + 'px'; e.style.top = y + 'px'; document.body.appendChild(e);
    const a = (k / 9) * Math.PI * 2 + Math.random() * .5, r = 30 + Math.random() * 40;
    e.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(.3)`, opacity: 0 }], { duration: 420 + Math.random() * 200, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => e.remove();
  }
}
function fxRise(pl) {
  if (fxCalm() || !pl.animate) return;
  for (let k = 0; k < 6; k++) {
    const e = document.createElement('div'); e.className = 'fx-plus'; e.textContent = k % 2 ? '✚' : '✦';
    e.style.left = (25 + Math.random() * 50) + '%'; e.style.top = (55 + Math.random() * 25) + '%'; pl.appendChild(e);
    e.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translateY(-${50 + Math.random() * 50}px) scale(1.1)`, opacity: 0 }], { duration: 800 + Math.random() * 400, delay: k * 70, easing: 'ease-out', fill: 'backwards' }).onfinish = () => e.remove();
  }
}
let fxLive = 0;
// ljud skapas i webbläsaren (Web Audio), inga ljudfiler. Telefonen släpper bara fram ljud efter ett tryck.
const snd = { ctx: null, nb: null, last: {} };
const soundOn = () => { try { return localStorage.getItem('lv-sound') !== '0'; } catch { return true; } };
function audio() {
  try {
    if (!snd.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; snd.ctx = new C(); }
    if (snd.ctx.state === 'suspended') snd.ctx.resume().catch(() => {});
    return snd.ctx;
  } catch { return null; }
}
function sfx(kind) {
  if (!soundOn()) return;
  const a = audio(); if (!a) return;
  const now = a.currentTime;
  if (now - (snd.last[kind] ?? -1) < .06) return; snd.last[kind] = now;
  try {
    if (!snd.nb) { const b = a.createBuffer(1, Math.floor(a.sampleRate * .5), a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; snd.nb = b; }
    const out = a.createGain(); out.gain.value = .55; out.connect(a.destination);
    const env = (g, t, peak, dur) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); };
    const noise = (t, dur, type, f0, f1, peak, q = 1) => {
      const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      n.buffer = snd.nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, peak, dur); n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + dur + .05);
    };
    const tone = (t, dur, type, f0, f1, peak) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, peak, dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
    };
    if (kind === 'hit') { tone(now, .22, 'sine', 210, 55, .9); noise(now, .12, 'bandpass', 1800, 600, .45, .8); }
    else if (kind === 'cmd') { tone(now, .32, 'sawtooth', 120, 38, .35); tone(now, .3, 'sine', 160, 45, .8); noise(now, .18, 'bandpass', 900, 300, .4, .7); }
    else if (kind === 'heal') [523, 784, 1047, 1568].forEach((f, k) => tone(now + k * .065, .4, 'triangle', f, 0, .22));
    else if (kind === 'whoosh') noise(now, .38, 'bandpass', 350, 2600, .3, 1.6);
    else if (kind === 'healwhoosh') { noise(now, .35, 'bandpass', 900, 3500, .15, 2); tone(now, .35, 'sine', 600, 1200, .08); }
  } catch {}
}
function lifeFx(src, to, d, cmd) {
  if (!d || !location.hash.startsWith('#/liv')) return;
  const tp = $(`.pl[data-p="${to}"]`), sp = src == null ? null : $(`.pl[data-p="${src}"]`);
  const heal = d > 0;
  const land = () => { sfx(heal ? 'heal' : cmd ? 'cmd' : 'hit'); fxPulse(tp, heal ? 'healfx' : 'hitfx'); if (heal) fxRise(tp); else if (tp) { const c = fxCenter(tp); fxSparks(c.x, c.y, false); } };
  // till sig själv, okänd källa eller lugnt läge: bara effekten på spelaren
  if (!tp || !sp || sp === tp || fxCalm() || !document.body.animate || fxLive > 8) return land();
  const a = fxCenter(sp), b = fxCenter(tp);
  const bolt = document.createElement('div'); bolt.className = 'fx-bolt' + (heal ? ' heal' : cmd ? ' cmd' : '');
  document.body.appendChild(bolt); fxLive++; sfx(heal ? 'healwhoosh' : 'whoosh');
  // båge: kontrollpunkt vinkelrätt mot linjen
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, bend = Math.min(120, len * .35) * (Math.random() < .5 ? -1 : 1);
  const cx = (a.x + b.x) / 2 - (dy / len) * bend, cy = (a.y + b.y) / 2 + (dx / len) * bend;
  const frames = Array.from({ length: 13 }, (_, k) => { const t = k / 12, u = 1 - t; const x = u * u * a.x + 2 * u * t * cx + t * t * b.x, y = u * u * a.y + 2 * u * t * cy + t * t * b.y; return { transform: `translate(${x}px, ${y}px) scale(${.7 + Math.sin(t * Math.PI) * .6})` }; });
  const done = () => { bolt.remove(); fxLive--; land(); };
  const an = bolt.animate(frames, { duration: Math.min(650, 300 + len * .6), easing: 'cubic-bezier(.4,0,.7,1)' });
  an.onfinish = done; an.oncancel = () => { bolt.remove(); fxLive--; };
}
// summan av livändringar i rad visas en liten stund, nollas efter 5 s utan nya ändringar
const lifeDelta = {};
function paintDelta(i) {
  const el = $(`.pl[data-p="${i}"] .ldelta`), x = lifeDelta[i]; if (!el) return;
  el.hidden = !x; if (!x) return;
  el.textContent = x.sum > 0 ? '+' + x.sum : x.sum < 0 ? '−' + -x.sum : '±0';
  el.className = 'ldelta ' + (x.sum < 0 ? 'neg' : 'pos');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}
function showDelta(i, d) {
  const x = lifeDelta[i] = lifeDelta[i] || { sum: 0 };
  x.sum += d; clearTimeout(x.t);
  x.t = setTimeout(() => { delete lifeDelta[i]; paintDelta(i); }, 5000);
  paintDelta(i);
}
function clearDeltas() { for (const k in lifeDelta) { clearTimeout(lifeDelta[k].t); delete lifeDelta[k]; } }
function updateRoomBar() { const el = $('#lPeers'); if (el) el.textContent = room.err ? 'ingen anslutning' : livePeers() ? `${livePeers() + 1} anslutna` : 'väntar på de andra…'; }
// rita om bara siffrorna, så att pågående tryck inte avbryts
function lifeRedraw() {
  const s = lifeState();
  if (!location.hash.startsWith('#/liv') || !s?.players || !$('.life')) return;
  if ($$('.pl').length !== s.players.length) return render();
  s.players.forEach((p, i) => {
    const pl = $(`.pl[data-p="${i}"]`); if (!pl) return;
    const old = +$('.lifeval', pl).textContent;
    if (old !== p.life) showDelta(i, p.life - old);
    $('.lifeval', pl).textContent = p.life;
    $('.pname', pl).textContent = p.name;
    $('.extra', pl).innerHTML = lifeExtra(p, s);
    pl.classList.toggle('out', isOut(p, s));
  });
  if (!$('#modal').hidden && $('.modal-box').dataset.lifeMore != null) lifeMore(+$('.modal-box').dataset.lifeMore);
}
const lifeExtra = (p, s) => `${s.starter != null && s.players[s.starter] === p ? '<span title="Slog högst och börjar">🎲 börjar</span>' : ''}${MARKS.map(([k, ic, l]) => s.marks?.[k] != null && s.players[s.marks[k]] === p ? `<span title="${l}">${ic} ${l.toLowerCase()}</span>` : '').join('')}${p.poison ? `<span title="Gift">☠ ${p.poison}</span>` : ''}${CTRS.map(([k, ic, l]) => p.ctr?.[k] ? `<span title="${l}">${ic} ${k === 'tax' ? '+' + p.ctr[k] * 2 : p.ctr[k]}</span>` : '').join('')}${Object.entries(p.tok || {}).map(([t, v]) => `<span title="Tokens">◆ ${esc(t.replace(/ \d+\/\d+$/, ''))} ${v}</span>`).join('')}${s.players.map((_, j) => p.cmd[j] ? `<span title="Befälhavarskada från ${esc(s.players[j].name)}">⚔ ${esc(s.players[j].name.slice(0, 8))} ${p.cmd[j]}</span>` : '').join('')}`;

function viewLife(code) {
  setNav('matcher');
  let s = lifeState();
  // anslut till en delad räknare via länk eller kod
  if (code && (!s || s.room !== code)) {
    if (!window.LV_CHANNEL) { $('#app').innerHTML = '<div class="card empty">Delad livräknare kräver molnversionen och inloggning.</div>'; return; }
    lifeState.s = s = { room: code, synced: false, me: null, myDeck: s?.myDeck || s?.setup?.deck || '' };
    saveLife();
  }
  if (s?.room) roomJoin(s.room);
  if (s?.room && !s.players) {
    document.body.classList.remove('life-on');
    $('#app').innerHTML = `<div class="card" style="max-width:520px;margin:0 auto"><h1>Ansluter till ${esc(s.room)}…</h1>
      <p class="muted">Väntar på att någon vid bordet skickar räknaren. Den som startade matchen behöver ha appen öppen.</p>
      <button class="btn" id="lQuit">Avbryt</button></div>`;
    clearTimeout(viewLife.t); viewLife.t = setTimeout(() => { if (!lifeState()?.players && room.ch) roomSend({ t: 'hello' }); }, 3000);
    $('#lQuit').onclick = () => { roomLeave(); lifeState.s = { setup: s.setup }; saveLife(); location.hash = '#/matcher'; };
    return;
  }
  // turneringsparti: platsen väljs automatiskt efter kontot
  if (s?.room && s.players && s.tour && (s.me == null || !s.players[s.me])) {
    const i = s.players.findIndex(p => p.uid && p.uid === S.profile?.id);
    if (i >= 0) { s.me = i; s.myDeck = ''; s.seats = { ...(s.seats || {}), [i]: CID }; saveLife(); roomSend({ t: 'seat', p: i, name: '' }); }
  }
  // välj vilken spelare man är (delad räknare)
  if (s?.room && s.players && (s.me == null || !s.players[s.me])) {
    document.body.classList.remove('life-on');
    const taken = s.seats || {};
    $('#app').innerHTML = `<div class="card" style="max-width:520px;margin:0 auto"><h1>Vem är du?</h1>
      <div class="grid">${s.players.map((p, i) => `<button class="btn ${p.uid && p.uid === S.profile?.id ? 'primary' : ''}" data-seat="${i}">${esc(p.name)}${p.uid && p.uid === S.profile?.id ? ' (du)' : ''}${taken[i] && taken[i] !== CID ? ' <span class="muted small">(vald av någon)</span>' : ''}</button>`).join('')}</div>
      <p><label class="small">Ditt namn<br><input type="text" id="lMyName" maxlength="20" placeholder="Lämna tomt för att behålla" style="width:100%" value="${esc(S.profile?.name || '')}"></label></p>
      <p><label class="small">Min lek (för spelloggen)<br><select id="lDeck" style="width:100%"><option value="">Logga inte matchen</option>${S.decks.map(d => `<option value="${d.id}" ${d.id === (s.myDeck || lastDeckId()) ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label></p></div>`;
    $('#app').onclick = e => {
      const b = e.target.closest('[data-seat]'); if (!b) return;
      $('#app').onclick = null;
      const i = +b.dataset.seat, name = $('#lMyName').value.trim();
      s.me = i; s.myDeck = $('#lDeck').value; s.seats = { ...(s.seats || {}), [i]: CID };
      const nm = s.players[i].uid ? '' : name; // användarnamn ändras inte
      if (nm) s.players[i].name = nm;
      saveLife(); roomSend({ t: 'seat', p: i, name: nm }); render();
    };
    return;
  }
  if (!s || !s.players) {
    document.body.classList.remove('life-on');
    const last = s?.setup || { n: 4, life: 40, names: ['Jag', '', '', '', '', ''], deck: S.decks[0]?.id || '' };
    // senaste matcherna bredvid (under på mobilen)
    const recent = S.games.slice(0, 6), tot = deckRecord(S.games);
    const side = `<div class="card"><div class="row"><h2 style="margin:0">Senaste matcherna</h2><span class="spacer"></span><a class="small" href="#/matcher">Alla →</a></div>
      ${recent.length ? `<p class="small">${tot.win} vinster av ${tot.n} matcher (${tot.pct} %)</p><table class="small"><tbody>${recent.map(g => `<tr><td class="muted">${esc(g.played_on)}</td><td>${esc(g.deck_name || '')}</td><td class="num"><span class="pill ${g.result === 'win' ? 'good' : g.result === 'loss' ? 'bad' : ''}">${RES_SV[g.result]}</span></td></tr>`).join('')}</tbody></table>`
        : '<p class="small">Inga matcher än. Välj din lek här bredvid, så sparas matchen när ni är klara.</p>'}</div>`;
    $('#app').innerHTML = `<div class="row"><h1>Spela</h1></div>${gameTabs('liv')}<div class="grid life-setup"><div class="card">
      <p class="row"><label class="small">Spelare<br><select id="lN">${[2, 3, 4, 5, 6].map(n => `<option ${n === last.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="small">Startliv<br><select id="lL">${[40, 30, 25, 20].map(n => `<option ${n === last.life ? 'selected' : ''}>${n}</option>`).join('')}</select></label></p>
      <div id="lNames"></div>
      <p><label class="small">Min lek (för spelloggen)<br><select id="lDeck" style="width:100%"><option value="">Logga inte matchen</option>${S.decks.map(d => `<option value="${d.id}" ${d.id === last.deck ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label></p>
      ${window.LV_CHANNEL ? `<p><label class="small"><input type="checkbox" id="lShare" ${last.share ? 'checked' : ''}> Dela räknaren – alla vid bordet ser och ändrar den i sina egna telefoner</label></p>` : ''}
      <p><button class="btn primary big" id="lGo" style="width:100%">▶ Starta</button></p>
      ${window.LV_CHANNEL ? `<h3>Gå med i någon annans räknare</h3><div class="row"><input type="text" id="lCode" maxlength="6" placeholder="Kod, t.ex. K7Q2XM" style="text-transform:uppercase;width:9rem"><button class="btn" id="lJoin">Gå med</button></div>` : ''}
      <p class="muted small">Skärmen hålls tänd medan räknaren är öppen. Tryck på ⋯ för gift, befälhavarskada, monark, räknare och tokens. Allt sparas i telefonen om sidan laddas om.</p></div>${side}</div>`;
    // inloggad: spelarna väljs bland användarna, så att matchen loggas hos alla
    const users = useUsers() ? [...S.users.filter(u => u.id !== S.profile.id), { id: S.profile.id, name: S.profile.name || 'Jag' }].sort((a, b) => a.name.localeCompare(b.name, 'sv')) : null;
    const pick = k => last.uids ? (last.uids[k] === '' && last.names?.[k] ? 'guest' : last.uids[k] || '') : (k === 0 ? S.profile.id : '');
    const names = () => {
      const n = +$('#lN').value;
      $('#lNames').innerHTML = users ? `<p class="small muted nohelp" style="margin:.2rem 0">Tryck på spelarna i den ordning ni sitter.</p><div class="pchips" id="lChips"></div>${Array.from({ length: n }, (_, k) => `<p><select data-pu="${k}" style="width:100%"><option value="">Välj spelare ${k + 1}…</option>${users.map(u => `<option value="${u.id}" ${pick(k) === u.id ? 'selected' : ''}>${esc(u.name)}${u.id === S.profile.id ? ' (du)' : ''}</option>`).join('')}<option value="guest" ${pick(k) === 'guest' ? 'selected' : ''}>+ Gäst utan konto</option></select>
          <input type="text" data-pg="${k}" maxlength="20" placeholder="Gästens namn (plats ${k + 1})" value="${esc(pick(k) === 'guest' ? last.names?.[k] || '' : '')}" style="width:100%;margin-top:.3rem" ${pick(k) === 'guest' ? '' : 'hidden'}></p>`).join('')}
        ${S.profile.name ? '' : '<p class="small" style="color:var(--bad)">Skriv ditt namn under <a href="#/profil">Profil</a> först.</p>'}
        <p class="muted small">Välj kompisar med konto, så loggas matchen hos alla. Spelar någon utan konto, välj <b>Gäst utan konto</b>.</p>`
        : Array.from({ length: n }, (_, i) => `<p><input type="text" data-pn="${i}" maxlength="20" placeholder="Spelare ${i + 1}" value="${esc(last.names[i] || '')}" style="width:100%"></p>`).join('');
    };
    // spelarna som knappar: tryck i den ordning ni sitter, tryck igen för att ta bort
    const chips = () => {
      const box = $('#lChips'); if (!box) return;
      const sel = $$('[data-pu]').map(x => x.value);
      box.innerHTML = users.map(u => { const k = sel.indexOf(u.id); return `<button type="button" class="pchip ${k >= 0 ? 'on' : ''}" data-pc="${u.id}">${k >= 0 ? `<span class="seat">${k + 1}</span>` : ''}${esc(u.name)}${u.id === S.profile.id ? ' (du)' : ''}</button>`; }).join('')
        + `<button type="button" class="pchip guest" data-pc="guest">+ Gäst</button>`;
    };
    const setSeat = (k, v) => { const s = $(`[data-pu="${k}"]`); s.value = v; const g = $(`[data-pg="${k}"]`); if (g) { g.hidden = v !== 'guest'; if (!g.hidden) g.focus(); } };
    names(); chips(); $('#lN').onchange = () => { names(); chips(); };
    $('#lNames').onchange = e => { const k = e.target.dataset?.pu; if (k == null) return; setSeat(k, e.target.value); chips(); };
    $('#lNames').onclick = e => {
      const b = e.target.closest('[data-pc]'); if (!b) return;
      const sel = $$('[data-pu]').map(x => x.value), id = b.dataset.pc;
      const at = id === 'guest' ? -1 : sel.indexOf(id);
      if (at >= 0) setSeat(at, '');
      else { const free = sel.indexOf(''); if (free < 0) return toast('Alla platser är fyllda – öka antalet spelare eller tryck bort någon'); setSeat(free, id); }
      chips();
    };
    $('#lDeck').onchange = e => { const d = S.decks.find(x => x.id === e.target.value); if (d) $('#lL').value = d.format === 'modern' ? '20' : '40'; };
    if ($('#lJoin')) $('#lJoin').onclick = () => { const c = $('#lCode').value.trim().toUpperCase(); if (/^[A-Z0-9]{6}$/.test(c)) location.hash = '#/liv/' + c; else toast('Koden är 6 tecken'); };
    $('#lGo').onclick = () => {
      const n = +$('#lN').value, life = +$('#lL').value, share = !!$('#lShare')?.checked;
      let nm, uids;
      if (users) {
        const sel = $$('[data-pu]').map(x => x.value);
        if (sel.some(x => !x)) return toast('Välj alla spelare');
        if (sel.includes(S.profile.id) && !S.profile.name) return toast('Skriv ditt namn under Profil först');
        const real = sel.filter(x => x !== 'guest');
        if (new Set(real).size !== real.length) return toast('Samma spelare är vald två gånger');
        nm = sel.map((id, k) => (id === 'guest' ? ($(`[data-pg="${k}"]`)?.value.trim() || `Gäst ${k + 1}`) : id === S.profile.id ? S.profile.name : S.users.find(u => u.id === id)?.name || 'Okänd').slice(0, 20));
        uids = sel.map(id => (id === 'guest' ? '' : id));
      } else nm = $$('[data-pn]').map((i, k) => i.value.trim() || `Spelare ${k + 1}`);
      lifeState.s = { setup: { n, life, names: nm, uids, deck: $('#lDeck').value, share }, start: Date.now(), players: nm.map((name, k) => ({ name, uid: uids?.[k], life, poison: 0, cmd: {}, ctr: {}, tok: {} })), applied: [], marks: {} };
      const mine = uids ? Math.max(0, uids.indexOf(S.profile.id)) : 0;
      if (share) Object.assign(lifeState.s, { room: roomCode(), me: mine, myDeck: $('#lDeck').value, synced: true, seats: { [mine]: CID } });
      saveLife();
      if (share) { roomJoin(lifeState.s.room); location.hash = '#/liv/' + lifeState.s.room; } else render();
    };
    return;
  }
  document.body.classList.add('life-on');
  wakeLock(true);
  const n = s.players.length, sh = !!s.room;
  // en telefon mitt på bordet: övre halvan vänds mot spelarna på andra sidan. Delad: ingen vänds, min spelare först.
  const top = sh ? 0 : n === 2 ? 1 : Math.floor(n / 2);
  $('#app').innerHTML = `<div class="life n${n} ${sh ? 'shared' : ''}">${s.players.map((p, i) => `
    <div class="pl ${i < top ? 'flip' : ''} ${isOut(p, s) ? 'out' : ''} ${sh && i === s.me ? 'mine' : ''}" data-p="${i}">
      <div class="pname">${esc(p.name)}</div>
      <button class="hit minus" data-d="-1" aria-label="Minus ett liv"></button><button class="hit plus" data-d="1" aria-label="Plus ett liv"></button>
      <div class="lifeval">${p.life}</div><div class="ldelta" hidden></div>
      <div class="extra">${lifeExtra(p, s)}</div>
      <button class="more" data-more aria-label="Gift, befälhavarskada, räknare och tokens">⋯</button>
    </div>`).join('')}
    <div class="lbar">${sh ? `<button class="btn small" id="lInvite" title="Bjud in de andra">Kod ${esc(s.room)}</button><span class="small" id="lPeers" style="color:#aaa"></span>` : ''}<button class="btn small" id="lSound" title="Ljud på/av" aria-label="Ljud ${soundOn() ? 'på' : 'av'}">${soundOn() ? '🔊' : '🔇'}</button><button class="btn small" id="lDice" title="Vem börjar?" aria-label="Slå tärning om vem som börjar">🎲</button><button class="btn small" id="lEnd">Avsluta</button><button class="btn small" id="lReset">Börja om</button><button class="btn small" id="lExit">Stäng</button></div></div>`;
  updateRoomBar();
  s.players.forEach((_, i) => paintDelta(i));
  const life = $('.life');
  // håll inne = ±10 i taget
  let hold, held;
  const change = (i, d) => { lifeOp(i, 'life', d); lifeRedraw(); };
  life.addEventListener('pointerdown', e => {
    if (soundOn()) audio(); // låser upp ljudet på telefonen
    const b = e.target.closest('.hit'); if (!b) return;
    const i = +b.closest('.pl').dataset.p, d = +b.dataset.d;
    held = false; clearInterval(hold);
    hold = setTimeout(() => { held = true; change(i, d * 10); hold = setInterval(() => change(i, d * 10), 600); }, 500);
  });
  const up = () => { clearTimeout(hold); clearInterval(hold); };
  life.addEventListener('pointerup', up); life.addEventListener('pointercancel', up); life.addEventListener('pointerleave', up);
  life.addEventListener('click', e => {
    const b = e.target.closest('.hit');
    if (b) { if (!held) change(+b.closest('.pl').dataset.p, +b.dataset.d); held = false; return; }
    const m = e.target.closest('[data-more]');
    if (m) return lifeMore(+m.closest('.pl').dataset.p);
  });
  if ($('#lInvite')) $('#lInvite').onclick = async () => {
    const url = location.origin + location.pathname + '#/liv/' + s.room;
    try {
      if (navigator.share) await navigator.share({ title: 'Livräknare', text: 'Gå med i livräknaren, kod ' + s.room, url });
      else { await navigator.clipboard.writeText(url); toast('Länken är kopierad – skicka den till de andra'); }
    } catch {}
  };
  $('#lReset').onclick = () => {
    if (!confirm('Börja om med samma spelare?')) return;
    for (const p of s.players) Object.assign(p, { life: s.setup.life, poison: 0, cmd: {}, ctr: {}, tok: {} });
    s.start = Date.now(); s.applied = []; s.starter = undefined; s.marks = {}; clearDeltas(); saveLife();
    if (sh) roomSend({ t: 'reset', state: Object.fromEntries(shared.map(k => [k, s[k]])) });
    render();
  };
  $('#lExit').onclick = () => { wakeLock(false); document.body.classList.remove('life-on'); location.hash = '#/matcher'; };
  $('#lEnd').onclick = () => lifeEnd();
  $('#lDice').onclick = () => lifeRoll();
  $('#lSound').onclick = e => {
    const on = !soundOn(); try { localStorage.setItem('lv-sound', on ? '1' : '0'); } catch {}
    e.currentTarget.textContent = on ? '🔊' : '🔇'; e.currentTarget.setAttribute('aria-label', 'Ljud ' + (on ? 'på' : 'av'));
    if (on) { audio(); sfx('heal'); } toast(on ? 'Ljudet är på' : 'Ljudet är av');
  };
}
// ---- vem börjar: alla slår en d20, högst börjar, de som delar högsta slår om ----
const d20 = () => 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 20;
function rollStart(n) {
  const rolls = Array.from({ length: n }, () => [d20()]);
  let tied = [...rolls.keys()];
  for (;;) {
    const best = Math.max(...tied.map(i => rolls[i].at(-1)));
    tied = tied.filter(i => rolls[i].at(-1) === best);
    if (tied.length === 1 || rolls[0].length >= 10) return { rolls, win: tied[0] };
    for (const i of tied) rolls[i].push(d20());
  }
}
function lifeRoll() {
  const s = lifeState(), res = rollStart(s.players.length);
  const by = s.room ? s.players[s.me]?.name || '' : '';
  if (s.room) roomSend({ t: 'dice', res, by });
  lifeDice(res);
}
// tärningen rullar i varje spelares ruta (vänd mot spelaren), sedan lyser vinnaren
function lifeDice(res, by = '') {
  const s = lifeState();
  if (!s?.players?.[res.win]) return;
  const run = lifeDice.run = (lifeDice.run || 0) + 1;
  $$('.die').forEach(e => e.remove());
  if (!location.hash.startsWith('#/liv') || !$('.life')) return lifeDiceDone(res, by);
  s.starter = undefined; saveLife(); lifeRedraw();
  const rounds = Math.max(...res.rolls.map(r => r.length));
  const dice = s.players.map((_, i) => {
    const el = document.createElement('div'); el.className = 'die'; el.innerHTML = '<span></span>';
    $(`.pl[data-p="${i}"]`)?.append(el); return el;
  });
  const step = round => {
    if (run !== lifeDice.run) return;
    if (round === rounds) return finish();
    const rolling = res.rolls.map((r, i) => (r.length > round ? i : -1)).filter(i => i >= 0);
    if (round) toast('Lika! De som delar högsta slår om', 1500);
    dice.forEach((el, i) => el.classList.toggle('dim', !rolling.includes(i)));
    rolling.forEach(i => { dice[i].classList.remove('done'); dice[i].classList.add('rolling'); });
    const spin = setInterval(() => rolling.forEach(i => (dice[i].firstChild.textContent = d20())), 70);
    setTimeout(() => {
      clearInterval(spin); if (run !== lifeDice.run) return;
      rolling.forEach(i => { dice[i].classList.replace('rolling', 'done'); dice[i].firstChild.textContent = res.rolls[i][round]; });
      setTimeout(() => step(round + 1), round + 1 < rounds ? 1200 : 400);
    }, 1200);
  };
  const finish = () => {
    dice.forEach((el, i) => { el.classList.toggle('win', i === res.win); el.classList.toggle('dim', i !== res.win); });
    lifeDiceDone(res, by);
    setTimeout(() => { if (run === lifeDice.run) dice.forEach(e => e.remove()); }, 3000);
  };
  step(0);
}
function lifeDiceDone(res, by) {
  const s = lifeState();
  s.starter = res.win; saveLife(); lifeRedraw();
  if (location.hash.startsWith('#/liv')) toast(`🎲 ${by ? by + ' slog – ' : ''}${s.players[res.win].name} börjar!`, 3500);
}
function lifeMore(i) {
  const s = lifeState(), p = s.players[i];
  const val = (key, j, n) => key === 'poison' ? p.poison : key === 'cmd' ? p.cmd[j] || 0 : key === 'ctr' ? p.ctr?.[CTRS[j][0]] || 0 : p.tok?.[n] || 0;
  const row = (label, key, j, n) => `<div class="row" style="justify-content:space-between"><span>${label}</span><span class="row"><button class="btn small" data-k="${key}" data-j="${j ?? ''}" data-n="${esc(n || '')}" data-d="-1">−</button><b style="min-width:2rem;text-align:center">${val(key, j, n)}</b><button class="btn small" data-k="${key}" data-j="${j ?? ''}" data-n="${esc(n || '')}" data-d="1">+</button></span></div>`;
  const toks = Object.keys(p.tok || {});
  const draft = $('#tokName')?.value || '';
  openModal(`<div class="row"><h2 style="margin:0">${esc(p.name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <h3>Markörer</h3><div class="row">${MARKS.map(([k, ic, l, why], j) => `<button class="btn small ${s.marks?.[k] === i ? 'primary' : ''}" data-k="mark" data-j="${j}" data-d="1" title="${esc(why)}">${ic} ${l}${s.marks?.[k] != null && s.marks[k] !== i && s.players[s.marks[k]] ? ` <span class="small">(${esc(s.players[s.marks[k]].name)})</span>` : ''}</button>`).join('')}</div>
    <p class="muted small" style="margin:.2rem 0">Bara en spelare i taget. Tryck för att ta över, tryck igen för att ta bort.</p>
    <h3>Gift</h3>${row('☠ Giftmarkörer (10 = ute)', 'poison')}
    <h3>Befälhavarskada (21 = ute)</h3>${s.players.map((o, j) => j === i ? '' : row('⚔ från ' + esc(o.name), 'cmd', j)).join('')}
    <p class="muted small">Befälhavarskada drar också av liv.</p>
    <h3>Räknare</h3>${CTRS.map(([k, ic, l], j) => row(`${ic} ${l}${k === 'tax' ? ` <span class="muted small">(spelad ur command zone, kostar +${(p.ctr?.tax || 0) * 2})</span>` : ''}`, 'ctr', j)).join('')}
    <h3>Tokens</h3>${toks.map(t => row('◆ ' + esc(t), 'tok', '', t)).join('') || '<p class="muted small" style="margin:.2rem 0">Inga tokens.</p>'}
    <div class="row small" style="flex-wrap:wrap;margin-top:.4rem">${TOKENS.filter(t => !toks.includes(t)).map(t => `<button class="btn small" data-k="tok" data-n="${esc(t)}" data-d="1">+ ${esc(t)}</button>`).join('')}</div>
    <div class="row" style="margin-top:.4rem"><input type="text" id="tokName" maxlength="24" placeholder="Annan token, t.ex. Dragon 4/4" style="flex:1" value="${esc(draft)}"><button class="btn small" id="tokAdd">Lägg till</button></div>`, box => {
    box.dataset.lifeMore = i;
    const addTok = () => { const n = cleanTok($('#tokName', box).value); if (!n) return; $('#tokName', box).value = ''; lifeOp(i, 'tok', 1, undefined, n); lifeMore(i); lifeRedraw(); };
    $('#tokName', box).onkeydown = e => { if (e.key === 'Enter') addTok(); };
    box.onclick = e => {
      if (e.target.closest('#tokAdd')) return addTok();
      const b = e.target.closest('[data-k]'); if (!b) return;
      const k = b.dataset.k;
      lifeOp(i, k, +b.dataset.d, ['cmd', 'ctr', 'mark'].includes(k) ? +b.dataset.j : undefined, k === 'tok' ? b.dataset.n : undefined);
      lifeMore(i); lifeRedraw();
    };
  });
}
const lastDeckId = () => S.decks.slice().sort((a, b) => b.updated - a.updated)[0]?.id || '';
// konton utan namn syns inte för de andra (spelare i livräknaren, bytesbörsen), så fråga en gång per besök
function askName() {
  if (S.profile?.name || sessionStorage.getItem('lv-askname') || !$('#modal').hidden) return;
  try { sessionStorage.setItem('lv-askname', '1'); } catch {}
  openModal(`<h2 style="margin-top:0">Vad heter du?</h2>
    <p class="muted small">Namnet visas för kompisarna, så att de kan välja dig som spelare i livräknaren och se vem som har kort till byte.</p>
    <p><input type="text" id="anName" maxlength="20" placeholder="T.ex. Jonte" style="width:100%"></p>
    <p class="row"><span class="spacer"></span><button class="btn" data-close>Senare</button><button class="btn primary" id="anSave">Spara</button></p>`, box => {
    $('#anName', box).focus();
    $('#anName', box).onkeydown = e => { if (e.key === 'Enter') $('#anSave', box).click(); };
    $('#anSave', box).onclick = async () => {
      const name = $('#anName', box).value.trim(); if (!name) return toast('Skriv ett namn');
      try { await api('/api/profile', { method: 'PUT', body: { name } }); S.profile.name = name; closeModal(); toast('Namnet är sparat'); }
      catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
    };
  });
}
const useUsers = () => !!(S.cloud && S.v10 && S.profile?.id && S.users?.length);
function lifeEnd() {
  const s = lifeState();
  const alive = s.players.map((p, i) => ({ p, i })).filter(x => !isOut(x.p, s));
  const myDeck = s.room ? s.myDeck : s.setup.deck;
  openModal(`<div class="row"><h2 style="margin:0">Vem vann?</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="grid" style="margin-top:.6rem">${s.players.map((p, i) => `<button class="btn ${alive.length === 1 && alive[0].i === i ? 'primary' : ''}" data-win="${i}">${esc(p.name)}</button>`).join('')}<button class="btn" data-win="draw">Oavgjort</button></div>
    <p class="muted small">${myDeck ? 'Matchen sparas i spelloggen med din lek.' : 'Ingen lek vald, matchen sparas inte i spelloggen.'}${s.room ? ' Matchen avslutas för alla vid bordet, och var och en sparar den i sin egen spellogg.' : ''}</p>
    <div class="row" style="margin-top:.8rem"><span class="spacer"></span><button class="btn small" id="lAbort">Avbryt matchen utan resultat</button></div>`, box => {
    $('#lAbort', box).onclick = () => {
      if (!confirm('Avbryta matchen? Den sparas inte i spelloggen.')) return;
      if (s.room) roomSend({ t: 'end', win: null, by: s.players[s.me]?.name });
      lifeFinish(null);
    };
    box.onclick = e => {
      const b = e.target.closest('[data-win]'); if (!b) return;
      if (s.room) roomSend({ t: 'end', win: b.dataset.win, by: s.players[s.me]?.name });
      lifeFinish(b.dataset.win);
    };
  });
}
// matchen är slut (här eller hos någon annan vid bordet): spara i egen spellogg och stäng
async function lifeFinish(w, by) {
  const s = lifeState();
  if (!s?.players) return;
  // parti i en turnering: resultatet går till turneringen, som själv sparar matchen i allas spellogg
  const tref = s.tour || s.setup?.tour;
  if (tref) {
    if (by) toast(w == null ? `${by} avbröt partiet` : 'Partiet är slut');
    else if (w == null) toast('Partiet avbröts');
    else if (typeof tourGameDone === 'function') await tourGameDone(tref, w === 'draw' ? 'draw' : s.players[+w]?.uid);
    roomLeave(); lifeState.s = {}; saveLife();
    if (!location.hash.startsWith('#/liv')) return;
    closeModal(); wakeLock(false); document.body.classList.remove('life-on');
    location.hash = '#/matcher/turnering/' + tref.id;
    return;
  }
  // en telefon: jag är den plats där mitt konto är valt (eller plats 1 utan konton). Är jag inte med sparas inget hos mig.
  const myIdx = s.setup?.uids ? s.setup.uids.indexOf(S.profile?.id) : 0;
  const me = s.room ? s.me : myIdx >= 0 ? myIdx : null, d = S.decks.find(x => x.id === (s.room ? s.myDeck : s.setup.deck));
  let voteG = null;
  if (w != null && d && me != null) {
    const result = w === 'draw' ? 'draw' : +w === me ? 'win' : 'loss';
    const mins = Math.round((Date.now() - s.start) / 60000);
    const uids = s.players.map(p => p.uid), mid = 'liv-' + Math.round(s.start);
    const linked = !!(S.v10 && uids.every(Boolean) && uids[me] === S.profile?.id);
    try {
      const g = await api('/api/games', { method: 'POST', body: { deck_id: d.id, deck_name: d.name, result, players: s.players.length, match_id: linked ? mid : undefined,
        opponents: s.players.filter((_, i) => i !== me).map(p => p.name).join(', '), notes: `Livräknare: ${w === 'draw' ? 'oavgjort' : s.players[+w].name + ' vann'}, ${mins} min`,
        ...(S.v14 ? { details: lifeDetails(s, w, me, mins) } : {}) } });
      S.games = [g, ...S.games.filter(x => x.id !== g.id)]; voteG = g;
      if (typeof afterGameSaved === 'function') afterGameSaved(g);
      let msg = 'Matchen är sparad';
      if (linked) {
        try { const k = await api('/api/match-log', { method: 'POST', body: { match: mid, players: uids, winner: w === 'draw' ? null : +w, minutes: mins } }); if (k) msg = 'Matchen är sparad hos alla'; }
        catch (err) { msg = 'Sparad hos dig, men inte hos de andra: ' + err.message; }
      }
      toast(msg, 4000);
    } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
  } else if (by) toast(w == null ? `${by} avbröt matchen` : 'Matchen är slut');
  else if (w == null) toast('Matchen avbröts');
  roomLeave();
  lifeState.s = { setup: s.setup, myDeck: s.myDeck }; saveLife();
  if (!location.hash.startsWith('#/liv')) return;
  closeModal(); wakeLock(false); document.body.classList.remove('life-on');
  location.hash = '#/matcher';
  if (voteG && w !== 'draw' && typeof tableVote === 'function') setTimeout(() => tableVote(voteG, s.players.map(p => p.name), me), 300);
}
