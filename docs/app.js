// Manakeep – gränssnitt (vanilla JS, ingen byggprocess)
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// datum här och nu, inte i UTC (annars blir det gårdagens datum strax efter midnatt)
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const kr = n => n == null ? '–' : n.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr';
const eur = n => n == null ? '–' : '€' + n.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const S = { decks: [], collection: {}, settings: {}, cards: {}, alara: {}, tab: 'lista', basicsOwned: true, notFound: new Set(), alaraRun: null };
try { S.basicsOwned = localStorage.getItem('basicsOwned') !== '0'; S.view = localStorage.getItem('lv-view') || 'lista'; } catch {}
Object.assign(S, { trade: {}, games: [], profile: { name: '' }, cloud: false, trades: null, publicDecks: null, edhrec: {} });
Object.assign(S, { wishlist: [], loans: [], v3: false, rate: 11.5, combos: {}, offline: false });
Object.assign(S, { colmeta: {}, v4: false, bookings: null, v6: false, v7: false, events: null, valueLog: null });
try { S.group = localStorage.getItem('lv-group') || 'typ'; } catch {}
// ungefärligt värde i kronor från Scryfalls europris (Cardmarket, billigaste versionen).
// Svenska butiker tar i snitt ca 30 % mer för samma version (jämfört mot Alara), så det är standard.
const MARKUP = 1.3;
try { S.priceLevel = localStorage.getItem('lv-price') === 'cm' ? 'cm' : 'butik'; } catch { S.priceLevel = 'butik'; }
const sek = e => e * S.rate * (S.priceLevel === 'cm' ? 1 : MARKUP);
const krE = e => e == null ? '–' : (e > 0 && sek(e) < 1 ? '<1' : Math.round(sek(e)).toLocaleString('sv-SE')) + ' kr';
const priceWhat = () => S.priceLevel === 'cm' ? 'Cardmarket-pris, billigaste versionen' : 'ungefärligt svenskt butikspris (Cardmarket + 30 %)';
const lentQty = name => S.loans.filter(l => l.name === name).reduce((a, l) => a + l.qty, 0);

const BASICS = new Set(['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes', 'Snow-Covered Plains', 'Snow-Covered Island', 'Snow-Covered Swamp', 'Snow-Covered Mountain', 'Snow-Covered Forest']);
const TYPE_ORDER = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land'];
const TYPE_SV = { Commander: 'Befälhavare', Creature: 'Varelser', Planeswalker: 'Planeswalkers', Battle: 'Strider', Instant: 'Instants', Sorcery: 'Sorceries', Artifact: 'Artefakter', Enchantment: 'Förtrollningar', Land: 'Länder', Other: 'Övrigt', side: 'Sidolek', maybe: 'Kanske' };
// format: cmd = befälhavare i kommandozonen och 1 ex per kort, size = exakt antal (cmd) eller min = minsta huvudlek,
// legal = Scryfalls nyckel för vilka kort som är tillåtna, life = startliv
const FORMATS = {
  commander: { n: 'Commander', cmd: true, size: 100, legal: 'commander', life: 40, note: 'Befälhavare + 99 kort, 1 ex av varje.' },
  modern: { n: 'Modern', min: 60, side: 15, copies: 4, legal: 'modern', life: 20 },
  standard: { n: 'Standard', min: 60, side: 15, copies: 4, legal: 'standard', life: 20 },
  pioneer: { n: 'Pioneer', min: 60, side: 15, copies: 4, legal: 'pioneer', life: 20 },
  legacy: { n: 'Legacy', min: 60, side: 15, copies: 4, legal: 'legacy', life: 20 },
  vintage: { n: 'Vintage', min: 60, side: 15, copies: 4, legal: 'vintage', life: 20, note: 'Begränsade kort får bara finnas i 1 ex.' },
  pauper: { n: 'Pauper', min: 60, side: 15, copies: 4, legal: 'pauper', life: 20, note: 'Bara commons.' },
  brawl: { n: 'Brawl', cmd: true, size: 60, legal: 'standardbrawl', life: 25, note: 'Befälhavare + 59 kort ur Standard, 1 ex av varje.' },
  paupercommander: { n: 'Pauper Commander', cmd: true, size: 100, legal: 'paupercommander', life: 30, note: 'Uncommon-varelse som befälhavare + 99 commons.' },
  oathbreaker: { n: 'Oathbreaker', cmd: true, size: 60, legal: 'oathbreaker', life: 20, note: 'Planeswalker + signaturbesvärjelse + 58 kort.' },
  casual: { n: 'Fritt', min: 0, copies: 0, legal: null, life: 20, note: 'Inga regler kontrolleras – för köksbordet.' },
};
const FORMAT_SV = Object.fromEntries(Object.entries(FORMATS).map(([k, f]) => [k, f.n]));
const fmtOf = d => FORMATS[d?.format] || FORMATS.commander;
// har leken befälhavare och 1 ex per kort (Commander, Brawl, Pauper Commander, Oathbreaker)
const isCmdFmt = d => !!fmtOf(d).cmd;
// format som går att välja: bara Commander och Modern tills databasen tar emot fler (v20)
const fmtChoices = () => S.v20 || !S.cloud ? Object.keys(FORMATS) : ['commander', 'modern'];
const fmtOptions = cur => fmtChoices().concat(fmtChoices().includes(cur) || !cur ? [] : [cur]).map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(FORMAT_SV[k])}</option>`).join('');
// mallen för luckor och tumregler: Commander-mallen för 100-kortslekar med befälhavare, Modern-mallen för 60-kortslekar
const gapFmt = d => ['commander', 'paupercommander'].includes(d?.format) ? 'commander' : isCmdFmt(d) ? null : 'modern';

// ---------- API ----------
async function api(path, opts = {}) {
  if (window.LV_BACKEND) return window.LV_BACKEND(path, opts); // molnläge, se backend.js
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); // glider in varje gång
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}

async function ensureCards(names, fresh) {
  const need = [...new Set(names)].filter(n => fresh || (!S.cards[n] && !S.notFound.has(n)));
  const missing = [];
  for (let i = 0; i < need.length; i += 400) {
    const part = need.slice(i, i + 400);
    const { cards, notFound } = await api('/api/cards', { method: 'POST', body: { names: part, fresh: !!fresh } });
    Object.assign(S.cards, cards);
    for (const n of part) if (!cards[n]) S.notFound.add(n);
    missing.push(...notFound);
  }
  return missing;
}

// Sparar strax efter senaste ändringen. Varje lek har sin egen väntetid, så att två lekar inte tar ut varandra.
const saveDeckSoon = (() => {
  const wait = new Map(); // id -> { t, deck }
  const send = id => {
    const w = wait.get(id); if (!w) return;
    clearTimeout(w.t); wait.delete(id);
    return api('/api/decks/' + id, { method: 'PUT', body: w.deck }).catch(e => toast('Kunde inte spara: ' + e.message, 4000));
  };
  const f = deck => { logDeckChange(deck); clearTimeout(wait.get(deck.id)?.t); wait.set(deck.id, { deck, t: setTimeout(() => send(deck.id), 350) }); };
  f.flush = () => Promise.all([...wait.keys()].map(send));
  f.cancel = id => { clearTimeout(wait.get(id)?.t); wait.delete(id); };
  return f;
})();
// appen läggs undan eller stängs: spara direkt i stället för att vänta
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDeckSoon.flush(); });
addEventListener('pagehide', () => saveDeckSoon.flush());
// leken var ändrad på en annan enhet och har slagits ihop i databasen (backend.js): ta in det i leken på skärmen
addEventListener('lv-deck-merged', ev => {
  const { id, was, deck: got } = ev.detail, deck = S.decks.find(d => d.id === id);
  if (!deck) return;
  const next = window.LV_MERGE(was, deck, got), key = c => c.board + '|' + c.name, old = {};
  for (const c of deck.cards) (old[key(c)] ||= []).push(c);
  // samma kortobjekt behålls, så att en öppen kortruta fortsätter att gälla rätt kort
  const cards = next.cards.map(c => { const o = old[key(c)]?.shift(); if (!o) return c; for (const k of Object.keys(o)) delete o[k]; return Object.assign(o, c); });
  Object.assign(deck, next, { cards, cover: next.cover || '', updated: got.updated });
  logBase.set(deck, deckCounts(deck));
  toast('Leken var ändrad på en annan enhet. Ändringarna är ihopslagna.', 4500);
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if (!typing && $('#modal').hidden && (location.hash.startsWith('#/lek/' + id) || location.hash.startsWith('#/lekar'))) ensureCards(cards.map(c => c.name)).catch(() => {}).finally(render);
});
// ---------- ändringslogg per lek (v14) ----------
// Varje sparning jämförs med förra läget; ändringar samma dag slås ihop. deck.log = [{ d, c: { namn: +/-antal } }], nyast först.
const logBase = new WeakMap();
const deckCounts = deck => { const o = {}; for (const c of deck.cards) if (c.board !== 'maybe') o[c.name] = (o[c.name] || 0) + c.qty; return o; };
const markDeckBase = deck => { if (deck && !logBase.has(deck)) logBase.set(deck, deckCounts(deck)); };
function logDeckChange(deck) {
  if (!S.v14 || !deck?.cards) return;
  const before = logBase.get(deck), now = deckCounts(deck);
  logBase.set(deck, now);
  if (!before) return;
  const diff = {};
  for (const n of new Set([...Object.keys(before), ...Object.keys(now)])) { const v = (now[n] || 0) - (before[n] || 0); if (v) diff[n] = v; }
  if (!Object.keys(diff).length) return;
  const day = localDay(), log = Array.isArray(deck.log) ? deck.log : [];
  let e = log[0]?.d === day ? log[0] : null;
  if (!e) { e = { d: day, c: {} }; log.unshift(e); }
  for (const [n, v] of Object.entries(diff)) { const t = (e.c[n] || 0) + v; if (t) e.c[n] = t; else delete e.c[n]; }
  if (!Object.keys(e.c).length) log.shift();
  deck.log = log.slice(0, 100);
}
function tabLog(deck, tab) {
  if (!S.v14) { tab.innerHTML = '<div class="card empty">Ändringsloggen behöver en uppdatering av databasen (v14).</div>'; return; }
  const log = deck.log || [], games = S.games.filter(g => g.deck_id === deck.id);
  const rec = gs => { const r = deckRecord(gs); return gs.length ? `${r.n} ${r.n === 1 ? 'match' : 'matcher'}: <b>${r.win}</b> V – ${r.loss} F${r.draw ? ` – ${r.draw} O` : ''} <span class="muted">(${r.pct} %)</span>` : '<span class="muted">inga matcher</span>'; };
  const after = (i) => games.filter(g => g.played_on >= log[i].d && (i === 0 || g.played_on < log[i - 1].d));
  const before = log.length ? games.filter(g => g.played_on < log[log.length - 1].d) : [];
  const chg = c => { const e = Object.entries(c), plus = e.filter(([, v]) => v > 0), minus = e.filter(([, v]) => v < 0);
    return `${plus.length ? `<div class="good small">${plus.map(([n, v]) => `+${v} ${esc(n)}`).join(', ')}</div>` : ''}${minus.length ? `<div class="bad small">${minus.map(([n, v]) => `−${-v} ${esc(n)}`).join(', ')}</div>` : ''}`; };
  // kort som kommit in: matcher sedan dess
  const added = [];
  for (let i = log.length - 1; i >= 0; i--) for (const [n, v] of Object.entries(log[i].c)) if (v > 0 && deck.cards.some(c => c.name === n && c.board !== 'maybe')) added.push({ name: n, d: log[i].d });
  const seen = new Set(), recent = added.reverse().filter(x => !seen.has(x.name) && seen.add(x.name)).slice(0, 12)
    .map(x => ({ ...x, r: deckRecord(games.filter(g => g.played_on >= x.d)) })).filter(x => x.r.n);
  tab.innerHTML = `<div class="grid cols-2">
    <div class="card"><h2>Ändringar</h2>
      ${log.length ? `<ul class="chlog">${log.map((e, i) => `<li><div class="row"><b>${esc(e.d)}</b><span class="spacer"></span><span class="small">${rec(after(i))}</span></div>${chg(e.c)}</li>`).join('')}
        ${before.length ? `<li><div class="row"><b class="muted">Innan loggen</b><span class="spacer"></span><span class="small">${rec(before)}</span></div></li>` : ''}</ul>`
        : '<p class="muted">Inga ändringar loggade än. Från och med nu sparas allt du lägger till och tar bort, en rad per dag.</p>'}
      <p class="muted small">Matcherna räknas från ändringens dag fram till nästa ändring. Kort i "Kanske" räknas inte.</p></div>
    <div class="card" style="align-self:start"><h2>Nya kort och hur det gått</h2>
      ${recent.length ? `<table class="small"><thead><tr><th>Kort</th><th>In</th><th class="num">Matcher sedan</th><th class="num">Vinst</th></tr></thead><tbody>${recent.map(x => `<tr><td>${esc(x.name)}</td><td class="muted">${esc(x.d)}</td><td class="num">${x.r.n}</td><td class="num"><b>${x.r.pct} %</b></td></tr>`).join('')}</tbody></table>
        <p class="muted small">Hela lekens resultat sedan kortet kom in, inte bara matcher där kortet spelades.</p>` : '<p class="muted small">När du har bytt in kort och spelat matcher syns hur det gått här.</p>'}
      ${games.length ? `<p class="small">Totalt med leken: ${rec(games)}</p>` : ''}</div>
  </div>`;
}

async function setOwned(name, qty) {
  qty = Math.max(0, qty | 0);
  if (qty > (S.collection[name] || 0)) cardsAdded(qty - (S.collection[name] || 0));
  if (qty > (S.collection[name] || 0)) (S.colmeta[name] = S.colmeta[name] || { prints: [] }).added = Date.now();
  if (qty) S.collection[name] = qty; else { delete S.collection[name]; delete S.colmeta[name]; }
  await api('/api/collection', { method: 'PUT', body: { [name]: qty } });
  // färre ex än angivna utgåvor: ta bort från de senast angivna
  const pr = S.colmeta[name]?.prints || [];
  let over = pr.reduce((a, p) => a + p.qty, 0) - qty;
  if (qty && over > 0) {
    const next = pr.map(p => ({ ...p }));
    for (let i = next.length - 1; i >= 0 && over > 0; i--) { const d = Math.min(over, next[i].qty); next[i].qty -= d; over -= d; }
    await savePrints(name, next.filter(p => p.qty > 0)).catch(() => {});
  }
}
// utgåvor och foil per kort i samlingen: [{ id, set, cn, foil, qty, eur }]
async function savePrints(name, prints) {
  const r = await api('/api/prints', { method: 'PUT', body: { name, prints } });
  (S.colmeta[name] = S.colmeta[name] || { added: Date.now() }).prints = r.prints || prints;
}
const printsOf = name => S.colmeta[name]?.prints || [];
// värdet för ett antal ex: dina angivna utgåvor först (foil, specialutgåvor), resten till billigaste versionen
function cardVal(name, qty) {
  const c = S.cards[name];
  let v = 0, left = qty, any = c?.eur != null;
  for (const p of printsOf(name)) {
    if (left <= 0) break;
    const e = p.eur ?? (p.foil ? c?.eur_foil : null) ?? c?.eur;
    if (e == null) continue;
    const k = Math.min(left, p.qty); v += e * k; left -= k; any = true;
  }
  return any ? v + left * (c?.eur || 0) : null;
}
const ownPrinted = (name, qty) => printsOf(name).some(p => p.eur != null) && cardVal(name, qty) !== (S.cards[name]?.eur ?? 0) * qty;
const foilQty = name => printsOf(name).filter(p => p.foil).reduce((a, p) => a + p.qty, 0);
// ex utan angiven utgåva
const unknownOf = name => Math.max(0, (S.collection[name] || 0) - printsOf(name).reduce((a, p) => a + p.qty, 0));
// värde för det man äger: angivna utgåvor med sina priser, resten till billigaste versionen
function colValue(name) {
  const c = S.cards[name], q = S.collection[name] || 0;
  let v = 0, n = 0;
  for (const p of printsOf(name)) { v += (p.eur ?? (p.foil ? c?.eur_foil : null) ?? c?.eur ?? 0) * p.qty; n += p.qty; }
  return v + Math.max(0, q - n) * (c?.eur || 0);
}
// bild för en viss utgåva: Scryfalls bildadress byggs av kortets id
const printImg = (p, size = 'normal') => p?.id ? `https://cards.scryfall.io/${size}/front/${p.id[0]}/${p.id[1]}/${p.id}.jpg` : '';
// bilden som visas för ett kort i samlingen: första angivna utgåvan, annars standardbilden
const printOf1 = name => printsOf(name).find(p => p.id);
// det k:te exemplaret av ett kort man äger (versionerna i tur och ordning, efter antal)
const printFor = (name, k) => { const l = printsOf(name).filter(p => p.id).flatMap(p => Array(p.qty).fill(p)); return l.length ? l[k % l.length] : null; };
const ownImg = name => printImg(printsOf(name).find(p => p.id)) || S.cards[name]?.image || '';
const printLabel = p => `${p.foil ? '✦ foil ' : ''}${(p.set || '').toUpperCase()}${p.cn ? ' #' + p.cn : ''}${p.lang && p.lang !== 'en' ? ' · ' + langName(p.lang).toLowerCase() : ''}`;
// språk på kort: Scryfalls kod → landsflagga och namn
const LANGS = { en: ['gb', 'Engelska'], ja: ['jp', 'Japanska'], ru: ['ru', 'Ryska'], de: ['de', 'Tyska'], fr: ['fr', 'Franska'], it: ['it', 'Italienska'], es: ['es', 'Spanska'], pt: ['br', 'Portugisiska'], ko: ['kr', 'Koreanska'], zhs: ['cn', 'Kinesiska (förenklad)'], zht: ['tw', 'Kinesiska (traditionell)'], he: ['il', 'Hebreiska'], ar: ['sa', 'Arabiska'], grc: ['gr', 'Forngrekiska'], la: [null, 'Latin'], sa: [null, 'Sanskrit'], ph: [null, 'Phyrexiska'], qya: [null, 'Quenya'] };
const langName = l => LANGS[l]?.[1] || (l || '').toUpperCase();
const langFlag = (l, always) => !l || (l === 'en' && !always) ? '' : LANGS[l]?.[0]
  ? `<img class="flag" src="https://flagcdn.com/w40/${LANGS[l][0]}.png" alt="${esc(l.toUpperCase())}" title="${esc(langName(l))}">`
  : `<span class="flag flag-txt" title="${esc(langName(l))}">${esc(l.toUpperCase())}</span>`;

// ---------- regler ----------
const owned = name => S.collection[name] || (S.basicsOwned && BASICS.has(name) ? 999 : 0);
// ex som sitter i ihopbyggda lekar: [{ id, name, qty }]
function builtIn(name) {
  if (S.basicsOwned && BASICS.has(name)) return [];
  const out = [];
  for (const d of S.decks) {
    if (!d.built) continue;
    const qty = d.cards.filter(c => c.name === name && c.board !== 'maybe').reduce((a, c) => a + c.qty, 0);
    if (qty) out.push({ id: d.id, name: d.name, qty });
  }
  return out;
}
const reserved = (name, deck) => deck?.built ? 0 : builtIn(name).reduce((a, x) => a + x.qty, 0);
// ex som är lediga för en lek: en ihopbyggd lek räknar allt, andra lekar bara det som inte sitter i en ihopbyggd
const free = (name, deck) => Math.max(0, owned(name) - reserved(name, deck));
// så många ex som samlingen måste ha för att leken ska få sina utan att ta från en ihopbyggd lek
const ownTarget = (name, deck, need) => Math.max(S.collection[name] || 0, need + reserved(name, deck));
function mainType(card) {
  const t = (card?.type_line || '').split(' // ')[0];
  return TYPE_ORDER.find(x => t.includes(x)) || 'Other';
}
function isFreeQty(name) {
  return BASICS.has(name) || S.cards[name]?.any_number;
}

// får kortet vara befälhavare? Räknas på framsidan: legendarisk varelse, fordon, rymdskepp som blir varelse,
// Background (tillsammans med "Choose a Background") och kort som själva säger det. I Brawl även planeswalkers.
function canCommand(card, fmt = 'commander') {
  const t = (card?.type_line || '').split(' // ')[0], o = card?.oracle_text || '';
  if (fmt === 'oathbreaker') return /Planeswalker|Instant|Sorcery/.test(t);
  if (fmt === 'paupercommander') return /Creature/.test(t);
  if (/can be your commander/i.test(o)) return true;
  if (!/Legendary/.test(t)) return false;
  return /Creature|Vehicle|Background/.test(t) || (/Spacecraft/.test(t) && (!!card.commander_ok || /artifact creature at/i.test(o)))
    || /isn[’']t on the battlefield, it[’']s an? [^.]*creature/i.test(o) || (fmt === 'brawl' && /Planeswalker/.test(t));
}
function deckIssues(deck) {
  const out = [];
  const inDeck = deck.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const total = inDeck.reduce((a, c) => a + c.qty, 0);
  const side = deck.cards.filter(c => c.board === 'side').reduce((a, c) => a + c.qty, 0);
  const fmt = FORMATS[deck.format] ? deck.format : 'commander', F = FORMATS[fmt];
  if (fmt === 'casual') return [['good', 'Fritt format – inga regler kontrolleras.']];
  if (F.cmd) {
    const cmd = deck.cards.filter(c => c.board === 'commander');
    if (!cmd.length) out.push(['warn', 'Ingen befälhavare vald. Klicka ★ på ett kort.']);
    if (total !== F.size) out.push([total > F.size ? 'bad' : 'warn', `${total} av ${F.size} kort.`]);
    const ident = new Set(cmd.flatMap(c => S.cards[c.name]?.color_identity || []));
    for (const c of cmd) {
      const i = S.cards[c.name]; if (!i) continue;
      if (!canCommand(i, fmt)) out.push(['bad', `${c.name} kan inte vara befälhavare.`]);
    }
    for (const c of inDeck) {
      if (c.qty > 1 && !isFreeQty(c.name)) out.push(['bad', `${c.name}: ${c.qty} ex – ${F.n} tillåter bara 1.`]);
      const info = S.cards[c.name];
      if (cmd.length && info && c.board !== 'commander' && info.color_identity.some(x => !ident.has(x))) out.push(['bad', `${c.name} ligger utanför befälhavarens färger.`]);
    }
  } else {
    if (total < F.min) out.push(['warn', `${total} kort i huvudleken (minst ${F.min}).`]);
    if (side > F.side) out.push(['bad', `${side} kort i sidoleken (max ${F.side}).`]);
    const counts = {};
    for (const c of deck.cards) if (c.board !== 'maybe') counts[c.name] = (counts[c.name] || 0) + c.qty;
    for (const [n, q] of Object.entries(counts)) {
      if (isFreeQty(n)) continue;
      if (fmt === 'vintage' && q > 1 && S.cards[n]?.legalities?.vintage === 'restricted') out.push(['bad', `${n}: ${q} ex – begränsat i Vintage, max 1.`]);
      else if (q > F.copies) out.push(['bad', `${n}: ${q} ex – max ${F.copies}.`]);
    }
  }
  for (const c of deck.cards) {
    if (c.board === 'maybe') continue;
    const info = S.cards[c.name];
    if (!info) { out.push(['warn', `Hittar inte "${c.name}" hos Scryfall – kontrollera stavningen.`]); continue; }
    const l = info.legalities?.[F.legal];
    if (fmt === 'vintage' && l === 'restricted') continue;
    if (l === 'banned') out.push(['bad', `${c.name} är bannad i ${FORMAT_SV[fmt]}.`]);
    else if (l && l !== 'legal') out.push(['bad', `${c.name} är inte tillåten i ${FORMAT_SV[fmt]}.`]);
  }
  if (!out.length) out.push(['good', `Leken ser laglig ut för ${FORMAT_SV[fmt]}.`]);
  return out;
}

// ---------- roller (gissning från korttexten, kan ändras per kort) ----------
const ROLES = {
  Ramp: /add \{|adds? (one|two|three) mana|search your library for (a|an|up to \w+) (basic )?lands?|put (a|up to \w+) lands? cards? .*onto the battlefield|create (a|\w+) treasure/i,
  Kortdragning: /draws? (a|an|two|three|four|five|x|that many|\w+) cards?|investigate|exile the top .* you may play (it|them|those)|look at the top .* put .* into your hand/i,
  Removal: /destroy target|exile target|deals? (\d+|x) damage to (any target|target creature|target planeswalker|target permanent)|counter target|return target (creature|nonland permanent|permanent|artifact|enchantment) to (its|their) owner'?s hand|target creature gets -\d+\/-\d+|fights? (target|up to one target)/i,
  Massborttagning: /destroy all|exile all|all creatures get -|deals? (\d+|x) damage to each creature|return all (creatures|nonland)|each player sacrifices (all|\w+) creatures/i,
  Tutors: /search your library for (a|an|up to \w+) (?!basic|land)\w+/i,
};
const ROLE_ORDER = ['Ramp', 'Kortdragning', 'Removal', 'Massborttagning', 'Tutors'];
// mallen för Commander: [min, max]
const ROLE_TARGET = { Länder: [36, 38], Ramp: [10, 12], Kortdragning: [10, 12], Removal: [8, 10], Massborttagning: [2, 3] };
function rolesOf(c) {
  if (c.cat === 'none') return [];
  if (c.cat) return [c.cat];
  const info = S.cards[c.name];
  if (!info || mainType(info) === 'Land') return [];
  return ROLE_ORDER.filter(k => ROLES[k].test(info.oracle_text || ''));
}
function roleCounts(deck) {
  const play = deck.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const out = { Länder: 0, ...Object.fromEntries(ROLE_ORDER.map(k => [k, 0])) };
  for (const c of play) {
    if (mainType(S.cards[c.name]) === 'Land' && !c.cat) out.Länder += c.qty;
    for (const r of rolesOf(c)) out[r] += c.qty;
  }
  return out;
}

// ---------- Commander-bracket (uppskattning enligt Wizards bracket-system) ----------
const MLD = /destroy all (non\w+ )?lands|sacrifices? (all|\w+) lands|lands (you|your opponents|players) control don'?t untap|players can'?t untap more than/i;
// Wizards lista över game changers (beta-uppdateringen 14 december 2026). Egen lista eftersom Scryfall och sparade kort kan ligga efter.
const GAME_CHANGERS = new Set(["Drannith Magistrate", "Enlightened Tutor", "Farewell", "Humility", "Serra's Sanctum", "Smothering Tithe", "Teferi's Protection",
  "Cyclonic Rift", "Displacer Kitten", "Fierce Guardianship", "Force of Will", "Gifts Ungiven", "Intuition", "Mana Drain", "Mystical Tutor", "Narset, Parter of Veils", "Rhystic Study", "Thassa's Oracle",
  "Ad Nauseam", "Bolas's Citadel", "Braids, Cabal Minion", "Demonic Consultation", "Demonic Tutor", "Entomb", "Griselbrand", "Imperial Seal", "Necropotence", "Opposition Agent", "Orcish Bowmasters", "Tainted Pact", "Tergrid, God of Fright", "Vampiric Tutor",
  "Gamble", "Jeska's Will", "Underworld Breach",
  "Crop Rotation", "Gaea's Cradle", "Natural Order", "Seedborn Muse", "Survival of the Fittest", "Sylvan Primordial", "Worldly Tutor",
  "Aura Shards", "Grand Arbiter Augustin IV", "Notion Thief",
  "Ancient Tomb", "Chrome Mox", "Field of the Dead", "Gemstone Caverns", "Glacial Chasm", "Grim Monolith", "Lion's Eye Diamond", "Mana Vault", "Mishra's Workshop", "Mox Amber", "Mox Diamond", "Mox Opal", "The One Ring", "The Tabernacle at Pendrell Vale"]);
// kategorin "Permanent Fast Mana": inte tillåten i bracket 3, högst tre i bracket 4
const FAST_MANA = new Set(["Ancient Tomb", "Chrome Mox", "Gaea's Cradle", "Gemstone Caverns", "Grim Monolith", "Lion's Eye Diamond", "Mana Vault", "Mishra's Workshop", "Mox Amber", "Mox Diamond", "Mox Opal", "Serra's Sanctum"]);
const isGC = name => GAME_CHANGERS.has(name) || GAME_CHANGERS.has(String(name).split(' // ')[0]);
const BRACKET_SV = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' };
function bracketInfo(deck) {
  const play = deck.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const gc = [...new Set(play.filter(c => isGC(c.name)).map(c => c.name))];
  const fast = gc.filter(n => FAST_MANA.has(n));
  const mld = play.filter(c => MLD.test(S.cards[c.name]?.oracle_text || '')).map(c => c.name);
  const extra = play.filter(c => /take an extra turn/i.test(S.cards[c.name]?.oracle_text || '')).map(c => c.name);
  const cmb = S.combos[deck.id]?.data;
  const two = cmb ? cmb.included.filter(x => x.uses.length <= 2) : null;
  const why = [];
  let b = 2;
  if (gc.length) { b = 3; why.push(`${gc.length} game changer${gc.length > 1 ? 's' : ''}`); }
  if (fast.length) { b = 4; why.push(`${fast.length} med snabb mana (${fast.join(', ')})`); }
  if (gc.length > 3) b = Math.max(b, 4);
  if (extra.length >= 2) { b = Math.max(b, 4); why.push(`${extra.length} kort med extra turer (högst ett i bracket 1–3)`); }
  if (two?.length) { b = Math.max(b, 4); why.push(`${two.length} kombo${two.length > 1 ? 's' : ''} med bara två kort`); }
  if (gc.length > 6 || fast.length > 3) b = 5;
  if (mld.length) { b = 5; why.push('massförstörelse av länder'); }
  return { b, gc, fast, mld, extra, two, why };
}

function missingCards(deck, includeMaybe = false) {
  const need = {};
  for (const c of deck.cards) if (includeMaybe || c.board !== 'maybe') need[c.name] = (need[c.name] || 0) + c.qty;
  return Object.entries(need).map(([name, qty]) => ({ name, qty, missing: Math.max(0, qty - free(name, deck)) })).filter(x => x.missing > 0);
}

// ---------- import ----------
function parseList(text, format) {
  const out = [];
  let board = 'main', sawHeader = false, blankSeen = false;
  for (let raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) { if (out.length) blankSeen = true; continue; }
    if (line.startsWith('//') || line.startsWith('#')) continue;
    const h = line.toLowerCase().replace(/[:\s]+$/, '');
    if (/^(commander|befälhavare)$/.test(h)) { board = 'commander'; sawHeader = true; continue; }
    if (/^(deck|main|mainboard|huvudlek)$/.test(h)) { board = 'main'; sawHeader = true; continue; }
    if (/^(sideboard|sidolek)$/.test(h)) { board = 'side'; sawHeader = true; continue; }
    if (/^(maybe|maybeboard|kanske)$/.test(h)) { board = 'maybe'; sawHeader = true; continue; }
    if (/^(companion|tokens?)$/.test(h)) { board = h.startsWith('token') ? 'skip' : 'side'; sawHeader = true; continue; }
    if (board === 'skip') continue;
    let b = board;
    if (/^sb:\s*/i.test(line)) { b = 'side'; line = line.replace(/^sb:\s*/i, ''); }
    else if (!sawHeader && blankSeen && format && !FORMATS[format]?.cmd) b = 'side';
    const m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    let qty = 1, name = line;
    if (m) { qty = +m[1]; name = m[2]; }
    const cmdTag = /\*cmdr\*|\[commander\]/i.test(name);
    name = name
      .replace(/\s+\*[A-Z]+\*/gi, '')          // *F* *CMDR*
      .replace(/\s+\[[^\]]*\]\s*$/g, '')      // [Commander]
      .replace(/\s+\([A-Z0-9]{2,6}\)(\s+[\w★-]+)?\s*$/i, '') // (SET) 123
      .replace(/\s+#.*$/, '')
      .trim();
    if (name.includes(' / ') && !name.includes(' // ')) name = name.replace(' / ', ' // ');
    if (name) out.push({ name, qty, board: cmdTag ? 'commander' : b });
  }
  return out;
}

function mergeCards(deck, list) {
  for (const n of list) {
    const ex = deck.cards.find(c => c.name.toLowerCase() === n.name.toLowerCase() && c.board === n.board);
    if (ex) ex.qty += n.qty; else deck.cards.push({ ...n });
  }
}
// Byt importerade namn mot Scryfalls stavning
function canonicalize(deck) {
  for (const c of deck.cards) {
    const hit = S.cards[c.name] || Object.values(S.cards).find(x => x.name.toLowerCase() === c.name.toLowerCase() || x.name.split(' // ')[0].toLowerCase() === c.name.toLowerCase());
    if (hit && hit.name !== c.name) { S.cards[hit.name] = hit; c.name = hit.name; }
  }
  // slå ihop dubbletter som uppstått
  const seen = {};
  deck.cards = deck.cards.filter(c => {
    const k = c.board + '|' + c.name;
    if (seen[k]) { seen[k].qty += c.qty; return false; }
    seen[k] = c; return true;
  });
}

function exportText(deck) {
  const by = b => deck.cards.filter(c => c.board === b).map(c => `${c.qty} ${c.name}`).join('\n');
  const parts = [];
  if (isCmdFmt(deck) && by('commander')) parts.push('Commander\n' + by('commander'));
  parts.push((isCmdFmt(deck) ? 'Deck\n' : '') + by('main'));
  if (by('side')) parts.push('Sideboard\n' + by('side'));
  if (by('maybe')) parts.push('Maybe\n' + by('maybe'));
  return parts.join('\n\n');
}

// länk till en lek på Archidekt -> { name, format, cards }; null om texten inte är en länk
async function fetchDeckUrl(text) {
  const t = text.trim();
  if (!/^https?:\/\/\S+$/i.test(t)) return null;
  const a = t.match(/archidekt\.com\/(?:api\/)?decks\/(\d+)/i);
  if (a) return api('/api/archidekt?id=' + a[1]);
  if (/moxfield\.com/i.test(t)) throw new Error('Moxfield tillåter inte att andra appar hämtar lekar. Öppna leken på Moxfield, välj Export → Copy as plain text och klistra in texten här i stället.');
  throw new Error('Bara länkar till Archidekt kan hämtas. Från andra sidor: kopiera lekens exporttext och klistra in den.');
}

// ---------- mana ----------
function manaHtml(cost) {
  if (!cost) return '';
  return cost.split(' // ').map(part => (part.match(/\{[^}]+\}/g) || []).map(s => {
    const v = s.slice(1, -1).replace('/', '');
    const cls = /^[WUBRG]$/.test(v) ? v : '';
    return `<span class="sym ${cls}">${esc(v.length > 2 ? v[0] : v)}</span>`;
  }).join('')).join(' // ');
}

// ---------- förhandsvisning ----------
document.addEventListener('mouseover', e => {
  const el = e.target.closest('[data-img]');
  const pv = $('#preview');
  if (!el) { pv.hidden = true; return; }
  const img = el.dataset.img; if (!img) return;
  $('img', pv).src = img; pv.hidden = false;
});
document.addEventListener('mousemove', e => {
  const pv = $('#preview'); if (pv.hidden) return;
  const x = e.clientX + 20 + 250 > innerWidth ? e.clientX - 270 : e.clientX + 20;
  const y = Math.min(e.clientY - 40, innerHeight - 360);
  pv.style.left = x + 'px'; pv.style.top = Math.max(8, y) + 'px';
});

// ---------- modal ----------
function openModal(html, onMount) {
  // ny ruta varje gång, så att lyssnare från förra innehållet inte hänger kvar
  const m = $('#modal'), old = $('.modal-box', m), box = old.cloneNode(false);
  old.replaceWith(box); box.innerHTML = html; m.hidden = false; $('#preview').hidden = true;
  onMount && onMount(box);
}
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function cardModal(name, deck) {
  const c = S.cards[name];
  const entry = deck && deck.cards.find(x => x.name === name);
  const have = S.collection[name] || 0, prints = have ? printsOf(name).filter(p => p.qty > 0) : [], unk = unknownOf(name);
  const main = prints.find(p => p.id), img = main ? printImg(main) : c?.image;
  const legal = (f, v) => v === 'legal' ? `<span class="pill good">${f} ✓</span>` : v === 'banned' ? `<span class="pill bad">${f}: bannad</span>` : v === 'restricted' ? `<span class="pill warn">${f}: begränsad</span>` : v ? `<span class="pill">${f}: ej tillåten</span>` : '';
  const loans = S.v3 ? S.loans.filter(l => l.name === name) : [];
  openModal(`
    <div class="cd-head"><h2>${esc(name)} ${c ? `<span class="cd-cost">${manaHtml(c.mana_cost)}</span>` : ''}</h2><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="cd-main">
      <div class="cd-img">${img ? `<button class="vp-img" data-zoom="${esc(main ? printImg(main, 'large') : c.image)}" title="Visa stor bild"><img id="cdImg" src="${esc(img)}" alt="${esc(name)}"></button>` : '<div class="noimg">Ingen bild</div>'}</div>
      <div class="cd-info">
        <p class="muted small" style="margin:0">${esc(c?.type_line || '')}</p>
        <p class="oracle">${esc(c?.oracle_text || '')}</p>
        <div class="cd-facts">${legal('Commander', c?.legalities.commander)}${legal('Modern', c?.legalities.modern)}${c && Object.keys(c.legalities || {}).length > 2 ? `<details class="cd-fmts"><summary class="small muted">Fler format</summary>${Object.entries(FORMATS).filter(([k, f]) => f.legal && k !== 'commander' && k !== 'modern').map(([, f]) => legal(f.n, c.legalities[f.legal])).join('')}</details>` : ''}${c && isGC(c.name) ? '<span class="pill warn" title="Kortet finns på Wizards lista över game changers och påverkar lekens bracket">game changer</span>' : ''}</div>
        <p class="small" style="margin:.5rem 0 0"><b>${krE(c?.eur)}</b> per kort <span class="muted">· Cardmarket ${eur(c?.eur)}</span></p>
      </div>
    </div>
    <section class="cd-box">
      <div class="row"><h3>Din samling</h3><span class="spacer"></span>${have ? `<span class="small">totalt ca <b>${krE(colValue(name))}</b></span>` : ''}</div>
      <div class="row"><span>Du äger</span><span class="stepper"><button class="btn small" data-own="-1" aria-label="En färre" ${have ? '' : 'disabled'}>−</button><input type="number" min="0" max="999" value="${have}" id="ownQty" aria-label="Antal"><button class="btn small" data-own="1" aria-label="En till">+</button></span><span>ex</span></div>
      ${S.v4 && have ? `<ul class="cd-vers">${prints.map(p => `<li ${p.id ? `data-swap="${esc(printImg(p))}" data-big="${esc(printImg(p, 'large'))}" title="Visa den här versionen"` : ''}>${p.id ? `<img src="${esc(printImg(p, 'small'))}" alt="">` : ''}<span>${langFlag(p.lang)}<span class="${p.foil ? 'foil' : ''}">${esc(printLabel(p))}</span></span><span class="spacer"></span><b>${p.qty} ex</b></li>`).join('')}${unk ? `<li class="muted"><span>utan version</span><span class="spacer"></span><b>${unk} ex</b></li>` : ''}</ul>
        <button class="btn small${unk ? ' primary' : ''}" id="toPrints">${prints.length ? 'Ändra versioner' : 'Välj versioner'}</button>` : ''}
      <div class="row" style="margin-top:.6rem">${S.v3 ? `<button class="btn small" id="toWish">${S.wishlist.some(w => w.name === name) ? '♥ På önskelistan' : '♡ Önskelista'}</button>` : ''}${S.v3 && have ? '<button class="btn small" id="loanOpen">↗ Låna ut…</button>' : ''}</div>
      ${loans.map(l => `<div class="row small">↗ ${l.qty} ex hos <b>${esc(l.borrower)}</b> sedan ${esc(l.lent_on)} <button class="btn small" data-back="${esc(l.id)}">Tillbaka ✓</button></div>`).join('')}
      ${S.v3 ? `<div class="row small" id="loanForm" hidden><input type="text" id="loanTo" placeholder="Vem lånar?" maxlength="60" style="flex:1;min-width:0"><input type="number" id="loanQty" min="1" max="99" value="1" style="width:4rem" aria-label="Antal"><button class="btn small" id="loanGo">Låna ut</button></div>` : ''}
    </section>
    ${entry ? `<section class="cd-box"><h3>I leken</h3><div class="row">
      <select id="boardSel">${['main', 'commander', 'side', 'maybe'].map(b => `<option value="${b}" ${entry.board === b ? 'selected' : ''}>${b === 'main' ? 'Huvudlek' : TYPE_SV[b] || 'Befälhavare'}</option>`).join('')}</select>
      <input type="number" id="deckQty" min="1" max="99" value="${entry.qty}" style="width:5rem" aria-label="Antal i leken"> ex
      <label class="small">Roll <select id="catSel"><option value="">Automatisk${(r => r.length ? ` (${r.join(', ')})` : '')(rolesOf({ name }))}</option>${[...ROLE_ORDER, 'Länder'].map(r => `<option ${entry.cat === r ? 'selected' : ''}>${r}</option>`).join('')}<option value="none" ${entry.cat === 'none' ? 'selected' : ''}>Ingen roll</option></select></label>
      ${c?.eur != null && sek(c.eur) >= 10 ? '<button class="btn small" id="cheapGo" title="Billigare kort som gör samma sak">Billigare alternativ</button>' : ''}
      <button class="btn small danger" id="rmDeck">Ta bort ur leken</button>
    </div></section>` : ''}
    <div class="cd-more"><button class="btn small" id="shopGo" aria-expanded="false">▸ I lager i svenska butiker</button>${c?.id ? '<button class="btn small" id="rulGo" aria-expanded="false">▸ Regelfrågor</button>' : ''}<button class="btn small" id="setsGo" aria-expanded="false">▸ Vilka set finns kortet i?</button></div>
    <div id="shopBox" class="small"></div><div id="rulBox" class="small"></div><div id="setsBox" class="small"></div>
    <div class="links" style="margin-top:.8rem">${buyLinks(name)}${c?.scryfall ? `<a href="${esc(c.scryfall)}" target="_blank" rel="noopener">Scryfall</a>` : ''}</div>`, box => {
    box.classList.add('cd');
    const reopen = () => { render(); cardModal(name, deck); };
    $('#ownQty', box).addEventListener('change', async e => { await setOwned(name, Math.max(0, +e.target.value || 0)); reopen(); });
    if (entry) {
      $('#boardSel', box).addEventListener('change', e => { entry.board = e.target.value; saveDeckSoon(deck); render(); });
      $('#deckQty', box).addEventListener('change', e => { entry.qty = Math.max(1, +e.target.value || 1); saveDeckSoon(deck); render(); });
      $('#catSel', box).addEventListener('change', e => { if (e.target.value) entry.cat = e.target.value; else delete entry.cat; saveDeckSoon(deck); render(); });
      if ($('#cheapGo', box)) $('#cheapGo', box).onclick = () => cheaperModal(name, deck);
      $('#rmDeck', box).onclick = () => { deck.cards.splice(deck.cards.indexOf(entry), 1); saveDeckSoon(deck); closeModal(); render(); toast(`${name} borttaget ur leken`); };
    }
    if ($('#toWish', box)) $('#toWish', box).onclick = async () => { await addToWishlist(name); reopen(); };
    if ($('#loanOpen', box)) $('#loanOpen', box).onclick = () => { $('#loanForm', box).hidden = false; $('#loanTo', box).focus(); };
    // fäll ut / ihop: regelfrågor och set hämtas första gången
    const toggle = (btn, el, load) => {
      btn.onclick = async () => {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', open); btn.textContent = (open ? '▾' : '▸') + btn.textContent.slice(1);
        el.hidden = !open; if (open && !el.dataset.done) { el.dataset.done = 1; el.innerHTML = skel('Hämtar…'); try { el.innerHTML = await load(); } catch (err) { delete el.dataset.done; el.innerHTML = `<p class="muted">Kunde inte hämta: ${esc(err.message)}</p>`; } }
      };
    };
    if ($('#rulGo', box)) toggle($('#rulGo', box), $('#rulBox', box), async () => {
      const r = await api('/api/rulings?id=' + c.id);
      return r.length ? r.map(x => `<p style="margin:.3rem 0"><span class="muted">${esc(x.date)}</span> ${esc(x.text)}</p>`).join('') : '<p class="muted">Inga förtydliganden för det här kortet.</p>';
    });
    // alla versioner i lager hos de svenska butikerna, billigast först
    toggle($('#shopGo', box), $('#shopBox', box), async () => {
      const r = await alaraFor(name);
      const list = r.offers || [];
      return list.length ? `<ul class="shop-list">${list.map(o => `<li${o.scry ? ` data-img="https://api.scryfall.com/cards/${esc(o.scry)}?format=image&amp;version=normal"` : ''}>${offerHtml(o)}</li>`).join('')}</ul>
        <p class="muted" style="margin:.3rem 0">${list.length} i lager hos ${esc((r.shops || ['Alara']).join(', '))}. Hämtat ${esc(shopWhen(r))} från butikernas sidor. Hämtas igen tidigast efter ett dygn.${r.partial ? ' Alara svarade inte just nu.' : ''}</p>`
        : `<p class="muted">Inget i lager hos ${esc((r.shops || ['Alara']).join(', '))} just nu.</p>`;
    });
    // alla set där kortet getts ut, nyaste först, med länk till setet
    toggle($('#setsGo', box), $('#setsBox', box), async () => {
      const all = await api('/api/prints?name=' + encodeURIComponent(name)), mine = new Set(printsOf(name).map(p => p.id));
      const sets = [];
      for (let p of all.slice().sort((a, b) => (b.released || '').localeCompare(a.released || ''))) {
        let s = sets.find(x => x.set === p.set);
        if (!s) sets.push(s = { set: p.set, name: p.set_name, released: p.released, prints: [] });
        const same = s.prints.find(x => x.cn === p.cn);
        if (!same) s.prints.push(p);
        else if (mine.has(p.id) || (p.lang === 'en' && same.lang !== 'en')) { if (mine.has(same.id)) p = { ...p, mineToo: true }; s.prints[s.prints.indexOf(same)] = p; }
      }
      return sets.length ? `<p class="muted" style="margin:.3rem 0">Finns i ${sets.length} set:</p><ul class="in-sets">${sets.map(s => {
        const lo = Math.min(...s.prints.map(p => p.eur ?? p.eur_foil ?? Infinity));
        return `<li><a href="#/set/${esc(s.set)}" data-close><b>${esc(s.set.toUpperCase())}</b> ${esc(s.name)}</a> <span class="muted">${esc((s.released || '').slice(0, 4))} · ${s.prints.map(p => `<span data-img="${esc(printImg(p))}" title="${esc(p.extra.join(', '))}">#${esc(p.cn)}${langFlag(p.lang)}${mine.has(p.id) || p.mineToo ? ' <b class="good">✓</b>' : ''}</span>`).join(', ')}${lo < Infinity ? ' · ' + krE(lo) : ''}</span></li>`;
      }).join('')}</ul>` : '<p class="muted">Hittade inga versioner.</p>';
    });
    if ($('#toPrints', box)) $('#toPrints', box).onclick = () => versionPicker(name, () => cardModal(name, deck));
    if ($('#loanGo', box)) $('#loanGo', box).onclick = async () => {
      const borrower = $('#loanTo', box).value.trim();
      if (!borrower) return toast('Skriv vem som lånar kortet');
      await addLoan(name, +$('#loanQty', box).value || 1, borrower); reopen();
    };
    box.addEventListener('click', async e => {
      const st = e.target.closest('[data-own]');
      if (st) { const q = Math.max(0, have + +st.dataset.own); $('#ownQty', box).value = q; await setOwned(name, q); return reopen(); }
      const v = e.target.closest('[data-swap]');
      if (v) { $('#cdImg', box).src = v.dataset.swap; $('.cd-img [data-zoom]', box).dataset.zoom = v.dataset.big; $$('.cd-vers li', box).forEach(li => li.classList.toggle('on', li === v)); return; }
      const z = e.target.closest('[data-zoom]');
      if (z) { const o = document.createElement('div'); o.className = 'vp-zoom'; o.innerHTML = `<img src="${esc(z.dataset.zoom)}" alt="">`; o.onclick = ev => { ev.stopPropagation(); o.remove(); }; box.appendChild(o); return; }
      const b = e.target.closest('[data-back]'); if (b) { await returnLoan(b.dataset.back); reopen(); }
    });
  });
}

// fördela sina ex på versioner: − / + per version (vanlig och foil), aldrig fler än man har
async function versionPicker(name, back, queue) {
  const total = S.collection[name] || 0;
  if (!total) { toast('Lägg först till kortet i samlingen'); return; }
  openModal('<p class="muted">Hämtar versioner…</p>');
  let all = [];
  try { all = await api('/api/prints?name=' + encodeURIComponent(name)); } catch (e) { toast('Kunde inte hämta versioner: ' + e.message, 4000); }
  all.sort((a, b) => (b.released || '').localeCompare(a.released || ''));
  const key = (id, foil) => id + '|' + (foil ? 1 : 0), known = new Set(all.flatMap(p => [key(p.id, false), key(p.id, true)]));
  // angivna utgåvor som inte finns i listan behålls som de är
  const keep = printsOf(name).filter(p => !known.has(key(p.id, p.foil)));
  const cnt = {};
  for (const p of printsOf(name)) if (known.has(key(p.id, p.foil))) cnt[key(p.id, p.foil)] = (cnt[key(p.id, p.foil)] || 0) + p.qty;
  // versioner man redan har först
  all.sort((a, b) => ((cnt[key(b.id, 0)] || 0) + (cnt[key(b.id, 1)] || 0) > 0) - ((cnt[key(a.id, 0)] || 0) + (cnt[key(a.id, 1)] || 0) > 0));
  const used = () => keep.reduce((a, p) => a + p.qty, 0) + Object.values(cnt).reduce((a, n) => a + n, 0);
  // språk: engelska visas först, andra språk väljs i listan (de man har syns alltid)
  const owned = p => (cnt[key(p.id, 0)] || 0) + (cnt[key(p.id, 1)] || 0) > 0;
  const langs = {}; for (const p of all) langs[p.lang || 'en'] = (langs[p.lang || 'en'] || 0) + 1;
  const langOrder = Object.keys(langs).sort((a, b) => (a !== 'en') - (b !== 'en') || langName(a).localeCompare(langName(b), 'sv'));
  let lang = langs.en ? 'en' : 'alla';
  const step = (p, foil) => {
    const k = key(p.id, foil), price = foil ? p.eur_foil : p.eur;
    return `<div class="vp-step" data-k="${esc(k)}"><span class="vp-kind">${foil ? '✦ Foil' : 'Vanlig'}${price != null ? ` <span class="muted">${krE(price)}</span>` : ''}</span>
      <button class="btn small" data-d="-1" aria-label="En färre">−</button><b class="vp-n">${cnt[k] || 0}</b><button class="btn small" data-d="1" aria-label="En till">+</button></div>`;
  };
  openModal(`<div class="row"><h2 style="margin:0">${esc(name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small" id="vpLeft"></p><p class="small muted" style="margin-top:-.5rem">Tryck på en bild för att se den stort.</p>
    <div class="row" style="flex-wrap:nowrap"><input type="search" id="vpQ" placeholder="Filtrera, t.ex. MH2 eller borderless" style="flex:1;min-width:0">
      ${langOrder.length > 1 ? `<select id="vpLang" aria-label="Språk"><option value="alla">Alla språk (${all.length})</option>${langOrder.map(l => `<option value="${esc(l)}" ${l === lang ? 'selected' : ''}>${esc(langName(l))} (${langs[l]})</option>`).join('')}</select>` : ''}</div>
    ${all.length ? `<ul class="vp-list">${all.map(p => `<li data-lang="${esc(p.lang || 'en')}" data-own="${owned(p) ? 1 : ''}" data-txt="${esc(`${p.set} ${p.set_name} ${p.cn} ${p.extra.join(' ')} ${langName(p.lang || 'en')}`.toLowerCase())}">
        <button class="vp-img" data-zoom="${esc(printImg(p, 'large'))}" title="Visa stor bild" aria-label="Visa stor bild"><img loading="lazy" src="${esc(printImg(p, 'normal'))}" alt=""></button>
        <div class="vp-info"><b>${esc(p.set.toUpperCase())}</b> #${esc(p.cn)} ${langFlag(p.lang)}<div class="muted small">${esc(p.set_name)}${p.extra.length ? ' · ' + esc(p.extra.join(', ')) : ''}</div></div>
        <div class="vp-steps">${p.nonfoil ? step(p, false) : ''}${p.foil ? step(p, true) : ''}</div></li>`).join('')}</ul>` : '<p class="muted">Hittade inga versioner.</p>'}
    <div class="row" style="margin-top:.7rem">${back ? '<button class="btn small" id="vpBack">← Tillbaka</button>' : ''}${queue ? `<span class="muted small">Kort ${queue.pos}</span><button class="btn small" id="vpSkip">Hoppa över</button>` : ''}<span class="spacer"></span><button class="btn primary" id="vpSave">${queue && !queue.last ? 'Spara och nästa' : 'Spara'}</button></div>`, box => {
    const refresh = () => {
      const left = total - used();
      $('#vpLeft', box).innerHTML = `Du har <b>${total} ex</b>. ${left > 0 ? `<b>${left}</b> av dem har ingen version än.` : '<span class="good">Alla har en version.</span>'}`;
      $$('.vp-step', box).forEach(el => {
        const n = cnt[el.dataset.k] || 0;
        $('.vp-n', el).textContent = n; el.classList.toggle('on', n > 0);
        $('[data-d="-1"]', el).disabled = !n; $('[data-d="1"]', el).disabled = left <= 0;
      });
    };
    refresh();
    const filter = () => {
      const q = $('#vpQ', box).value.toLowerCase();
      $$('.vp-list li', box).forEach(li => li.hidden = (!!q && !li.dataset.txt.includes(q)) || (lang !== 'alla' && li.dataset.lang !== lang && !li.dataset.own));
    };
    filter();
    $('#vpQ', box).oninput = filter;
    if ($('#vpLang', box)) $('#vpLang', box).onchange = e => { lang = e.target.value; filter(); };
    if ($('#vpBack', box)) $('#vpBack', box).onclick = back;
    if ($('#vpSkip', box)) $('#vpSkip', box).onclick = queue.next;
    box.addEventListener('click', e => {
      // stor bild ovanpå listan, tryck var som helst för att stänga
      const z = e.target.closest('[data-zoom]');
      if (z) { const o = document.createElement('div'); o.className = 'vp-zoom'; o.innerHTML = `<img src="${esc(z.dataset.zoom)}" alt="">`; o.onclick = ev => { ev.stopPropagation(); o.remove(); }; box.appendChild(o); return; }
      const b = e.target.closest('[data-d]'); if (!b || b.disabled) return;
      const k = b.closest('[data-k]').dataset.k, d = +b.dataset.d;
      if (d > 0 && used() >= total) return;
      cnt[k] = Math.max(0, (cnt[k] || 0) + d); refresh();
    });
    $('#vpSave', box).onclick = async () => {
      const next = [...keep.map(p => ({ ...p }))];
      for (const p of all) for (const foil of [false, true]) {
        const n = cnt[key(p.id, foil)] || 0;
        if (n) next.push({ id: p.id, set: p.set, cn: p.cn, foil, qty: n, eur: foil ? p.eur_foil : p.eur });
      }
      try { await savePrints(name, next); } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); return; }
      toast('Versionerna sparade'); render();
      if (queue) queue.next(); else if (back) back(); else closeModal();
    };
  });
}

// dagsfärska priser för angivna utgåvor (bara i minnet)
async function refreshPrintPrices() {
  if (!S.v4 || S.offline || Date.now() - (refreshPrintPrices.at || 0) < 6 * 3600e3) return;
  refreshPrintPrices.at = Date.now();
  const ids = Object.values(S.colmeta).flatMap(m => (m.prints || []).map(p => p.id)).filter(Boolean);
  if (!ids.length) return;
  const pr = await api('/api/prices', { method: 'POST', body: { ids } }).catch(() => null);
  if (!pr) return;
  for (const m of Object.values(S.colmeta)) for (const p of m.prints || []) { const x = pr[p.id]; if (x) p.eur = (p.foil ? x.eur_foil : x.eur) ?? p.eur; }
  if (location.hash.startsWith('#/samling')) render();
}

// other: bara butikerna som inte redan kollas automatiskt (Cardmarket och Svenska Magic)
function buyLinks(name, other = false) {
  const q = encodeURIComponent(name);
  const sm = S.settings.svenskaMagicUrl || 'https://www.svenskamagic.com/';
  // group=1 slår ihop alla versioner till en rad hos Svenska Magic, vi vill se alla
  const smUrl = (sm.includes('{q}') ? sm.replace('{q}', q) : sm).replace(/&group=1\b/, '');
  return `${other ? '' : `<a href="https://www.alaragames.se/search?q=${q}" target="_blank" rel="noopener">Alara</a>`}
    <a href="https://www.cardmarket.com/en/Magic/Products/Search?searchString=${q}" target="_blank" rel="noopener">Cardmarket</a>
    <a href="${esc(smUrl)}" target="_blank" rel="noopener" data-copy="${esc(sm.includes('{q}') ? '' : name)}">Svenska Magic</a>
    ${other ? '' : `<a href="https://manatorsk.com/collections/mtg-loskort" target="_blank" rel="noopener" data-copy="${esc(name)}" title="Öppnar Manatorsks lösa kort och kopierar kortnamnet – klistra in i sökrutan">Manatorsk</a>`}`;
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-copy]');
  if (a && a.dataset.copy) { navigator.clipboard?.writeText(a.dataset.copy).then(() => toast('Kortnamnet kopierat – klistra in i sökrutan'), () => {}); }
});

// ---------- vyer ----------
// ---------- lugnare sidor: långa förklaringar fälls ihop bakom ⓘ ----------
const helpOpen = () => { try { return localStorage.getItem('lv-help') === '1'; } catch { return false; } };
function tidyHelp(root) {
  if (!root || helpOpen()) return;
  for (const p of root.querySelectorAll('p.muted.small')) {
    if (p.dataset.h || p.closest('details.help, .nohelp, .life')) continue;
    p.dataset.h = '1';
    if (p.textContent.trim().length < 90 || p.querySelector('input, select, button, textarea')) continue;
    const h = p.previousElementSibling;
    if (h && /^H[1-3]$/.test(h.tagName) && !h.querySelector('.ihelp')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ihelp'; b.textContent = 'ⓘ'; b.title = 'Så fungerar det'; b.setAttribute('aria-expanded', 'false');
      b.onclick = () => { p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); };
      p.hidden = true; h.appendChild(b); continue;
    }
    // flera förklaringar i rad hamnar bakom samma ⓘ
    const prev = p.previousElementSibling;
    if (prev && prev.matches('details.help')) { prev.appendChild(p); continue; }
    const d = document.createElement('details'); d.className = 'help';
    d.innerHTML = '<summary>ⓘ Så fungerar det</summary>';
    p.replaceWith(d); d.appendChild(p);
  }
}
// grå platshållare medan något laddas, så att sidan inte hoppar
const skel = (label, n = 3) => `<div class="skel" role="status" aria-label="${esc(label)}">${'<div class="sk"></div>'.repeat(n)}</div>`;
// visar att flikar och tabeller fortsätter åt höger
function markOverflow(root) {
  for (const el of (root || document).querySelectorAll('.tabs, .table-scroll')) {
    const upd = () => el.classList.toggle('ovf', el.scrollWidth - el.clientWidth > 4 && el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    if (!el.dataset.ovf) { el.dataset.ovf = '1'; el.addEventListener('scroll', upd, { passive: true }); }
    upd();
  }
}
addEventListener('resize', () => markOverflow());
// mjuk övergång bara när man byter sida eller flik, inte vid varje omritning
const navAnim = () => { const a = $('#app'); a.classList.add('nav-anim'); clearTimeout(navAnim.t); navAnim.t = setTimeout(() => a.classList.remove('nav-anim'), 400); };
addEventListener('hashchange', navAnim);
document.addEventListener('click', e => { if (e.target.closest('.tabs button, .tabs a, .seg button, .seg a')) navAnim(); }, true);
new MutationObserver(() => { cancelAnimationFrame(tidyHelp.raf); tidyHelp.raf = requestAnimationFrame(() => { tidyHelp($('#app')); markOverflow($('#app')); }); }).observe($('#app'), { childList: true, subtree: true });

// profilknappen visar initialen när namnet finns
function updateProfBtn() {
  const b = $('#profBtn'); if (!b) return;
  const n = S.cloud ? (S.profile?.name || '').trim() : '';
  b.innerHTML = n ? `<span class="av ini">${esc(n[0].toUpperCase())}</span>` : '<span class="av">👤</span>';
}
function setNav(which) {
  $$('.bottom-nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === which));
  $$('#bnMore').forEach(b => b.classList.toggle('on', !['hem', 'lekar', 'samling', 'matcher', 'kompisar'].includes(which)));
  $$('#profBtn').forEach(b => b.classList.toggle('on', which === 'profil'));
  $$('.top nav a').forEach(a => {
    a.classList.toggle('on', a.dataset.nav === which);
    if (a.dataset.nav === which && window.matchMedia?.('(max-width: 720px)').matches) a.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  });
}
document.addEventListener('click', e => {
  const m = e.target.closest?.('.shared[title], .lent[title]');
  if (!m) return;
  e.preventDefault(); e.stopPropagation();
  toast(m.title, 4000);
}, true);

// ---------- kom igång: en checklista för nya användare på startsidan ----------
const onboardSteps = () => [
  ...(S.cloud ? [{ k: 'name', done: !!S.profile?.name, t: 'Vad heter du?', d: 'Namnet syns för kompisarna i spelgruppen, i livräknaren och i bytesbörsen.' }] : []),
  { k: 'deck', done: S.decks.length > 0, t: 'Lägg till din första lek', d: 'Skapa en tom lek, eller klistra in en lista eller länk från Moxfield, Archidekt eller MTG Arena.' },
  { k: 'coll', done: Object.keys(S.collection || {}).length > 0, t: 'Lägg in korten du äger', d: 'Skanna med kameran eller klistra in en lista. Då ser du vad du saknar i varje lek.' },
  ...(S.cloud && S.v11 ? [{ k: 'group', done: (S.groups || []).length > 0, t: 'Spela med kompisarna', d: 'Skapa en spelgrupp och skicka länken, eller gå med med en kod du fått.' }] : []),
];
const onboardDone = () => { try { if (localStorage.getItem('lv-onboard') === 'done') return true; } catch {} return onboardSteps().every(x => x.done); };
function onboardHtml() {
  if (S.cloud && S.v11 && !S.groups && !onboardHtml.gl) { onboardHtml.gl = true; loadGroups().then(() => { if (['', '#', '#/'].includes(location.hash)) render(); }).catch(() => {}); }
  if (onboardDone()) return '';
  const steps = onboardSteps(), n = steps.filter(x => x.done).length;
  const act = { name: `<div class="row"><input type="text" id="obName" maxlength="40" placeholder="T.ex. Jonte" style="flex:1"><button class="btn primary small" id="obNameOk">Spara</button></div>`,
    deck: '<button class="btn primary small" data-ob="deck">+ Ny lek</button>',
    coll: '<a class="btn small" href="#/samling">📷 Till samlingen</a>',
    group: '<a class="btn small" href="#/kompisar">👥 Spelgrupper</a>' };
  const next = steps.find(x => !x.done);
  return `<div class="card onboard" style="margin-top:1rem">
    <div class="row"><h2 style="margin:0">Kom igång</h2><span class="muted small">${n} av ${steps.length} klart</span><span class="spacer"></span><button class="btn small" id="obHide" title="Dölj checklistan">Dölj</button></div>
    <div class="ownbar" style="margin:.5rem 0 .8rem"><div style="width:${n / steps.length * 100}%"></div></div>
    <ol class="ob-steps">${steps.map((x, i) => `<li class="${x.done ? 'done' : x === next ? 'next' : ''}"><span class="ob-ic">${x.done ? '✓' : i + 1}</span><div><b>${x.t}</b>
      ${x === next ? `<p class="small muted" style="margin:.2rem 0 .5rem">${x.d}</p>${act[x.k]}` : ''}</div></li>`).join('')}</ol></div>`;
}
function bindOnboard() {
  if ($('#obHide')) $('#obHide').onclick = () => { try { localStorage.setItem('lv-onboard', 'done'); } catch {} render(); };
  $$('[data-ob="deck"]').forEach(b => b.onclick = () => { if ($('#newDeck')) return $('#newDeck').click(); location.hash = '#/lekar'; setTimeout(() => $('#newDeck')?.click(), 60); });
  if ($('#obNameOk')) {
    $('#obName').onkeydown = e => { if (e.key === 'Enter') $('#obNameOk').click(); };
    $('#obNameOk').onclick = async () => {
      const name = $('#obName').value.trim(); if (!name) return toast('Skriv ett namn');
      try { await api('/api/profile', { method: 'PUT', body: { name } }); S.profile.name = name; updateProfBtn(); toast('Namnet är sparat'); render(); }
      catch (e) { toast('Kunde inte spara: ' + e.message, 4000); }
    };
  }
}
// ---------- Hem: startsidan för inloggade ----------
// Nyheter skrivs här, nyast först. d = datum, t = rubrik, b = text, l = länk i appen (valfri)
const NEWS = [
  { d: '2026-12-22', t: 'Veckans prisraketer', b: 'Startsidan visar nu vilka kort som gått upp och ner mest i pris på Cardmarket den senaste veckan, och om du har dem. Listan uppdateras varje måndag.' },
  { d: '2026-12-21', t: 'Ny startsida', b: 'Här samlas nyheter, genvägar och det som är på gång. Dina lekar finns under Lekar som vanligt.' },
  { d: '2026-12-21', t: 'Stöd Manakeep', b: 'Manakeep är gratis och utan reklam. Vill du hjälpa till att hålla appen igång finns det nu en Ko-fi-sida för frivilliga bidrag.' },
  { d: '2026-12-20', t: 'Flera beställningar av samma kort', b: 'Under Köpa kan du nu beställa samma kort från flera ställen, till exempel två från Tradera och ett från Cardmarket. Varje beställning markeras som kommen för sig.' },
  { d: '2026-12-20', t: 'Community', b: 'Skriv inlägg, sök kort hos alla som har dem till byte, hitta spelare och lägg upp event. Under Profil väljer du om andra ska kunna hitta dig.', l: '#/community' },
  { d: '2026-12-20', t: 'Fler format', b: 'Förutom Commander och Modern finns nu Standard, Pioneer, Legacy, Vintage, Pauper, Brawl, Pauper Commander, Oathbreaker och Fritt. Lekarna kontrolleras mot reglerna för varje format.' },
  { d: '2026-12-20', t: 'Egna anteckningar i lekarna', b: 'Under Lista → Anteckningar kan du skriva privata anteckningar med datum. Bara du ser dem.' },
  { d: '2026-12-18', t: 'Hela köplistan till Cardmarket', b: 'Önskelistan för Cardmarket tar nu med alla kort du har kvar att köpa. Vill du bara ha korten som butikerna saknar kan du välja det.' },
];
const newsSeen = () => { try { return localStorage.getItem('lv-news-seen') || ''; } catch { return ''; } };
const newsUnread = () => { const seen = newsSeen(); return seen ? NEWS.filter(n => n.d > seen).length : Math.min(NEWS.length, 3); };
function updateNewsBadge() {
  const n = newsUnread();
  $$('[data-nav=hem]').forEach(a => { const b = a.querySelector('.badge') || (n ? a.appendChild(Object.assign(document.createElement('span'), { className: 'badge' })) : null); if (b) { if (n) b.textContent = n; else b.remove(); } });
}
// veckans prisraketer: docs/data/price-movers.json skrivs varje måndag av GitHub Actions (scripts/price-movers.mjs)
const onHome = () => ['', '#', '#/'].includes(location.hash);
async function loadMovers() {
  const r = await fetch('data/price-movers.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Kunde inte hämta prisraketerna');
  const m = await r.json();
  if (!Array.isArray(m.up) || !Array.isArray(m.down)) throw new Error('Prisraketerna saknas');
  await ensureCards([...m.up.slice(0, 6), ...m.down.slice(0, 6)].map(x => x.name)).catch(() => {});
  return m;
}
function moversHtml() {
  const st = viewHome.mv ||= {};
  if (!st.p) st.p = loadMovers().then(m => { st.m = m; }, () => { st.err = true; }).finally(() => { if (onHome()) render(); });
  if (st.err) return '';
  if (!st.m) return `<div class="card top-cards"><h2>Veckans prisraketer</h2>${skel('Hämtar priser…', 3)}</div>`;
  const m = st.m, down = !!st.down, list = (down ? m.down : m.up).slice(0, 6), idx = colIndex();
  if (!m.up.length && !m.down.length) return '';
  const fd = d => new Date(d + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
  return `<div class="card top-cards"><div class="row"><h2 style="margin:0">Veckans prisraketer</h2><span class="muted small">${fd(m.from)} – ${fd(m.updated)}</span><span class="spacer"></span>
      <div class="seg small" id="mvSeg" role="group" aria-label="Prisändring"><button data-mv="up" class="${down ? '' : 'on'}" aria-pressed="${!down}">Upp</button><button data-mv="down" class="${down ? 'on' : ''}" aria-pressed="${down}">Ner</button></div></div>
    <p class="small muted nohelp">Korten vars pris på Cardmarket har ändrats mest på en vecka. Billigaste versionen räknas, och nysläppta kort är inte med. Uppdateras varje måndag.</p>
    ${list.length ? `<ul class="tc-list">${list.map(x => { const key = idx[faceKey(x.name)], has = key ? owned(key) : 0;
      return `<li><button class="tc-card" data-popen="${esc(x.name)}"><img src="${esc(S.cards[x.name]?.image || scryImg(x.name))}" alt="" loading="lazy"><b>${esc(x.name)}</b><span class="tc-pct ${x.pct > 0 ? 'good' : 'bad'}">${x.pct > 0 ? '▲ +' : '▼ −'}${Math.abs(x.pct)} %</span><span class="small muted">${krE(x.old)} → ${krE(x.now)}</span>${has ? `<span class="small good">✓ du har ${has}</span>` : ''}</button></li>`; }).join('')}</ul>` : '<p class="muted">Inga tydliga prisändringar åt det hållet den här veckan.</p>'}</div>`;
}
function viewHome() {
  setNav('hem');
  const seen = newsSeen(), name = S.cloud ? (S.profile?.name || '').trim() : '';
  const cards = Object.values(S.collection || {}).reduce((a, n) => a + (+n || 0), 0);
  const recent = S.decks.slice().sort((a, b) => b.updated - a.updated).slice(0, 4);
  const don = donateUrl();
  const fmtD = d => new Date(d + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
  const newsLi = n => `<li class="news-it"><div class="row small"><span class="muted">${fmtD(n.d)}</span>${!seen || n.d > seen ? '<span class="pill good">Nytt</span>' : ''}</div><b>${esc(n.t)}</b><p class="small">${esc(n.b)}</p>${n.l ? `<a class="small" href="${esc(n.l)}">Visa →</a>` : ''}</li>`;
  const evs = (S.posts || []).filter(p => p.kind === 'event' && p.event_at && new Date(p.event_at) >= new Date(Date.now() - 3600e3)).sort((a, b) => a.event_at.localeCompare(b.event_at)).slice(0, 3);
  if (S.cloud && S.v20 && !S.posts && !viewHome.pl) { viewHome.pl = true; loadPosts().then(() => { if (['', '#', '#/'].includes(location.hash)) render(); }).catch(() => {}); }
  const links = [['#/lekar', '🃏', 'Lekar', S.decks.length ? `${S.decks.length} st` : ''], ['#/samling', '📚', 'Samling', cards ? `${cards.toLocaleString('sv-SE')} kort` : ''], ['#/liv', '❤️', 'Livräknare', ''],
    ...(S.cloud ? [['#/community', '👥', 'Community', '']] : []), ...(S.v3 ? [['#/onskelista', '♡', 'Önskelista', S.wishlist.length ? `${S.wishlist.length} kort` : '']] : []), ['#/regler', '📖', 'Regler', '']];
  $('#app').innerHTML = `<div class="row"><h1>${name ? `Hej ${esc(name)}!` : 'Välkommen till Manakeep'}</h1></div>
    ${onboardHtml()}
    <nav class="home-links" aria-label="Genvägar">${links.map(([h, ic, t, sub]) => `<a class="card" href="${h}"><span class="hl-ic" aria-hidden="true">${ic}</span><b>${t}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</a>`).join('')}</nav>
    ${moversHtml()}
    <div class="grid cols-2 home-grid">
      <div class="card"><h2>Nyheter</h2>
        <ul class="news">${NEWS.slice(0, 4).map(newsLi).join('')}</ul>
        ${NEWS.length > 4 ? `<details><summary class="small muted">Äldre nyheter (${NEWS.length - 4})</summary><ul class="news">${NEWS.slice(4).map(newsLi).join('')}</ul></details>` : ''}</div>
      <div class="grid" style="align-content:start">
        ${recent.length ? `<div class="card"><div class="row"><h2 style="margin:0">Senaste lekarna</h2><span class="spacer"></span><a class="small" href="#/lekar">Alla lekar →</a></div>
          <ul class="home-decks">${recent.map(d => { const art = deckArt(d); return `<li><a href="#/lek/${d.id}"><span class="hd-art" style="${art ? `background-image:url('${esc(art).replace(/'/g, '%27')}')` : ''}"></span><span><b>${esc(d.name)}</b><span class="small muted">${FORMAT_SV[d.format] || ''} · ${deckTotal(d)} kort</span></span></a></li>`; }).join('')}</ul></div>` : ''}
        ${evs.length ? `<div class="card"><div class="row"><h2 style="margin:0">Kommande event</h2><span class="spacer"></span><a class="small" href="#/community/event">Alla event →</a></div>
          <ul class="home-ev">${evs.map(p => `<li><b>${new Date(p.event_at).toLocaleString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>${p.place ? ` · ${esc(p.place)}` : ''}<div class="small">${esc(p.body.slice(0, 120))}</div></li>`).join('')}</ul></div>` : ''}
        <div class="card"><h2>Om Manakeep</h2>
          <p class="small">Bygg lekar, håll koll på samlingen och spela Magic med kompisarna. Allt är gratis, utan reklam och utan spårning.</p>
          <div class="row">${don ? `<a class="btn primary" href="${esc(don)}" target="_blank" rel="noopener">☕ Stöd Manakeep</a>` : ''}<a class="btn" href="#/om">Om appen och integritet</a></div></div>
      </div>
    </div>`;
  bindOnboard();
  $$('.tc-card').forEach(b => b.onclick = () => cardModal(b.dataset.popen));
  $$('[data-mv]').forEach(b => b.onclick = () => { viewHome.mv.down = b.dataset.mv === 'down'; render(); });
  try { localStorage.setItem('lv-news-seen', NEWS[0].d); } catch {}
  updateNewsBadge();
}
function viewDecks() {
  setNav('lekar');
  const app = $('#app');
  let sortBy = 'updated';
  try { sortBy = localStorage.getItem('lv-sort') || 'updated'; } catch {}
  const sorters = { updated: (a, b) => b.updated - a.updated, owned: (a, b) => ownedShare(b) - ownedShare(a), name: (a, b) => a.name.localeCompare(b.name) };
  const tiles = S.decks.slice().sort(sorters[sortBy] || sorters.updated).map(d => {
    const art = deckArt(d);
    const miss = missingCards(d).reduce((a, c) => a + c.missing, 0);
    const share = ownedShare(d);
    const rec = deckRecord(S.games.filter(g => g.deck_id === d.id));
    return `<a class="card deck-tile" href="#/lek/${d.id}">
      <div class="art" style="${art ? `background-image:url('${esc(art).replace(/'/g, '%27')}')` : ''}">${d.public ? '<span class="dt-pub" title="Publik – syns för andra under Community" aria-label="Publik">🌐</span>' : ''}</div>
      <div class="body"><b>${esc(d.name)}</b>
        <div class="dt-meta small"><span>${FORMAT_SV[d.format]}</span>${d.built ? '<span class="good" title="Korten sitter i leken">✓ byggd</span>' : ''}${rec.n ? `<span title="Vinster i spelloggen">${rec.win}/${rec.n} vinster</span>` : ''}<span title="Värde: ${priceWhat()}">${d.cards.some(c => !S.cards[c.name] && !S.notFound.has(c.name)) ? 'räknar…' : krE(deckValue(d))}</span></div>
        <div class="ownbar" title="Du äger ${Math.round(share * 100)} % av korten"><div style="width:${share * 100}%"></div></div>
        <div class="small ${miss ? 'muted' : 'good'}">${miss ? `Du har ${Math.max(0, deckTotal(d) - miss)} av ${deckTotal(d)} kort` : `✓ Du har alla ${deckTotal(d)} kort`}</div></div></a>`;
  }).join('');
  app.innerHTML = `
    <div class="row"><h1>Mina lekar</h1><span class="spacer"></span>
      <label class="small">Sortera <select id="deckSort"><option value="updated">Senast ändrad</option><option value="owned">Mest komplett</option><option value="name">Namn</option></select></label>
      <a class="btn" href="#/bygg">Bygg från samlingen</a>
      <button class="btn primary" id="newDeck">+ Ny lek</button></div>
    ${S.cloud && !S.profile.name && onboardDone() ? '<div class="next small" style="margin-top:.8rem"><span>Du har inget namn än. Det behövs för att andra ska se vem du är.</span><a class="btn small" href="#/profil">Sätt ditt namn</a></div>' : ''}
    ${S.decks.length ? `<div class="deck-grid">${tiles}</div>` : `<div class="card empty" style="margin-top:1rem"><p>Inga lekar än. Tryck på <b>+ Ny lek</b> och klistra gärna in en lista från Moxfield eller Archidekt.</p></div>`}`;
  $('#deckSort').value = sortBy;
  $('#deckSort').onchange = e => { try { localStorage.setItem('lv-sort', e.target.value); } catch {} render(); };
  $('#newDeck').onclick = () => openModal(`
    <div class="row"><h2 style="margin:0">Ny lek</h2><span class="spacer"></span><button class="icon-btn" data-close>✕</button></div>
    <p><input type="text" id="nd-name" placeholder="Namn, t.ex. Atraxa-superfriends" style="width:100%"></p>
    <p class="row"><label class="small">Format <select id="ndFmt">${fmtOptions('commander')}</select></label></p>
    <h3>Klistra in lista eller länk (valfritt)</h3>
    <textarea id="nd-list" placeholder="1 Sol Ring&#10;1 Arcane Signet&#10;...&#10;&#10;Eller en länk: https://archidekt.com/decks/123456&#10;Rubriker som Commander / Deck / Sideboard fungerar, liksom export från Moxfield, Archidekt och MTG Arena."></textarea>
    <p class="row"><span class="spacer"></span><button class="btn primary" id="nd-ok">Skapa</button></p>`, box => {
    $('#nd-name', box).focus();
    $('#nd-ok', box).onclick = async () => {
      let format = $('#ndFmt', box).value, name = $('#nd-name', box).value.trim();
      let fromUrl;
      try {
        $('#nd-ok', box).disabled = true;
        fromUrl = await fetchDeckUrl($('#nd-list', box).value);
      } catch (e) { $('#nd-ok', box).disabled = false; return toast(e.message, 6000); }
      if (fromUrl) { format = fromUrl.format; name = name || fromUrl.name; }
      const d = await api('/api/decks', { method: 'POST', body: { name: name || 'Ny lek', format } });
      const list = fromUrl ? fromUrl.cards : parseList($('#nd-list', box).value, format);
      if (list.length) {
        $('#nd-ok', box).disabled = true; $('#nd-ok', box).textContent = 'Hämtar kort…';
        mergeCards(d, list);
        const nf = await ensureCards(d.cards.map(c => c.name)).catch(() => []);
        canonicalize(d);
        await api('/api/decks/' + d.id, { method: 'PUT', body: d });
        if (nf.length) toast(`${nf.length} kort hittades inte – kolla stavningen`, 4000);
      }
      S.decks.push(d); postActivity('deck', `byggde en ny lek: ${d.name}`, 'deck-' + d.id); closeModal(); location.hash = '#/lek/' + d.id;
    };
  });
}

// en rad som säger vad som är rimligast att göra härnäst med leken
function nextStep(deck) {
  if (!deck.cards.length) return '';
  const bar = (text, btn = '') => `<div class="next small"><span>${text}</span>${btn}</div>`;
  if (isCmdFmt(deck) && !deck.cards.some(c => c.board === 'commander')) return bar('Leken saknar befälhavare. Tryck på ★ vid kortet som ska leda leken.');
  const miss = missingCards(deck).reduce((a, m) => a + m.missing, 0);
  if (S.v6 && !S.decks.some(d => d.built) && Object.values(sharedShortage()).some(x => x.decks.some(y => y.id === deck.id)))
    return bar('Vissa kort behövs i flera lekar. Bocka i <b>Ihopbyggd</b> på de lekar du redan satt ihop, så vet appen vad som är ledigt.');
  if (miss) return bar(`Du saknar <b>${miss}</b> kort.`, '<button class="btn small" data-next="kop">Till köplistan</button><button class="btn small" data-next="pick">Plockguide</button>');
  if (!deck.built) return bar(`Du har alla kort!${S.v6 ? ' Plocka ihop leken och bocka i <b>Ihopbyggd</b>.' : ''}`, '<button class="btn small" data-next="pick">Plockguide</button>');
  return bar('Leken är ihopbyggd.', '<button class="btn small" data-next="provhand">Testa en hand</button>');
}

function viewDeck(id) {
  setNav('lekar');
  const deck = S.decks.find(d => d.id === id);
  if (!deck) { $('#app').innerHTML = '<div class="empty">Leken finns inte. <a href="#/lekar">Tillbaka</a></div>'; return; }
  markDeckBase(deck);
  const missingInfo = deck.cards.filter(c => !S.cards[c.name] && !S.notFound.has(c.name)).map(c => c.name);
  if (missingInfo.length && !viewDeck.loading) {
    viewDeck.loading = true;
    ensureCards(missingInfo).catch(e => toast(e.message)).finally(() => { viewDeck.loading = false; render(); });
  }
  const commander = deck.format === 'commander';
  // fem flikar, några med underflikar
  const groups = [['Lista', [['lista', 'Lista'], ['anteckningar', 'Anteckningar'], ['text', 'Import/Export']]], ['Förbättra', [['forbattra', 'Uppgradera'], ...(commander ? [['forslag', 'Förslag'], ['kombos', 'Kombos']] : [])]],
    ['Köpa', [['kop', 'Köpa']]], ['Testa', [['provhand', 'Provhand'], ['statistik', 'Statistik'], ['tokens', 'Tokens']]], ['Historik', [['historia', 'Historia'], ...(S.v14 ? [['logg', 'Ändringar']] : []), ['versioner', 'Versioner']]]];
  if (!groups.some(g => g[1].some(t => t[0] === S.tab))) S.tab = 'lista';
  const cur = groups.find(g => g[1].some(t => t[0] === S.tab));
  viewDeck.last = viewDeck.last || {}; viewDeck.last[cur[0]] = S.tab;
  $('#app').innerHTML = `
    <div class="row deck-head">
      <a href="#/lekar" class="icon-btn dh-back" aria-label="Tillbaka">←</a>
      <input type="text" id="deckName" value="${esc(deck.name)}" style="font-size:1.3rem;font-weight:700;flex:1;min-width:180px;border-color:transparent;background:transparent">
      <select id="deckFormat">${fmtOptions(deck.format)}</select>
      ${S.cloud ? `<label class="small row chip-tog" title="${S.v11 ? 'Publika lekar syns under Community för dem i dina spelgrupper.' : 'Publika lekar syns för alla inloggade under Community.'} Bara du kan ändra dem."><input type="checkbox" id="deckPublic" ${deck.public ? 'checked' : ''}> Publik</label>` : ''}
      ${S.v6 ? `<label class="small row chip-tog" title="Korten sitter i leken och räknas som upptagna i dina andra lekar"><input type="checkbox" id="built" ${deck.built ? 'checked' : ''}> Ihopbyggd</label>` : ''}
      <button class="icon-btn" id="deckMore" aria-label="Fler val för leken" title="Bild, dela, jämför, exportera, radera">⋯</button>
    </div>
    <div class="tabs">${groups.map(([l, subs]) => `<button data-tab="${viewDeck.last[l] || subs[0][0]}" class="${cur[0] === l ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${cur[1].length > 1 ? `<div class="seg subtabs">${cur[1].map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
    ${S.tab === 'lista' ? nextStep(deck) : ''}
    <div id="tab"></div>`;
  $('#deckName').onchange = e => { deck.name = e.target.value.trim() || deck.name; saveDeckSoon(deck); };
  $('#deckFormat').onchange = e => { deck.format = e.target.value; saveDeckSoon(deck); render(); };
  if ($('#deckPublic')) $('#deckPublic').onchange = e => {
    deck.public = e.target.checked; saveDeckSoon(deck);
    toast(deck.public ? (S.profile?.name ? 'Leken är publik under Community' : 'Publik! Sätt ditt namn under Profil så syns vem den är från') : 'Leken är privat igen', 3500);
  };
  if ($('#built')) $('#built').onchange = async e => {
    const on = e.target.checked;
    deck.built = on; render();
    try {
      await api('/api/decks/' + deck.id, { method: 'PUT', body: { built: on } });
      toast(on ? 'Korten räknas nu som upptagna i dina andra lekar' : 'Korten räknas som lediga igen', 3000);
    } catch (err) { deck.built = !on; render(); toast('Kunde inte spara: ' + err.message); }
  };
  $('#deckMore').onclick = () => openModal(`<div class="row"><h2 style="margin:0">${esc(deck.name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="menu-list"><button class="btn" id="mCover">🎨 Välj lekens bild</button><button class="btn" id="mShare">🖼 Dela som bild</button><button class="btn" id="cmpDeck">⇄ Jämför med en annan lek</button><button class="btn" id="mExport">⇩ Importera / exportera</button><button class="btn danger" id="delDeck">🗑 Radera leken</button></div>`, box => {
    $('#cmpDeck', box).onclick = () => compareModal(deck);
    $('#mShare', box).onclick = () => shareDeckImage(deck);
    $('#mCover', box).onclick = () => coverModal(deck);
    $('#mExport', box).onclick = () => { closeModal(); S.tab = 'text'; render(); };
    $('#delDeck', box).onclick = () => delDeck();
  });
  const delDeck = () => openModal(`<h2>Radera "${esc(deck.name)}"?</h2><p class="muted">Din samling påverkas inte.</p>
    <p class="row"><span class="spacer"></span><button class="btn" data-close>Avbryt</button><button class="btn danger" id="delOk">Radera</button></p>`, box => {
    $('#delOk', box).onclick = async () => { saveDeckSoon.cancel(deck.id); await api('/api/decks/' + deck.id, { method: 'DELETE' }); S.decks = S.decks.filter(d => d !== deck); closeModal(); location.hash = '#/lekar'; };
  });
  $$('.tabs button, .subtabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; render(); });
  $$('[data-next]').forEach(b => b.onclick = () => {
    if (b.dataset.next === 'pick') return pickModal(deck);
    S.tab = b.dataset.next; render();
  });
  const tab = $('#tab');
  ({ lista: tabList, statistik: tabStats, provhand: tabHand, forbattra: tabImprove, kop: tabBuy, anteckningar: tabNotes, forslag: tabSuggest, kombos: tabCombos, versioner: tabVersions, text: tabText, tokens: tabTokens, logg: tabLog, historia: tabHistory })[S.tab](deck, tab);
}

// --- Lista ---
function addCardUI(container, onPick, placeholder = 'Lägg till kort…') {
  container.innerHTML = `<input type="search" placeholder="${placeholder}" autocomplete="off"><div class="suggest" hidden></div>`;
  const inp = $('input', container), box = $('.suggest', container);
  let items = [], idx = 0, t;
  const show = () => {
    box.hidden = !items.length;
    box.innerHTML = items.map((n, i) => `<div class="${i === idx ? 'on' : ''}" data-i="${i}">${esc(n)}</div>`).join('');
  };
  inp.addEventListener('input', () => {
    clearTimeout(t);
    const q = inp.value.trim();
    if (q.length < 2) { items = []; show(); return; }
    t = setTimeout(async () => { items = await api('/api/autocomplete?q=' + encodeURIComponent(q)).catch(() => []); idx = 0; show(); }, 180);
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { idx = Math.min(items.length - 1, idx + 1); show(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); show(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[idx]) { pick(items[idx]); e.preventDefault(); }
    else if (e.key === 'Escape') { items = []; show(); }
  });
  box.addEventListener('mousedown', e => { const d = e.target.closest('[data-i]'); if (d) { e.preventDefault(); pick(items[+d.dataset.i]); } });
  inp.addEventListener('blur', () => setTimeout(() => { items = []; show(); }, 150));
  // efter render() finns en ny ruta med samma id: ställ markören där så man kan skriva nästa kort direkt
  async function pick(name) { items = []; show(); inp.value = ''; await onPick(name); const id = container.id, next = inp.isConnected ? inp : id && document.getElementById(id)?.querySelector('input'); next?.focus({ preventScroll: true }); }
  return inp;
}

async function addToDeck(deck, name, board = 'main') {
  await ensureCards([name]).catch(() => {});
  const ex = deck.cards.find(c => c.name === name && c.board === board);
  if (ex) {
    if (isCmdFmt(deck) && !isFreeQty(name)) { toast(`${name} finns redan i leken`); return; }
    ex.qty++;
  } else deck.cards.push({ name, qty: 1, board });
  saveDeckSoon(deck); render(); toast(`+ ${name}`);
}

function cardRow(deck, c) {
  const info = S.cards[c.name];
  const have = free(c.name, deck);
  const full = have >= c.qty;
  const part = !full && have > 0;
  const showOwn = !(S.basicsOwned && BASICS.has(c.name));
  return `<li class="${full ? 'owned' : ''}" data-name="${esc(c.name)}" data-board="${c.board}">
    ${showOwn ? `<label class="own" title="Jag har detta kort"><input type="checkbox" data-own ${full ? 'checked' : ''}>${part ? `<span class="part">${have}/${c.qty}</span>` : ''}</label>` : '<span style="width:1.05rem"></span>'}
    <span class="q">${c.qty}</span>
    <span class="nm ${info ? '' : 'missing'}" data-open data-img="${esc(ownImg(c.name))}">${esc(c.name)}${isGC(c.name) ? ' <span class="gc" title="Game changer">GC</span>' : ''}${lentQty(c.name) ? ` <span class="lent" title="Utlånat: ${esc(S.loans.filter(l => l.name === c.name).map(l => l.borrower).join(', '))}">↗</span>` : ''}${S.taken?.[c.name] ? ` <span class="shared" title="${esc(S.taken[c.name])}">⇄</span>` : S.shared?.[c.name] ? ` <span class="shared" title="Du har ${S.shared[c.name].own} ex men ${S.shared[c.name].sum} behövs i ${esc(S.shared[c.name].decks.map(x => x.name).join(', '))}">⇄</span>` : ''}</span>
    <span class="mana">${info ? manaHtml(info.mana_cost) : ''}</span>
    <span class="pr ${ownPrinted(c.name, c.qty) ? 'own' : ''}" title="${ownPrinted(c.name, c.qty) ? 'Räknat på dina versioner' : c.qty > 1 && info?.eur != null ? krE(info.eur) + '/st' : ''}">${cardVal(c.name, c.qty) != null ? krE(cardVal(c.name, c.qty)) : ''}</span>
    <span class="acts">
      ${isCmdFmt(deck) && c.board !== 'commander' && canCommand(info, deck.format) ? '<button class="icon-btn" data-act="cmd" title="Gör till befälhavare">★</button>' : isCmdFmt(deck) ? '<span class="icon-btn ph" aria-hidden="true"></span>' : ''}
      <button class="icon-btn" data-act="plus" title="En till">+</button>
      <button class="icon-btn" data-act="minus" title="En mindre">−</button>
      ${c.board === 'main' ? `<button class="icon-btn" data-act="${isCmdFmt(deck) ? 'maybe' : 'side'}" title="Flytta till ${isCmdFmt(deck) ? 'kanske' : 'sidolek'}">⇢</button>` : '<button class="icon-btn" data-act="main" title="Flytta till huvudleken">⇠</button>'}
    </span></li>`;
}

// bildläge: samma li-struktur som listan, så att samma klick- och bock-hantering fungerar
function cardTile(deck, c) {
  const info = S.cards[c.name];
  const have = free(c.name, deck), full = have >= c.qty;
  const showOwn = !(S.basicsOwned && BASICS.has(c.name));
  return `<li class="${full ? 'owned' : 'lack'}" data-name="${esc(c.name)}" data-board="${c.board}">
    ${info?.thumb ? `<img loading="lazy" src="${esc(printOf1(c.name) ? printImg(printOf1(c.name), 'small') : info.thumb)}" alt="${esc(c.name)}" data-open data-img="${esc(ownImg(c.name))}">` : `<div class="noimg" data-open>${esc(c.name)}</div>`}
    ${c.qty > 1 ? `<span class="qbadge">${c.qty}×</span>` : ''}
    ${cardVal(c.name, c.qty) != null ? `<span class="pbadge">${krE(cardVal(c.name, c.qty))}</span>` : ''}
    ${showOwn ? `<label class="own-badge" title="Jag har detta kort"><input type="checkbox" data-own ${full ? 'checked' : ''}>${!full && have ? `<span>${have}/${c.qty}</span>` : ''}</label>` : ''}
  </li>`;
}

function tabList(deck, tab) {
  const groups = {};
  const byRole = S.group === 'roll';
  for (const c of deck.cards) {
    const k = c.board !== 'main' ? (c.board === 'commander' ? 'Commander' : c.board)
      : byRole ? (rolesOf(c)[0] || (mainType(S.cards[c.name]) === 'Land' ? 'Land' : 'Övrigt')) : mainType(S.cards[c.name]);
    (groups[k] = groups[k] || []).push(c);
  }
  const order = byRole ? ['Commander', ...ROLE_ORDER, 'Övrigt', 'Länder', 'Land', 'side', 'maybe'] : ['Commander', ...TYPE_ORDER, 'Other', 'side', 'maybe'];
  const visual = S.view === 'bilder';
  const rc = roleCounts(deck);
  const br = deck.format === 'commander' ? bracketInfo(deck) : null;
  S.shared = sharedShortage();
  const clash = Object.entries(S.shared).filter(([, x]) => x.decks.some(y => y.id === deck.id)).sort((a, b) => a[0].localeCompare(b[0]));
  const taken = takenCards(deck);
  S.taken = Object.fromEntries(taken.map(x => [x.name, x.text]));
  const sections = order.filter(k => groups[k]).map(k => {
    const list = groups[k].sort((a, b) => (S.cards[a.name]?.cmc ?? 99) - (S.cards[b.name]?.cmc ?? 99) || a.name.localeCompare(b.name));
    const val = list.reduce((a, c) => a + (cardVal(c.name, c.qty) || 0), 0);
    return `<section><div class="section-head"><h3>${TYPE_SV[k] || k}</h3><span class="muted small">${list.reduce((a, c) => a + c.qty, 0)}${val ? ` · ${krE(val)}` : ''}</span></div>
      ${visual ? `<ul class="vgrid">${list.map(c => cardTile(deck, c)).join('')}</ul>` : `<ul class="clist">${list.map(c => cardRow(deck, c)).join('')}</ul>`}</section>`;
  }).join('');
  const issues = deckIssues(deck);
  const miss = missingCards(deck);
  const total = deckValue(deck), missVal = miss.reduce((a, m) => a + (S.cards[m.name]?.eur || 0) * m.missing, 0);
  const top = deck.cards.filter(c => c.board !== 'maybe' && cardVal(c.name, c.qty)).sort((a, b) => cardVal(b.name, b.qty) - cardVal(a.name, a.qty)).slice(0, 5);
  const noPrice = deck.cards.filter(c => c.board !== 'maybe' && S.cards[c.name] && S.cards[c.name].eur == null && !BASICS.has(c.name)).length;
  tab.innerHTML = `
    <div class="grid cols-2">
      <div class="card">
        <div class="row" style="margin-bottom:.6rem"><div class="add-bar" id="addBar"></div>
          <select id="addBoard"><option value="main">Huvudlek</option>${isCmdFmt(deck) ? '<option value="commander">Befälhavare</option>' : '<option value="side">Sidolek</option>'}<option value="maybe">Kanske</option></select>
          <div class="seg" role="group" aria-label="Visning"><button data-view="lista" class="${visual ? '' : 'on'}">☰ Lista</button><button data-view="bilder" class="${visual ? 'on' : ''}">▦ Bilder</button></div>
          <div class="seg" role="group" aria-label="Gruppera"><button data-group="typ" class="${byRole ? '' : 'on'}">Typ</button><button data-group="roll" class="${byRole ? 'on' : ''}">Roll</button></div></div>
        ${deck.cards.length ? `<div class="${visual ? '' : 'cols-cards'}">${sections}</div>` : '<div class="empty">Leken är tom. Sök ett kort ovan, eller klistra in en lista under Import/Export.</div>'}
      </div>
      <div class="grid" style="align-content:start">
        ${deck.cards.length ? `<div class="card" id="deckValue"><h2>Värde</h2>
          <p style="margin:.2rem 0"><b style="font-size:1.4rem">${krE(total)}</b> <span class="muted small">hela leken</span></p>
          ${missVal ? `<p class="small" style="margin:.2rem 0">Du har kort för <b>${krE(Math.max(0, total - missVal))}</b>. Det som saknas kostar ca <b>${krE(missVal)}</b>.</p>` : ''}
          ${top.length ? `<h3>Dyraste korten</h3><table class="small"><tbody>${top.map(c => `<tr><td><span data-img="${esc(ownImg(c.name))}">${esc(c.name)}</span>${c.qty > 1 ? ` <span class="muted">${c.qty}×</span>` : ''}${S.cards[c.name]?.eur != null && sek(S.cards[c.name].eur) >= 10 ? ` <a href="#" class="muted" data-cheap="${esc(c.name)}" title="Billigare kort som gör samma sak">billigare?</a>` : ''}</td><td class="num">${krE(cardVal(c.name, c.qty))}</td></tr>`).join('')}</tbody></table>` : ''}
          <p class="muted small">${priceWhat()[0].toUpperCase() + priceWhat().slice(1)}. Kort du äger räknas på de versioner du angett i samlingen, resten på billigaste versionen. Kanske-korten räknas inte.${noPrice ? ` ${noPrice} kort saknar pris.` : ''}</p></div>` : ''}
        <div class="card"><h2>Kontroll</h2><ul class="issues">${issues.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul>
          ${br ? `<h3>Bracket</h3><p style="margin:.2rem 0"><b>Ungefär ${br.b} – ${BRACKET_SV[br.b]}</b></p>
            <p class="small muted" style="margin:0">${br.why.length ? esc(br.why.join(', ')) + '.' : 'Inga game changers, kombos med två kort eller massförstörelse av länder.'}
            ${br.gc.length ? `<br>Game changers: ${esc(br.gc.join(', '))}` : ''}${br.two === null ? `<br><a href="#" id="chkCombos">Kolla kombos</a> för en säkrare bedömning.` : ''}</p>` : ''}
          ${clash.length ? `<h3>Delas med andra lekar (${clash.length})</h3>
            <p class="small muted" style="margin:.2rem 0">Korten finns i flera lekar men du har inte så många att alla kan vara ihopplockade samtidigt.</p>
            <ul class="small" style="margin:.2rem 0;padding-left:1.1rem">${clash.map(([n, x]) => `<li><b>${esc(n)}</b>: har ${x.own}, behövs ${x.sum} – ${esc(x.decks.filter(y => y.id !== deck.id).map(y => y.name).join(', '))}</li>`).join('')}</ul>` : ''}</div>
        <div class="card"><h2>Roller</h2>
          <table class="small"><tbody>${Object.entries(rc).map(([k, v]) => {
            const t = deck.format === 'commander' && ROLE_TARGET[k];
            const cls = !t ? '' : v < t[0] ? 'warn' : v > t[1] + 4 ? 'warn' : 'good';
            return `<tr><td>${k}</td><td class="num ${cls}"><b>${v}</b></td><td class="muted">${t ? `mål ${t[0]}–${t[1]}` : ''}</td></tr>`;
          }).join('')}</tbody></table>
          <p class="muted small">Rollerna gissas från korttexten. Klicka på ett kort och välj Roll om gissningen är fel.</p></div>
        <div class="card"><h2>Dina kort</h2>
          <p>${miss.length ? `Du saknar <b>${miss.reduce((a, c) => a + c.missing, 0)}</b> kort (${miss.length} olika).` : '<b>Du har alla kort!</b>'}</p>
          ${taken.length ? `<p class="small" style="margin:.2rem 0">${taken.length} av korten finns i din samling men sitter i en ihopbyggd lek:</p>
            <ul class="small" style="margin:.2rem 0;padding-left:1.1rem">${taken.map(x => `<li><b>${esc(x.name)}</b> – ${esc(x.where)}</li>`).join('')}</ul>` : ''}
          <label class="small row"><input type="checkbox" id="basics" ${S.basicsOwned ? 'checked' : ''}> Räkna basländer som ägda</label>
          <div class="row" style="margin-top:.6rem"><button class="btn small" id="ownAll">Bocka i alla</button><button class="btn small" id="pickGo">Plockguide</button><button class="btn small" id="toBuy">Till köplistan →</button></div>
          <p class="muted small">Bocka i rutan framför ett kort när du har det. Det sparas i din samling och gäller alla lekar.${S.v6 ? ' Bocka i Ihopbyggd högst upp när korten sitter i leken, så räknas de som upptagna i dina andra lekar.' : ''}</p>
        </div>
      </div>
    </div>`;
  addCardUI($('#addBar'), name => addToDeck(deck, name, $('#addBoard').value));
  $('#basics').onchange = e => { S.basicsOwned = e.target.checked; try { localStorage.setItem('basicsOwned', S.basicsOwned ? '1' : '0'); } catch {} render(); };
  $('#toBuy').onclick = () => { S.tab = 'kop'; render(); };
  $('#pickGo').onclick = () => pickModal(deck);
  $('#ownAll').onclick = async () => {
    const body = {}, list = missingCards(deck);
    if (!list.length) return toast('Du har redan alla kort');
    if (!confirm(`Lägga ${list.reduce((a, m) => a + m.missing, 0)} kort i din samling?`)) return;
    for (const m of list) body[m.name] = ownTarget(m.name, deck, m.qty);
    Object.assign(S.collection, body);
    await api('/api/collection', { method: 'PUT', body }); render();
  };
  tab.addEventListener('change', async e => {
    if (!e.target.matches('[data-own]')) return;
    const li = e.target.closest('li'), name = li.dataset.name;
    const need = deck.cards.filter(c => c.name === name && c.board !== 'maybe').reduce((a, c) => a + c.qty, 0) || 1;
    await setOwned(name, e.target.checked ? ownTarget(name, deck, need) : Math.min(S.collection[name] || 0, reserved(name, deck)));
    render();
  });
  tab.addEventListener('click', e => {
    const vb = e.target.closest('[data-view]');
    if (vb) { S.view = vb.dataset.view; try { localStorage.setItem('lv-view', S.view); } catch {} return render(); }
    const gb = e.target.closest('[data-group]');
    if (gb) { S.group = gb.dataset.group; try { localStorage.setItem('lv-group', S.group); } catch {} return render(); }
    if (e.target.id === 'chkCombos') { e.preventDefault(); S.tab = 'kombos'; return render(); }
    const li = e.target.closest('li[data-name]'); if (!li) return;
    const c = deck.cards.find(x => x.name === li.dataset.name && x.board === li.dataset.board); if (!c) return;
    if (e.target.closest('[data-open]')) return cardModal(c.name, deck);
    const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
    if (act === 'plus') { if (isCmdFmt(deck) && !isFreeQty(c.name) && c.board !== 'maybe') return toast(`${fmtOf(deck).n} tillåter bara 1 ex`); c.qty++; }
    if (act === 'minus') { c.qty--; if (c.qty < 1) deck.cards.splice(deck.cards.indexOf(c), 1); }
    if (act === 'cmd' || act === 'side' || act === 'maybe' || act === 'main') {
      const to = act === 'cmd' ? 'commander' : act;
      const ex = deck.cards.find(x => x.name === c.name && x.board === to && x !== c);
      if (ex) { ex.qty += c.qty; deck.cards.splice(deck.cards.indexOf(c), 1); } else c.board = to;
    }
    saveDeckSoon(deck); render();
  });
}

// --- Statistik ---
function barChart(bins, labels, title) {
  const W = 420, H = 170, pad = 22, max = Math.max(1, ...bins), bw = (W - pad) / bins.length;
  const bars = bins.map((v, i) => {
    const h = Math.round((v / max) * (H - 40));
    const x = pad + i * bw + 2, y = H - 20 - h, w = bw - 4;
    const r = Math.min(4, h / 2, w / 2);
    const path = h ? `M${x},${H - 20}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${H - 20}Z` : '';
    return `<g data-tip="${esc(title(labels[i], v))}"><rect class="hit" x="${pad + i * bw}" y="0" width="${bw}" height="${H - 20}"></rect>
      ${path ? `<path class="bar" d="${path}"></path>` : ''}
      ${v ? `<text class="val" x="${x + w / 2}" y="${y - 5}" text-anchor="middle">${v}</text>` : ''}
      <text x="${x + w / 2}" y="${H - 5}" text-anchor="middle">${labels[i]}</text></g>`;
  }).join('');
  return `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" role="img"><line class="axis" x1="${pad}" x2="${W}" y1="${H - 20}" y2="${H - 20}"></line>${bars}</svg><div class="tip" hidden></div></div>`;
}
function hookTips(root) {
  $$('.chart-wrap', root).forEach(w => {
    const tip = $('.tip', w);
    w.addEventListener('mousemove', e => {
      const g = e.target.closest('[data-tip]');
      if (!g) { tip.hidden = true; return; }
      const r = w.getBoundingClientRect();
      tip.textContent = g.dataset.tip; tip.hidden = false;
      tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px';
    });
    w.addEventListener('mouseleave', () => (tip.hidden = true));
  });
}

function tabStats(deck, tab) {
  const play = deck.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const nonLand = play.filter(c => mainType(S.cards[c.name]) !== 'Land');
  const lands = play.filter(c => mainType(S.cards[c.name]) === 'Land').reduce((a, c) => a + c.qty, 0);
  const total = play.reduce((a, c) => a + c.qty, 0);
  const curve = Array(8).fill(0);
  let cmcSum = 0, cmcN = 0;
  for (const c of nonLand) {
    const v = Math.round(S.cards[c.name]?.cmc || 0);
    curve[Math.min(7, v)] += c.qty; cmcSum += v * c.qty; cmcN += c.qty;
  }
  const pips = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  for (const c of play) for (const s of (S.cards[c.name]?.mana_cost || '').match(/\{[^}]+\}/g) || []) {
    for (const ch of s.slice(1, -1).split('/')) if (pips[ch] !== undefined) pips[ch] += c.qty;
  }
  const types = {};
  for (const c of play) { const t = c.board === 'commander' ? 'Commander' : mainType(S.cards[c.name]); types[t] = (types[t] || 0) + c.qty; }
  const value = play.reduce((a, c) => a + (cardVal(c.name, c.qty) || 0), 0);
  const missVal = missingCards(deck).reduce((a, m) => a + (S.cards[m.name]?.eur || 0) * m.missing, 0);
  const { Länder: _l, ...roleCount } = roleCounts(deck);
  const pipNames = { W: 'Vit', U: 'Blå', B: 'Svart', R: 'Röd', G: 'Grön', C: 'Färglös' };
  const pipMax = Math.max(1, ...Object.values(pips));
  const sources = colorCheck(deck, pips);
  const hbars = (obj, names = {}) => `<div class="hbars">${Object.entries(obj).map(([k, v]) => `<span>${names[k] || TYPE_SV[k] || k}</span><div class="track"><div class="fill" style="width:${(v / Math.max(1, ...Object.values(obj))) * 100}%"></div></div><span class="n">${v}</span>`).join('')}</div>`;
  tab.innerHTML = `
    <div class="stats">
      <div class="stat"><b>${total}</b><span>kort i leken</span></div>
      <div class="stat"><b>${lands}</b><span>länder</span></div>
      <div class="stat"><b>${cmcN ? (cmcSum / cmcN).toFixed(2) : '–'}</b><span>snitt-manavärde</span></div>
      <div class="stat"><b>${krE(value)}</b><span>ungefärligt värde (Cardmarket ${eur(value)})</span></div>
      <div class="stat"><b>${krE(missVal)}</b><span>för det du saknar</span></div>
      ${(r => r.n ? `<div class="stat"><b>${r.pct} %</b><span>vinster (${r.win} av ${r.n} matcher) · <a href="#/matcher/analys/${esc(deck.id)}">analys</a></span></div>` : '')(deckRecord(S.games.filter(g => g.deck_id === deck.id)))}
    </div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="card"><h2>Manakurva <span class="muted small">(icke-länder)</span></h2>${barChart(curve, ['0', '1', '2', '3', '4', '5', '6', '7+'], (l, v) => `${v} kort med manavärde ${l}`)}</div>
      <div class="card"><h2>Färgsymboler</h2>${Object.values(pips).some(Boolean) ? `<div class="hbars">${Object.entries(pips).filter(([, v]) => v).map(([k, v]) => `<span><span class="sym ${k}">${k}</span> ${pipNames[k]}</span><div class="track"><div class="fill" style="width:${(v / pipMax) * 100}%"></div></div><span class="n">${v}</span>`).join('')}</div>` : '<p class="muted">Inga färgade kort än.</p>'}</div>
      ${sources.length ? `<div class="card"><h2>Färgkällor</h2><table class="small"><thead><tr><th>Färg</th><th class="num">Symboler</th><th class="num">Länder</th><th class="num">Ramp</th><th class="num">Bör ha</th></tr></thead><tbody>
        ${sources.map(r => `<tr><td><span class="sym ${r.c}">${r.c}</span> ${pipNames[r.c]}</td><td class="num">${r.pips}</td><td class="num ${r.low ? 'warn' : ''}"><b>${r.lands}</b></td><td class="num">${r.other}</td><td class="num muted">${r.want ? `ca ${r.want}` : '–'}</td></tr>`).join('')}</tbody></table>
        ${sources.some(r => r.low) ? `<p class="warn small">För få länder ger ${sources.filter(r => r.low).map(r => pipNames[r.c].toLowerCase()).join(' och ')}.</p>` : '<p class="good small">Färgerna ser balanserade ut.</p>'}
        <p class="muted small">Tumregel: länder per färg efter hur många symboler färgen har. Ramp är kort för högst 3 mana som ger färgen.</p></div>` : ''}
      <div class="card"><h2>Korttyper</h2>${hbars(types)}</div>
      <div class="card"><h2>Roller <span class="muted small">(gissning från korttexten)</span></h2>${hbars(roleCount)}
        ${deck.format === 'commander' ? '<p class="muted small">Tumregel för Commander: ca 36–38 länder, 10 ramp, 10 kortdragning, 8–10 removal och 2–3 massborttagningar.</p>' : ''}</div>
    </div>
    <p class="muted small">Värdet är ${priceWhat()}, omräknat med dagens kurs (1 € = ${S.rate.toLocaleString('sv-SE')} kr). Det är en fingervisning. Riktiga butikspriser finns under Köpa. Prisnivån ändras under Profil.</p>`;
  hookTips(tab);
}

// --- Provhand ---
function binom(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}
const hyper = (N, K, n, k) => binom(K, k) * binom(N - K, n - k) / binom(N, n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function tabHand(deck, tab) {
  const lib0 = deck.cards.filter(c => c.board === 'main').flatMap(c => Array(c.qty).fill(c.name));
  const N = lib0.length;
  const L = lib0.filter(n => mainType(S.cards[n]) === 'Land').length;
  let st = tabHand.st;
  const fresh = mull => {
    const lib = shuffle(lib0.slice());
    st = tabHand.st = { deck: deck.id, size: N, lib, hand: lib.splice(0, Math.min(7, lib.length)), mull, bottom: isCmdFmt(deck) && mull === 1 ? 0 : mull, drawn: 0 };
  };
  if (!st || st.deck !== deck.id || st.size !== N) fresh(0);
  const cmd = deck.cards.filter(c => c.board === 'commander');
  const landsInHand = st.hand.filter(n => mainType(S.cards[n]) === 'Land').length;
  const dist = Array.from({ length: 8 }, (_, k) => N >= 7 ? hyper(N, L, 7, k) : 0);
  const good = dist[2] + dist[3] + dist[4];
  const pct = v => (v * 100).toFixed(v < 0.1 ? 1 : 0) + ' %';
  // sannolikhet att ha minst 3 länder efter att ha dragit till tur 3 (7 + 2 kort på dragplats)
  const atLeast = (draws, need) => 1 - Array.from({ length: need }, (_, k) => hyper(N, L, Math.min(N, draws), k)).reduce((a, b) => a + b, 0);
  tab.innerHTML = N < 7 ? '<div class="card empty">Lägg in minst 7 kort i huvudleken först.</div>' : `
    <div class="grid cols-2">
      <div class="card">
        <div class="row">
          <button class="btn primary" id="hNew">Ny hand</button>
          <button class="btn" id="hMull">Mulligan</button>
          <button class="btn" id="hDraw" ${st.bottom ? 'disabled' : ''}>Dra ett kort</button>
          <span class="spacer"></span>
          <span class="muted small">${st.mull ? `Mulligan ${st.mull} · ` : ''}${st.hand.length} kort · ${landsInHand} länder${st.drawn ? ` · ${st.drawn} dragna` : ''}</span>
        </div>
        ${st.bottom ? `<p class="warn small" style="margin:.6rem 0 0">Klicka på ${st.bottom} kort som ska läggas längst ner i leken (London-mulligan).</p>` : ''}
        ${cmd.length ? `<p class="muted small">I kommandozonen: ${cmd.map(c => esc(c.name)).join(', ')}</p>` : ''}
        <div class="hand">${(() => { const seen = {}; return st.hand.map((n, i) => {
          // visa de versioner man äger; flera av samma kort får olika versioner om man har det
          const c = S.cards[n], p = printFor(n, seen[n] = (seen[n] ?? -1) + 1);
          const src = p ? printImg(p, 'normal') : c?.thumb, big = p ? printImg(p, 'large') : c?.image;
          return `<figure data-i="${i}" class="${st.bottom ? 'pickable' : ''}">${src ? `<img src="${esc(src)}" alt="${esc(n)}" title="${esc(n + (p ? ' · ' + printLabel(p) : ''))}" data-img="${esc(big)}">` : `<div class="noimg">${esc(n)}</div>`}</figure>`;
        }).join(''); })()}</div>
        <p class="muted small">${isCmdFmt(deck) ? `I ${fmtOf(deck).n} är första mulligan gratis: du drar 7 nya och lägger inget kort under.` : 'London-mulligan: dra 7 nya och lägg lika många kort under som antal mulligans.'}</p>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Länder i starthanden</h2>
          <p class="small muted">${L} länder av ${N} kort i leken.</p>
          <div class="hbars">${dist.map((v, k) => `<span>${k}</span><div class="track" title="${pct(v)}"><div class="fill" style="width:${(v / Math.max(...dist)) * 100}%;${k >= 2 && k <= 4 ? '' : 'opacity:.45'}"></div></div><span class="n">${pct(v)}</span>`).join('')}</div>
          <p style="margin-top:.8rem">Chans till <b>2–4 länder</b>: <b>${pct(good)}</b></p>
        </div>
        <div class="card"><h2>Hinner jag få länder?</h2>
          <table class="small"><tbody>
            <tr><td>Minst 2 länder tur 2 (på dragplats)</td><td class="num">${pct(atLeast(8, 2))}</td></tr>
            <tr><td>Minst 3 länder tur 3</td><td class="num">${pct(atLeast(9, 3))}</td></tr>
            <tr><td>Minst 4 länder tur 4</td><td class="num">${pct(atLeast(10, 4))}</td></tr>
          </tbody></table>
          <p class="muted small">Räknat på att du går först och drar ett kort per tur från tur 2. Mana från artefakter räknas inte.</p>
        </div>
      </div>
    </div>
    <div class="grid cols-2" style="margin-top:1rem"><div class="card" id="gold"></div><div class="card" id="sim" style="align-self:start"></div></div>`;
  if (N < 7) return;
  goldPlay(deck, st, $('#gold'));
  simCard(deck, $('#sim'));
  $('#hNew').onclick = () => { fresh(0); render(); };
  $('#hMull').onclick = () => { fresh(Math.min(6, st.mull + 1)); render(); };
  $('#hDraw').onclick = () => { if (st.lib.length) { st.hand.push(st.lib.shift()); st.drawn++; } render(); };
  tab.querySelector('.hand').addEventListener('click', e => {
    const f = e.target.closest('figure[data-i]'); if (!f || !st.bottom) return;
    st.lib.push(...st.hand.splice(+f.dataset.i, 1)); st.bottom--; render();
  });
}

// --- Förbättra: svagheter och uppgraderingsplan ---
// Varje kontroll räknar kort i leken. Roller går via rolesOf (kan ändras per kort), resten via korttexten.
const GAPS = [
  { k: 'land', label: 'Länder', land: true, min: { commander: 35, modern: 19 }, max: { commander: 39, modern: 25 }, why: 'För få länder ger händer som kör fast, för många gör att du får slut på saker att göra.', q: 't:land -t:basic' },
  { k: 'ramp', label: 'Ramp', role: 'Ramp', min: { commander: 9 }, why: 'Ramp gör att du hinner spela befälhavaren och de dyra korten i tid.', q: 'otag:ramp' },
  { k: 'draw', label: 'Kortdragning', role: 'Kortdragning', min: { commander: 9 }, why: 'Utan kortdragning tar korten på handen slut efter några turer.', q: 'otag:draw' },
  { k: 'removal', label: 'Removal', role: 'Removal', min: { commander: 8, modern: 6 }, why: 'Riktad removal tar hand om det farligaste motståndarna spelar.', q: 'otag:removal' },
  { k: 'wipe', label: 'Massborttagning', role: 'Massborttagning', min: { commander: 2 }, why: 'Ett sätt att nollställa bordet när någon drar ifrån.', q: 'otag:board-wipe' },
  { k: 'artench', label: 'Svar på artefakter och förtrollningar', side: true, re: /(destroy|exile) (target|each|all|up to \w+ target) [^.]*?\b(artifacts?|enchantments?|nonland permanents?|permanents?)\b/i, min: { commander: 3, modern: 2 }, why: 'Utan dem blir motståndarnas Sol Ring, Rhystic Study och liknande liggande kvar.', q: '(otag:removal-artifact or otag:removal-enchantment)' },
  { k: 'gy', label: 'Kyrkogårdshat', side: true, re: /exile (all cards from |each opponent's |target player's |all |)graveyards?|exile (up to \w+ )?target cards? from (a|an opponent's|any) graveyard|cards in graveyards can't|graveyard, exile it instead/i, min: { commander: 1, modern: 2 }, why: 'Behövs mot lekar som återupplivar varelser eller spelar kort från kyrkogården.', q: 'otag:graveyard-hate' },
  { k: 'prot', label: 'Skydd för dina kort', re: /hexproof|indestructible|phases? out|protection from|shroud|counter target (spell|noncreature spell)/i, min: { commander: 2 }, why: 'Skyddar befälhavaren mot removal, så att du slipper betala skatt gång på gång.', q: 'otag:protects-creature' },
  { k: 'recur', label: 'Återvinning', re: /return (target|up to \w+ target|a|another target|all) [^.]*?from your graveyard to (your hand|the battlefield)/i, min: { commander: 2 }, why: 'Ger tillbaka viktiga kort som förstörts.', q: 'otag:recursion' },
  { k: 'inst', label: 'Svar på andras tur', test: (c, roles) => roles.some(r => r === 'Removal' || r === 'Massborttagning') && (/Instant/.test(c.type_line || '') || /\bFlash\b/.test(c.oracle_text || '')), min: { commander: 4, modern: 4 }, why: 'Removal som instant eller med flash kan användas när hotet dyker upp, inte bara på din egen tur.', q: 'otag:removal (t:instant or o:flash)' },
  { k: 'fly', label: 'Blockerare mot flygare', test: c => /Creature/.test(c.type_line || '') && /\b(Flying|Reach)\b/.test(c.oracle_text || ''), min: { commander: 4 }, why: 'Utan varelser med flying eller reach kommer motståndarnas flygare fritt, om du inte har gott om removal.', q: 't:creature (keyword:flying or keyword:reach)' },
];
function gapMatch(g, c, info) {
  if (!info) return false;
  const land = mainType(info) === 'Land';
  if (g.land) return c.cat ? c.cat === 'Länder' : land;
  if (land) return false;
  const roles = rolesOf(c);
  return g.role ? roles.includes(g.role) : g.re ? g.re.test(info.oracle_text || '') : g.test(info, roles);
}
function deckIdent(deck) {
  const cmd = deck.cards.filter(c => c.board === 'commander');
  if (cmd.length) return new Set(cmd.flatMap(c => S.cards[c.name]?.color_identity || []));
  if (isCmdFmt(deck)) return null;
  const s = new Set(deck.cards.filter(c => c.board !== 'maybe').flatMap(c => S.cards[c.name]?.color_identity || []));
  return s.size ? s : null;
}
function deckGaps(deck) {
  const fmt = gapFmt(deck);
  const main = deck.cards.filter(c => c.board === 'main' || c.board === 'commander'), side = deck.cards.filter(c => c.board === 'side');
  const out = [];
  for (const g of GAPS) {
    const min = g.min[fmt]; if (!min) continue;
    const hits = (g.side ? [...main, ...side] : main).filter(c => gapMatch(g, c, S.cards[c.name]));
    const n = hits.reduce((a, c) => a + c.qty, 0), max = g.max?.[fmt];
    out.push({ ...g, n, min, max, over: !!max && n > max, hits: [...new Set(hits.map(c => c.name))], state: n >= min && !(max && n > max) ? 'ok' : n === 0 || n < min / 2 ? 'bad' : 'warn' });
  }
  const nl = main.filter(c => c.board === 'main' && S.cards[c.name] && mainType(S.cards[c.name]) !== 'Land');
  const q = nl.reduce((a, c) => a + c.qty, 0), avg = q ? nl.reduce((a, c) => a + (S.cards[c.name].cmc || 0) * c.qty, 0) / q : 0, lim = fmt === 'commander' ? 3.5 : 2.8;
  if (q) out.push({ k: 'curve', label: 'Manakurva', disp: avg.toFixed(2).replace('.', ','), range: `snitt högst ${String(lim).replace('.', ',')}`, state: avg <= lim ? 'ok' : avg <= lim + .5 ? 'warn' : 'bad', why: 'Leken är tung. Byt några dyra kort mot billigare, eller lägg in mer ramp, så kommer du igång snabbare.', hits: [], over: true });
  return out;
}
// lediga kort i samlingen som fyller luckan och passar leken
function gapOwned(deck, g) {
  const legal = fmtOf(deck).legal, ident = deckIdent(deck);
  const inDeck = new Set(deck.cards.map(c => c.name));
  return Object.keys(S.collection).filter(n => !inDeck.has(n) && !BASICS.has(n) && free(n, deck) > 0).filter(n => {
    const c = S.cards[n];
    return c && (!legal || c.legalities?.[legal] === 'legal') && (!ident || (c.color_identity || []).every(x => ident.has(x))) && gapMatch(g, { name: n }, c);
  }).sort((a, b) => (S.cards[a].cmc || 0) - (S.cards[b].cmc || 0)).slice(0, 6);
}
// byten som ger mest för pengarna: EDHREC-kort som saknas mot de minst spelade korten i samma roll eller typ
function upgradePlan(deck, data, budget) {
  const edh = {}, proper = {};
  for (const l of data.lists) for (const c of l.cards) { const k = c.name.toLowerCase(); proper[k] = c.name; if (c.incl != null && !(edh[k] >= c.incl)) edh[k] = c.incl; }
  const score = n => edh[n.toLowerCase()] ?? 0;
  const inDeck = new Set(deck.cards.map(c => c.name.toLowerCase()));
  const pool = deck.cards.filter(c => c.board === 'main' && S.cards[c.name] && mainType(S.cards[c.name]) !== 'Land' && !BASICS.has(c.name))
    .map(c => ({ name: c.name, s: score(c.name), roles: rolesOf(c), type: mainType(S.cards[c.name]) }));
  const cands = Object.keys(edh).filter(k => !inDeck.has(k)).map(k => proper[k]).filter(n => {
    const c = S.cards[n]; return c && mainType(c) !== 'Land' && c.legalities?.commander === 'legal' && (c.eur != null || free(n, deck) > 0);
  }).sort((a, b) => score(b) - score(a)).slice(0, 80);
  const used = new Set(), pairs = [];
  for (const n of cands) {
    const roles = rolesOf({ name: n }), type = mainType(S.cards[n]), left = pool.filter(p => !used.has(p.name));
    // ett kort med en roll (ramp, removal …) byts bara mot ett kort med samma roll
    const same = roles.length ? left.filter(p => p.roles.some(r => roles.includes(r))) : [];
    const base = same.length ? same : left.filter(p => !p.roles.length), typed = base.filter(p => p.type === type);
    const opts = typed.length ? typed : base;
    const cut = opts.sort((a, b) => a.s - b.s)[0];
    if (!cut || score(n) - cut.s < .08) continue;
    used.add(cut.name);
    const own = free(n, deck) > 0;
    pairs.push({ out: cut.name, outS: cut.s, in: n, inS: score(n), gain: score(n) - cut.s, own, eur: own ? 0 : S.cards[n].eur, why: same.length ? roles.filter(r => cut.roles.includes(r))[0] : '' });
  }
  pairs.sort((a, b) => b.own - a.own || b.gain / (sek(b.eur) + 10) - a.gain / (sek(a.eur) + 10));
  const picks = []; let cost = 0;
  for (const p of pairs) { if (picks.length >= 15) break; if (cost + sek(p.eur) > budget) continue; picks.push(p); cost += sek(p.eur); }
  return { picks, cost, more: pairs.length - picks.length };
}
async function drawPlan(deck, el) {
  const head = '<h2>Uppgraderingsplan</h2>';
  const cmd = deck.cards.filter(c => c.board === 'commander').map(c => c.name);
  if (!cmd.length) { el.innerHTML = head + '<p class="muted small">Välj en befälhavare först (★ på ett kort i listan).</p>'; return; }
  const data = await edhrecFor(cmd).catch(() => null);
  if (!el.isConnected) return;
  if (!data) { el.innerHTML = head + '<p class="muted small">EDHREC har ingen sida för den här befälhavaren än.</p>'; return; }
  const need = [...new Set(data.lists.flatMap(l => l.cards.map(c => c.name)))].filter(n => !S.cards[n] && !S.notFound.has(n));
  if (need.length) { el.innerHTML = head + skel('Hämtar priser…', 4); await ensureCards(need).catch(() => {}); if (!el.isConnected) return; }
  let budget = 200; try { const v = JSON.parse(localStorage.getItem('lv-upbudget') || '{}')[deck.id]; if (v != null) budget = +v; } catch {}
  const plan = upgradePlan(deck, data, budget);
  const sel = drawPlan.sel?.deck === deck.id && drawPlan.sel.sig === plan.picks.map(p => p.in).join() ? drawPlan.sel.set : new Set(plan.picks.map((_, i) => i));
  drawPlan.sel = { deck: deck.id, sig: plan.picks.map(p => p.in).join(), set: sel };
  const pct = v => Math.round(v * 100) + ' %';
  el.innerHTML = `${head}
    <label class="small row">Jag vill lägga högst <input type="number" id="upBudget" min="0" max="100000" step="50" value="${budget}" style="width:6rem"> kr</label>
    ${plan.picks.length ? `<p class="small">${plan.picks.length} byten för ca <b>${Math.round(plan.cost).toLocaleString('sv-SE')} kr</b>${plan.picks.some(p => p.own) ? `, varav ${plan.picks.filter(p => p.own).length} med kort du redan har` : ''}.${plan.more ? ` ${plan.more} byten till ryms inte i budgeten.` : ''}</p>
    <div class="table-scroll"><table class="small"><thead><tr><th></th><th>Ta ut</th><th>Lägg in</th><th class="num">Vinst</th><th class="num">Kostar</th></tr></thead><tbody>
    ${plan.picks.map((p, i) => `<tr><td><input type="checkbox" data-us="${i}" ${sel.has(i) ? 'checked' : ''}></td>
      <td><span data-img="${esc(S.cards[p.out]?.image || '')}">${esc(p.out)}</span><div class="muted">${pct(p.outS)}</div></td>
      <td><span data-img="${esc(S.cards[p.in]?.image || '')}"><b>${esc(p.in)}</b></span><div class="muted">${pct(p.inS)}${p.why ? ' · ' + esc(p.why.toLowerCase()) : ''}</div></td>
      <td class="num good">+${Math.round(p.gain * 100)}</td><td class="num">${p.own ? '<span class="pill good">har</span>' : krE(p.eur)}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:.6rem"><button class="btn primary small" id="upDo" ${sel.size ? '' : 'disabled'}>Gör ${sel.size} valda byten</button>${S.v3 ? `<button class="btn small" id="upWish" ${[...sel].some(i => !plan.picks[i]?.own) ? '' : 'disabled'}>♡ Valda till önskelistan</button>` : ''}</div>`
      : '<p class="muted small">Hittade inga byten som gör tydlig skillnad inom budgeten. Leken ligger nära det EDHREC föreslår, eller så behövs en högre budget.</p>'}
    <p class="muted small">Procenten är hur stor andel av lekarna med ${esc(cmd.join(' + '))} på EDHREC som spelar kortet. Kort som inte finns bland EDHRECs förslag räknas som 0 %, även om de kan vara bra just i din lek. Byten görs inom samma roll när det går. Länder byts inte. Den gamla listan sparas under Versioner.</p>`;
  $('#upBudget', el).onchange = e => {
    try { const all = JSON.parse(localStorage.getItem('lv-upbudget') || '{}'); all[deck.id] = Math.max(0, +e.target.value || 0); localStorage.setItem('lv-upbudget', JSON.stringify(all)); } catch {}
    drawPlan.sel = null; drawPlan(deck, el);
  };
  el.onchange = e => { const c = e.target.closest('[data-us]'); if (!c) return; if (c.checked) sel.add(+c.dataset.us); else sel.delete(+c.dataset.us); drawPlan(deck, el); };
  if ($('#upDo', el)) $('#upDo', el).onclick = () => {
    const chosen = [...sel].map(i => plan.picks[i]).filter(Boolean);
    if (!chosen.length) return;
    saveVersion(deck, 'Före uppgradering');
    for (const p of chosen) { const x = deck.cards.find(c => c.name === p.out && c.board === 'main'); if (x) { x.name = p.in; delete x.cat; } }
    drawPlan.sel = null; saveDeckSoon(deck); render();
    toast(`${chosen.length} kort bytta. Den gamla listan finns under Versioner.`, 4000);
  };
  if ($('#upWish', el)) $('#upWish', el).onclick = async () => {
    const chosen = [...sel].map(i => plan.picks[i]).filter(p => p && !p.own);
    for (const p of chosen) await addToWishlist(p.in, 1, true);
    toast(`${chosen.length} kort på önskelistan`);
  };
}
function tabImprove(deck, tab) {
  const unknown = Object.keys(S.collection).filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unknown.length && !tabImprove.loading) { tabImprove.loading = true; ensureCards(unknown).catch(() => {}).finally(() => { tabImprove.loading = false; if (S.tab === 'forbattra' && tab.isConnected) render(); }); }
  const gaps = deckGaps(deck), icon = { ok: '✅', warn: '⚠️', bad: '❌' };
  const bad = gaps.filter(g => g.state !== 'ok').length;
  tab.innerHTML = `<div class="grid cols-2">
    <div class="card"><h2>Svagheter</h2>
      <p class="small">${bad ? `<b>${bad}</b> saker att titta på.` : '<span class="good">Leken täcker det mesta.</span>'} <span class="muted">Siffrorna är tumregler för ${gapFmt(deck) === 'commander' ? 'Commander' : '60-kortslekar som Modern (sidoleken räknas för svar på artefakter och kyrkogårdar)'}, och korten känns igen på regeltexten. Ändra rollen på ett kort i kortrutan om gissningen blir fel.</span></p>
      ${(() => { const gapHtml = g => {
        const own = g.state !== 'ok' && !g.over ? gapOwned(deck, g) : [];
        return `<div class="gap ${g.state}"><div class="row"><span>${icon[g.state]}</span><b>${esc(g.label)}</b><span class="spacer"></span><span class="small">${g.disp || g.n + ' st'} <span class="muted">(${g.range || (g.max ? g.min + '–' + g.max : 'minst ' + g.min)})</span></span></div>
        ${g.state !== 'ok' ? `<p class="small muted" style="margin:.2rem 0">${g.over && g.k === 'land' ? 'Många länder. Byt några mot ramp eller kortdragning.' : esc(g.why)}</p>
          ${own.length ? `<div class="row small" style="flex-wrap:wrap;gap:.3rem">Lediga i samlingen: ${own.map(n => `<button class="btn small" data-gadd="${esc(n)}" title="Lägg till i leken"><span data-img="${esc(S.cards[n]?.image || '')}">+ ${esc(n)}</span></button>`).join('')}</div>` : ''}
          ` : ''}
        ${g.hits.length ? `<details class="small"><summary class="muted">Visa vilka</summary>${g.hits.map(esc).join(', ')}</details>` : ''}</div>`;
      }, okG = gaps.filter(g => g.state === 'ok');
      // det som behöver göras först, det som redan är bra bakom en rad
      return gaps.filter(g => g.state !== 'ok').map(gapHtml).join('') + (okG.length ? `<details class="gap-ok"${bad ? '' : ' open'}><summary>✅ ${okG.length} ${okG.length === 1 ? 'sak är' : 'saker är'} bra</summary>${okG.map(gapHtml).join('')}</details>` : ''); })()}
    </div>
    <div class="card" id="upPlan"><h2>Uppgraderingsplan</h2>${deck.format === 'commander' ? skel('Hämtar från EDHREC…', 4) : deck.format === 'modern' ? skel('Hämtar Modern-metan…', 4) : `<p class="muted small">Planen finns för Commander (EDHREC) och Modern (turneringsmetan)${deck.format === 'commander' || deck.format === 'modern' ? '' : `, inte för ${esc(fmtOf(deck).n)} än`}.</p>`}</div>
  </div>`;
  tab.addEventListener('click', async e => {
    const a = e.target.closest('[data-gadd]'); if (a) { await addToDeck(deck, a.dataset.gadd); return; }
  });
  if (deck.format === 'commander') drawPlan(deck, $('#upPlan', tab));
  else if (deck.format === 'modern') drawMetaPlan(deck, $('#upPlan', tab));
}

// --- Provspela: spela själv och räkna på 1 000 matcher utan motståndare ---
function manaOf(c) {
  if (!c) return 0;
  if (mainType(c) === 'Land') return 1;
  if (!/Artifact|Creature|Enchantment/.test(c.type_line || '')) return 0;
  const t = c.oracle_text || '', m = t.match(/add ((?:\{[^}]+\})+)/i);
  if (m) return Math.min(3, m[1].split('}').length - 1);
  const w = t.match(/add (one|two|three) mana/i);
  return w ? { one: 1, two: 2, three: 3 }[w[1].toLowerCase()] : 0;
}
const fetchesLand = c => !!c && /Sorcery|Instant/.test(c.type_line || '') && /search your library for [^.]*lands?[^.]*onto the battlefield|put (a|up to \w+) lands? cards? [^.]*onto the battlefield/i.test(c.oracle_text || '');
const isSick = c => /Creature/.test(c?.type_line || '');
function goldfish(deck, runs = 1000) {
  const lib0 = deck.cards.filter(c => c.board === 'main').flatMap(c => Array(c.qty).fill(c.name));
  const info = Object.fromEntries([...new Set(lib0)].map(n => { const c = S.cards[n]; return [n, { land: mainType(c) === 'Land', cmc: c?.cmc || 0, mana: c && mainType(c) !== 'Land' ? manaOf(c) : 0, fetch: fetchesLand(c), sick: isSick(c) }]; }));
  const cmd = deck.cards.filter(c => c.board === 'commander').map(c => S.cards[c.name]?.cmc || 0).sort((a, b) => a - b);
  const edh = isCmdFmt(deck), T = 8;
  const res = { runs, mull: 0, stuck: 0, cmdT: [], turns: Array.from({ length: T }, () => ({ mana: 0, spent: 0, curve: 0 })) };
  const lands = h => h.filter(n => info[n].land).length;
  for (let r = 0; r < runs; r++) {
    let lib, hand, mull = 0;
    for (;;) {
      lib = shuffle(lib0.slice()); hand = lib.splice(0, 7);
      const l = lands(hand);
      if ((l >= 2 && l <= 5) || mull >= 2) break;
      mull++;
    }
    if (mull) res.mull++;
    for (let k = edh ? mull - 1 : mull; k > 0; k--) { // lägg de dyraste korten under
      const i = hand.reduce((b, n, j) => (info[n].cmc > info[hand[b]].cmc ? j : b), 0); lib.push(hand.splice(i, 1)[0]);
    }
    let land = 0, tapped = 0, rocks = 0, sick = 0, cmdLeft = cmd.slice(), cmdT = null;
    for (let t = 1; t <= T; t++) {
      if ((t > 1 || edh) && lib.length) hand.push(lib.shift());
      land += tapped; tapped = 0; rocks += sick; sick = 0;
      const li = hand.findIndex(n => info[n].land); if (li >= 0) { hand.splice(li, 1); land++; }
      let mana = land + rocks; const total = mana; let spent = 0;
      for (;;) {
        if (cmdLeft.length && cmdLeft[0] <= mana) { mana -= cmdLeft[0]; spent += cmdLeft.shift(); if (cmdT == null) cmdT = t; continue; }
        const ok = hand.map((n, i) => ({ n, i, x: info[n] })).filter(o => !o.x.land && o.x.cmc <= mana);
        if (!ok.length) break;
        const ramp = ok.filter(o => o.x.mana || o.x.fetch).sort((a, b) => a.x.cmc - b.x.cmc)[0];
        const pick = ramp || ok.sort((a, b) => b.x.cmc - a.x.cmc)[0];
        hand.splice(pick.i, 1); mana -= pick.x.cmc; spent += pick.x.cmc;
        if (pick.x.mana) { if (pick.x.sick) sick += pick.x.mana; else { rocks += pick.x.mana; mana += pick.x.mana; } }
        if (pick.x.fetch) tapped++;
      }
      const tt = res.turns[t - 1]; tt.mana += total; tt.spent += spent; if (total >= t) tt.curve++;
      if (t === 4 && land < 3) res.stuck++;
    }
    res.cmdT.push(cmdT);
  }
  return res;
}
function simCard(deck, el) {
  const sig = deck.cards.map(c => c.name + c.qty + c.board).join();
  const draw = r => {
    const pct = v => Math.round(v / r.runs * 100) + ' %', avg = v => (v / r.runs).toFixed(1).replace('.', ',');
    const cmd = deck.cards.filter(c => c.board === 'commander'), cmc = cmd.length ? Math.min(...cmd.map(c => S.cards[c.name]?.cmc || 0)) : null;
    const cast = r.cmdT.filter(t => t != null), by = t => r.cmdT.filter(x => x != null && x <= t).length;
    return `${cmd.length ? `<p>Befälhavaren (${cmc} mana) kommer ut i snitt <b>tur ${cast.length ? (cast.reduce((a, b) => a + b, 0) / cast.length).toFixed(1).replace('.', ',') : '–'}</b>. Senast tur ${cmc + 1} i <b>${pct(by(cmc + 1))}</b> av matcherna${cast.length < r.runs ? `, och i ${pct(r.runs - cast.length)} hinner den inte ut före tur 9` : ''}.</p>` : ''}
      <p class="small">Mulligan i ${pct(r.mull)} av matcherna. I <b>${pct(r.stuck)}</b> har du färre än 3 länder tur 4.</p>
      <table class="small"><thead><tr><th>Tur</th><th class="num">Mana</th><th class="num" title="Andel matcher med minst lika mycket mana som turens nummer">Mana i fas</th><th class="num">Använt</th></tr></thead><tbody>
      ${r.turns.slice(0, 7).map((t, i) => `<tr><td>${i + 1}</td><td class="num">${avg(t.mana)}</td><td class="num">${pct(t.curve)}</td><td class="num">${avg(t.spent)}</td></tr>`).join('')}</tbody></table>
      <p class="muted small">Mana = länder plus artefakter och varelser som ger mana (varelser först turen efter). Använt = hur mycket mana som gick till kort, när datorn spelar ramp först och sedan dyraste kortet som går. Färger räknas inte, så verkligheten är lite sämre. Mana i fas = andel matcher med minst lika mycket mana som turens nummer. Händer med färre än 2 eller fler än 5 länder tas mulligan på.</p>`;
  };
  const done = simCard.res?.deck === deck.id && simCard.res.sig === sig ? simCard.res.r : null;
  el.innerHTML = `<div class="row"><h2 style="margin:0">Hur snabbt kommer leken igång?</h2><span class="spacer"></span><button class="btn small ${done ? '' : 'primary'}" id="simGo">${done ? 'Räkna igen' : 'Räkna på 1 000 matcher'}</button></div>
    <div id="simRes">${done ? draw(done) : '<p class="small muted">Datorn spelar leken 1 000 gånger utan motståndare och räknar hur mycket mana du har varje tur och när befälhavaren kommer ut.</p>'}</div>`;
  $('#simGo', el).onclick = () => { const r = goldfish(deck, 1000); simCard.res = { deck: deck.id, sig, r }; simCard(deck, el); };
}
function goldPlay(deck, st, el) {
  const g = st.g, cmd = deck.cards.filter(c => c.board === 'commander');
  if (!g) {
    el.innerHTML = `<h2>Provspela</h2><p class="small muted">Spela de första turerna själv med handen ovan, utan motståndare. Då ser du hur snabbt leken kommer igång.</p>
      <button class="btn primary" id="gStart" ${st.bottom ? 'disabled' : ''}>▶ Spela med den här handen</button>`;
    $('#gStart', el).onclick = () => {
      st.g = { turn: 1, hand: st.hand.slice(), lib: st.lib.slice(), lands: [], board: [], land: false, used: 0, cmdOut: [], casts: cmd.map(() => 0) };
      if (isCmdFmt(deck) && st.g.lib.length) st.g.hand.push(st.g.lib.shift());
      render();
    };
    return;
  }
  const ready = x => x.t < g.turn || !x.tapped;
  const avail = g.lands.filter(ready).length + g.board.reduce((a, b) => a + (b.t < g.turn || !isSick(S.cards[b.n]) ? manaOf(S.cards[b.n]) : 0), 0);
  const left = avail - g.used, seen = {}, fig = (n, attrs = '') => {
    // ägda versioner, flera av samma kort får olika versioner
    const c = S.cards[n], p = printFor(n, seen[n] = (seen[n] ?? -1) + 1);
    const src = p ? printImg(p, 'normal') : c?.thumb, big = p ? printImg(p, 'large') : c?.image;
    return `<figure ${attrs}>${src ? `<img src="${esc(src)}" alt="${esc(n)}" title="${esc(n + (p ? ' · ' + printLabel(p) : ''))}" data-img="${esc(big)}">` : `<div class="noimg">${esc(n)}</div>`}</figure>`;
  };
  el.innerHTML = `<div class="row"><h2 style="margin:0">Tur ${g.turn}</h2><span class="spacer"></span><span>Mana kvar <b>${left}</b> av ${avail}</span><span class="muted small">${g.lands.length} länder · ${g.lib.length} kort i leken</span></div>
    <div class="row" style="margin:.5rem 0"><button class="btn primary small" id="gNext" ${g.turn >= 20 ? 'disabled' : ''}>Nästa tur ▶</button>${cmd.map((c, i) => `<button class="btn small" data-gcmd="${i}" ${g.cmdOut[i] ? 'disabled' : ''}>★ ${esc(c.name)} (${(S.cards[c.name]?.cmc || 0) + 2 * g.casts[i]})</button>`).join('')}<button class="btn small" id="gStop">Avsluta</button></div>
    <h3>Handen <span class="muted small">(tryck för att spela)</span></h3><div class="hand">${g.hand.map((n, i) => fig(n, `data-gh="${i}" class="pickable"`)).join('') || '<p class="muted small">Tom hand.</p>'}</div>
    <h3>På bordet</h3><div class="board">${[...g.lands.map(x => fig(x.n, `class="${ready(x) ? '' : 'tapped'}" title="Land"`)), ...g.board.map(x => fig(x.n))].join('') || '<p class="muted small">Inget än.</p>'}</div>
    <p class="muted small">Ett land per tur. Mana från artefakter räknas direkt, från varelser turen efter. Kort som söker fram länder lägger dem tappade. Färger räknas inte.</p>`;
  $('#gNext', el).onclick = () => { g.turn++; g.land = false; g.used = 0; if (g.lib.length) g.hand.push(g.lib.shift()); render(); };
  $('#gStop', el).onclick = () => { st.g = null; render(); };
  el.onclick = e => {
    const c = e.target.closest('[data-gcmd]');
    if (c) {
      const i = +c.dataset.gcmd, n = cmd[i].name, cost = (S.cards[n]?.cmc || 0) + 2 * g.casts[i];
      if (cost > left) return toast(`${n} kostar ${cost}, du har ${left} kvar`);
      g.used += cost; g.casts[i]++; g.cmdOut[i] = true; g.board.push({ n, t: g.turn }); return render();
    }
    const h = e.target.closest('[data-gh]'); if (!h) return;
    const i = +h.dataset.gh, n = g.hand[i], info = S.cards[n];
    if (mainType(info) === 'Land') {
      if (g.land) return toast('Du har redan spelat ett land den här turen');
      g.land = true; g.lands.push({ n, t: g.turn }); g.hand.splice(i, 1); return render();
    }
    const cost = info?.cmc || 0;
    if (cost > left) return toast(`${n} kostar ${cost}, du har ${left} kvar`);
    g.used += cost; g.hand.splice(i, 1);
    if (fetchesLand(info)) { g.lands.push({ n: 'Basic land', t: g.turn, tapped: true }); toast('Ett land läggs in tappat'); }
    if (!/Instant|Sorcery/.test(info?.type_line || '')) g.board.push({ n, t: g.turn });
    render();
  };
}

// --- Förslag från EDHREC ---
const edhSlug = n => n.split(' // ')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const scryImg = (n, v = 'normal') => `https://api.scryfall.com/cards/named?format=image&version=${v}&exact=${encodeURIComponent(n)}`;
async function edhrecFor(names) {
  const slugs = names.map(edhSlug);
  const tries = slugs.length > 1 ? [slugs.slice().sort().join('-'), slugs[0]] : slugs;
  for (const s of tries) {
    if (S.edhrec[s]) return S.edhrec[s];
    const r = await fetch(`https://json.edhrec.com/pages/commanders/${s}.json`);
    if (!r.ok) continue;
    const j = await r.json();
    const lists = (j.container?.json_dict?.cardlists || []).map(l => ({
      header: l.header,
      cards: (l.cardviews || []).map(v => ({ name: v.name, incl: v.potential_decks ? v.num_decks / v.potential_decks : null, synergy: v.synergy })),
    })).filter(l => l.cards.length);
    if (!lists.length) continue;
    return (S.edhrec[s] = { slug: s, decks: j.num_decks_avg || j.container?.json_dict?.card?.num_decks || null, lists });
  }
  return null;
}
const EDH_SV = { 'New Cards': 'Nya kort', 'High Synergy Cards': 'Hög synergi', 'Top Cards': 'Toppkort', 'Game Changers': 'Game changers', 'Creatures': 'Varelser', 'Instants': 'Instants', 'Sorceries': 'Sorceries', 'Utility Artifacts': 'Artefakter', 'Enchantments': 'Förtrollningar', 'Planeswalkers': 'Planeswalkers', 'Utility Lands': 'Specialländer', 'Mana Artifacts': 'Mana-artefakter', 'Lands': 'Länder', 'Battles': 'Strider' };

function tabSuggest(deck, tab) {
  const cmd = deck.cards.filter(c => c.board === 'commander').map(c => c.name);
  if (!cmd.length) { tab.innerHTML = '<div class="card empty">Välj en befälhavare först (★ på ett kort i listan).</div>'; return; }
  const opt = tabSuggest.opt || (tabSuggest.opt = { hideIn: true, onlyOwned: false });
  const isFree = n => free(n, deck) > 0;
  tab.innerHTML = `<div class="card"><p class="muted small">Hämtar förslag från EDHREC för ${esc(cmd.join(' + '))}…</p>${skel('Hämtar förslag', 5)}</div>`;
  edhrecFor(cmd).then(data => {
    if (!tab.isConnected) return;
    if (!data) { tab.innerHTML = '<div class="card empty">EDHREC har ingen sida för den här befälhavaren än.</div>'; return; }
    const inDeck = new Set(deck.cards.map(c => c.name.toLowerCase()));
    const show = c => !(opt.hideIn && inDeck.has(c.name.toLowerCase())) && !(opt.onlyOwned && !isFree(c.name));
    tab.innerHTML = `<div class="card">
      <div class="row"><h2 style="margin:0">Populärt med ${esc(cmd.join(' + '))}</h2><span class="spacer"></span>
        <label class="small"><input type="checkbox" id="sgHide" ${opt.hideIn ? 'checked' : ''}> Dölj kort i leken</label>
        <label class="small"><input type="checkbox" id="sgOwned" ${opt.onlyOwned ? 'checked' : ''}> Bara lediga kort jag äger</label></div>
      <p class="muted small">${data.decks ? `Bygger på ${data.decks.toLocaleString('sv-SE')} lekar på EDHREC. ` : ''}Andel = hur stor del av lekarna med den här befälhavaren som spelar kortet. Synergi = hur mycket vanligare kortet är här än i andra lekar.
        <a href="https://edhrec.com/commanders/${esc(data.slug)}" target="_blank" rel="noopener">Öppna på EDHREC</a></p>
      ${data.lists.map(l => {
        const cards = l.cards.filter(show).sort((a, b) => isFree(b.name) - isFree(a.name));
        if (!cards.length) return '';
        return `<h3>${esc(EDH_SV[l.header] || l.header)}</h3><div class="table-scroll"><table class="small"><tbody>${cards.map(c => `<tr>
          <td style="width:1.4rem">${isFree(c.name) ? '<span title="Du har kortet ledigt" class="good">✓</span>' : owned(c.name) ? `<span title="Sitter i ${esc(builtIn(c.name).map(x => x.name).join(', '))}" class="shared">⇄</span>` : ''}</td>
          <td><span data-img="${esc(scryImg(c.name))}" data-sname="${esc(c.name)}" style="cursor:pointer">${esc(c.name)}</span></td>
          <td class="num">${c.incl != null ? Math.round(c.incl * 100) + ' %' : ''}</td>
          <td class="num muted">${c.synergy != null ? (c.synergy > 0 ? '+' : '') + Math.round(c.synergy * 100) + ' %' : ''}</td>
          <td class="num">${inDeck.has(c.name.toLowerCase()) ? '<span class="muted">I leken</span>' : `<button class="btn small" data-add="${esc(c.name)}">+ Lägg till</button>`}</td></tr>`).join('')}</tbody></table></div>`;
      }).join('') || '<p class="muted">Inga kort kvar med de filtren.</p>'}
    </div>`;
    $('#sgHide').onchange = e => { opt.hideIn = e.target.checked; render(); };
    $('#sgOwned').onchange = e => { opt.onlyOwned = e.target.checked; render(); };
    tab.addEventListener('click', async e => {
      const a = e.target.closest('[data-add]'); if (a) { a.disabled = true; await addToDeck(deck, a.dataset.add); return; }
      const s = e.target.closest('[data-sname]'); if (s) { await ensureCards([s.dataset.sname]).catch(() => {}); cardModal(s.dataset.sname, deck); }
    });
  }).catch(e => { if (tab.isConnected) tab.innerHTML = `<div class="card empty">Kunde inte hämta från EDHREC: ${esc(e.message)}</div>`; });
}

// --- Kombos från Commander Spellbook ---
async function combosFor(deck, force) {
  const cmd = deck.cards.filter(c => c.board === 'commander').map(c => c.name);
  const main = deck.cards.filter(c => c.board === 'main').map(c => c.name);
  const key = [...cmd, '|', ...main.slice().sort()].join('\n');
  const hit = S.combos[deck.id];
  if (hit && hit.key === key && !force) return hit.data;
  const data = await api('/api/combos', { method: 'POST', body: { commanders: cmd, main } });
  S.combos[deck.id] = { key, data };
  return data;
}
function comboHtml(x, deck, almost) {
  const inDeck = new Set(deck.cards.filter(c => c.board !== 'maybe').map(c => c.name.toLowerCase()));
  const lacking = x.uses.filter(n => !inDeck.has(n.toLowerCase()));
  return `<div class="combo">
    <div class="row"><b>${x.uses.map(n => `<span class="${inDeck.has(n.toLowerCase()) ? '' : 'warn'}" data-img="${esc(S.cards[n]?.image || scryImg(n))}">${esc(n)}</span>`).join(' + ')}</b>
      <span class="spacer"></span>${almost && lacking.length === 1 ? `<button class="btn small" data-add="${esc(lacking[0])}">+ ${esc(lacking[0])}</button><button class="btn small" data-maybe="${esc(lacking[0])}" title="Lägg i Kanske">Kanske</button>` : ''}</div>
    <div class="small">${x.produces.map(p => `<span class="pill">${esc(p)}</span>`).join(' ')}</div>
    <details class="small"><summary class="muted">Så fungerar den</summary>
      ${x.prereq ? `<p><b>Förutsättningar:</b><br>${esc(x.prereq).replace(/\n/g, '<br>')}</p>` : ''}
      <p>${esc(x.steps).replace(/\n/g, '<br>')}</p>
      <a href="https://commanderspellbook.com/combo/${esc(x.id)}/" target="_blank" rel="noopener">Öppna på Commander Spellbook</a></details>
  </div>`;
}
function tabCombos(deck, tab) {
  if (!deck.cards.some(c => c.board === 'main' || c.board === 'commander')) { tab.innerHTML = '<div class="card empty">Lägg in kort i leken först.</div>'; return; }
  const draw = data => {
    if (!tab.isConnected) return;
    tab.innerHTML = `<div class="grid cols-2">
      <div class="card"><div class="row"><h2 style="margin:0">Kombos i leken (${data.included.length})</h2><span class="spacer"></span><button class="btn small" id="cRe">↻ Kolla igen</button></div>
        ${data.included.length ? data.included.map(x => comboHtml(x, deck)).join('') : '<p class="muted">Inga kända kombos hittades.</p>'}</div>
      <div class="card" style="align-self:start"><h2>Saknar ett kort (${data.almost.length})</h2>
        <p class="muted small">Kombos där du har alla kort utom ett. Det saknade kortet är markerat.</p>
        ${data.almost.length ? data.almost.map(x => comboHtml(x, deck, true)).join('') : '<p class="muted">Inga.</p>'}</div>
    </div>
    <p class="muted small">Från Commander Spellbook, sorterat efter hur populära kombona är. Kombos med bara två kort hör hemma i bracket 4 eller högre.</p>`;
    $('#cRe').onclick = () => { tab.innerHTML = '<div class="card"><p class="muted">Letar kombos…</p></div>'; combosFor(deck, true).then(draw, fail); };
  };
  const fail = e => { if (tab.isConnected) tab.innerHTML = `<div class="card empty">Kunde inte hämta kombos: ${esc(e.message)}</div>`; };
  tab.innerHTML = '<div class="card"><p class="muted">Letar kombos i Commander Spellbook…</p></div>';
  combosFor(deck).then(draw, fail);
  tab.addEventListener('click', async e => {
    const a = e.target.closest('[data-add]'); if (a) { a.disabled = true; await addToDeck(deck, a.dataset.add); return; }
    const m = e.target.closest('[data-maybe]'); if (m) { m.disabled = true; await addToDeck(deck, m.dataset.maybe, 'maybe'); }
  });
}

// --- Tokens: vilka tokens och emblem leken skapar (Scryfalls all_parts) ---
const tokenCache = {};
async function deckTokens(deck) {
  const names = [...new Set(deck.cards.filter(c => c.board === 'main' || c.board === 'commander').map(c => c.name))].sort();
  const key = names.join('|');
  if (tokenCache[deck.id]?.key === key) return tokenCache[deck.id].list;
  const found = {};
  for (let i = 0; i < names.length; i += 75) {
    const r = await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ identifiers: names.slice(i, i + 75).map(name => ({ name })) }) });
    if (!r.ok) throw new Error(r.status + ' från Scryfall');
    for (const c of (await r.json()).data || []) for (const p of c.all_parts || []) {
      if (p.component !== 'token' || p.name === c.name) continue;
      const k = p.name + '|' + (p.type_line || '');
      (found[k] = found[k] || { name: p.name, type: p.type_line || '', id: p.id, from: [] }).from.push(c.name);
    }
    if (i + 75 < names.length) await new Promise(r => setTimeout(r, 110));
  }
  const list = Object.values(found).sort((a, b) => (/Emblem/.test(a.type) - /Emblem/.test(b.type)) || a.name.localeCompare(b.name));
  tokenCache[deck.id] = { key, list };
  return list;
}
function tabTokens(deck, tab) {
  if (!deck.cards.some(c => c.board === 'main' || c.board === 'commander')) { tab.innerHTML = '<div class="card empty">Lägg in kort i leken först.</div>'; return; }
  tab.innerHTML = '<div class="card"><p class="muted">Letar tokens…</p></div>';
  deckTokens(deck).then(list => {
    const img = t => printImg(t, 'normal');
    tab.innerHTML = `<div class="card"><div class="row"><h2 style="margin:0">Tokens och emblem</h2><span class="spacer"></span>${list.length ? '<button class="btn small" id="tkPrint">🖨 Skriv ut proxies</button>' : ''}</div>
      <p class="small">${list.length ? `Leken kan skapa <b>${list.length}</b> olika ${list.length === 1 ? 'token' : 'tokens'}. Plocka fram dem innan ni spelar.` : 'Inga kort i leken skapar tokens eller emblem.'}</p>
      ${list.length ? `<ul class="token-grid">${list.map(t => `<li><button class="vp-img" data-zoom="${esc(printImg(t, 'large'))}" title="Visa stor bild"><img loading="lazy" src="${esc(img(t))}" alt="${esc(t.name)}"></button>
        <b>${esc(t.name)}</b><div class="muted small">${esc(t.type)}</div><div class="small">från ${t.from.map(n => `<span data-img="${esc(S.cards[n]?.image || '')}">${esc(n)}</span>`).join(', ')}</div></li>`).join('')}</ul>` : ''}
      <p class="muted small">Från Scryfall. Kort som skapar tokens utan att Scryfall känner till dem, till exempel med kopior av andra kort, syns inte.</p></div>`;
    if ($('#tkPrint', tab)) $('#tkPrint', tab).onclick = () => printProxies(list.map(t => ({ name: t.name, img: printImg(t, 'large') })));
    tab.onclick = e => { const z = e.target.closest('[data-zoom]'); if (!z) return; const o = document.createElement('div'); o.className = 'vp-zoom'; o.innerHTML = `<img src="${esc(z.dataset.zoom)}" alt="">`; o.onclick = () => o.remove(); document.body.appendChild(o); };
  }, err => { tab.innerHTML = `<div class="card empty">Kunde inte hämta tokens: ${esc(err.message)}</div>`; });
}

// --- Versioner ---
const cardKey = c => c.board + '|' + c.name;
function diffCards(from, to) {
  const a = {}, b = {};
  for (const c of from) a[cardKey(c)] = (a[cardKey(c)] || 0) + c.qty;
  for (const c of to) b[cardKey(c)] = (b[cardKey(c)] || 0) + c.qty;
  const out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (b[k] || 0) - (a[k] || 0);
    if (d) { const [board, name] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)]; out.push({ name, board, d }); }
  }
  return out.sort((x, y) => y.d - x.d || x.name.localeCompare(y.name));
}
function saveVersion(deck, label) {
  deck.versions = [{ at: new Date().toISOString(), label: String(label || '').slice(0, 60), cards: deck.cards.map(c => ({ ...c })) }, ...(deck.versions || [])].slice(0, 20);
  saveDeckSoon(deck);
}
function diffHtml(diff) {
  if (!diff.length) return '<span class="muted">Inga skillnader</span>';
  const bn = b => b === 'main' ? '' : ` <span class="muted">(${b === 'commander' ? 'befälhavare' : TYPE_SV[b].toLowerCase()})</span>`;
  return diff.map(x => `<div class="${x.d > 0 ? 'good' : 'bad'}">${x.d > 0 ? '+' : '−'}${Math.abs(x.d)} ${esc(x.name)}${bn(x.board)}</div>`).join('');
}
function tabVersions(deck, tab) {
  const vs = deck.versions || [];
  tab.innerHTML = `<div class="grid cols-2">
    <div class="card"><h2>Sparade versioner</h2>
      ${vs.length ? `<table><thead><tr><th>När</th><th>Namn</th><th>Ändring sedan dess</th><th></th></tr></thead><tbody>
        ${vs.map((v, i) => {
          const diff = diffCards(v.cards, deck.cards);
          const plus = diff.filter(x => x.d > 0).reduce((a, x) => a + x.d, 0), minus = diff.filter(x => x.d < 0).reduce((a, x) => a - x.d, 0);
          return `<tr><td class="small">${new Date(v.at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(v.label || '–')}</td>
            <td><details><summary class="small">${diff.length ? `<span class="good">+${plus}</span> <span class="bad">−${minus}</span>` : 'samma som nu'}</summary><div class="small">${diffHtml(diff)}</div></details></td>
            <td class="num"><button class="btn small" data-restore="${i}">Återställ</button> <button class="icon-btn" data-delv="${i}" title="Ta bort versionen">✕</button></td></tr>`;
        }).join('')}</tbody></table>` : '<p class="muted">Inga versioner än. Spara en innan du gör stora ändringar.</p>'}
      <p class="muted small">Upp till 20 versioner sparas. "Ändring sedan dess" visar vad som har lagts till (+) och tagits bort (−) fram till nu.</p>
    </div>
    <div class="card" style="align-self:start"><h2>Spara läget nu</h2>
      <p><input type="text" id="vLabel" placeholder="Namn, t.ex. Före turnering" style="width:100%" maxlength="60"></p>
      <p class="row"><span class="spacer"></span><button class="btn primary" id="vSave">Spara version</button></p></div>
  </div>`;
  $('#vSave').onclick = () => { saveVersion(deck, $('#vLabel').value.trim()); toast('Version sparad'); render(); };
  tab.addEventListener('click', e => {
    const r = e.target.closest('[data-restore]');
    if (r) {
      const v = vs[+r.dataset.restore];
      saveVersion(deck, 'Före återställning');
      deck.cards = v.cards.map(c => ({ ...c }));
      saveDeckSoon(deck); toast('Återställd. Läget innan sparades som en egen version.', 3500); render();
    }
    const d = e.target.closest('[data-delv]');
    if (d) { deck.versions = vs.filter((_, i) => i !== +d.dataset.delv); saveDeckSoon(deck); render(); }
  });
}

// ---------- billigare alternativ ----------
// Samma roll (Scryfalls taggar för ramp, kortdragning …) eller samma korttyp, liknande kostnad, högst halva priset.
const ROLE_OTAG = { Ramp: 'otag:ramp', Kortdragning: 'otag:draw', Removal: 'otag:removal', Massborttagning: 'otag:board-wipe', Tutors: 'otag:tutor' };
const TYPE_Q = { Creature: 't:creature', Planeswalker: 't:planeswalker', Battle: 't:battle', Instant: 't:instant', Sorcery: 't:sorcery', Artifact: 't:artifact', Enchantment: 't:enchantment', Land: 't:land -t:basic' };
function cheaperQuery(name, deck) {
  const c = S.cards[name]; if (!c || c.eur == null) return null;
  const entry = deck?.cards.find(x => x.name === name);
  const type = mainType(c), roles = rolesOf(entry ? { ...entry, name } : { name }).filter(r => ROLE_OTAG[r]);
  const q = [];
  if (roles.length) q.push(roles.length > 1 ? `(${roles.map(r => ROLE_OTAG[r]).join(' or ')})` : ROLE_OTAG[roles[0]]);
  else if (TYPE_Q[type]) q.push(TYPE_Q[type]);
  if (type !== 'Land') q.push('-t:land', `cmc<=${(c.cmc || 0) + 1}`);
  const max = Math.max(0.2, Math.floor(c.eur * 50) / 100);
  q.push(`eur<${max}`, `-!"${name.replace(/"/g, '')}"`);
  const lg = fmtOf(deck).legal;
  if (deck && !isCmdFmt(deck)) { if (lg) q.push('f:' + lg); }
  else {
    const cmd = (deck?.cards || []).filter(x => x.board === 'commander');
    const ident = cmd.length ? [...new Set(cmd.flatMap(x => S.cards[x.name]?.color_identity || []))].join('') : (c.color_identity || []).join('');
    q.push(`id<=${ident || 'c'}`, 'f:' + (lg || 'commander'));
  }
  return { q: q.join(' '), roles, type, max };
}
async function cheaperModal(name, deck) {
  const cq = cheaperQuery(name, deck);
  if (!cq) return toast('Kortet saknar pris');
  openModal('<p class="muted">Letar billigare kort…</p>');
  let r;
  try { r = await api('/api/search?max=24&q=' + encodeURIComponent(cq.q)); }
  catch (e) { return openModal(`<div class="row"><h2 style="margin:0">Billigare alternativ</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div><p class="bad">${esc(e.message)}</p>`); }
  for (const c of r.cards) S.cards[c.name] = c;
  const entry = deck?.cards.find(x => x.name === name && x.board !== 'maybe');
  const inDeck = new Set((deck?.cards || []).filter(x => x.board !== 'maybe').map(x => x.name));
  const have = n => deck ? free(n, deck) : S.collection[n] || 0;
  // kort man redan har lediga först, annars Scryfalls popularitetsordning
  const list = r.cards.filter(c => c.eur != null).map((c, i) => ({ c, i, h: have(c.name) })).sort((a, b) => (b.h > 0) - (a.h > 0) || a.i - b.i).slice(0, 12);
  const what = cq.roles.length ? 'Kort med samma roll (' + cq.roles.join(' eller ').toLowerCase() + ')' : (TYPE_SV[cq.type] || 'Kort') + ' med liknande manakostnad';
  openModal(`<div class="row"><h2 style="margin:0">Billigare än ${esc(name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small muted">${esc(what)}, under halva priset: ${krE(S.cards[name]?.eur)} → under ${krE(cq.max)}. Kort du redan har lediga visas först, sedan efter popularitet.</p>
    ${list.length ? `<div class="alts">${list.map(({ c, h }) => `<div class="alt" data-n="${esc(c.name)}"><img loading="lazy" src="${esc(c.thumb || c.image || '')}" alt="" data-img="${esc(c.image || '')}" data-openalt>
      <div class="grow"><b data-openalt style="cursor:pointer">${esc(c.name)}</b> <span class="small">${manaHtml(c.mana_cost || '')}</span>
        <div class="small">ca ${krE(c.eur)}${h ? ` · <span class="pill good">du har ${h} ledig${h > 1 ? 'a' : ''}</span>` : ''}</div>
        <div class="small muted clamp">${esc((c.oracle_text || '').slice(0, 140))}</div></div>
      <div class="altbtn">${entry && !inDeck.has(c.name) ? '<button class="btn small primary" data-swapto>Byt ut</button>' : ''}${deck && !entry && !inDeck.has(c.name) ? '<button class="btn small" data-addalt>+ Lägg till</button>' : ''}${inDeck.has(c.name) ? '<span class="muted small">I leken</span>' : ''}${S.v3 && !h ? `<button class="btn small" data-wishalt title="Önskelista">${S.wishlist.some(w => w.name === c.name) ? '♥' : '♡'}</button>` : ''}</div></div>`).join('')}</div>`
      : '<p class="muted">Hittade inga billigare kort som gör samma sak.</p>'}
    ${entry ? '<p class="small muted">Byt ut ersätter kortet i leken. Den gamla listan sparas under Versioner.</p>' : ''}`, box => {
    box.onclick = async e => {
      const row = e.target.closest('.alt'); if (!row) return;
      const n = row.dataset.n;
      if (e.target.closest('[data-swapto]')) return swapInDeck(deck, name, n);
      if (e.target.closest('[data-addalt]')) { await addToDeck(deck, n); return cheaperModal(name, deck); }
      if (e.target.closest('[data-wishalt]')) { await addToWishlist(n); e.target.closest('[data-wishalt]').textContent = '♥'; return; }
      if (e.target.closest('[data-openalt]')) cardModal(n, deck);
    };
  });
}
function swapInDeck(deck, from, to) {
  if (deck.cards.some(x => x.name === to && x.board !== 'maybe')) return toast(`${to} finns redan i leken`);
  saveVersion(deck, `Före byte: ${from} → ${to}`);
  for (const x of deck.cards) if (x.name === from && x.board !== 'maybe') { x.name = to; delete x.cat; }
  saveDeckSoon(deck); closeModal(); render();
  toast(`${from} bytt mot ${to}. Den gamla listan finns under Versioner.`, 4000);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cheap]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const id = (location.hash.match(/^#\/lek\/([\w-]+)/) || [])[1];
  cheaperModal(b.dataset.cheap, S.decks.find(d => d.id === id));
}, true);

// --- Köpa ---
// Lager i svenska butiker (Alara, Manatorsk, Dragon's Lair, Mythic Market) – heter alara av historiska skäl
const shopWhen = r => { if (!r?.at) return 'nyss'; const t = new Date(r.at), today = new Date().toDateString() === t.toDateString(); return (today ? 'i dag ' : 'i går ') + t.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }); };
const oldestShop = miss => { const rs = miss.map(m => S.alara[m.name]).filter(r => r?.at); if (!rs.length) return ''; return shopWhen(rs.reduce((a, b) => Date.parse(a.at) < Date.parse(b.at) ? a : b)); };
const offerTxt = o => [o.set, o.condition, o.foil ? 'foil' : '', o.lang].filter(Boolean).join(' · ');
const offerHtml = o => `<a href="${esc(o.url)}" target="_blank" rel="noopener"><span class="price">${o.from ? '<span class="muted small">från </span>' : ''}${kr(o.price)}</span></a> <b class="shop">${esc(o.shop || 'Alara')}</b> <span class="muted">${esc(offerTxt(o))}</span>`;
// butikerna frågas högst en gång per kort och dygn (servern sparar svaret i 24 timmar)
const SHOP_TTL = 24 * 3600e3;
const shopAge = r => r?.at ? Date.now() - Date.parse(r.at) : 0;
async function alaraFor(name) {
  if (S.alara[name] && shopAge(S.alara[name]) < SHOP_TTL) return S.alara[name];
  const r = await api('/api/alara?name=' + encodeURIComponent(name));
  S.alara[name] = r; return r;
}
// beställda kort: sparas på kortet i leken (första raden som inte är "kanske") som ord = { q, from, at, more: [{ q, from, at }] }
// more = fler beställningar av samma kort från andra ställen
const ORD_SHOPS = ['Alara', 'Cardmarket', 'Tradera', 'Svenska Magic', 'Manatorsk', 'Byte/kompis'];
const ordEntry = (deck, name) => deck.cards.find(c => c.name === name && c.board !== 'maybe');
const ordsOf = (deck, name) => { const o = ordEntry(deck, name)?.ord; return o ? [{ q: o.q, from: o.from, at: o.at }, ...(o.more || [])] : []; };
function setOrds(deck, name, list) {
  for (const c of deck.cards) if (c.name === name) delete c.ord;
  const [first, ...more] = list.filter(o => o.q > 0), e = ordEntry(deck, name);
  if (e && first) e.ord = { q: first.q, from: first.from, at: first.at, ...(more.length ? { more } : {}) };
  saveDeckSoon(deck);
}
// samma ställe och dag blir en rad
function addOrd(list, o) {
  const same = list.find(x => x.from === o.from && x.at === o.at);
  if (same) { same.q = Math.min(99, same.q + o.q); return list; }
  return [...list, o];
}
// edit = vilken av kortets beställningar som ändras (annars läggs en ny till)
function orderModal(deck, names, miss, edit = null) {
  const one = names.length === 1 ? miss.find(m => m.name === names[0]) : null;
  const old = edit != null ? ordsOf(deck, names[0])[edit] : null;
  const last = old ? old.from : (() => { try { return localStorage.getItem('lv-ord-shop') || 'Cardmarket'; } catch { return 'Cardmarket'; } })();
  openModal(`<div class="row"><h2 style="margin:0">${old ? 'Ändra beställning' : 'Beställt'}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small muted">${one ? esc(one.name) : `${names.length} kort, med det antal som saknas`}</p>
    ${one && !old && one.ords.length ? `<p class="small">📦 ${one.ords.map(o => `${o.q} från <b>${esc(o.from)}</b>`).join(', ')}</p>` : ''}
    ${one ? `<label class="small row">Antal <input type="number" id="ordQ" min="1" max="99" value="${old ? old.q : one.toBuy || 1}" style="width:5rem"></label>` : ''}
    <div class="seg" id="ordShop" style="flex-wrap:wrap;margin:.5rem 0">${ORD_SHOPS.map(s => `<button data-s="${esc(s)}" class="${s === last ? 'on' : ''}">${esc(s)}</button>`).join('')}<button data-s="" class="${ORD_SHOPS.includes(last) ? '' : 'on'}">Annat…</button></div>
    <input type="text" id="ordOther" placeholder="Var? t.ex. Facebook" maxlength="40" value="${ORD_SHOPS.includes(last) ? '' : esc(last)}" ${ORD_SHOPS.includes(last) ? 'hidden' : ''} style="width:100%">
    <div class="row" style="margin-top:.8rem"><span class="spacer"></span><button class="btn primary" id="ordGo">Spara</button></div>`, box => {
    let shop = ORD_SHOPS.includes(last) ? last : '';
    $('#ordShop', box).onclick = e => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      shop = b.dataset.s; $$('#ordShop button', box).forEach(x => x.classList.toggle('on', x === b));
      $('#ordOther', box).hidden = !!shop; if (!shop) $('#ordOther', box).focus();
    };
    $('#ordGo', box).onclick = () => {
      const from = (shop || $('#ordOther', box).value.trim() || 'Okänd').slice(0, 40), at = localDay();
      try { localStorage.setItem('lv-ord-shop', from); } catch {}
      for (const n of names) {
        const m = miss.find(x => x.name === n); if (!m) continue;
        const q = one ? Math.max(1, Math.min(99, Math.floor(+$('#ordQ', box).value) || 1)) : m.toBuy, list = ordsOf(deck, n);
        if (old) { list[edit] = { ...old, q, from }; setOrds(deck, n, list); } else setOrds(deck, n, addOrd(list, { q, from, at }));
      }
      tabBuy.sel?.clear(); closeModal(); render();
      toast(`${names.length === 1 ? names[0] : names.length + ' kort'} markerat som beställt från ${from}`);
    };
  });
}
function tabBuy(deck, tab) {
  const miss = missingCards(deck);
  // det som är beställt räknas inte som "att köpa"
  for (const m of miss) {
    // n = så många av beställningen som leken behöver, i = plats i listan
    let left = m.missing;
    m.ords = ordsOf(deck, m.name).map((o, i) => { const n = Math.min(o.q, left); left -= n; return { ...o, i, n }; }).filter(o => o.n > 0);
    m.toBuy = left; m.ordered = m.missing - left;
  }
  const buyList = miss.filter(m => m.toBuy > 0), ordList = miss.filter(m => m.ordered > 0);
  // Cardmarket-listan tar med allt som är kvar att köpa, om man inte väljer bort butikskorten
  let wantsAll = true;
  try { wantsAll = localStorage.getItem('lv-wants-shop') !== '1'; } catch {}
  const pickOffer = bestOffer;
  // En svensk butik räknas bara som köpställe om priset är rimligt jämfört med billigaste versionen på Cardmarket.
  // Svenska butiker ligger ca 30 % över; är butiken mycket dyrare (t.ex. bara en dyr specialversion i lager) går kortet till Cardmarket-listan.
  const cmKr = n => S.cards[n]?.eur != null ? sek(S.cards[n].eur) : null;
  const tooDear = (n, o) => { const cm = cmKr(n); return !!o && cm != null && o.price > cm * 1.5 + 20; };
  const alaraOffer = n => { const o = pickOffer(S.alara[n]); return o && !tooDear(n, o) ? o : null; };
  let alaraTotal = 0, alaraCount = 0, dearCount = 0;
  const rest = [], perShop = {};
  for (const m of buyList) {
    const o = alaraOffer(m.name);
    if (o) { alaraTotal += o.price * m.toBuy; alaraCount += m.toBuy; const p = perShop[o.shop || 'Alara'] ||= { n: 0, kr: 0 }; p.n += m.toBuy; p.kr += o.price * m.toBuy; } else { rest.push(m); if (pickOffer(S.alara[m.name])) dearCount += m.toBuy; }
  }
  const checked = miss.filter(m => S.alara[m.name]).length;
  const wants = (checked && !wantsAll ? rest : buyList).map(m => `${m.toBuy} ${m.name}`).join('\n');
  const ordShops = {};
  for (const m of ordList) for (const o of m.ords) (ordShops[o.from] ||= []).push({ name: m.name, ordered: o.n, at: o.at, i: o.i });
  const inBuilt = Object.fromEntries(takenCards(deck).map(x => [x.name, x.where]));
  if (S.cloud && !S.trades) loadTrades().then(() => S.tab === 'kop' && tab.isConnected && render());
  const offers = tradeIndex();
  const sel = tabBuy.sel || (tabBuy.sel = new Set());
  let budget = 0;
  try { budget = +JSON.parse(localStorage.getItem('lv-budget') || '{}')[deck.id] || 0; } catch {}
  const priceOf = n => alaraOffer(n)?.price ?? (S.cards[n]?.eur != null ? sek(S.cards[n].eur) : null);
  const plan = budget ? budgetPlan(deck, buyList.map(m => ({ ...m, missing: m.toBuy })), budget, priceOf) : null;
  tab.innerHTML = miss.length ? `
    <div class="grid cols-2">
      <div class="card">
        <div class="row"><h2 style="margin:0">Det här saknar du (${miss.reduce((a, m) => a + m.missing, 0)} kort)</h2><span class="spacer"></span>
          <button class="btn primary" id="runAlara" title="Alara, Manatorsk, Dragon's Lair och Mythic Market">${checked ? 'Uppdatera lagret' : 'Kolla lagret i butikerna'}</button></div>
        <p class="small muted" style="margin:.3rem 0 0">Priserna hämtas högst en gång per dygn och kort, så att vi inte belastar butikerna.${(t => t ? ` Äldsta hämtningen: ${t}.` : '')(oldestShop(miss))}</p>
        <div class="progress" id="prog" hidden style="margin:.6rem 0"><div style="width:0"></div></div>
        <div class="row small" style="margin:.6rem 0"><button class="btn small" id="selAlara" ${checked ? '' : 'disabled'}>Markera allt som finns i butik</button>
          <button class="btn small" id="ordSel" ${sel.size ? '' : 'disabled'}>📦 ${sel.size || ''} valda som beställda…</button>
          <button class="btn small primary" id="gotSel" ${sel.size ? '' : 'disabled'}>Markera ${sel.size || ''} valda som köpta</button>
          ${S.v3 ? `<button class="btn small" id="wishSel" ${sel.size ? '' : 'disabled'}>♡ Valda till önskelistan</button>` : ''}
          <span class="muted">Köpta kort läggs i samlingen.</span></div>
        <div class="table-scroll"><table class="buy-table">
          <thead><tr><th><input type="checkbox" id="selAll" title="Markera alla"></th><th>Kort</th><th class="num">Antal</th><th title="Alara, Manatorsk, Dragon's Lair och Mythic Market">Svenska butiker</th>${S.cloud ? '<th>Kompisar</th>' : ''}<th>Andra butiker</th><th></th></tr></thead>
          <tbody>${miss.map(m => {
            const r = S.alara[m.name], o = pickOffer(r), info = S.cards[m.name], dear = tooDear(m.name, o);
            const cell = !r ? '<span class="muted small">ej kollat</span>'
              : o ? `<div class="offer">${offerHtml(o)}${dear ? `<div class="small warn" title="Butikerna har bara dyrare versioner i lager">Dyrt – billigaste versionen ca ${kr(cmKr(m.name))} på Cardmarket</div>` : ''}
                  ${r.offers.length > 1 ? `<details class="small"><summary class="muted">${r.offers.length - 1} till</summary>${r.offers.filter(x => x !== o).map(x => `<div>${offerHtml(x)}</div>`).join('')}</details>` : ''}</div>`
              : '<span class="pill warn">ej i lager</span>';
            const fr = offers[m.name.toLowerCase()] || [];
            return `<tr data-name="${esc(m.name)}" class="${m.toBuy ? '' : 'ordered'}"><td class="b-chk"><input type="checkbox" data-sel ${sel.has(m.name) ? 'checked' : ''} aria-label="Välj ${esc(m.name)}"></td><td class="b-name"><span data-img="${esc(info?.image || '')}">${esc(m.name)}</span><div class="muted small">ca ${krE(info?.eur)}${inBuilt[m.name] ? ` · du har kortet i ${esc(inBuilt[m.name])}` : ''}</div>
                ${m.ords.map(o => `<div class="small ord-tag"><span>📦 Beställt ${o.n} från <b>${esc(o.from)}</b>${o.at ? ` · ${esc(o.at)}` : ''}</span><span class="ord-btns"><button class="btn small" data-arrived="${o.i}" title="Beställningen har kommit – läggs i samlingen">Kommit ✓</button><button class="icon-btn" data-ordedit="${o.i}" title="Ändra beställning" aria-label="Ändra beställning">✎</button><button class="icon-btn" data-unord="${o.i}" title="Ångra beställt" aria-label="Ångra beställt">✕</button></span></div>`).join('')}${m.ordered && m.toBuy ? `<div class="small muted">${m.toBuy} kvar att köpa</div>` : ''}</td>
              <td class="num b-n">${m.missing}</td><td class="b-al">${cell}</td>${S.cloud ? `<td class="small b-fr">${fr.map(t => `<div title="Till byte">⇄ ${esc(t.ownerName)} har ${t.qty}</div>`).join('') || '<span class="muted">–</span>'}</td>` : ''}<td class="b-links"><div class="links">${buyLinks(m.name, true)}</div></td>
              <td class="b-act"><div class="row" style="gap:.3rem;flex-wrap:nowrap">${m.toBuy ? `<button class="btn small" data-ord title="Markera som beställt">${m.ordered ? 'Beställt fler…' : 'Beställt…'}</button>` : ''}${m.ordered ? '' : '<button class="btn small" data-got title="Jag har köpt/fått kortet">Har ✓</button>'}</div></td></tr>`;
          }).join('')}</tbody></table></div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Sammanställning</h2>
          ${checked ? `<p>I svenska butiker: ${alaraCount} kort för <b>${kr(alaraTotal)}</b> (billigaste ej-foil i lager, exkl. frakt).</p>
            ${Object.keys(perShop).length ? `<ul class="small shop-sum">${Object.entries(perShop).sort((a, b) => b[1].n - a[1].n).map(([s, p]) => `<li><b>${esc(s)}</b>: ${p.n} kort, ${kr(p.kr)}</li>`).join('')}</ul>` : ''}
            <p>Kvar att leta på Cardmarket och Svenska Magic: <b>${rest.reduce((a, m) => a + m.toBuy, 0)}</b> kort${dearCount ? `, varav ${dearCount} som butikerna har men mycket dyrare än billigaste versionen` : ''}.</p>`
            : '<p class="muted">Tryck på "Kolla lagret i butikerna" för priser i kronor från Alara, Manatorsk, Dragon\'s Lair och Mythic Market. Det tar ungefär en sekund per kort.</p>'}
          ${checked < miss.length && checked ? `<p class="small warn">${miss.length - checked} kort är inte kollade än.</p>` : ''}
          ${ordList.length ? `<p class="small">📦 ${ordList.reduce((a, m) => a + m.ordered, 0)} kort är beställda och räknas inte med ovan.</p>` : ''}
        </div>
        ${ordList.length ? `<div class="card"><h2>Beställt, väntar på</h2>
          ${Object.entries(ordShops).map(([shop, l]) => `<h3 style="margin:.6rem 0 .2rem">${esc(shop)} <span class="muted small">(${l.reduce((a, m) => a + m.ordered, 0)} kort)</span></h3>
            <ul class="small ord-list">${l.map(m => `<li data-name="${esc(m.name)}"><span>${m.ordered} ${esc(m.name)}</span><span class="muted">${esc(m.at || '')}</span><span class="spacer"></span><button class="btn small" data-arrived="${m.i}">Kommit ✓</button></li>`).join('')}</ul>
            ${l.length > 1 ? `<button class="btn small" data-arrived-shop="${esc(shop)}">Allt från ${esc(shop)} har kommit</button>` : ''}`).join('')}
        </div>` : ''}
        ${(x => x.length ? `<div class="card"><h2>Billigare alternativ</h2><p class="small muted">De dyraste korten du saknar. Tryck för att se billigare kort som gör samma sak.</p>
          <table class="small"><tbody>${x.map(m => `<tr><td>${esc(m.name)}</td><td class="num">${krE(S.cards[m.name].eur)}</td><td class="num"><button class="btn small" data-cheap="${esc(m.name)}">Visa</button></td></tr>`).join('')}</tbody></table></div>` : '')(miss.filter(m => S.cards[m.name]?.eur != null && sek(S.cards[m.name].eur) >= 30 && m.board !== 'commander').sort((p, q) => S.cards[q.name].eur - S.cards[p.name].eur).slice(0, 6))}
        <div class="card"><h2>Budget</h2>
          <label class="small row">Jag vill lägga <input type="number" id="bgMax" min="0" max="1000000" step="50" value="${budget || ''}" placeholder="500" style="width:6rem"> kr</label>
          ${plan ? `<p>${plan.picks.length} av ${plan.picks.length + plan.skipped + plan.noPrice} kort för <b>${kr(plan.cost)}</b>.</p>
            <ul class="small" style="margin:.2rem 0;padding-left:1.1rem">${plan.picks.map(x => `<li>${esc(x.name)} <span class="muted">${kr(x.price)}</span></li>`).join('')}</ul>
            ${plan.noPrice ? `<p class="small warn">${plan.noPrice} kort saknar pris.</p>` : ''}
            ${plan.picks.length ? '<button class="btn small" id="bgSel">Markera dessa</button>' : ''}` : ''}
          <p class="muted small">Befälhavaren och det leken har för lite av kommer först. Priset i svensk butik används om det finns, annars ${priceWhat()}.</p></div>
        <div class="card"><h2>Önskelista för Cardmarket</h2>
          ${checked ? `<div class="seg" id="wantsSeg" style="margin-bottom:.4rem"><button data-w="1" class="${wantsAll ? 'on' : ''}">Alla kort kvar att köpa</button><button data-w="0" class="${wantsAll ? '' : 'on'}">Utan butikskorten</button></div>` : ''}
          <p class="small muted">${checked && !wantsAll ? 'Bara korten som ingen av de svenska butikerna har i lager, eller bara har i en mycket dyrare version.' : `Alla ${buyList.reduce((a, m) => a + m.toBuy, 0)} kort du har kvar att köpa`}${ordList.length ? ', utom de som redan är beställda' : ''}.</p>
          <textarea id="wants" readonly style="min-height:160px">${esc(wants)}</textarea>
          <div class="row"><button class="btn small" id="copyWants">Kopiera</button><a class="btn small" href="https://www.cardmarket.com/en/Magic/Wants" target="_blank" rel="noopener">Öppna Cardmarket Wants</a></div>
          <ol class="steps small">
            <li>Skapa en ny önskelista under <b>Wants</b> och välj att lägga till kort från text (klistra in).</li>
            <li>Kör <b>Shopping Wizard</b> på listan och välj <b>Sverige</b> som säljarland.</li>
            <li>Wizarden räknar ut billigaste kombinationen av säljare inklusive frakt.</li>
          </ol>
        </div>
        <div class="card"><h2>Proxies för att testa</h2>
          <p class="small muted">Skriv ut kort du inte har, 9 per A4 i rätt storlek (63 × 88 mm), och testa leken innan du köper. Bara för eget spel, inte för turneringar.</p>
          <div class="row"><button class="btn small" id="prMiss">Skriv ut saknade (${miss.reduce((a, m) => a + m.missing, 0)})</button>${sel.size ? `<button class="btn small" id="prSel">Skriv ut valda (${sel.size})</button>` : ''}</div>
        </div>
      </div>
    </div>` : '<div class="card empty"><b>Du har alla kort i den här leken!</b><br>Inget att köpa.</div>';
  if (!miss.length) return;
  $('#copyWants').onclick = () => navigator.clipboard.writeText($('#wants').value).then(() => toast('Kopierat'));
  if ($('#wantsSeg')) $('#wantsSeg').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; try { localStorage.setItem('lv-wants-shop', b.dataset.w === '1' ? '0' : '1'); } catch {} render(); };
  $('#ordSel').onclick = () => orderModal(deck, miss.filter(m => sel.has(m.name) && m.toBuy > 0).map(m => m.name), miss);
  tab.addEventListener('change', e => {
    if (e.target.id === 'selAll') { if (e.target.checked) miss.forEach(m => sel.add(m.name)); else sel.clear(); return render(); }
    if (e.target.matches('[data-sel]')) { const n = e.target.closest('tr').dataset.name; if (e.target.checked) sel.add(n); else sel.delete(n); render(); }
  });
  $('#selAlara').onclick = () => { buyList.forEach(m => alaraOffer(m.name) && sel.add(m.name)); render(); };
  if ($('#wishSel')) $('#wishSel').onclick = async () => {
    for (const m of miss) if (sel.has(m.name)) await addToWishlist(m.name, m.missing, true);
    toast(`${sel.size} kort på önskelistan`); sel.clear(); render();
  };
  $('#prMiss').onclick = () => printProxies(miss.flatMap(m => Array(m.missing).fill(m.name)));
  if ($('#prSel')) $('#prSel').onclick = () => printProxies(miss.filter(m => sel.has(m.name)).flatMap(m => Array(m.missing).fill(m.name)));
  $('#gotSel').onclick = async () => {
    const body = {};
    for (const m of miss) if (sel.has(m.name)) { body[m.name] = ownTarget(m.name, deck, m.qty); if (ordsOf(deck, m.name).length) setOrds(deck, m.name, []); }
    Object.assign(S.collection, body);
    await api('/api/collection', { method: 'PUT', body });
    toast(`${Object.keys(body).length} kort lagda i samlingen`); sel.clear(); render();
  };
  // pick(o) väljer vilka av kortets beställningar som har kommit
  const arrived = async (names, pick) => {
    for (const name of names) {
      const m = miss.find(x => x.name === name); if (!m) continue;
      const got = m.ords.filter(pick), list = ordsOf(deck, name);
      for (const o of got) list[o.i].q -= o.n;
      setOrds(deck, name, list);
      await setOwned(name, (S.collection[name] || 0) + got.reduce((a, o) => a + o.n, 0));
    }
    toast(`${names.length === 1 ? names[0] : names.length + ' kort'} lagt i samlingen`); render();
  };
  tab.addEventListener('click', async e => {
    const ob = e.target.closest('[data-ord]'); if (ob) return orderModal(deck, [ob.closest('tr').dataset.name], miss);
    const un = e.target.closest('[data-unord]'); if (un) { const n = un.closest('tr').dataset.name; setOrds(deck, n, ordsOf(deck, n).filter((o, i) => i !== +un.dataset.unord)); return render(); }
    const oe = e.target.closest('[data-ordedit]'); if (oe) return orderModal(deck, [oe.closest('tr').dataset.name], miss, +oe.dataset.ordedit);
    const ar = e.target.closest('[data-arrived]'); if (ar) return arrived([ar.closest('[data-name]').dataset.name], o => o.i === +ar.dataset.arrived);
    const as = e.target.closest('[data-arrived-shop]'); if (as) { const here = o => o.from === as.dataset.arrivedShop; return arrived(ordList.filter(m => m.ords.some(here)).map(m => m.name), here); }
    const b = e.target.closest('[data-got]'); if (!b) return;
    const name = b.closest('tr').dataset.name;
    const need = deck.cards.filter(c => c.name === name && c.board !== 'maybe').reduce((a, c) => a + c.qty, 0);
    await setOwned(name, ownTarget(name, deck, need)); if (ordsOf(deck, name).length) setOrds(deck, name, []); render();
  });
  // körningen fortsätter även om sidan ritas om; knappen visar bara läget
  $('#bgMax').onchange = e => {
    try {
      const all = JSON.parse(localStorage.getItem('lv-budget') || '{}');
      if (+e.target.value > 0) all[deck.id] = +e.target.value; else delete all[deck.id];
      localStorage.setItem('lv-budget', JSON.stringify(all));
    } catch {}
    render();
  };
  if ($('#bgSel')) $('#bgSel').onclick = () => { sel.clear(); for (const x of plan.picks) sel.add(x.name); render(); };
  const showRun = () => {
    const run = S.alaraRun, btn = $('#runAlara'), prog = $('#prog');
    if (!run || !btn) return;
    btn.disabled = true; prog.hidden = false;
    $('div', prog).style.width = (run.done / run.total * 100) + '%';
    btn.textContent = `Kollar… ${run.done}/${run.total}`;
  };
  showRun();
  $('#runAlara').onclick = async () => {
    if (S.alaraRun) return;
    const run = S.alaraRun = { done: 0, total: miss.length, errors: 0 };
    showRun();
    for (const m of miss) {
      await alaraFor(m.name).catch(() => run.errors++);
      run.done++;
      if (S.tab === 'kop') showRun();
    }
    S.alaraRun = null;
    if (run.errors) toast(`${run.errors} kort kunde inte kollas – försök igen senare`, 4000);
    if (S.tab === 'kop') render();
  };
}

// --- Anteckningar: egna (syns bara för dig) och beskrivning (syns om leken är publik) ---
async function loadDeckNotes(force) {
  if (!S.cloud || !S.v20) { S.deckNotes = []; return; }
  if (S.deckNotes && !force) return;
  S.deckNotes = await api('/api/deck-notes').catch(() => []);
}
const noteDate = t => new Date(t).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
function tabNotes(deck, tab) {
  if (S.cloud && S.v20 && !S.deckNotes) { tab.innerHTML = `<div class="card">${skel('Hämtar anteckningar…', 2)}</div>`; loadDeckNotes().then(() => S.tab === 'anteckningar' && render()); return; }
  const mine = (S.deckNotes || []).filter(n => n.deck === deck.id).sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  const can = S.cloud && S.v20;
  tab.innerHTML = `<div class="grid cols-2">
    <div class="card"><h2>Egna anteckningar</h2>
      ${can ? `<p class="small muted" style="margin-top:0">Bara du ser dem, även om leken är publik. Skriv vad du testat, vad som funkade eller vad du vill byta ut.</p>
        <textarea id="dnNew" maxlength="4000" placeholder="T.ex. Behöver mer removal. Krenko vann tre matcher i rad." style="min-height:90px;font-family:inherit"></textarea>
        <div class="row"><span class="muted small">Ctrl+Enter sparar</span><span class="spacer"></span><button class="btn primary" id="dnAdd">Spara anteckning</button></div>
        ${mine.length ? `<ul class="dn-list">${mine.map(n => `<li data-id="${esc(n.id)}"><div class="row small"><span class="muted">${noteDate(n.created)}${n.updated && Date.parse(n.updated) - Date.parse(n.created) > 60000 ? ' · ändrad' : ''}</span><span class="spacer"></span>
            <button class="icon-btn" data-dnedit title="Ändra" aria-label="Ändra">✎</button><button class="icon-btn" data-dndel title="Ta bort" aria-label="Ta bort">✕</button></div>
            <div class="dn-body">${esc(n.body)}</div></li>`).join('')}</ul>` : '<p class="muted small">Inga anteckningar än.</p>'}`
      : `<p class="muted">${S.cloud ? 'Egna anteckningar kommer när databasen är uppdaterad (v20).' : 'Egna anteckningar finns i molnversionen.'}</p>`}
    </div>
    <div class="card"><h2>Beskrivning</h2>
      <p class="small muted" style="margin-top:0">${deck.public ? '<b>Leken är publik</b>, så andra ser beskrivningen.' : 'Syns för andra om du gör leken publik.'} Berätta vad leken går ut på och hur den spelas.</p>
      <textarea id="notes" maxlength="5000" style="min-height:140px;font-family:inherit" placeholder="T.ex. Goblins som går brett och vinner med Krenko.">${esc(deck.notes || '')}</textarea>
      <p class="small muted" id="notesSaved" hidden>Sparat ✓</p></div>
  </div>`;
  $('#notes').oninput = e => { deck.notes = e.target.value; saveDeckSoon(deck); $('#notesSaved').hidden = false; };
  if (!can) return;
  const add = async () => {
    const body = $('#dnNew').value.trim(); if (!body) return $('#dnNew').focus();
    $('#dnAdd').disabled = true;
    try { const n = await api('/api/deck-notes', { method: 'POST', body: { deck: deck.id, body } }); S.deckNotes.unshift(n); render(); toast('Anteckningen är sparad'); }
    catch (e) { $('#dnAdd').disabled = false; toast('Kunde inte spara: ' + e.message, 4000); }
  };
  $('#dnAdd').onclick = add;
  $('#dnNew').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } };
  tab.onclick = async e => {
    const li = e.target.closest('.dn-list li'); if (!li) return;
    const n = S.deckNotes.find(x => x.id === li.dataset.id); if (!n) return;
    if (e.target.closest('[data-dndel]')) {
      if (!confirm('Ta bort anteckningen?')) return;
      try { await api('/api/deck-notes/' + n.id, { method: 'DELETE' }); S.deckNotes = S.deckNotes.filter(x => x !== n); render(); } catch (err) { toast(err.message, 4000); }
    }
    if (e.target.closest('[data-dnedit]')) {
      const b = $('.dn-body', li);
      b.outerHTML = `<textarea class="dn-edit" maxlength="4000" style="min-height:90px;width:100%;font-family:inherit">${esc(n.body)}</textarea><div class="row"><span class="spacer"></span><button class="btn small" data-dncancel>Avbryt</button><button class="btn small primary" data-dnsave>Spara</button></div>`;
      $('.dn-edit', li).focus();
    }
    if (e.target.closest('[data-dncancel]')) render();
    if (e.target.closest('[data-dnsave]')) {
      const body = $('.dn-edit', li).value.trim(); if (!body) return;
      try { Object.assign(n, await api('/api/deck-notes/' + n.id, { method: 'PUT', body: { body } })); render(); } catch (err) { toast(err.message, 4000); }
    }
  };
}

// --- Import/Export ---
function tabText(deck, tab) {
  tab.innerHTML = `<div class="grid cols-2">
    <div class="card"><h2>Lägg till från text</h2>
      <textarea id="imp" placeholder="1 Sol Ring&#10;4 Lightning Bolt (M10) 146&#10;&#10;Sideboard&#10;2 Blood Moon"></textarea>
      <div class="row"><label class="small"><input type="checkbox" id="replace"> Ersätt hela leken</label><span class="spacer"></span><button class="btn primary" id="impGo">Lägg till</button></div>
      <p class="muted small">Fungerar med export från Moxfield, Archidekt, MTG Arena och vanliga listor. Rubriker som Commander, Deck, Sideboard och Maybe styr vart korten hamnar. Du kan också klistra in en länk till en publik lek på Archidekt.</p></div>
    <div class="card"><h2>Exportera</h2><textarea readonly id="exp">${esc(exportText(deck))}</textarea>
      <div class="row"><button class="btn small" id="copyExp">Kopiera</button></div></div></div>`;
  $('#copyExp').onclick = () => navigator.clipboard.writeText($('#exp').value).then(() => toast('Kopierat'));
  $('#impGo').onclick = async () => {
    $('#impGo').disabled = true; $('#impGo').textContent = 'Hämtar kort…';
    let list;
    try { list = (await fetchDeckUrl($('#imp').value))?.cards || parseList($('#imp').value, deck.format); }
    catch (e) { $('#impGo').disabled = false; $('#impGo').textContent = 'Lägg till'; return toast(e.message, 6000); }
    if (!list.length) { $('#impGo').disabled = false; $('#impGo').textContent = 'Lägg till'; return toast('Hittade inga kort i texten'); }
    if ($('#replace').checked) { if (deck.cards.length) saveVersion(deck, 'Före import'); deck.cards = []; }
    mergeCards(deck, list);
    const nf = await ensureCards(deck.cards.map(c => c.name)).catch(e => { toast(e.message); return []; });
    canonicalize(deck);
    saveDeckSoon(deck);
    toast(nf.length ? `Klart. ${nf.length} kort hittades inte: ${nf.slice(0, 3).join(', ')}${nf.length > 3 ? '…' : ''}` : `Lade till ${list.reduce((a, c) => a + c.qty, 0)} kort`, 4500);
    S.tab = 'lista'; render();
  };
}

// --- Samling ---
// ---------- pärmvy: samlingen som 3×3-sidor ----------
const colorRank = n => {
  const c = S.cards[n]; if (!c) return 9;
  if (/Land/.test((c.type_line || '').split(' // ')[0])) return 8;
  const cols = c.colors || [];
  return !cols.length ? 7 : cols.length > 1 ? 6 : 'WUBRG'.indexOf(cols[0]);
};
function binderHtml(vrows, page) {
  const pages = Math.max(1, Math.ceil(vrows.length / 9)), spread = Math.max(0, Math.min(page, Math.ceil(pages / 2) - 1));
  const slot = r => {
    const img = r.p ? printImg(r.p) : ownImg(r.n) || S.cards[r.n]?.image || scryImg(r.n);
    return `<li class="${r.p?.foil ? 'foil-slot' : ''}" data-bopen="${esc(r.n)}" title="${esc(r.n)}${r.p ? ' – ' + esc(printLabel(r.p)) : ''}"><img loading="lazy" src="${esc(img)}" alt="${esc(r.n)}">${r.qty > 1 ? `<span class="b-qty">×${r.qty}</span>` : ''}${r.p?.foil ? '<span class="b-foil">✦</span>' : ''}</li>`;
  };
  const pg = i => i < pages ? `<div class="b-page"><ul>${vrows.slice(i * 9, i * 9 + 9).map(slot).join('')}${'<li class="b-empty"></li>'.repeat(Math.max(0, 9 - vrows.slice(i * 9, i * 9 + 9).length))}</ul><div class="muted small b-no">Sida ${i + 1}</div></div>` : '';
  return `<div class="binder-nav row small"><button class="btn small" data-bpage="${spread - 1}" ${spread ? '' : 'disabled'}>← Bläddra</button><span class="spacer"></span>
      <span class="muted">Sida ${spread * 2 + 1}${spread * 2 + 2 <= pages ? '–' + (spread * 2 + 2) : ''} av ${pages} · ${vrows.length} platser</span><span class="spacer"></span>
      <button class="btn small" data-bpage="${spread + 1}" ${(spread + 1) * 2 < pages ? '' : 'disabled'}>Bläddra →</button></div>
    <div class="binder">${pg(spread * 2)}${pg(spread * 2 + 1)}</div>
    <p class="muted small">Varje version tar en plats. Sortera på Set eller Färg för att få samma ordning som i pärmen.</p>`;
}
function viewCollection() {
  setNav('samling');
  if (viewCollection.binder == null) { try { viewCollection.binder = !!localStorage.getItem('lv-binder'); } catch { viewCollection.binder = false; } }
  const names = Object.keys(S.collection).sort((a, b) => a.localeCompare(b));
  const unknown = names.filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unknown.length && !viewCollection.loading) {
    viewCollection.loading = true;
    ensureCards(unknown).catch(() => {}).finally(() => { viewCollection.loading = false; render(); });
  }
  const total = names.reduce((a, n) => a + S.collection[n], 0);
  const value = names.reduce((a, n) => a + colValue(n), 0);
  const noVer = names.filter(n => unknownOf(n) > 0);
  refreshPrintPrices();
  valueSnapshot();
  const used = {};
  for (const d of S.decks) for (const c of d.cards) if (c.board !== 'maybe') (used[c.name] = used[c.name] || new Set()).add(d.name);
  let show = viewCollection.show || 'alla';
  if (show === 'lan' && !S.v3) show = 'alla';
  const unused = names.filter(n => !used[n]).length;
  const shared = sharedShortage(), nShared = names.filter(n => shared[n]).length;
  const sortBy = viewCollection.sort || 'namn';
  const shown = (show === 'oanvanda' ? names.filter(n => !used[n]) : show === 'delas' ? names.filter(n => shared[n]) : show === 'byte' ? names.filter(n => S.trade[n]) : names.slice())
    .sort({
      varde: (a, b) => colValue(b) - colValue(a),
      senast: (a, b) => (S.colmeta[b]?.added || 0) - (S.colmeta[a]?.added || 0) || a.localeCompare(b),
      antal: (a, b) => S.collection[b] - S.collection[a] || a.localeCompare(b),
    }[sortBy] || (() => 0));
  const day = t => t ? new Date(t).toLocaleDateString('sv-SE') : '';
  // varje utgåva (och foil) blir en egen rad; ex utan angiven utgåva samlas på en rad
  const vrows = [];
  for (const n of shown) {
    const c = S.cards[n], pr = printsOf(n), unk = unknownOf(n);
    pr.forEach((p, i) => { if (p.qty > 0) vrows.push({ n, p, i, qty: p.qty, val: (p.eur ?? (p.foil ? c?.eur_foil : null) ?? c?.eur ?? 0) * p.qty }); });
    if (unk || !pr.length) vrows.push({ n, p: null, i: 'u', qty: unk, val: (c?.eur || 0) * unk });
  }
  // filter: färg och typ gäller kortet, foil/språk/set gäller varje version
  const F = viewCollection.f = viewCollection.f || { col: [], type: [], ver: '', lang: '', set: '' };
  const nF = F.col.length + F.type.length + !!F.ver + !!F.lang + !!F.set;
  const setsHere = [...new Set(vrows.map(r => r.p?.set).filter(Boolean))].sort();
  const langsHere = [...new Set(vrows.filter(r => r.p).map(r => r.p.lang || 'en'))].sort((a, b) => langName(a).localeCompare(langName(b), 'sv'));
  const cardOk = n => {
    const c = S.cards[n]; if (!c) return !F.col.length && !F.type.length;
    const cols = c.colors || [];
    if (F.col.length && !F.col.some(k => k === 'C' ? !cols.length : k === 'M' ? cols.length > 1 : cols.includes(k))) return false;
    if (F.type.length && !F.type.some(t => (c.type_line || '').split(' // ')[0].includes(t))) return false;
    return true;
  };
  const rowOk = r => {
    if (F.ver === 'foil' && !r.p?.foil) return false;
    if (F.ver === 'vanlig' && (!r.p || r.p.foil)) return false;
    if (F.ver === 'utan' && r.p) return false;
    if (F.lang && (!r.p || (r.p.lang || 'en') !== F.lang)) return false;
    if (F.set && r.p?.set !== F.set) return false;
    return true;
  };
  if (nF) { const keep = vrows.filter(r => cardOk(r.n) && rowOk(r)); vrows.length = 0; vrows.push(...keep); }
  if (sortBy === 'varde') vrows.sort((a, b) => b.val - a.val);
  if (sortBy === 'antal') vrows.sort((a, b) => b.qty - a.qty);
  if (sortBy === 'farg') vrows.sort((a, b) => colorRank(a.n) - colorRank(b.n) || (S.cards[a.n]?.cmc ?? 99) - (S.cards[b.n]?.cmc ?? 99) || a.n.localeCompare(b.n));
  if (sortBy === 'set') vrows.sort((a, b) => (a.p ? 0 : 1) - (b.p ? 0 : 1) || (a.p?.set || '').localeCompare(b.p?.set || '') || (parseInt(a.p?.cn) || 0) - (parseInt(b.p?.cn) || 0) || a.n.localeCompare(b.n));
  const setName = code => { try { return ((typeof loadSets === 'function' && loadSets.list) || JSON.parse(localStorage.getItem('lv-sets') || '{}').list || []).find(s => s.code === code)?.name || ''; } catch { return ''; } };
  const chip = (k, v, label, on) => `<button class="${on ? 'on' : ''}" data-${k}="${esc(v)}" aria-pressed="${on}">${label}</button>`;
  const filterHtml = `<div class="col-filter" id="colF" ${viewCollection.fOpen ? '' : 'hidden'}>
      <div class="row small"><span class="fl">Färg</span><div class="seg">${['W', 'U', 'B', 'R', 'G'].map(k => chip('fc', k, manaHtml(`{${k}}`), F.col.includes(k))).join('')}${chip('fc', 'C', 'Färglös', F.col.includes('C'))}${chip('fc', 'M', 'Flera', F.col.includes('M'))}</div></div>
      <div class="row small"><span class="fl">Typ</span><div class="seg wrap">${[['Creature', 'Varelse'], ['Instant', 'Instant'], ['Sorcery', 'Sorcery'], ['Artifact', 'Artefakt'], ['Enchantment', 'Förtrollning'], ['Planeswalker', 'Planeswalker'], ['Land', 'Land'], ['Legendary', 'Legendarisk']].map(([v, l]) => chip('ft', v, l, F.type.includes(v))).join('')}</div></div>
      ${S.v4 ? `<div class="row small"><span class="fl">Version</span><div class="seg">${[['', 'Alla'], ['foil', '✦ Foil'], ['vanlig', 'Vanlig'], ['utan', 'Utan version']].map(([v, l]) => chip('fv', v, l, F.ver === v)).join('')}</div></div>
      <div class="row small"><span class="fl">Språk</span><select id="fLang"><option value="">Alla språk</option>${langsHere.map(l => `<option value="${esc(l)}" ${F.lang === l ? 'selected' : ''}>${esc(langName(l))}</option>`).join('')}</select>
        <span class="fl">Set</span><select id="fSet"><option value="">Alla set</option>${setsHere.map(c => `<option value="${esc(c)}" ${F.set === c ? 'selected' : ''}>${esc(c.toUpperCase())}${setName(c) ? ' – ' + esc(setName(c)) : ''}</option>`).join('')}</select></div>` : ''}
      ${nF ? `<div class="row small"><span>Visar ${new Set(vrows.map(r => r.n)).size} av ${names.length} kort</span><span class="spacer"></span><button class="btn small" id="fClear">Rensa filter</button></div>` : ''}
    </div>`;
  const loanRows = S.loans.map(l => `<tr data-loan="${esc(l.id)}"><td><span data-img="${esc(S.cards[l.name]?.image || scryImg(l.name))}">${esc(l.name)}</span></td><td class="num">${l.qty}</td>
    <td>${esc(l.borrower)}</td><td class="small">${esc(l.lent_on)}</td><td><button class="btn small" data-back="${esc(l.id)}">Tillbaka ✓</button></td></tr>`).join('');
  $('#app').innerHTML = `<div id="col">
    <div class="row"><h1>Min samling</h1><span class="spacer"></span><span class="muted">${names.length} olika · ${total} kort · ca <b>${krE(value)}</b></span><button class="btn small" id="scanTop" title="Håll upp korten framför kameran ett i taget, så läggs de till">📷 Skanna kort</button></div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="card">
        <div class="row col-tools" style="margin-bottom:.6rem"><div class="add-bar" id="colAdd"></div><input type="search" id="colFilter" placeholder="Filtrera…"></div>
        ${S.v4 && noVer.length && show !== 'lan' ? `<div class="notice small"><span><b>${noVer.length}</b> kort saknar version</span><span class="spacer"></span><button class="btn small" id="verQueue">Ange versioner</button></div>` : ''}
        <div class="row small" style="margin-bottom:.6rem">
          <div class="seg" id="colShow"><button data-show="alla" class="${show === 'alla' ? 'on' : ''}">Alla</button><button data-show="oanvanda" class="${show === 'oanvanda' ? 'on' : ''}">Används inte i någon lek (${unused})</button>${nShared ? `<button data-show="delas" class="${show === 'delas' ? 'on' : ''}" title="Kort som flera lekar behöver men där du inte har så många att alla kan vara ihopplockade samtidigt">Räcker inte till alla lekar (${nShared})</button>` : ''}${S.cloud ? `<button data-show="byte" class="${show === 'byte' ? 'on' : ''}">Till byte (${Object.keys(S.trade).length})</button>` : ''}${S.v3 ? `<button data-show="lan" class="${show === 'lan' ? 'on' : ''}">Utlånat (${S.loans.length})</button>` : ''}</div>
          ${show !== 'lan' ? `<label>Sortera <select id="colSort">${[['namn', 'Namn'], ['varde', 'Värde'], ['farg', 'Färg'], ...(S.v4 ? [['senast', 'Senast inlagt'], ['set', 'Set']] : []), ['antal', 'Antal']].map(([v, l]) => `<option value="${v}" ${sortBy === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
          ${show !== 'lan' ? `<div class="seg" id="colMode"><button data-mode="tabell" class="${viewCollection.binder ? '' : 'on'}">☰ Lista</button><button data-mode="parm" class="${viewCollection.binder ? 'on' : ''}">▦ Pärm</button></div>` : ''}
          ${show !== 'lan' ? `<button class="btn small${nF ? ' primary' : ''}" id="fToggle" aria-expanded="${!!viewCollection.fOpen}">Filter${nF ? ` (${nF})` : ''} ${viewCollection.fOpen ? '▴' : '▾'}</button>` : ''}</div>
        ${show !== 'lan' ? filterHtml : ''}
        ${show === 'lan' ? `${S.loans.length ? `<div class="table-scroll"><table><thead><tr><th>Kort</th><th class="num">Antal</th><th>Hos</th><th>Sedan</th><th></th></tr></thead><tbody>${loanRows}</tbody></table></div>` : '<p class="muted">Inga utlånade kort.</p>'}
          <h3>Låna ut ett kort</h3><div class="row"><div class="add-bar" id="loanCard"></div><input type="text" id="loanTo" placeholder="Till vem?" maxlength="60" style="width:140px"><input type="number" id="loanQty" min="1" max="99" value="1" style="width:4rem"></div>
          <p class="muted small">Välj kortet i listan så sparas lånet. Utlånade kort markeras med ↗ i dina lekar.</p>`
        : vrows.length && viewCollection.binder ? binderHtml(vrows, viewCollection.page || 0)
        : vrows.length ? `<div class="table-scroll"><table><thead><tr><th>Kort</th><th class="hide-m">Typ</th><th class="hide-m">I lekar</th><th class="num">Värde</th><th class="num">Antal</th>${S.cloud ? '<th class="num" title="Hur många du kan tänka dig att byta bort. Syns för andra i bytesbörsen.">Till byte</th>' : ''}</tr></thead><tbody>
          ${(() => { const seen = new Set(); return vrows.map((r, k) => {
            // versioner av samma kort i följd delar Typ, I lekar och Till byte (en cell som spänner över raderna)
            const n = r.n, p = r.p, first = !seen.has(n), start = k === 0 || vrows[k - 1].n !== n; seen.add(n);
            let span = 1; if (start) while (vrows[k + span]?.n === n) span++;
            const rs = span > 1 ? ` rowspan="${span}"` : '';
            return `<tr data-name="${esc(n)}" data-pi="${r.i}" class="${start ? '' : 'ver-row'}${span > 1 ? ' grp' : ''}${!start && vrows[k + 1]?.n !== n ? ' gend' : ''}"><td><span data-img="${esc(p ? printImg(p) : ownImg(n))}" data-open style="cursor:pointer">${esc(n)}</span>${first && lentQty(n) ? ' <span class="lent" title="Utlånat">↗</span>' : ''}
              <div class="small ver">${p ? `<span class="${p.foil ? 'foil' : 'muted'}">${langFlag(p.lang)}${esc(printLabel(p))}</span>` : S.v4 && printsOf(n).length ? `<a href="#" data-ver class="muted">utan version</a>` : ''}</div>${first && sortBy === 'senast' && S.colmeta[n]?.added ? `<div class="muted small">${day(S.colmeta[n].added)}</div>` : ''}${start && (used[n] || shared[n]) ? `<div class="small muted show-m">${used[n] ? `<span class="in-lek" title="I ${esc([...used[n]].join(', '))}">🃏 ${used[n].size === 1 ? esc([...used[n]][0]) : used[n].size + ' lekar'}</span>` : ''}${shared[n] ? `<span class="warn"> · ⇄ har ${shared[n].own}, behövs ${shared[n].sum}</span>` : ''}</div>` : ''}</td>
            ${start ? `<td class="muted small hide-m"${rs}>${esc((S.cards[n]?.type_line || '').split(' — ')[0])}</td>
            <td class="small muted hide-m"${rs}>${used[n] ? [...used[n]].map(d => `<span class="in-lek" title="${esc(d)}">${esc(d)}</span>`).join(' ') : ''}${shared[n] ? `<div class="warn">⇄ har ${shared[n].own}, behövs ${shared[n].sum}</div>` : ''}</td>` : ''}
            <td class="num small">${r.val || p?.eur != null || S.cards[n]?.eur ? krE(r.val) : ''}</td>
            <td class="num"><input type="number" min="0" max="999" value="${r.qty}" style="width:3.8rem" data-qty></td>
            ${S.cloud && start ? `<td class="num"${rs}><input type="number" min="0" max="${S.collection[n]}" value="${S.trade[n] || 0}" style="width:3.8rem" data-trade title="Gäller kortet, alla versioner tillsammans" aria-label="Till byte"></td>` : ''}</tr>`; }).join(''); })()}
          </tbody></table></div>` : `<div class="empty">${names.length ? 'Inga kort med det filtret.' : 'Samlingen är tom. Bocka i kort i dina lekar, sök ovan, eller klistra in en lista under Lägg till många.'}</div>`}
      </div>
      <div class="grid" style="align-content:start">
        ${valueCard()}
        <div class="card"><h2>Lägg till många</h2>
        <textarea id="colImp" placeholder="4 Lightning Bolt&#10;1 Sol Ring" style="min-height:160px"></textarea>
        <div class="row"><span class="spacer"></span><button class="btn primary" id="colImpGo">Lägg till i samlingen</button></div>
        <p class="muted small">Antalen läggs ovanpå det du redan har.</p></div></div>
    </div></div>`;
  $('#scanTop').onclick = () => scanModal();
  if ($('#valPer')) $('#valPer').onclick = e => { const b = e.target.closest('[data-per]'); if (!b) return; valueCard.per = +b.dataset.per; render(); };
  $$('[data-totrade]').forEach(b => b.onclick = async () => {
    const n = b.dataset.totrade, q = S.collection[n] || 1;
    try { await api('/api/trade', { method: 'PUT', body: { [n]: q } }); S.trade[n] = q; toast(`${n} ligger nu till byte`); render(); }
    catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
  });
  // gå igenom korten som saknar version, ett i taget
  if ($('#verQueue')) $('#verQueue').onclick = () => {
    const list = noVer.slice(), step = i => i >= list.length ? (closeModal(), render()) : versionPicker(list[i], null, { pos: `${i + 1} av ${list.length}`, last: i === list.length - 1, next: () => step(i + 1) });
    step(0);
  };
  hookTips($('#app'));
  if ($('#colSort')) $('#colSort').onchange = e => { viewCollection.sort = e.target.value; viewCollection.page = 0; render(); };
  if ($('#fToggle')) $('#fToggle').onclick = () => { viewCollection.fOpen = !viewCollection.fOpen; render(); };
  if ($('#colF')) {
    $('#colF').onclick = e => {
      const b = e.target.closest('[data-fc],[data-ft],[data-fv]'); if (!b) return;
      const tog = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
      if (b.dataset.fc != null) F.col = tog(F.col, b.dataset.fc);
      if (b.dataset.ft != null) F.type = tog(F.type, b.dataset.ft);
      if (b.dataset.fv != null) F.ver = b.dataset.fv;
      render();
    };
    if ($('#fLang')) $('#fLang').onchange = e => { F.lang = e.target.value; render(); };
    if ($('#fSet')) $('#fSet').onchange = e => { F.set = e.target.value; render(); };
    if ($('#fClear')) $('#fClear').onclick = () => { viewCollection.f = null; render(); };
  }
  if ($('#loanCard')) addCardUI($('#loanCard'), async name => {
    const to = $('#loanTo').value.trim();
    if (!to) { toast('Skriv först vem som lånar'); return; }
    await addLoan(name, +$('#loanQty').value || 1, to); render();
  }, 'Vilket kort?');
  addCardUI($('#colAdd'), async name => { await ensureCards([name]).catch(() => {}); await setOwned(name, (S.collection[name] || 0) + 1); toast(`+1 ${name}`); render(); }, 'Lägg till kort i samlingen…');
  $('#colFilter').oninput = e => { const q = e.target.value.toLowerCase(); $$('tbody tr').forEach(tr => tr.hidden = !tr.dataset.name.toLowerCase().includes(q)); };
  $('#col').addEventListener('change', async e => {
    if (e.target.matches('[data-trade]')) {
      const name = e.target.closest('tr').dataset.name;
      const n = Math.max(0, Math.min(S.collection[name] || 0, +e.target.value || 0));
      try {
        await api('/api/trade', { method: 'PUT', body: { [name]: n } });
        if (n) S.trade[name] = n; else delete S.trade[name];
        if (n && !S.profile.name) toast('Sätt ditt namn under Profil så att andra ser vem som har kortet', 4000);
      } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
      e.target.value = n;
      $$('#col tr').forEach(tr => { if (tr.dataset.name === name) { const t = $('[data-trade]', tr); if (t) t.value = n; } });
      return;
    }
    if (!e.target.matches('[data-qty]')) return;
    const tr = e.target.closest('tr'), name = tr.dataset.name, pi = tr.dataset.pi, n = Math.max(0, +e.target.value || 0);
    const pr = printsOf(name).map(p => ({ ...p })), unk = unknownOf(name);
    if (pi && pi !== 'u') pr[+pi].qty = n;
    const q = (pi === 'u' || !pi ? n : unk) + pr.reduce((a, p) => a + p.qty, 0);
    try {
      if (pi && pi !== 'u') await savePrints(name, pr.filter(p => p.qty > 0));
      await setOwned(name, q);
    } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
    if (S.trade[name] > q) { if (q) S.trade[name] = q; else delete S.trade[name]; }
    render();
  });
  $('#col').addEventListener('click', e => {
    const md = e.target.closest('[data-mode]'); if (md) { viewCollection.binder = md.dataset.mode === 'parm'; viewCollection.page = 0; try { localStorage.setItem('lv-binder', viewCollection.binder ? '1' : ''); } catch {} return render(); }
    const bp = e.target.closest('[data-bpage]'); if (bp) { viewCollection.page = +bp.dataset.bpage; render(); return $('#colMode')?.scrollIntoView({ block: 'nearest' }); }
    const bo = e.target.closest('[data-bopen]'); if (bo) return cardModal(bo.dataset.bopen);
    const v = e.target.closest('[data-ver]'); if (v) { e.preventDefault(); versionPicker(v.closest('tr').dataset.name); return; }
    const sb = e.target.closest('[data-show]'); if (sb) { viewCollection.show = sb.dataset.show; return render(); }
    const bk = e.target.closest('[data-back]'); if (bk) { returnLoan(bk.dataset.back).then(render); return; }
    const o = e.target.closest('[data-open]'); if (o) cardModal(o.closest('tr').dataset.name);
  });
  $('#colImpGo').onclick = async () => {
    const list = parseList($('#colImp').value, 'commander');
    if (!list.length) return;
    await ensureCards(list.map(c => c.name)).catch(() => {});
    const body = {};
    for (const c of list) {
      const hit = S.cards[c.name] || Object.values(S.cards).find(x => x.name.toLowerCase() === c.name.toLowerCase());
      const n = hit ? hit.name : c.name;
      body[n] = (body[n] ?? (S.collection[n] || 0)) + c.qty;
      (S.colmeta[n] = S.colmeta[n] || { prints: [] }).added = Date.now();
    }
    Object.assign(S.collection, body);
    await api('/api/collection', { method: 'PUT', body });
    toast(`Lade till ${list.reduce((a, c) => a + c.qty, 0)} kort`); render();
  };
}

// --- Inställningar ---
function profileHead() {
  const name = S.cloud ? S.profile?.name || '' : '';
  const rec = deckRecord(S.games || []);
  const cards = Object.values(S.collection || {}).reduce((a, n) => a + (+n || 0), 0);
  let badges = 0; try { const x = myBadgeStats(); badges = BADGES.filter(b => b.ok(x)).length; } catch {}
  const groups = (S.groups || []).length;
  return `<div class="card prof">
      <div class="prof-head"><div class="av-big" aria-hidden="true">${name ? esc(name.trim()[0].toUpperCase()) : '👤'}</div>
        <div class="who">${S.cloud ? `<b>${name ? esc(name) : 'Inget namn än'}</b><span class="small muted">${esc(S.profile?.email || '')}</span>` : '<b>Den här enheten</b><span class="small muted">Lokalt läge, inget konto</span>'}</div></div>
      <div class="prof-stats">
        <a href="#/lekar"><b>${S.decks.length}</b><span>lekar</span></a>
        <a href="#/samling"><b>${cards.toLocaleString('sv-SE')}</b><span>kort</span></a>
        <a href="#/matcher"><b>${rec.n}</b><span>matcher</span></a>
        <a href="#/matcher/analys"><b>${rec.n ? rec.pct + ' %' : '–'}</b><span>vinster</span></a>
        <a href="#/profil" data-jump="prof-badges"><b>${badges}/${BADGES.length}</b><span>märken</span></a>
      </div>
      ${S.cloud ? `<details class="prof-name" ${name ? '' : 'open'}><summary class="small">${name ? 'Byt namn' : 'Sätt ditt namn'}</summary>
        <p class="small muted">Syns för ${S.v11 ? 'dem i dina spelgrupper' : 'andra inloggade'} på dina publika lekar, i bytesbörsen och i livräknaren.</p>
        <div class="row"><input type="text" id="dispName" maxlength="40" placeholder="T.ex. Jonte" style="flex:1" value="${esc(name)}"><button class="btn primary" id="saveName">Spara</button></div></details>` : ''}
      <div class="prof-links" style="margin-top:.6rem">
        ${S.cloud && S.v11 ? `<a class="btn small" href="#/kompisar">👥 Spelgrupper${groups ? ` (${groups})` : ''}</a>` : ''}
        <a class="btn small" href="#/onskelista">♥ Önskelista</a>
        <a class="btn small" href="#/matcher/analys">📊 Statistik</a>
      </div></div>
    ${(() => { try { const x = myBadgeStats(), mine = new Set(BADGES.filter(b => b.ok(x)).map(b => b.id));
      return `<details class="card" id="prof-badges"><summary><b>🏅 Märken</b> <span class="muted small">${mine.size} av ${BADGES.length}</span></summary>
        <div class="badges" style="margin-top:.6rem">${BADGES.map(b => `<div class="badge-tile ${mine.has(b.id) ? 'got' : ''}" title="${esc(b.desc)}"><span class="badge-ic">${b.icon}</span><b>${esc(b.name)}</b><span class="muted small">${esc(b.desc)}</span></div>`).join('')}</div></details>`; } catch { return ''; } })()}`;
}
function viewSettings() {
  setNav('profil');
  if (S.cloud && S.v11 && !S.groups && !viewSettings.gl) { viewSettings.gl = true; loadGroups().then(() => { if (/^#\/(profil|installningar)/.test(location.hash)) render(); }).catch(() => {}); }
  const backupAt = (() => { try { return +localStorage.getItem('lv-backup-at') || 0; } catch { return 0; } })();
  $('#app').innerHTML = `<div class="grid settings"><h1>Profil</h1>
    ${profileHead()}
    <h2 class="sect">Inställningar</h2>
    <div class="set-cols"><div class="card"><h2>Utseende</h2>
      <div class="seg" id="themeSeg" role="group" aria-label="Tema">${[['auto', 'Som telefonen'], ['light', '☀️ Ljust'], ['dark', '🌙 Mörkt']].map(([k, l]) => `<button data-theme-set="${k}" class="${themeNow() === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="small themes-label">Färg: <b>${esc([...COLOR_THEMES, ...GUILD_THEMES].find(t => t[0] === themeNow())?.[1] || 'standard')}</b></p>
      <div class="themes dots" role="group" aria-label="Färgtema">${COLOR_THEMES.map(([k, l, c]) => `<button data-theme-set="${k}" class="${themeNow() === k ? 'on' : ''}" title="${l}" aria-label="${l}"><span class="sw" style="background:${c}"></span></button>`).join('')}<span class="themes-sep" aria-hidden="true"></span>${GUILD_THEMES.map(([k, l, c]) => `<button data-theme-set="${k}" class="${themeNow() === k ? 'on' : ''}" title="${l}" aria-label="Gillet ${l}"><span class="sw" style="background:${c}"></span></button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="helpAll" ${helpOpen() ? 'checked' : ''}> Visa förklaringar direkt i stället för bakom ⓘ</label></div>
    <div class="card notranslate"><h2>${window.LV_LANG === 'en' ? 'Language' : 'Språk'}</h2>
      <div class="seg" role="group" aria-label="Språk / Language">${[['sv', '🇸🇪 Svenska'], ['en', '🇬🇧 English']].map(([k, l]) => `<button data-lang-set="${k}" class="${(window.LV_LANG || 'sv') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="small muted">${window.LV_LANG === 'en' ? 'Card names, push notifications and emails stay as they are.' : 'Kortnamn, pushnotiser och mejl påverkas inte.'}</p></div>
    ${S.cloud && S.v16 ? `<div class="card"><h2>Notiser</h2><div id="pushBox"><p class="small muted">Kollar…</p></div></div>` : ''}
    ${S.cloud && S.v8 ? `<div class="card"><h2>Bytesförslag</h2>
      <p class="small muted">Den som har ett kort till byte som saknas i dina lekar eller står på din önskelista får se det under Bytesförslag. Inget annat i din samling eller önskelista visas.</p>
      <label class="chk"><input type="checkbox" id="shareWants" ${S.profile.wants ? 'checked' : ''}> Visa vad jag saknar för den som har kortet till byte</label></div>` : ''}
    ${S.cloud && S.v20 ? `<div class="card"><h2>Community</h2>
      <p class="small muted">Inlägg du skriver i community syns för alla i Manakeep. Det finns ingen lista över medlemmar. Slår du på det här kan andra hitta dig genom att söka på ditt namn, och se dina publika lekar och kort till byte.</p>
      ${visBox()}</div>` : ''}
    <div class="card"><h2>Priser</h2>
      <p class="small muted">Priserna kommer från Cardmarket via Scryfall och gäller billigaste versionen, eller den version du angett i samlingen, omräknat med dagens kurs (1 € = ${S.rate.toLocaleString('sv-SE')} kr).
        <b>Svensk butik</b> lägger på 30 %, ungefär vad Alara tar mer för samma version. <b>Cardmarket</b> visar vad korten kostar där, utan frakt. Priserna hämtas om var tredje dag.
        Prislarmen syns i klockan. ${S.v7 ? `Kort du äger jämförs med värdet för en vecka sedan och måste ha stigit minst ${ALARM_MIN_KR} kr. ` : ''}Önskekort jämförs med det högsta priset sedan du senast markerade larmet som läst.
        Lager och priser från Alara, Manatorsk, Dragon's Lair och Mythic Market hämtas från butikernas öppna sidor, hämtas högst en gång per dygn och kort och visar bara det som finns i lager.</p>
      <div class="seg" id="priceSeg" role="group" aria-label="Prisnivå">${[['butik', 'Svensk butik'], ['cm', 'Cardmarket']].map(([k, l]) => `<button data-price-set="${k}" class="${S.priceLevel === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="chk">Prislarm när ett kort ändras minst
        <select id="alarmSel">${[[0, 'Av'], [15, '15 %'], [25, '25 %'], [50, '50 %']].map(([v, l]) => `<option value="${v}" ${alarmPct() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <div class="card"><h2>Säkerhetskopia</h2>
      <p class="small muted">Ladda ner lekar, samling, versioner, önskelista, utlånat och spellogg som en fil. Spara den i molnet eller på datorn. Inläsning lägger bara till det som saknas, inget tas bort.</p>
      <div class="row"><button class="btn" id="bkDown">⬇ Ladda ner</button><label class="btn">⬆ Läs in fil<input type="file" id="bkFile" accept=".json,application/json" hidden></label></div>
      <p class="small muted" style="margin-bottom:0">${backupAt ? `Senast nedladdad ${new Date(backupAt).toLocaleDateString('sv-SE')}.` : 'Ingen kopia nedladdad från den här enheten än.'}</p></div>
    <div class="card"><h2>Installera som app</h2>
    ${window.matchMedia?.('(display-mode: standalone)').matches ? '<p class="small good" style="margin:0">Manakeep körs redan som installerad app.</p>'
      : installEvt ? '<p class="small muted">Lägg Manakeep på hemskärmen. Den startar då som en vanlig app och lekarna går att titta på utan nät.</p><button class="btn primary" id="install">Installera</button>'
      : '<p class="small" style="margin:0">På iPhone: tryck på Dela i Safari och välj <b>Lägg till på hemskärmen</b>. På Android: öppna menyn i Chrome och välj <b>Installera app</b>.</p>'}</div></div>
    <h2 class="sect">Konto och app</h2>
    <div class="set-cols">${S.cloud ? `<div class="card"><h2>Inloggad</h2><p class="small muted">Du är inloggad som ${esc(S.profile.email || '')}.</p><button class="btn" id="signOut">Logga ut</button></div>` : ''}
    <div class="card"><h2>Om Manakeep</h2>
      <p class="small muted">Vad som sparas om dig, vilka tjänster appen använder och vem som står bakom.</p>
      <a class="btn" href="#/om">Om appen och integritet</a>${donateUrl() ? ` <a class="btn" href="${esc(donateUrl())}" target="_blank" rel="noopener">☕ Stöd Manakeep</a>` : ''}</div>
    ${S.cloud ? `<div class="card"><h2>Radera mitt konto</h2>
      <p class="small muted">Tar bort ditt konto och allt ditt för gott: lekar, samling, önskelista, utlånat, spellogg, notiser och namn. Spelgrupper du äger går vidare till den som varit med längst. Ladda gärna ner en säkerhetskopia först.</p>
      <button class="btn danger" id="delMe">Radera mitt konto…</button></div>` : ''}
  </div></div>`;
  $('#helpAll').onchange = e => { try { localStorage.setItem('lv-help', e.target.checked ? '1' : '0'); } catch {} render(); };
  $('#app').querySelectorAll('#themeSeg, .themes').forEach(g => { g.onclick = e => { const b = e.target.closest('[data-theme-set]'); if (b) { setTheme(b.dataset.themeSet); render(); } }; });
  $('#alarmSel').onchange = e => { try { localStorage.setItem('lv-alarm', String(+e.target.value)); } catch {} updateBell(); };
  $('#bkDown').onclick = async () => { await downloadBackup(); setTimeout(render, 300); };
  $('#bkFile').onchange = e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restoreFile(f); };
  $('#priceSeg').onclick = e => {
    const b = e.target.closest('[data-price-set]'); if (!b) return;
    S.priceLevel = b.dataset.priceSet; try { localStorage.setItem('lv-price', S.priceLevel); } catch {}
    render();
  };
  if ($('#install')) $('#install').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); };
  if ($('#shareWants')) $('#shareWants').onchange = async e => {
    if (!S.profile.name) { e.target.checked = false; return toast('Sätt ditt namn först', 3500); }
    try { await api('/api/profile', { method: 'PUT', body: { name: S.profile.name, wants: e.target.checked } }); S.profile.wants = e.target.checked; toast(e.target.checked ? 'Kompisar med kort till byte ser nu vad du saknar' : 'Det du saknar delas inte längre'); }
    catch (err) { e.target.checked = !e.target.checked; toast('Kunde inte spara: ' + err.message, 4000); }
  };
  if ($('#pushBox')) renderPush($('#pushBox'));
  if ($('#delMe')) $('#delMe').onclick = deleteMe;
  $$('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); const t = document.getElementById(a.dataset.jump); if (t) { t.open = true; t.scrollIntoView?.({ behavior: 'smooth' }); } });
  if ($('#signOut')) $('#signOut').onclick = async () => {
    if (!window.LV_SIGNOUT) return location.reload();
    $('#signOut').disabled = true;
    await Promise.race([Promise.all([saveDeckSoon.flush(), pushStop()]), new Promise(r => setTimeout(r, 3000))]);
    window.LV_SIGNOUT();
  };
  if ($('#saveName')) $('#saveName').onclick = async () => {
    const name = $('#dispName').value.trim();
    if (!name) return toast('Skriv ett namn');
    try { await api('/api/profile', { method: 'PUT', body: { name } }); S.profile.name = name; toast('Namnet är sparat'); updateProfBtn(); render(); }
    catch (e) { toast('Kunde inte spara: ' + e.message, 4000); }
  };
}

// ---------- om appen, integritet, Wizards Fan Content Policy ----------
const donateUrl = () => { const u = String(window.LV_CONFIG?.DONATE_URL || ''); return /^https:\/\/[\w.-]+\/\S*$/.test(u) ? u : ''; };
const FAN_CONTENT = 'Manakeep is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.';

function viewAbout() {
  setNav('profil');
  const don = donateUrl();
  $('#app').innerHTML = `<div class="grid about" style="max-width:680px"><h1>Om Manakeep</h1>
    <div class="card"><h2>Gratis, utan reklam</h2>
      <p>Manakeep är ett hobbyprojekt för att bygga lekar, hålla koll på samlingen och spela Magic med kompisar. Allt i appen är gratis för alla, och det finns ingen reklam och ingen spårning.</p>
      ${don ? `<p>Vill du hjälpa till att hålla appen igång går det att ge ett frivilligt bidrag. Du får inget extra för det, allt är fortfarande gratis för alla.</p>
      <a class="btn primary" href="${esc(don)}" target="_blank" rel="noopener">☕ Stöd Manakeep</a>` : ''}</div>
    <div class="card"><h2>Det här sparas om dig</h2>
      <ul class="small">
        <li><b>Konto:</b> din e-postadress och ett krypterat lösenord, för inloggningen. Loggar du in med Discord eller Google får vi bara din e-post och ditt namn därifrån, aldrig ditt lösenord.</li>
        <li><b>Det du lägger in:</b> lekar, samling, önskelista, utlånat, spellogg, spelgrupper, spelkvällar, bokningar och ditt visningsnamn.</li>
        <li><b>Notiser:</b> om du slår på dem sparas en adress från din webbläsares notistjänst så att vi kan skicka till den.</li>
        <li><b>På din enhet:</b> inställningar, tema och sparade kortdata ligger i webbläsarens lagring. Det är inga spårningskakor.</li>
      </ul>
      <p class="small">Datan ligger hos <b>Supabase</b> på servrar i Irland (EU). Dina lekar och din samling är privata. Det du själv väljer att dela, som publika lekar, kort till byte, matcher och flödet, syns bara för dem du delar en spelgrupp med. Butikspriserna sparas utan koppling till vem som frågade.</p>
      <p class="small">Vi säljer aldrig data och lämnar inte ut den till någon. Du kan ladda ner allt ditt som en fil under <a href="#/profil">Profil → Säkerhetskopia</a>${S.cloud ? ' och radera ditt konto och allt ditt under <a href="#/installningar">Profil → Radera mitt konto</a>' : ''}.</p></div>
    <div class="card"><h2>Tjänster appen hämtar från</h2>
      <p class="small muted">De här tjänsterna får en vanlig webbförfrågan från din webbläsare (och ser alltså din IP-adress), men inget om ditt konto.</p>
      <ul class="small">
        <li><b>Scryfall</b> – kortdata, bilder och Cardmarket-priser.</li>
        <li><b>EDHREC</b> – förslag och statistik för commanders.</li>
        <li><b>Frankfurter</b> – växelkursen euro till kronor.</li>
        <li><b>flagcdn</b> – flaggor för kortens språk.</li>
        <li><b>jsDelivr</b> – laddar textigenkänningen när du skannar kort.</li>
        ${window.LV_CONFIG?.TURNSTILE_SITEKEY ? '<li><b>Cloudflare Turnstile</b> – robotkontrollen när du loggar in eller skapar konto.</li>' : ''}
        <li>Svenska butiker (Alara Games, Manatorsk, Dragon's Lair, Mythic Market) och Commander Spellbook frågas av vår server, inte av din webbläsare.</li>
      </ul></div>
    <div class="card"><h2>Wizards of the Coast</h2>
      <p class="small" lang="en">${FAN_CONTENT}</p>
      <p class="small muted">Magic: The Gathering, kortnamn, kortbilder och symboler tillhör Wizards of the Coast. Kortdata och bilder kommer från <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>. Manakeep har ingen koppling till Wizards, Scryfall eller butikerna.</p></div>
  </div>`;
}

async function deleteMe() {
  const mail = S.profile.email || '';
  const typed = prompt(`Det här raderar ditt konto och allt ditt för gott och går inte att ångra.\n\nSkriv din e-postadress (${mail}) för att bekräfta:`);
  if (typed == null) return;
  if (typed.trim().toLowerCase() !== mail.toLowerCase()) return toast('E-postadressen stämde inte. Inget är raderat.', 4000);
  try { await api('/api/account', { method: 'DELETE' }); }
  catch (e) { return toast('Kunde inte radera kontot: ' + e.message, 5000); }
  try { Object.keys(localStorage).filter(k => k.startsWith('lv-')).forEach(k => localStorage.removeItem(k)); } catch {}
  alert('Ditt konto och allt ditt är raderat. Tack för att du använde Manakeep!');
  location.hash = '#/'; location.reload();
}

// ---------- grupper (v11): andras saker syns bara för den som delar en grupp med dem ----------
async function renderGroups() {
  const box = $('#groups'); if (!box) return;
  let gs;
  try { gs = await api('/api/groups'); } catch (e) { box.innerHTML = `<p class="bad small">Kunde inte ladda spelgrupperna: ${esc(e.message)}</p>`; return; }
  if (!document.body.contains(box)) return;
  if (!gs.length) box.closest('details')?.setAttribute('open', '');
  const who = u => esc(u.name || 'Utan namn') + (u.me ? ' (du)' : '') + (u.owner ? ' ★' : '');
  box.innerHTML = `${gs.length ? gs.map(g => `<div class="card" data-grp="${g.id}" style="padding:.6rem .8rem;margin:.5rem 0">
      <div class="row"><b style="flex:1">${esc(g.name)}</b><span class="small muted">${g.members.length} ${g.members.length === 1 ? 'medlem' : 'medlemmar'}${g.mine ? ' · du är ägare' : ''}</span></div>
      <div class="row small" style="flex-wrap:wrap;gap:.3rem;margin:.4rem 0">${g.members.map(u => `<span class="pill">${who(u)}${g.mine && !u.me ? ` <button class="icon-btn" data-gkick="${u.id}" data-gname="${esc(u.name || 'Utan namn')}" title="Ta bort ur spelgruppen" style="padding:0 .2rem">✕</button>` : ''}</span>`).join('')}</div>
      ${g.mine ? `<div class="row small" style="flex-wrap:wrap">Kod: <code style="font-size:1rem;letter-spacing:.05em">${esc(g.code)}</code>
        <button class="btn small primary" data-glink="${esc(g.code)}">${navigator.share ? 'Dela länk' : 'Kopiera länk'}</button><button class="btn small" data-gcopy="${esc(g.code)}">Kopiera kod</button><button class="btn small" data-gnew title="Den gamla koden slutar gälla. De som redan är med stannar kvar.">Ny kod</button>
        <button class="btn small" data-gren>Byt namn</button><span class="spacer"></span><button class="btn small" data-gleave>Lämna</button><button class="btn danger small" data-gdel>Radera</button></div>
        ${S.v12 ? `<label class="chk small"><input type="checkbox" data-gsignup ${g.signup ? 'checked' : ''}> Länken och koden får skapa nya konton (stäng av om de spridits för långt)</label>` : ''}`
      : `<div class="row small"><span class="spacer"></span><button class="btn small" data-gleave>Lämna spelgruppen</button></div>`}
    </div>`).join('') : '<p class="small"><b>Du är inte med i någon spelgrupp än.</b> Ingen annan ser något av ditt, och du ser bara ditt eget.</p>'}
    <div class="row" style="margin-top:.5rem"><input type="text" id="gJoin" maxlength="12" placeholder="Kod, t.ex. A1B2-C3D4" style="flex:1;min-width:140px;text-transform:uppercase"><button class="btn" id="gJoinGo">Gå med</button></div>
    <div class="row" style="margin-top:.4rem"><input type="text" id="gName" maxlength="40" placeholder="Namn på ny spelgrupp" style="flex:1;min-width:140px"><button class="btn" id="gNew">Skapa spelgrupp</button></div>`;
  const after = async msg => {
    toast(msg, 3500);
    // andras saker kan ha blivit synliga eller försvunnit
    S.publicDecks = null; S.trades = null; S.events = null; S.groups = null; S.wants = null;
    try { const st = await api('/api/state'); S.users = st.users; } catch {}
    if (/^#\/(kompisar|matcher\/grupp)/.test(location.hash)) render(); else renderGroups();
  };
  const run = async (f, msg) => { try { await f(); await after(msg); } catch (e) { toast(e.message, 4500); } };
  $('#gJoinGo').onclick = () => { const code = $('#gJoin').value.trim(); if (code) run(() => api('/api/groups/join', { method: 'POST', body: { code } }), 'Du är med i spelgruppen'); };
  $('#gJoin').onkeydown = e => { if (e.key === 'Enter') $('#gJoinGo').click(); };
  $('#gNew').onclick = () => { const name = $('#gName').value.trim(); if (!name) return toast('Skriv ett namn på spelgruppen'); run(() => api('/api/groups', { method: 'POST', body: { name } }), 'Spelgruppen är skapad. Ge koden till dem du vill bjuda in.'); };
  box.onchange = e => {
    const c = e.target.closest('[data-gsignup]'), card = e.target.closest('[data-grp]'); if (!c || !card) return;
    run(() => api(`/api/groups/${card.dataset.grp}`, { method: 'PUT', body: { signup: c.checked } }), c.checked ? 'Länken kan skapa nya konton' : 'Länken fungerar nu bara för den som redan har konto');
  };
  box.onclick = async e => {
    const card = e.target.closest('[data-grp]'); if (!card) return;
    const id = card.dataset.grp, g = gs.find(x => x.id === id); if (!g) return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.glink) {
      const url = groupLink(t.dataset.glink);
      if (navigator.share) { try { await navigator.share({ title: 'Manakeep', text: `Gå med i ${g.name} i Manakeep`, url }); } catch {} return; }
      try { await navigator.clipboard.writeText(url); toast('Länken är kopierad – skicka den till den du vill bjuda in', 3500); } catch { prompt('Kopiera länken:', url); }
      return;
    }
    if (t.dataset.gcopy) { try { await navigator.clipboard.writeText(t.dataset.gcopy); toast('Koden är kopierad'); } catch { toast(t.dataset.gcopy); } return; }
    if (t.dataset.gkick) { if (confirm(`Ta bort ${t.dataset.gname} ur ${g.name}?`)) run(() => api(`/api/groups/${id}/kick`, { method: 'POST', body: { user: t.dataset.gkick } }), `${t.dataset.gname} är borttagen ur spelgruppen`); return; }
    if ('gnew' in t.dataset) { if (confirm('Skapa en ny kod? Den gamla slutar gälla, men de som redan är med stannar kvar.')) run(() => api(`/api/groups/${id}`, { method: 'PUT', body: { newCode: true } }), 'Ny kod skapad'); return; }
    if ('gren' in t.dataset) { const n = prompt('Nytt namn på spelgruppen:', g.name); if (n && n.trim()) run(() => api(`/api/groups/${id}`, { method: 'PUT', body: { name: n.trim() } }), 'Namnet är bytt'); return; }
    if ('gleave' in t.dataset) { if (confirm(`Lämna ${g.name}? ${g.mine && g.members.length > 1 ? 'Den som varit med längst blir ny ägare. ' : ''}Ni ser inte längre varandras saker om ni inte delar en annan spelgrupp.`)) run(() => api(`/api/groups/${id}/leave`, { method: 'POST' }), 'Du har lämnat spelgruppen'); return; }
    if ('gdel' in t.dataset) { if (confirm(`Radera ${g.name} för alla ${g.members.length} medlemmar? Ingen förlorar sina lekar eller kort, men ni slutar se varandras saker.`)) run(() => api(`/api/groups/${id}`, { method: 'DELETE' }), 'Spelgruppen är raderad'); }
  };
}

const groupLink = code => location.origin + location.pathname + '#/gruppkod/' + encodeURIComponent(code);
// inbjudningslänk #/gruppkod/KOD (inloggningen har redan fyllt i koden om kontot skapades med den)
async function viewJoinLink(code) {
  setNav('');
  code = String(code || '').toUpperCase().slice(0, 20);
  const box = $('#app');
  if (!S.cloud || !S.v11) { box.innerHTML = '<div class="card empty">Spelgrupper finns bara i molnversionen.</div>'; return; }
  box.innerHTML = '<p class="muted">Kollar inbjudan…</p>';
  const gs = await api('/api/groups').catch(() => []);
  const have = gs.find(g => g.code === code);
  if (have) { toast(`Du är med i ${have.name}`, 3500); location.replace('#/kompisar'); return; }
  box.innerHTML = `<div class="card" style="max-width:480px;margin:1rem auto"><h1>Inbjudan till en spelgrupp</h1>
    <p>Du har fått en inbjudan med koden <code>${esc(code)}</code>. I spelgruppen ser ni varandras publika lekar, bytesbörsen, spelkvällar och topplistan.</p>
    <p class="row"><a class="btn" href="#/">Inte nu</a><span class="spacer"></span><button class="btn primary" id="jlGo">Gå med i spelgruppen</button></p></div>`;
  $('#jlGo').onclick = async () => {
    $('#jlGo').disabled = true;
    try {
      await api('/api/groups/join', { method: 'POST', body: { code } });
      S.publicDecks = null; S.trades = null; S.events = null; S.groups = null; S.wants = null;
      try { const st = await api('/api/state'); S.users = st.users; } catch {}
      const g = (await api('/api/groups').catch(() => [])).find(x => x.code === code);
      toast(g ? `Välkommen till ${g.name}!` : 'Du är med i spelgruppen', 3500);
      location.replace('#/kompisar');
    } catch (e) { toast(e.message, 4500); $('#jlGo').disabled = false; }
  };
}

// ---------- 3: vilka grupper någon delar med mig ----------
async function loadGroups(force) {
  if (!S.cloud || !S.v11) { S.groups = []; return; }
  if (S.groups && !force && Date.now() - loadGroups.at < 120000) return;
  S.groups = await api('/api/groups').catch(() => S.groups || []);
  loadGroups.at = Date.now();
}
const groupsOf = uid => (S.groups || []).filter(g => g.members.some(m => m.id === uid));
const inGroupFilter = uid => { const f = viewExplore.grp; return !f || groupsOf(uid).some(g => g.id === f); };
const groupPills = uid => (S.groups || []).length > 1 ? groupsOf(uid).map(g => `<span class="pill grp">${esc(g.name)}</span>`).join('') : '';
function groupFilterHtml() {
  if ((S.groups || []).length < 2) return '';
  if (viewExplore.grp && !S.groups.some(g => g.id === viewExplore.grp)) viewExplore.grp = '';
  return `<select id="grpF" aria-label="Visa spelgrupp"><option value="">Alla spelgrupper</option>${S.groups.map(g => `<option value="${g.id}" ${viewExplore.grp === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`;
}

// ---------- delat: bytesbörs och publika lekar ----------
async function loadTrades(force) {
  if (!S.cloud) { S.trades = []; return; }
  if (S.trades && !force && Date.now() - loadTrades.at < 120000) return;
  S.trades = await api('/api/trades').catch(() => []);
  loadTrades.at = Date.now();
}
function tradeIndex() {
  const idx = {};
  for (const t of S.trades || []) (idx[t.name.toLowerCase()] = idx[t.name.toLowerCase()] || []).push(t);
  return idx;
}
async function loadPublic(force) {
  if (!S.cloud) { S.publicDecks = []; return; }
  if (S.publicDecks && !force && Date.now() - loadPublic.at < 120000) return;
  S.publicDecks = await api('/api/public-decks').catch(() => []);
  loadPublic.at = Date.now();
}
const deckTotal = d => d.cards.filter(c => c.board === 'main' || c.board === 'commander').reduce((a, c) => a + c.qty, 0);
const deckValue = d => d.cards.filter(c => c.board !== 'maybe').reduce((a, c) => a + (cardVal(c.name, c.qty) || 0), 0);
// kort som flera lekar behöver men där samlingen inte räcker till alla samtidigt: { namn: { own, sum, decks: [{ id, name, qty }] } }
function sharedShortage() {
  const need = {};
  for (const d of S.decks) for (const c of d.cards) {
    if (c.board === 'maybe') continue;
    const per = (need[c.name] = need[c.name] || {});
    (per[d.id] = per[d.id] || { id: d.id, name: d.name, qty: 0 }).qty += c.qty;
  }
  const out = {};
  for (const [n, per] of Object.entries(need)) {
    const decks = Object.values(per);
    if (decks.length < 2 || (S.basicsOwned && BASICS.has(n)) || S.cards[n]?.any_number) continue;
    const sum = decks.reduce((a, x) => a + x.qty, 0), own = owned(n) - lentQty(n);
    if (own > 0 && own < sum) out[n] = { own, sum, decks };
  }
  return out;
}
// lekens kort som saknas för att ex sitter i ihopbyggda lekar
function takenCards(deck) {
  return missingCards(deck).filter(m => owned(m.name) > free(m.name, deck)).map(m => {
    const where = builtIn(m.name).map(x => x.name).join(', ');
    return { name: m.name, where, text: `${m.name} sitter i ${where}` };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
// andel av lekens kort (exkl. kanske) som finns i samlingen
function ownedShare(d) {
  let need = 0, have = 0;
  for (const c of d.cards) if (c.board !== 'maybe') { need += c.qty; have += Math.min(c.qty, free(c.name, d)); }
  return need ? have / need : 1;
}
function deckArt(d) {
  if (d.cover) return d.cover;
  const c = d.cards.find(x => x.board === 'commander') || d.cards.find(x => x.board === 'main' && mainType(S.cards[x.name]) !== 'Land');
  return c && (S.cards[c.name]?.image || '').replace('/normal/', '/art_crop/');
}

// välj lekens bild: ett kort ur leken eller vilket kort som helst, och vilken version av bilden
const artOf = url => String(url || '').replace(/\/(small|normal|large)\//, '/art_crop/');
function coverModal(deck) {
  const names = [...new Set(deck.cards.filter(c => c.board === 'commander').concat(deck.cards.filter(c => c.board === 'main')).map(c => c.name))].filter(n => S.cards[n]?.image);
  const opt = (url, label, attrs) => `<button class="cover-opt" ${attrs}><img loading="lazy" src="${esc(url)}" alt=""><span>${esc(label)}</span></button>`;
  openModal(`<div class="row"><h2 style="margin:0">Lekens bild</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="cover-now" style="background-image:url('${esc(deckArt(deck) || '').replace(/'/g, '%27')}')"></div>
    <p class="muted small">Tryck på ett kort för att se alla versioner av bilden. Du kan också söka på vilket kort som helst.</p>
    <div class="row"><div id="covSearch" style="flex:1;position:relative"></div>${deck.cover ? '<button class="btn small" id="covReset" title="Använd befälhavaren eller första kortet igen">Automatisk</button>' : ''}</div>
    <div id="covBody"></div>`, box => {
    const body = $('#covBody', box);
    const set = url => {
      deck.cover = url; saveDeckSoon(deck); closeModal(); render();
      toast(url ? 'Ny bild på leken' : 'Leken använder automatisk bild igen', 2500);
      if (url && S.cloud && !S.v17) setTimeout(() => toast('Bilden sparas bara i den här webbläsaren tills databasen är uppdaterad (v17)', 4500), 2600);
    };
    const showCards = () => {
      body.innerHTML = names.length ? `<h3>Kort i leken</h3><div class="cover-grid">${names.map(n => opt(artOf(S.cards[n].image), n, `data-name="${esc(n)}"`)).join('')}</div>` : '<p class="muted">Inga kortbilder hämtade än. Sök på ett kort ovanför.</p>';
    };
    const showPrints = async name => {
      body.innerHTML = `<p class="muted">Hämtar versioner av ${esc(name)}…</p>`;
      let prints = [];
      try { prints = await api('/api/prints?name=' + encodeURIComponent(name)); } catch (e) { toast(e.message); }
      const seen = new Set();
      const list = prints.filter(p => p.thumb && (p.lang === 'en' || !prints.some(q => q.lang === 'en'))).filter(p => { const u = artOf(p.thumb); if (seen.has(u)) return false; seen.add(u); return true; });
      if (!list.length && S.cards[name]?.image) list.push({ thumb: S.cards[name].image, set_name: '' });
      body.innerHTML = `<div class="row"><button class="btn small" id="covBack">← Alla kort</button><b>${esc(name)}</b><span class="muted small">${list.length} bild${list.length === 1 ? '' : 'er'}</span></div>
        <div class="cover-grid">${list.map(p => opt(artOf(p.thumb), [p.released?.slice(0, 4), p.set_name].filter(Boolean).join(' · ') || name, `data-url="${esc(artOf(p.thumb))}"`)).join('')}</div>`;
      $('#covBack', box).onclick = showCards;
    };
    body.onclick = e => {
      const b = e.target.closest('.cover-opt'); if (!b) return;
      if (b.dataset.url) set(b.dataset.url); else showPrints(b.dataset.name);
    };
    addCardUI($('#covSearch', box), name => showPrints(name), 'Sök vilket kort som helst…');
    if ($('#covReset', box)) $('#covReset', box).onclick = () => set('');
    showCards();
  });
}

function viewExplore(sub) {
  setNav('kompisar');
  sub = ['byte', 'forslag', 'bokningar'].includes(sub) ? sub : 'lekar';
  if (S.cloud && S.v11 && !S.groups && !viewExplore.gl) { viewExplore.gl = true; loadGroups().then(() => { viewExplore.gl = false; if (location.hash.startsWith('#/utforska') && (S.groups || []).length > 1) render(); }); }
  $('#app').innerHTML = `<div class="row"><h1>Community</h1><span class="spacer"></span>${sub === 'lekar' || sub === 'byte' ? groupFilterHtml() : ''}<button class="btn small" id="reload">↻ Uppdatera</button></div>
    ${friendTabs(sub)}<div id="ex"></div>`;
  $('#reload').onclick = async () => { await Promise.all([loadPublic(true), loadTrades(true), loadBookings(true), loadWants(true), loadGroups(true)]); render(); };
  if ($('#grpF')) $('#grpF').onchange = e => { viewExplore.grp = e.target.value; render(); };
  const ex = $('#ex');
  if (!S.cloud) { ex.innerHTML = '<div class="card empty">Community finns bara i molnversionen.</div>'; return; }
  if (sub === 'lekar') {
    if (!S.publicDecks) { ex.innerHTML = skel('Hämtar…'); loadPublic().then(async () => { await ensureCards(S.publicDecks.flatMap(d => d.cards.filter(c => c.board !== 'side' && c.board !== 'maybe').map(c => c.name))).catch(() => {}); render(); }); return; }
    const pubs = S.publicDecks.filter(d => inGroupFilter(d.owner));
    ex.innerHTML = pubs.length ? `<div class="deck-grid">${pubs.map(d => {
      const art = deckArt(d), share = ownedShare(d);
      return `<a class="card deck-tile" href="#/publik/${d.id}"><div class="art" style="${art ? `background-image:url('${esc(art).replace(/'/g, '%27')}')` : ''}"></div>
        <div class="body"><b>${esc(d.name)}</b><div class="muted small">av ${esc(d.ownerName)} ${groupPills(d.owner)}</div>
        <div class="row small" style="margin-top:.3rem"><span class="pill">${FORMAT_SV[d.format]}</span><span class="pill">${deckTotal(d)} kort</span></div>
        <div class="ownbar" title="Du äger ${Math.round(share * 100)} % av korten"><div style="width:${share * 100}%"></div></div><div class="muted small">Du äger ${Math.round(share * 100)} %</div></div></a>`;
    }).join('')}</div>` : S.publicDecks.length ? '<div class="card empty">Ingen i den spelgruppen har en publik lek än.</div>' : '<div class="card empty">Inga publika lekar än. Bocka i <b>Publik</b> på en av dina lekar så syns den här för alla.</div>';
    return;
  }
  if (sub === 'bokningar') return tabBookings(ex);
  if (sub === 'forslag') return tabTradeIdeas(ex);
  // bytesbörs
  if (!S.trades || !S.bookings) {
    ex.innerHTML = skel('Hämtar…');
    Promise.all([loadTrades(), loadBookings()]).then(async () => { await ensureCards(S.trades.map(t => t.name)).catch(() => {}); render(); });
    return;
  }
  const need = {};
  for (const d of S.decks) for (const m of missingCards(d)) (need[m.name.toLowerCase()] = need[m.name.toLowerCase()] || new Set()).add(d.name);
  const opt = viewExplore.opt || (viewExplore.opt = { onlyNeed: true, q: '' });
  const rows = S.trades.filter(t => inGroupFilter(t.owner) && (!opt.onlyNeed || need[t.name.toLowerCase()]) && (!opt.q || t.name.toLowerCase().includes(opt.q.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name) || a.ownerName.localeCompare(b.ownerName));
  const mine = Object.keys(S.trade).length;
  // min senaste aktiva bokning på just den användarens kort
  const myBooking = t => S.bookings.find(b => b.mine && b.seller === t.owner && b.name === t.name && ['requested', 'accepted'].includes(b.status));
  ex.innerHTML = `<div class="card">
    <div class="row"><label class="small"><input type="checkbox" id="onlyNeed" ${opt.onlyNeed ? 'checked' : ''}> Bara kort som saknas i mina lekar</label>
      <span class="spacer"></span><input type="search" id="tq" placeholder="Sök kort…" value="${esc(opt.q)}" style="width:200px"></div>
    ${rows.length ? `<div class="table-scroll"><table><thead><tr><th>Kort</th><th>Har till byte</th><th class="num">Antal</th><th class="num" title="${priceWhat()}">Pris ca</th><th>Behövs i</th>${S.v4 ? '<th></th>' : ''}</tr></thead><tbody>
      ${rows.map((t, i) => {
        const foil = (t.prints || []).filter(p => p.foil), b = S.v4 && myBooking(t);
        return `<tr><td><span data-img="${esc(S.cards[t.name]?.image || scryImg(t.name))}">${esc(t.name)}</span>${foil.length ? ` <span class="foil" title="Har foil: ${esc(foil.map(printLabel).join(', '))}">✦</span>` : ''}</td><td>${esc(t.ownerName)} ${groupPills(t.owner)}</td><td class="num">${t.qty}</td>
        <td class="num small">${krE(S.cards[t.name]?.eur)}</td>
        <td class="small muted">${need[t.name.toLowerCase()] ? esc([...need[t.name.toLowerCase()]].join(', ')) : ''}</td>
        ${S.v4 ? `<td>${b ? `<span class="pill ${b.status === 'accepted' ? 'good' : ''}">${BOOK_SV[b.status]}</span>` : `<button class="btn small" data-book="${i}">Boka</button>`}</td>` : ''}</tr>`;
      }).join('')}</tbody></table></div>`
      : `<p class="muted">${S.trades.length ? 'Inga träffar med de filtren. Prova att bocka ur rutan ovan eller sudda sökningen.' : 'Ingen i spelgruppen har markerat kort till byte än. Markera dina egna under Samling → Till byte.'}</p>`}
    <p class="muted small">Priset är ungefärligt för billigaste versionen, ✦ betyder att ägaren har foil. ${S.v4 ? 'Boka ett kort så ser ägaren det under Bokningar och kan svara. ' : ''}Du har ${mine} olika kort markerade till byte. Markera dina under <a href="#/samling">Samling</a>, och sätt ditt namn under <a href="#/profil">Profil</a> så att andra ser vem du är.</p></div>`;
  $('#onlyNeed').onchange = e => { opt.onlyNeed = e.target.checked; render(); };
  $('#tq').oninput = e => { opt.q = e.target.value; clearTimeout(viewExplore.t); viewExplore.t = setTimeout(() => { render(); const i = $('#tq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  ex.addEventListener('click', e => { const b = e.target.closest('[data-book]'); if (b) bookModal(rows[+b.dataset.book]); });
}

// ---------- bytesförslag: vad du kan få och ge, per person ----------
async function loadWants(force) {
  if (!S.cloud || !S.v8) { S.wants = []; return; }
  if (S.wants && !force && Date.now() - loadWants.at < 120000) return;
  S.wants = await api('/api/trade-wants').catch(() => S.wants || []);
  loadWants.at = Date.now();
}
function tradeIdeas() {
  const need = {}, bump = (n, q) => { const k = n.toLowerCase(); need[k] = Math.max(need[k] || 0, q); };
  for (const d of S.decks) for (const m of missingCards(d)) bump(m.name, m.missing);
  for (const w of S.wishlist) bump(w.name, w.qty || 1);
  const mine = Object.fromEntries(Object.entries(S.trade).map(([n, q]) => [n.toLowerCase(), { name: n, q }]));
  const people = {}, P = (id, name) => (people[id] = people[id] || { id, name, get: [], give: [] });
  for (const t of S.trades || []) { const n = need[t.name.toLowerCase()]; if (n && !(S.basicsOwned && BASICS.has(t.name))) P(t.owner, t.ownerName).get.push({ t, name: t.name, qty: Math.min(n, t.qty) }); }
  for (const w of S.wants || []) { const m = mine[String(w.name).toLowerCase()]; if (m && !BASICS.has(m.name)) P(w.owner, w.player).give.push({ name: m.name, qty: Math.min(m.q, w.qty), src: w.src }); }
  const val = l => l.reduce((a, x) => a + (S.cards[x.name]?.eur || 0) * x.qty, 0);
  return Object.values(people).map(p => ({ ...p, getVal: val(p.get), giveVal: val(p.give) }))
    .sort((x, y) => (Math.min(y.get.length, 1) + Math.min(y.give.length, 1)) - (Math.min(x.get.length, 1) + Math.min(x.give.length, 1)) || (y.getVal + y.giveVal) - (x.getVal + x.giveVal));
}
function tabTradeIdeas(ex) {
  if (!S.trades || !S.bookings || !S.wants) {
    ex.innerHTML = skel('Hämtar…');
    Promise.all([loadTrades(), loadBookings(), loadWants()]).then(async () => { await ensureCards([...S.trades.map(t => t.name), ...S.wants.map(w => w.name)]).catch(() => {}); render(); });
    return;
  }
  const list = tradeIdeas();
  const myBooking = t => S.bookings.find(b => b.mine && b.seller === t.owner && b.name === t.name && ['requested', 'accepted'].includes(b.status));
  const books = [];
  const balance = p => {
    if (!p.get.length) return 'Du har kort som hen saknar. Hen har inget till byte som du behöver just nu.';
    if (!p.give.length) return S.v8 ? 'Hen har kort du behöver, men saknar inget av det du har till byte.' : '';
    const d = sek(p.getVal) - sek(p.giveVal);
    return Math.abs(d) <= Math.max(10, 0.15 * sek(Math.max(p.getVal, p.giveVal))) ? '<b class="good">Ungefär jämnt byte.</b>' : d > 0 ? `Du får ca <b>${krE(p.getVal - p.giveVal)}</b> mer, lägg till något från din byteslista.` : `Du ger ca <b>${krE(p.giveVal - p.getVal)}</b> mer.`;
  };
  const item = x => `<li><span data-img="${esc(S.cards[x.name]?.image || scryImg(x.name))}">${x.qty > 1 ? x.qty + ' ' : ''}${esc(x.name)}</span> <span class="muted">${krE(S.cards[x.name]?.eur != null ? S.cards[x.name].eur * x.qty : null)}</span>${x.src ? ` <span class="muted small">(${esc(x.src.split(',').map(s => s === 'lek' ? 'saknas i en lek' : 'önskelista').join(', '))})</span>` : ''}${x.t && S.v4 ? (b => b ? ` <span class="pill ${b.status === 'accepted' ? 'good' : ''}">${BOOK_SV[b.status]}</span>` : ` <button class="btn small" data-tbook="${books.push(x.t) - 1}">Boka</button>`)(myBooking(x.t)) : ''}</li>`;
  const tips = [
    !Object.keys(S.trade).length && 'Markera kort till byte under <a href="#/samling">Samling</a>, så kan andra se vad du har.',
    S.v8 && !S.profile.wants && 'Slå på <b>Visa vad jag saknar</b> under <a href="#/profil">Profil</a>, så ser kompisarna vad de kan ge dig.',
    !S.v8 && 'Vad du kan ge andra visas när databasen har uppdaterats.',
  ].filter(Boolean);
  ex.innerHTML = `${list.length ? list.map(p => `<div class="card trade-idea" style="margin-bottom:1rem"><h2>${esc(p.name)}</h2>
      <div class="grid cols-2">
        <div><h3>Du kan få <span class="muted small">${p.get.length ? 'ca ' + krE(p.getVal) : ''}</span></h3>${p.get.length ? `<ul class="small">${p.get.map(item).join('')}</ul>` : '<p class="muted small">Inget du behöver just nu.</p>'}</div>
        <div><h3>Du kan ge <span class="muted small">${p.give.length ? 'ca ' + krE(p.giveVal) : ''}</span></h3>${p.give.length ? `<ul class="small">${p.give.map(item).join('')}</ul>` : `<p class="muted small">${S.v8 ? 'Inget av det du har till byte, eller så delar hen inte vad hen saknar.' : '–'}</p>`}</div>
      </div><p class="small" style="margin-bottom:0">${balance(p)}</p></div>`).join('')
    : '<div class="card empty">Inga förslag än. Förslagen bygger på kort som saknas i era lekar och på önskelistorna, och på vad var och en har markerat till byte.</div>'}
    <p class="muted small">Du kan få: kort andra har till byte som saknas i dina lekar eller står på din önskelista. Du kan ge: kort du har till byte som någon saknar, om hen delar det. Priserna är ${priceWhat()}.</p>
    ${tips.map(t => `<p class="small">${t}</p>`).join('')}`;
  ex.onclick = e => { const b = e.target.closest('[data-tbook]'); if (b) bookModal(books[+b.dataset.tbook]); };
}

// ---------- bokningar i bytesbörsen ----------
const BOOK_SV = { requested: 'Väntar på svar', accepted: 'Godkänd', declined: 'Nekad', done: 'Klar', cancelled: 'Ångrad' };
async function refreshCollection() {
  const st = await api('/api/state').catch(() => null);
  if (st) Object.assign(S, { collection: st.collection, colmeta: st.colmeta, trade: st.trade });
}
async function loadBookings(force) {
  if (!S.cloud || !S.v4) { S.bookings = []; return; }
  if (S.bookings && !force && Date.now() - loadBookings.at < 60000) return;
  S.bookings = await api('/api/bookings').catch(() => S.bookings || []);
  loadBookings.at = Date.now();
  // en godkänd bokning flyttar kort mellan samlingarna i databasen: hämta om min samling när något flyttats
  const sig = S.bookings.filter(b => b.moved).map(b => b.id).sort().join();
  if (loadBookings.sig != null && sig !== loadBookings.sig) await refreshCollection();
  loadBookings.sig = sig;
  updateBookBadge();
}
// nya förfrågningar på mina kort + svar på mina bokningar som jag inte sett
function bookingAlerts() {
  let seen = 0; try { seen = +localStorage.getItem('lv-book-seen') || 0; } catch {}
  return (S.bookings || []).filter(b => (!b.mine && b.status === 'requested') || (b.mine && ['accepted', 'declined', 'done'].includes(b.status) && Date.parse(b.updated) > seen)).length;
}
function updateBookBadge() {
  const n = bookingAlerts();
  $$('[data-nav=kompisar]').forEach(a => { const b = a.querySelector('.badge') || (n ? a.appendChild(Object.assign(document.createElement('span'), { className: 'badge' })) : null); if (b) { if (n) b.textContent = n; else b.remove(); } });
  updateBell();
}
function bookModal(t) {
  openModal(`<div class="row"><h2 style="margin:0">Boka ${esc(t.name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small muted">${esc(t.ownerName)} har ${t.qty} ex till byte · ca ${krE(S.cards[t.name]?.eur)}/st. Ägaren ser din bokning och kan godkänna eller neka den.</p>
    <p class="row"><label class="small">Antal <input type="number" id="bkQty" min="1" max="${t.qty}" value="1" style="width:4rem"></label></p>
    <p><input type="text" id="bkNote" maxlength="300" placeholder="Meddelande, t.ex. vad du kan byta med eller när ni ses" style="width:100%"></p>
    <div class="row"><span class="spacer"></span><button class="btn primary" id="bkGo">Boka</button></div>`, box => {
    $('#bkGo', box).onclick = async () => {
      try {
        const b = await api('/api/bookings', { method: 'POST', body: { seller: t.owner, name: t.name, qty: Math.max(1, Math.min(t.qty, +$('#bkQty', box).value || 1)), note: $('#bkNote', box).value.trim() } });
        S.bookings.unshift({ ...b, other: t.ownerName });
        pushSend('booking', { name: t.name }, [t.owner]);
        closeModal(); toast(`Bokat hos ${t.ownerName}`); render();
      } catch (e) { toast('Kunde inte boka: ' + e.message, 4000); }
    };
  });
}
function tabBookings(ex) {
  if (!S.bookings) { ex.innerHTML = skel('Hämtar…'); loadBookings().then(render); return; }
  markBookingsSeen();
  const open = b => ['requested', 'accepted'].includes(b.status);
  const inc = S.bookings.filter(b => !b.mine), out = S.bookings.filter(b => b.mine);
  const sortB = a => a.slice().sort((x, y) => open(y) - open(x) || Date.parse(y.updated) - Date.parse(x.updated));
  const row = b => `<tr data-id="${esc(b.id)}" class="${!b.mine && b.status === 'requested' ? 'alert' : ''}">
    <td><span data-img="${esc(S.cards[b.name]?.image || scryImg(b.name))}">${esc(b.name)}</span> <span class="muted">× ${b.qty}</span>
      ${b.note ? `<div class="small">”${esc(b.note)}”</div>` : ''}${b.reply ? `<div class="small muted">Svar: ”${esc(b.reply)}”</div>` : ''}</td>
    <td>${esc(b.other)}</td><td><span class="pill ${b.status === 'accepted' || b.status === 'done' ? 'good' : ''}">${BOOK_SV[b.status]}</span>${b.moved ? `<div class="small good">${b.mine ? 'Ligger i din samling' : 'Flyttad från din samling'}</div>` : ''}<div class="muted small">${new Date(b.updated).toLocaleDateString('sv-SE')}</div></td>
    <td class="num">${b.mine
      ? (open(b) ? '<button class="btn small" data-bs="cancelled">Ångra</button>' : `${b.status === 'done' && !b.moved ? '<button class="btn small" data-bown>+ Samlingen</button> ' : ''}<button class="icon-btn" data-bdel title="Ta bort">✕</button>`)
      : b.status === 'requested' ? '<button class="btn small primary" data-bs="accepted">Godkänn</button> <button class="btn small" data-bs="declined">Neka</button>'
      : b.status === 'accepted' ? '<button class="btn small primary" data-bs="done">Överlämnat ✓</button> <button class="btn small" data-bs="declined">Neka</button>'
      : '<button class="icon-btn" data-bdel title="Ta bort">✕</button>'}</td></tr>`;
  const table = (list, who) => list.length ? `<div class="table-scroll"><table><thead><tr><th>Kort</th><th>${who}</th><th>Status</th><th></th></tr></thead><tbody>${sortB(list).map(row).join('')}</tbody></table></div>` : '';
  ex.innerHTML = `<div class="card"><h2>Förfrågningar på mina kort</h2>${table(inc, 'Från') || '<p class="muted">Ingen har bokat dina kort än.</p>'}</div>
    <div class="card"><h2>Mina bokningar</h2>${table(out, 'Hos') || '<p class="muted">Du har inte bokat något. Boka kort under <a href="#/utforska/byte">Bytesbörs</a>.</p>'}</div>
    <p class="muted small">Bara du och den andra ser en bokning. När du godkänner en bokning flyttas korten från din samling till den som bokade. Nekar eller ångrar någon efteråt flyttas de tillbaka.</p>`;
  updateBookBadge();
  ex.addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const b = S.bookings.find(x => x.id === tr.dataset.id);
    try {
      const s = e.target.closest('[data-bs]');
      if (s) {
        const status = s.dataset.bs;
        let reply;
        if (!b.mine && (status === 'accepted' || status === 'declined')) { reply = prompt(status === 'accepted' ? ('moved' in b ? `${b.qty} ex ${b.name} flyttas från din samling till ${b.other} när du godkänner. ` : '') + 'Svar till ' + b.other + ' (valfritt), t.ex. när ni kan ses:' : ('moved' in b && b.moved ? 'Kortet flyttas tillbaka till din samling. ' : '') + 'Varför? (valfritt)', b.reply || ''); if (reply === null) return; }
        if (status === 'cancelled' && !confirm(`Ångra bokningen av ${b.name}?${b.moved ? ' Kortet går tillbaka till ' + b.other + '.' : ''}`)) return;
        const was = b.moved;
        Object.assign(b, await api('/api/bookings/' + b.id, { method: 'PUT', body: { status, ...(reply != null ? { reply } : {}) } }));
        if (!b.mine && (status === 'accepted' || status === 'declined')) pushSend('reply', { name: b.name, status }, [b.requester]);
        if (b.moved !== was && 'moved' in b) {
          await refreshCollection(); loadBookings.sig = S.bookings.filter(x => x.moved).map(x => x.id).sort().join();
          toast(b.moved ? `${b.qty} ex ${b.name} flyttades till ${b.other}` : `${b.name} flyttades tillbaka`, 3500);
        }
        if (status === 'done' && !b.moved && S.collection[b.name] && confirm(`Ta bort ${b.qty} ex ${b.name} ur din samling?`)) {
          const left = Math.max(0, S.collection[b.name] - b.qty), tr2 = Math.min(S.trade[b.name] || 0, left);
          await setOwned(b.name, left);
          if ((S.trade[b.name] || 0) !== tr2) { await api('/api/trade', { method: 'PUT', body: { [b.name]: tr2 } }); if (tr2) S.trade[b.name] = tr2; else delete S.trade[b.name]; }
        }
        return render();
      }
      if (e.target.closest('[data-bown]')) { await setOwned(b.name, (S.collection[b.name] || 0) + b.qty); toast(`+${b.qty} ${b.name} i samlingen`); }
      if (e.target.closest('[data-bown]') || e.target.closest('[data-bdel]')) {
        await api('/api/bookings/' + b.id, { method: 'DELETE' });
        S.bookings = S.bookings.filter(x => x !== b); render();
      }
    } catch (err) { toast('Det gick inte: ' + err.message, 4000); }
  });
}

// ---------- dela leken som bild ----------
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function deckImage(deck) {
  try { await document.fonts?.load('700 40px Cinzel'); } catch {}
  const W = 1080, pad = 56, cmd = deck.cards.filter(c => c.board === 'commander'), main = deck.cards.filter(c => c.board === 'main');
  // grupper: befälhavare först, sedan typer
  const groups = [];
  if (cmd.length) groups.push(['Befälhavare', cmd]);
  for (const t of [...TYPE_ORDER, 'Other']) { const l = main.filter(c => mainType(S.cards[c.name]) === t).sort((a, b) => a.name.localeCompare(b.name)); if (l.length) groups.push([TYPE_SV[t] || t, l]); }
  const cols = 3, colW = (W - pad * 2 - 40) / cols, lh = 27;
  // fördela grupperna i kolumner ungefär lika långt
  const totalLines = groups.reduce((a, [, l]) => a + l.length + 2, 0), per = Math.ceil(totalLines / cols);
  const colsData = [[]]; let used = 0;
  for (const g of groups) { if (used > 0 && used + g[1].length + 2 > per && colsData.length < cols) { colsData.push([]); used = 0; } colsData.at(-1).push(g); used += g[1].length + 2; }
  const listH = Math.max(...colsData.map(c => c.reduce((a, [, l]) => a + (l.length + 2) * lh, 0)));
  const artH = 430, H = artH + 210 + listH + 90;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const bg = x.createLinearGradient(0, artH, 0, H); bg.addColorStop(0, '#1d1236'); bg.addColorStop(1, '#0e0819');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  // egen adress för ritytan, så att en tidigare cachad bild utan CORS inte används
  const artUrl = deckArt(deck);
  const art = await loadImg(artUrl ? artUrl + (artUrl.includes('?') ? '&' : '?') + 'cv=1' : '');
  if (art) {
    const r = Math.max(W / art.width, artH / art.height), w = art.width * r, h = art.height * r;
    x.save(); x.beginPath(); x.rect(0, 0, W, artH); x.clip();
    x.drawImage(art, (W - w) / 2, (artH - h) / 2.6, w, h);
    x.restore();
    const fade = x.createLinearGradient(0, artH * .35, 0, artH); fade.addColorStop(0, 'rgba(29,18,54,0)'); fade.addColorStop(1, '#1d1236');
    x.fillStyle = fade; x.fillRect(0, 0, W, artH + 2);
  }
  const fit = (t, max) => { while (x.measureText(t).width > max && t.length > 3) t = t.slice(0, -2) + '…'; return t; };
  x.fillStyle = '#f6efe2'; x.font = '700 64px Cinzel, Georgia, serif'; x.textBaseline = 'alphabetic';
  x.fillText(fit(deck.name, W - pad * 2), pad, artH + 10);
  const br = deck.format === 'commander' ? bracketInfo(deck) : null;
  const sub = [FORMAT_SV[deck.format], `${deckTotal(deck)} kort`, br ? `bracket ${br.b} – ${BRACKET_SV[br.b]}` : '', `ca ${krE(deckValue(deck)).replace(/<[^>]*>/g, '')}`].filter(Boolean).join('  ·  ');
  x.fillStyle = '#c9b8e8'; x.font = '500 30px system-ui, Segoe UI, sans-serif'; x.fillText(sub, pad, artH + 60);
  // färger
  const ident = new Set(deck.cards.filter(c => c.board !== 'maybe').flatMap(c => S.cards[c.name]?.color_identity || []));
  const PIP = { W: '#f8f1d6', U: '#5aa7e8', B: '#5b5560', R: '#e0603f', G: '#4fae6a' };
  let px = pad;
  for (const k of WUBRG.filter(k => ident.has(k))) { x.beginPath(); x.arc(px + 18, artH + 108, 18, 0, Math.PI * 2); x.fillStyle = PIP[k]; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke(); px += 46; }
  // manakurva till höger
  const curve = Array(8).fill(0);
  for (const c of main) { const i = S.cards[c.name]; if (i && mainType(i) !== 'Land') curve[Math.min(7, Math.round(i.cmc || 0))] += c.qty; }
  const mx = Math.max(1, ...curve), bw = 30, cx0 = W - pad - curve.length * (bw + 8), cb = artH + 135;
  curve.forEach((n, i) => { const h = Math.round(n / mx * 62); x.fillStyle = '#b58cf5'; x.fillRect(cx0 + i * (bw + 8), cb - h, bw, h); x.fillStyle = '#9b8bb8'; x.font = '500 18px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(i === 7 ? '7+' : String(i), cx0 + i * (bw + 8) + bw / 2, cb + 22); });
  x.textAlign = 'left';
  // korten
  let y0 = artH + 210;
  colsData.forEach((col, ci) => {
    let y = y0; const cx = pad + ci * (colW + 20);
    for (const [title, list] of col) {
      x.fillStyle = '#e8b54a'; x.font = '700 21px system-ui, Segoe UI, sans-serif'; x.fillText(`${title.toUpperCase()} (${list.reduce((a, c) => a + c.qty, 0)})`, cx, y); y += lh + 4;
      x.font = '400 22px system-ui, Segoe UI, sans-serif';
      for (const c of list) { x.fillStyle = '#9b8bb8'; x.fillText(String(c.qty), cx, y); x.fillStyle = '#efe6f7'; x.fillText(fit(c.name, colW - 34), cx + 30, y); y += lh; }
      y += lh - 4;
    }
  });
  x.fillStyle = '#7d6c9c'; x.font = '500 22px system-ui, sans-serif'; x.fillText('Manakeep · manakeep.se', pad, H - 40);
  return cv;
}
async function shareDeckImage(deck) {
  openModal('<p class="muted">Ritar bilden…</p>');
  const cv = await deckImage(deck);
  let blob = null;
  try { blob = await new Promise(r => cv.toBlob(r, 'image/png')); } catch {}
  if (!blob) { openModal('<p>Kunde inte skapa bilden.</p><p class="row"><span class="spacer"></span><button class="btn" data-close>Stäng</button></p>'); return; }
  const url = URL.createObjectURL(blob), file = new File([blob], (deck.name.replace(/[^\wåäöÅÄÖ -]/g, '').trim() || 'lek') + '.png', { type: 'image/png' });
  const canShare = !!navigator.canShare?.({ files: [file] });
  openModal(`<div class="row"><h2 style="margin:0">Dela som bild</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <img src="${url}" alt="Bild av leken" style="width:100%;border-radius:10px;margin:.6rem 0;display:block">
    <div class="row"><span class="spacer"></span>${canShare ? '<button class="btn primary" id="shGo">Dela…</button>' : ''}<a class="btn${canShare ? '' : ' primary'}" href="${url}" download="${esc(file.name)}">⇩ Ladda ner</a></div>`, box => {
    if ($('#shGo', box)) $('#shGo', box).onclick = () => navigator.share({ files: [file], title: deck.name }).catch(() => {});
  });
}

// ---------- sök överallt: samling, lekar, önskelista, byten ----------
function searchModal() {
  openModal(`<div class="row"><h2 style="margin:0">Sök kort</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <input type="search" id="gsQ" placeholder="Kortnamn, t.ex. Sol Ring" autocomplete="off" style="width:100%;margin-top:.6rem">
    <div id="gsRes" class="gs-res"><p class="muted small">Sök bland dina kort, lekar, önskelistan och det andra vill byta bort. Kort du inte har hittas via Scryfall.</p></div>`, box => {
    const inp = $('#gsQ', box), res = $('#gsRes', box);
    let t, seq = 0;
    if (S.cloud && !S.trades) loadTrades().then(() => inp.value && run()).catch(() => {});
    const run = async () => {
      const q = inp.value.trim().toLowerCase(), my = ++seq;
      if (q.length < 2) { res.innerHTML = ''; return; }
      const local = new Set([...Object.keys(S.collection), ...S.decks.flatMap(dk => dk.cards.map(c => c.name)), ...S.wishlist.map(w => w.name), ...(S.trades || []).map(x => x.name)]);
      let names = [...local].filter(n => n.toLowerCase().includes(q)).sort((a, b) => (b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q)) || a.localeCompare(b)).slice(0, 25);
      draw(names, []);
      // kort man inte har: förslag från Scryfall
      const more = await api('/api/autocomplete?q=' + encodeURIComponent(q)).catch(() => []);
      if (my !== seq) return;
      draw(names, more.filter(n => !local.has(n)).slice(0, 8));
    };
    const draw = (names, other) => {
      const ti = tradeIndex();
      const row = n => {
        const have = S.collection[n] || 0, decks = S.decks.filter(dk => dk.cards.some(c => c.name === n && c.board !== 'maybe'));
        const wish = S.wishlist.some(w => w.name === n), offers = (ti[n.toLowerCase()] || []).filter(x => x.owner !== S.profile?.id);
        const vers = printsOf(n).filter(p => p.qty > 0);
        const bits = [
          have ? `<span class="good">✓ Du har ${have}</span>${vers.length ? ` <span class="muted">(${vers.map(p => `${p.qty} × ${langFlag(p.lang)}${esc(printLabel(p))}`).join(', ')})</span>` : ''}` : '<span class="muted">Har inte</span>',
          decks.length ? `I ${decks.map(dk => `<a href="#/lek/${esc(dk.id)}" data-close>${esc(dk.name)}</a>`).join(', ')}` : '',
          wish ? '<span>♥ På önskelistan</span>' : '',
          offers.length ? `<span class="warn">⇄ ${offers.map(x => `${esc(x.ownerName || 'Någon')} byter ${x.qty}`).join(', ')}</span>` : '',
        ].filter(Boolean);
        return `<li data-gs="${esc(n)}"><img loading="lazy" src="${esc(printOf1(n) ? printImg(printOf1(n), 'small') : S.cards[n]?.thumb || scryImg(n, 'small'))}" alt=""><div><b>${esc(n)}</b><div class="small">${bits.join(' · ')}</div></div></li>`;
      };
      res.innerHTML = (names.length ? `<ul class="gs-list">${names.map(row).join('')}</ul>` : '<p class="muted small">Inget hos dig som matchar.</p>')
        + (other.length ? `<h3>Andra kort</h3><ul class="gs-list">${other.map(n => `<li data-gs="${esc(n)}"><img loading="lazy" src="${esc(scryImg(n, 'small'))}" alt=""><div><b>${esc(n)}</b><div class="small muted">Har inte · tryck för att se kortet</div></div></li>`).join('')}</ul>` : '');
    };
    inp.oninput = () => { clearTimeout(t); t = setTimeout(run, 150); };
    res.onclick = async e => {
      if (e.target.closest('a')) return;
      const li = e.target.closest('[data-gs]'); if (!li) return;
      const n = li.dataset.gs;
      if (!S.cards[n]) { li.style.opacity = .5; await ensureCards([n]).catch(() => {}); }
      cardModal(n);
    };
    setTimeout(() => inp.focus(), 30);
  });
}
$('#searchBtn')?.addEventListener('click', e => { e.stopPropagation(); searchModal(); });
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]') || !$('#modal').hidden || document.body.classList.contains('life-on')) return;
  e.preventDefault(); searchModal();
});

// ---------- jämför två lekar ----------
const findDeck = id => S.decks.find(d => d.id === id) || (S.publicDecks || []).find(d => d.id === id);
async function compareModal(deck) {
  if (S.cloud && !S.publicDecks) await loadPublic().catch(() => {});
  const others = [...S.decks.filter(d => d.id !== deck.id).map(d => ({ id: d.id, label: d.name, sub: FORMAT_SV[d.format] })),
    ...(S.publicDecks || []).filter(d => d.id !== deck.id && !S.decks.some(x => x.id === d.id)).map(d => ({ id: d.id, label: d.name, sub: 'av ' + d.ownerName }))];
  if (!others.length) return toast('Det finns ingen annan lek att jämföra med');
  const mine = S.decks.some(d => d.id === deck.id);
  openModal(`<div class="row"><h2 style="margin:0">Jämför ${esc(deck.name)} med…</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="grid" style="margin-top:.6rem">${others.map(o => `<a class="btn" style="justify-content:space-between" href="#/jamfor/${mine ? deck.id : o.id}/${mine ? o.id : deck.id}"><span>${esc(o.label)}</span><span class="muted small">${esc(o.sub)}</span></a>`).join('')}</div>`,
    box => { box.onclick = e => { if (e.target.closest('a')) closeModal(); }; });
}
function deckSummary(d) {
  const play = d.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const isLand = c => mainType(S.cards[c.name]) === 'Land';
  const curve = Array(8).fill(0);
  let sum = 0, n = 0;
  for (const c of play.filter(c => !isLand(c))) { const v = Math.round(S.cards[c.name]?.cmc || 0); curve[Math.min(7, v)] += c.qty; sum += v * c.qty; n += c.qty; }
  const ident = new Set(play.flatMap(c => S.cards[c.name]?.color_identity || []));
  const names = new Map();
  for (const c of play) names.set(c.name, (names.get(c.name) || 0) + c.qty);
  return { total: play.reduce((a, c) => a + c.qty, 0), lands: play.filter(isLand).reduce((a, c) => a + c.qty, 0), avg: n ? sum / n : 0, curve,
    roles: roleCounts(d), value: deckValue(d), share: ownedShare(d), bracket: d.format === 'commander' ? bracketInfo(d).b : null, colors: WUBRG.filter(c => ident.has(c)), names };
}
function viewCompare(aId, bId) {
  setNav('lekar');
  const A = findDeck(aId), B = findDeck(bId);
  if ((!A || !B) && S.cloud && !S.publicDecks) { $('#app').innerHTML = skel('Hämtar…'); loadPublic().then(render); return; }
  if (!A || !B) { $('#app').innerHTML = '<div class="empty">Någon av lekarna finns inte längre. <a href="#/lekar">Tillbaka</a></div>'; return; }
  const unknown = [...A.cards, ...B.cards].map(c => c.name).filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unknown.length && !viewCompare.loading) { viewCompare.loading = true; ensureCards(unknown).catch(() => {}).finally(() => { viewCompare.loading = false; render(); }); }
  const a = deckSummary(A), b = deckSummary(B);
  const link = d => S.decks.some(x => x.id === d.id) ? '#/lek/' + d.id : '#/publik/' + d.id;
  const pips = cs => cs.length ? cs.map(c => `<span class="sym ${c}">${c}</span>`).join('') : '<span class="muted">färglös</span>';
  const row = (label, x, y, fmt = v => v, better) => {
    const w = better && x !== y ? (better(x, y) ? 'a' : 'b') : '';
    return `<tr><td>${label}</td><td class="num ${w === 'a' ? 'good' : ''}">${fmt(x)}</td><td class="num ${w === 'b' ? 'good' : ''}">${fmt(y)}</td></tr>`;
  };
  const max = Math.max(1, ...a.curve, ...b.curve);
  const curve = `<div class="cmpcurve">${a.curve.map((v, i) => `<div><div class="bars"><span class="a" style="height:${v / max * 100}%" title="${esc(A.name)}: ${v} kort"></span><span class="b" style="height:${b.curve[i] / max * 100}%" title="${esc(B.name)}: ${b.curve[i]} kort"></span></div><small>${i === 7 ? '7+' : i}</small></div>`).join('')}</div>`;
  const onlyA = [...a.names].filter(([n]) => !b.names.has(n)), onlyB = [...b.names].filter(([n]) => !a.names.has(n)), both = [...a.names].filter(([n]) => b.names.has(n));
  const list = (l, other) => l.length ? `<ul class="small cmplist">${l.sort((x, y) => x[0].localeCompare(y[0])).map(([n, q]) => `<li><span data-img="${esc(S.cards[n]?.image || '')}">${q > 1 ? q + ' ' : ''}${esc(n)}</span>${other && other.get(n) !== q ? ` <span class="muted">(${other.get(n)} i den andra)</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted small">Inga.</p>';
  const roleKeys = Object.keys(a.roles);
  $('#app').innerHTML = `<div class="row"><a href="#/lekar" class="icon-btn dh-back" aria-label="Tillbaka">←</a><h1 style="margin:0">Jämför lekar</h1></div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="card"><table><thead><tr><th></th><th class="num"><span class="dot a"></span> <a href="${link(A)}">${esc(A.name)}</a></th><th class="num"><span class="dot b"></span> <a href="${link(B)}">${esc(B.name)}</a></th></tr></thead><tbody>
        ${row('Format', FORMAT_SV[A.format], FORMAT_SV[B.format])}
        ${row('Färger', a.colors, b.colors, pips)}
        ${row('Kort', a.total, b.total)}
        ${row('Länder', a.lands, b.lands)}
        ${row('Snitt-manavärde', a.avg, b.avg, v => v ? v.toFixed(2) : '–', (x, y) => x < y)}
        ${a.bracket || b.bracket ? row('Bracket, ungefär', a.bracket, b.bracket, v => v ?? '–') : ''}
        ${row('Värde', a.value, b.value, krE)}
        ${row('Du äger', a.share, b.share, v => Math.round(v * 100) + ' %', (x, y) => x > y)}
        ${roleKeys.filter(k => k !== 'Länder' && (a.roles[k] || b.roles[k])).map(k => row(k, a.roles[k], b.roles[k])).join('')}
      </tbody></table>
      <p class="muted small">Grönt visar vilken lek som har lägst manavärde och störst del av korten i din samling.</p></div>
      <div class="card"><h2>Manakurva <span class="muted small">(icke-länder)</span></h2>${curve}
        <p class="small"><span class="dot a"></span> ${esc(A.name)} &nbsp; <span class="dot b"></span> ${esc(B.name)}</p></div>
    </div>
    <div class="grid cols-3" style="margin-top:1rem">
      <div class="card"><h2>Bara i ${esc(A.name)} <span class="muted small">${onlyA.length}</span></h2>${list(onlyA)}</div>
      <div class="card"><h2>I båda <span class="muted small">${both.length}</span></h2>${list(both, b.names)}</div>
      <div class="card"><h2>Bara i ${esc(B.name)} <span class="muted small">${onlyB.length}</span></h2>${list(onlyB)}</div>
    </div>`;
}

function viewPublicDeck(id) {
  setNav('kompisar');
  const fromComm = S.commDecks?.[id];
  if (!fromComm && !S.publicDecks) { $('#app').innerHTML = skel('Hämtar…'); loadPublic().then(render); return; }
  const d = fromComm || S.publicDecks.find(x => x.id === id);
  if (!d) { $('#app').innerHTML = '<div class="empty">Leken finns inte längre eller är inte publik. <a href="#/utforska">Tillbaka</a></div>'; return; }
  const unknown = d.cards.map(c => c.name).filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unknown.length && !viewPublicDeck.loading) { viewPublicDeck.loading = true; ensureCards(unknown).catch(() => {}).finally(() => { viewPublicDeck.loading = false; render(); }); }
  const groups = {};
  for (const c of d.cards) { const k = c.board === 'main' ? mainType(S.cards[c.name]) : c.board === 'commander' ? 'Commander' : c.board; (groups[k] = groups[k] || []).push(c); }
  const order = ['Commander', ...TYPE_ORDER, 'Other', 'side', 'maybe'];
  const miss = missingCards(d);
  $('#app').innerHTML = `<div class="row"><a href="${fromComm ? `#/community/spelare/${esc(d.owner)}` : '#/utforska/lekar'}" class="icon-btn dh-back" aria-label="Tillbaka">←</a><div style="flex:1"><h1>${esc(d.name)}</h1><div class="muted small">${FORMAT_SV[d.format]} · av ${esc(d.ownerName)} · ${deckTotal(d)} kort · uppdaterad ${new Date(d.updated).toLocaleDateString('sv-SE')}</div></div>
      ${S.decks.length ? `<button class="btn" id="cmpPub">Jämför med min lek</button>` : ''}<button class="btn primary" id="copyDeck">Kopiera till mina lekar</button></div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="card"><div class="cols-cards">${order.filter(k => groups[k]).map(k => `<section><div class="section-head"><h3>${TYPE_SV[k]}</h3><span class="muted small">${groups[k].reduce((a, c) => a + c.qty, 0)}</span></div>
        <ul class="clist">${groups[k].sort((a, b) => (S.cards[a.name]?.cmc ?? 99) - (S.cards[b.name]?.cmc ?? 99) || a.name.localeCompare(b.name)).map(c => {
          const have = free(c.name, d) >= c.qty;
          return `<li class="${have ? 'owned' : ''}"><span style="width:1.05rem" class="good">${have ? '✓' : ''}</span><span class="q">${c.qty}</span><span class="nm" data-img="${esc(S.cards[c.name]?.image || '')}">${esc(c.name)}</span><span class="mana">${S.cards[c.name] ? manaHtml(S.cards[c.name].mana_cost) : ''}</span></li>`;
        }).join('')}</ul></section>`).join('')}</div></div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Du och leken</h2><p>Du äger <b>${Math.round(ownedShare(d) * 100)} %</b> av korten. ${miss.length ? `Det saknas <b>${miss.reduce((a, m) => a + m.missing, 0)}</b> kort.` : 'Du kan bygga den direkt!'}</p>
          <p class="muted small">✓ = du har kortet i din samling.</p></div>
        ${d.notes ? `<div class="card"><h2>Beskrivning</h2><p style="white-space:pre-wrap">${esc(d.notes)}</p></div>` : ''}
      </div></div>`;
  if ($('#cmpPub')) $('#cmpPub').onclick = () => compareModal(d);
  $('#copyDeck').onclick = async () => {
    const nd = await api('/api/decks', { method: 'POST', body: { name: `${d.name} (från ${d.ownerName})`.slice(0, 80), format: d.format } });
    nd.cards = d.cards.map(c => ({ ...c }));
    await api('/api/decks/' + nd.id, { method: 'PUT', body: nd });
    S.decks.push(nd); postActivity('deck', `byggde en ny lek: ${nd.name}`, 'deck-' + nd.id); toast('Kopierad till dina lekar'); location.hash = '#/lek/' + nd.id;
  };
}

// ---------- spellogg ----------
const RES_SV = { win: 'Vinst', loss: 'Förlust', draw: 'Oavgjort' };
function deckRecord(games) {
  const r = { n: games.length, win: 0, loss: 0, draw: 0 };
  for (const g of games) r[g.result]++;
  r.pct = r.n ? Math.round(r.win / r.n * 100) : 0;
  return r;
}
function viewGames(sub, arg) {
  if (sub === 'analys') return viewAnalysis(arg ? decodeURIComponent(arg) : '');
  if (sub === 'turnering') return viewTourPage(arg);
  if (S.cloud && S.v7 && ['grupp', 'topplista', 'spelkvall'].includes(sub)) return viewGroup();
  setNav('matcher');
  const today = localDay();
  const byDeck = {};
  for (const g of S.games) (byDeck[g.deck_id || 'x:' + g.deck_name] = byDeck[g.deck_id || 'x:' + g.deck_name] || { name: g.deck_name, games: [] }).games.push(g);
  const stats = Object.values(byDeck).map(x => ({ ...x, ...deckRecord(x.games) })).sort((a, b) => b.n - a.n);
  const total = deckRecord(S.games);
  $('#app').innerHTML = `<div id="gm"><div class="row"><h1>Spela</h1><span class="spacer"></span><span class="muted">${total.n} matcher · ${total.pct} % vinster</span>
      <a class="btn small" href="#/matcher/analys">Analys</a></div>
    ${gameTabs('')}
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Per lek</h2>${stats.length ? `<table><thead><tr><th>Lek</th><th class="num">Matcher</th><th class="num">V–F–O</th><th class="num">Vinst</th></tr></thead><tbody>
          ${stats.map(s => `<tr><td>${esc(s.name)}</td><td class="num">${s.n}</td><td class="num">${s.win}–${s.loss}–${s.draw}</td><td class="num"><b>${s.pct} %</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Inga matcher loggade än.</p>'}</div>
        
      </div>
      <details class="card glog" style="align-self:start" ${S.games.length ? '' : 'open'}><summary><b>+ Logga en match</b> <span class="small muted">utan livräknaren</span></summary>
        <p><label class="small">Lek<br><select id="gDeck" style="width:100%">${S.decks.slice().sort((a, b) => b.updated - a.updated).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}<option value="">Annan lek…</option></select></label></p>
        <p id="gOtherWrap" hidden><input type="text" id="gOther" placeholder="Lekens namn" style="width:100%" maxlength="80"></p>
        <p class="row"><label class="small">Datum<br><input type="date" id="gDate" value="${today}"></label>
          <label class="small">Spelare<br><input type="number" id="gPlayers" min="2" max="10" value="4" style="width:5rem"></label></p>
        <div class="seg" id="gRes" style="margin:.4rem 0"><button data-r="win" class="on">Vinst</button><button data-r="loss">Förlust</button><button data-r="draw">Oavgjort</button></div>
        <p><input type="text" id="gOpp" placeholder="Mot vilka? T.ex. Jonte (Atraxa), Kalle (Krenko)" style="width:100%" maxlength="300"></p>
        <p><input type="text" id="gNotes" placeholder="Anteckning (valfritt)" style="width:100%" maxlength="1000"></p>
        ${detailsFields('g')}
        <p class="row"><span class="spacer"></span><button class="btn primary" id="gSave">Spara match</button></p>
        <p class="muted small">${S.cloud && S.v7 ? 'Spelloggen är privat om du inte väljer att visa den i Topplistan. Anteckningar syns aldrig.' : 'Spelloggen är privat, ingen annan ser den.'}</p></details>
    </div>
    <div class="card" style="margin-top:1rem"><h2>Senaste matcherna</h2>${S.games.length ? `<div class="table-scroll"><table class="games-table"><thead><tr><th>Datum</th><th>Lek</th><th>Resultat</th><th>Mot</th><th></th></tr></thead><tbody>
          ${S.games.slice(0, 100).map(g => `<tr class="g-row${detText(g.details) || g.notes || /\(/.test(g.opponents || '') ? ' g-more' : ''}"><td class="small g-date">${esc(g.played_on)}</td><td class="g-deck">${g.logged_by && !g.deck_id && (!g.deck_name || g.deck_name === 'Ingen lek vald') ? `<button class="btn small" data-editg="${esc(g.id)}" title="Loggad av någon annan – välj vilken lek du spelade">Välj lek</button>` : esc(g.deck_name)}</td>
            <td class="g-res"><span class="pill ${g.result === 'win' ? 'good' : g.result === 'loss' ? 'bad' : ''}">${RES_SV[g.result]}</span> <span class="muted small">${g.players}&nbsp;sp.</span></td>
            <td class="small g-opp"><span class="opp-full">${esc(g.opponents)}</span><span class="opp-short">${esc(parseOpps(g.opponents).map(o => o.name).join(', '))}</span>${detText(g.details) ? `<div>${esc(detText(g.details))}</div>` : ''}${g.notes ? `<div class="muted">${esc(g.notes)}</div>` : ''}</td>
            <td class="g-act" style="white-space:nowrap"><button class="icon-btn" data-editg="${esc(g.id)}" title="Ändra" aria-label="Ändra matchen">✎</button><button class="icon-btn" data-delg="${esc(g.id)}" title="Ta bort" aria-label="Ta bort matchen">✕</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Här hamnar dina matcher.</p>'}</div></div>`;
  let result = 'win';
  $('#gDeck').onchange = e => { $('#gOtherWrap').hidden = !!e.target.value; };
  $('#gDeck').dispatchEvent(new Event('change'));
  if (S.v14) wireDetails(document, 'g', $('#gOpp'), $('#gPlayers'));
  $('#gRes').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; result = b.dataset.r; $$('#gRes button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#gSave').onclick = async () => {
    const id = $('#gDeck').value, d = S.decks.find(x => x.id === id);
    const deck_name = d ? d.name : $('#gOther').value.trim();
    if (!deck_name) return toast('Skriv lekens namn');
    try {
      const g = await api('/api/games', { method: 'POST', body: { deck_id: d ? d.id : null, deck_name, played_on: $('#gDate').value || today, result, players: +$('#gPlayers').value || 2, opponents: $('#gOpp').value.trim(), notes: $('#gNotes').value.trim(), details: readDetails(document, 'g', result) } });
      S.games.unshift(g); S.games.sort((a, b) => (b.played_on > a.played_on ? 1 : b.played_on < a.played_on ? -1 : 0));
      toast('Matchen är sparad'); afterGameSaved(g); render();
    } catch (e) { toast('Kunde inte spara: ' + e.message, 4000); }
  };
  $('#gm').addEventListener('click', async e => {
    const ed = e.target.closest('[data-editg]'); if (ed) return editGame(ed.dataset.editg);
    const b = e.target.closest('[data-delg]');
    if (!b) { const r = e.target.closest('tr.g-more'); if (r && !e.target.closest('button, a, input, select')) r.classList.toggle('open'); return; }
    if (!confirm('Ta bort matchen?')) return;
    await api('/api/games/' + b.dataset.delg, { method: 'DELETE' });
    S.games = S.games.filter(g => g.id !== b.dataset.delg); render();
  });
}
// ändra en loggad match: lek, datum, resultat, spelare, motståndare, anteckning
function editGame(id) {
  const g = S.games.find(x => x.id === id); if (!g) return;
  const known = S.decks.some(d => d.id === g.deck_id);
  let result = g.result;
  openModal(`<div class="row"><h2 style="margin:0">Ändra match</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    ${g.logged_by ? '<p class="muted small">Loggad av någon annan. Välj vilken lek du spelade.</p>' : ''}
    <p><label class="small">Lek<br><select id="eDeck" style="width:100%"><option value="">Annan lek…</option>${S.decks.slice().sort((a, b) => b.updated - a.updated).map(d => `<option value="${d.id}" ${d.id === g.deck_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label></p>
    <p id="eOtherWrap" ${known ? 'hidden' : ''}><input type="text" id="eOther" placeholder="Lekens namn" style="width:100%" maxlength="80" value="${known || g.deck_name === 'Ingen lek vald' ? '' : esc(g.deck_name)}"></p>
    <p class="row"><label class="small">Datum<br><input type="date" id="eDate" value="${esc(g.played_on)}"></label>
      <label class="small">Spelare<br><input type="number" id="ePlayers" min="2" max="10" value="${g.players}" style="width:5rem"></label></p>
    <div class="seg" id="eRes" style="margin:.4rem 0">${Object.entries(RES_SV).map(([k, v]) => `<button data-r="${k}" class="${k === g.result ? 'on' : ''}">${v}</button>`).join('')}</div>
    <p><input type="text" id="eOpp" placeholder="Mot vilka?" style="width:100%" maxlength="300" value="${esc(g.opponents || '')}"></p>
    <p><input type="text" id="eNotes" placeholder="Anteckning (valfritt)" style="width:100%" maxlength="1000" value="${esc(g.notes || '')}"></p>
    ${detailsFields('e', g)}
    <p class="row"><span class="spacer"></span><button class="btn" data-close>Avbryt</button><button class="btn primary" id="eSave">Spara</button></p>`, box => {
    if (S.v14) wireDetails(box, 'e', $('#eOpp', box), $('#ePlayers', box));
    $('#eDeck', box).onchange = e => { $('#eOtherWrap', box).hidden = !!e.target.value; };
    $('#eRes', box).onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; result = b.dataset.r; $$('#eRes button', box).forEach(x => x.classList.toggle('on', x === b)); };
    $('#eSave', box).onclick = async () => {
      const d = S.decks.find(x => x.id === $('#eDeck', box).value);
      const deck_name = d ? d.name : $('#eOther', box).value.trim();
      if (!deck_name) return toast('Välj lek eller skriv lekens namn');
      try {
        const n = await api('/api/games/' + id, { method: 'PUT', body: { deck_id: d ? d.id : null, deck_name, played_on: $('#eDate', box).value, result, players: +$('#ePlayers', box).value || 2, opponents: $('#eOpp', box).value.trim(), notes: $('#eNotes', box).value.trim(), details: readDetails(box, 'e', result, g.details || {}) } });
        S.games = S.games.map(x => (x.id === id ? { ...x, ...n } : x)).sort((a, b) => (b.played_on > a.played_on ? 1 : b.played_on < a.played_on ? -1 : 0));
        closeModal(); toast('Matchen är ändrad'); render();
      } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
    };
  });
}


// analys: placering och vem som slår ut dig (matcher med detaljer)
function outCard(games) {
  if (!S.v14) return '';
  const det = games.filter(g => g.details && (g.details.place || g.details.by || g.details.round));
  if (!det.length) return '<div class="card"><h2>Hur du åker ut</h2><p class="muted small">Fyll i "Mer om matchen" när du loggar, eller spela med livräknaren, så syns placering och vem som slår ut dig här.</p></div>';
  const pl = det.filter(g => g.details.place), avg = pl.length ? (pl.reduce((a, g) => a + g.details.place, 0) / pl.length) : 0;
  const rd = det.filter(g => g.details.round && g.result !== 'win'), avgR = rd.length ? rd.reduce((a, g) => a + g.details.round, 0) / rd.length : 0;
  const by = {}, how = {};
  for (const g of det) { if (g.details.by) by[g.details.by] = (by[g.details.by] || 0) + 1; if (g.details.how) how[g.details.how] = (how[g.details.how] || 0) + 1; }
  const outs = det.filter(g => g.details.by).length;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const places = {}; for (const g of pl) places[g.details.place] = (places[g.details.place] || 0) + 1;
  return `<div class="card"><h2>Hur du åker ut</h2>
    <p class="small">${pl.length ? `Snittplacering <b>${avg.toLocaleString('sv-SE', { maximumFractionDigits: 1 })}</b> (${pl.length} matcher)` : ''}${avgR ? ` · utslagen i snitt runda <b>${avgR.toLocaleString('sv-SE', { maximumFractionDigits: 1 })}</b>` : ''}</p>
    ${pl.length ? `<div class="places">${Object.keys(places).sort((a, b) => a - b).map(p => `<span class="pill">${p}:${p <= 2 ? 'a' : 'e'} × ${places[p]}</span>`).join(' ')}</div>` : ''}
    ${top.length ? `<h3>Slår ut dig oftast</h3><table class="small"><tbody>${top.map(([n, c]) => `<tr><td>${esc(n)}</td><td class="num">${c} ${c === 1 ? 'gång' : 'gånger'}</td><td class="num muted">${Math.round(c / outs * 100)} %</td></tr>`).join('')}</tbody></table>` : ''}
    ${Object.keys(how).length ? `<p class="small muted">Sätt: ${Object.entries(how).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${HOW_SV[k]} ${c}`).join(' · ')}</p>` : ''}</div>`;
}

// ---------- ärkenemesis ----------
// den du har sämst resultat mot (minst 3 matcher), och den du slår oftast
const nemReal = o => o.name && !/^spelare \d+$/i.test(o.name);
function rivals(games) {
  const m = {};
  for (const g of games) {
    const seen = new Set();
    for (const o of parseOpps(g.opponents).filter(nemReal)) {
      const k = o.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      const r = m[k] = m[k] || { name: o.name, n: 0, win: 0, loss: 0, draw: 0, out: 0, last: '', lastWin: '' };
      r.n++; r[g.result]++;
      if (g.played_on > r.last) r.last = g.played_on;
      if (g.result === 'win' && g.played_on > r.lastWin) r.lastWin = g.played_on;
    }
    const by = g.details?.by?.toLowerCase();
    if (by && m[by]) m[by].out++;
  }
  const list = Object.values(m).filter(r => r.n >= 3).map(r => ({ ...r, pct: Math.round(r.win / r.n * 100) }));
  const nemesis = list.filter(r => r.loss > r.win).sort((a, b) => a.pct - b.pct || b.loss - a.loss || b.out - a.out)[0] || null;
  const prey = list.filter(r => r.win > r.loss && (!nemesis || r.name !== nemesis.name)).sort((a, b) => b.pct - a.pct || b.win - a.win)[0] || null;
  return { nemesis, prey };
}
function nemesisCard(games) {
  const { nemesis: n, prey: p } = rivals(games);
  if (!n && !p) return games.length >= 3 ? '<div class="card nemesis"><h2>😈 Ärkenemesis</h2><p class="small muted">Ingen än. Den du förlorar mest mot (minst 3 matcher) dyker upp här. Skriv vilka ni spelade mot i fältet Mot när du loggar.</p></div>' : '';
  const since = n?.lastWin ? `Senaste segern mot ${esc(n.name)}: ${esc(n.lastWin)}.` : n ? `Du har aldrig slagit ${esc(n.name)}. Dags för revansch!` : '';
  return `<div class="card nemesis">
    ${n ? `<h2>😈 Ärkenemesis: ${esc(n.name)}</h2>
      <p class="nem-score"><b>${n.win}</b><span>–</span><b class="bad">${n.loss}</b>${n.draw ? `<span class="muted small"> (${n.draw} oavgjorda)</span>` : ''}</p>
      <p class="small">Du vinner ${n.pct} % av ${n.n} matcher.${n.out ? ` ${esc(n.name)} har slagit ut dig ${n.out} ${n.out === 1 ? 'gång' : 'gånger'}.` : ''} ${since}</p>` : ''}
    ${p ? `<p class="small${n ? ' muted' : ''}">🎯 Favoritoffer: <b>${esc(p.name)}</b>, du vinner ${p.pct} % (${p.win}–${p.loss}).</p>` : ''}
  </div>`;
}
// efter en sparad seger: slog du din nemesis?
function nemesisBeaten(g) {
  if (!g || g.result !== 'win') return;
  const { nemesis: n } = rivals(S.games.filter(x => x !== g && x.id !== g.id));
  if (!n || !parseOpps(g.opponents).some(o => o.name.toLowerCase() === n.name.toLowerCase())) return;
  toast(`😈 Du slog din ärkenemesis ${n.name}!`, 4500);
  postActivity('win', `slog sin ärkenemesis ${n.name.slice(0, 40)} 😈`, ('nem-' + (g.id || g.played_on) + '-' + n.name.toLowerCase()).slice(0, 80));
}

// ---------- bordsröstning (34): matchens snyggaste spel ----------
// Telefonen skickas runt bordet, var och en trycker på den de röstar på.
function tableVote(g, names, me) {
  if (!g?.id || !S.v14 || names.length < 2) return;
  const votes = names.map(() => 0);
  openModal(`<div class="row"><h2 style="margin:0">⭐ Bordsröstning</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small">Vem gjorde matchens snyggaste spel? Skicka runt telefonen, alla trycker på den de röstar på.</p>
    <div class="vote-list">${names.map((n, i) => `<button class="vote-btn" data-vote="${i}"><span>${esc(n)}${i === me ? ' <span class="muted small">(du)</span>' : ''}</span><b data-vc="${i}">0</b></button>`).join('')}</div>
    <p><input type="text" id="votePlay" maxlength="140" placeholder="Vad hände? T.ex. kastade Wrath med 1 liv kvar" style="width:100%"></p>
    <div class="row"><button class="btn small" id="voteUndo" disabled>Ångra senaste</button><span class="spacer"></span><button class="btn" data-close>Hoppa över</button><button class="btn primary" id="voteGo" disabled>Klar</button></div>`, box => {
    const hist = [];
    const upd = () => {
      votes.forEach((v, i) => { $(`[data-vc="${i}"]`, box).textContent = v; });
      const max = Math.max(...votes), top = votes.filter(v => v === max).length;
      $$('.vote-btn', box).forEach((b, i) => b.classList.toggle('lead', max > 0 && votes[i] === max));
      $('#voteGo', box).disabled = !max || top > 1;
      $('#voteGo', box).textContent = max && top > 1 ? 'Lika – en röst till' : 'Klar';
      $('#voteUndo', box).disabled = !hist.length;
    };
    box.addEventListener('click', e => { const b = e.target.closest('[data-vote]'); if (!b) return; votes[+b.dataset.vote]++; hist.push(+b.dataset.vote); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); upd(); });
    $('#voteUndo', box).onclick = () => { if (hist.length) votes[hist.pop()]--; upd(); };
    $('#voteGo', box).onclick = async () => {
      const i = votes.indexOf(Math.max(...votes)), play = $('#votePlay', box).value.trim();
      const details = { ...(g.details || {}), mvp: names[i], ...(i === me ? { mvpMe: true } : {}), ...(play ? { play } : {}) };
      try {
        const n = await api('/api/games/' + g.id, { method: 'PUT', body: { details } });
        Object.assign(g, n || { details }); const sg = S.games.find(x => x.id === g.id); if (sg && sg !== g) Object.assign(sg, n || { details });
        closeModal(); toast(`⭐ ${names[i]} gjorde matchens snyggaste spel!`, 4000);
        postActivity('win', `röstades fram: ${names[i].slice(0, 30)} gjorde matchens snyggaste spel${play ? ' – ' + play.slice(0, 100) : ''} ⭐`, 'mvp-' + g.id);
        checkBadges();
      } catch (err) { toast('Kunde inte spara rösten: ' + err.message, 4000); }
    };
  });
}

// ---------- lekens livshistoria (38) ----------
function tabHistory(deck, tab) {
  const games = S.games.filter(g => g.deck_id === deck.id).sort((a, b) => a.played_on.localeCompare(b.played_on) || String(a.created || '').localeCompare(String(b.created || '')));
  const log = (deck.log || []).slice().reverse();
  const born = String(deck.created || '').slice(0, 10) || [log[0]?.d, games[0]?.played_on].filter(Boolean).sort()[0] || localDay();
  const ev = [{ d: born, ic: '🛠', t: 'Leken skapades', s: `${FORMAT_SV[deck.format] || ''}` }];
  for (const e of log) {
    const c = Object.entries(e.c), plus = c.filter(([, v]) => v > 0), minus = c.filter(([, v]) => v < 0);
    const top = [...plus.map(([n]) => '+' + n), ...minus.map(([n]) => '−' + n)].slice(0, 3).join(', ');
    ev.push({ d: e.d, ic: '✏️', t: `Ändrad: ${plus.reduce((a, [, v]) => a + v, 0)} in, ${-minus.reduce((a, [, v]) => a + v, 0)} ut`, s: top + (c.length > 3 ? ' …' : '') });
  }
  const r = deckRecord(games);
  if (games[0]) ev.push({ d: games[0].played_on, ic: '🎲', t: 'Första matchen', s: `${RES_SV[games[0].result]}${games[0].opponents ? ' mot ' + games[0].opponents : ''}` });
  const fw = games.find(g => g.result === 'win');
  if (fw && fw === games[0]) ev.splice(ev.findIndex(e => e.t === 'Första matchen'), 1, { d: fw.played_on, ic: '🏆', t: 'Första matchen – och första segern', s: fw.opponents ? 'mot ' + fw.opponents : '' });
  else if (fw) ev.push({ d: fw.played_on, ic: '🏆', t: 'Första segern', s: `${fw.opponents ? 'mot ' + fw.opponents + ', ' : ''}match nummer ${games.indexOf(fw) + 1}` });
  for (const m of [10, 25, 50, 100, 200]) if (games[m - 1]) ev.push({ d: games[m - 1].played_on, ic: '🎉', t: `Match nummer ${m}`, s: `${deckRecord(games.slice(0, m)).pct} % vinster så långt` });
  const bs = bestStreak(games);
  if (bs.n >= 2) ev.push({ d: bs.end, ic: '🔥', t: `Bästa sviten: ${bs.n} segrar i rad`, s: '' });
  const big = games.filter(g => g.result === 'win' && g.players >= 4).sort((a, b) => b.players - a.players)[0];
  if (big) ev.push({ d: big.played_on, ic: '👑', t: `Största segern: mot ${big.players - 1} andra`, s: big.opponents || '' });
  const long = games.filter(g => g.details?.min).sort((a, b) => b.details.min - a.details.min)[0];
  if (long && long.details.min >= 30) ev.push({ d: long.played_on, ic: '⏱', t: `Längsta matchen: ${long.details.min} min`, s: RES_SV[long.result] });
  for (const g of games.filter(g => g.details?.mvp)) ev.push({ d: g.played_on, ic: '⭐', t: g.details.mvpMe ? 'Du gjorde matchens snyggaste spel' : `${g.details.mvp} gjorde matchens snyggaste spel`, s: g.details.play || '' });
  // värdet då och nu, om värdeloggen har priser på korten
  const names = [...new Set(deck.cards.filter(c => c.board !== 'maybe').map(c => c.name))], now = deckValue(deck);
  let then = null;
  if (S.v7 && S.cloud && !S.valueLog && !tabHistory.loading) { tabHistory.loading = true; api('/api/value-log').then(l => { S.valueLog = l; if (S.tab === 'historia') render(); }).catch(() => {}); }
  for (const e of (S.valueLog || []).slice().reverse()) {
    const p = e.prices || {}, have = names.filter(n => p[n] != null);
    if (names.length && have.length >= names.length * 0.8 && e.day >= born) {
      then = { day: e.day, v: deck.cards.filter(c => c.board !== 'maybe' && p[c.name] != null).reduce((a, c) => a + p[c.name] * c.qty, 0), nowSame: deck.cards.filter(c => c.board !== 'maybe' && p[c.name] != null).reduce((a, c) => a + (S.cards[c.name]?.eur || 0) * c.qty, 0) };
      break;
    }
  }
  if (then) ev.push({ d: then.day, ic: '💰', t: `Värde ${krE(then.v).replace(/<[^>]*>/g, '')}`, s: 'första mätningen med lekens kort' });
  ev.sort((a, b) => a.d.localeCompare(b.d));
  const days = Math.max(0, Math.round((Date.now() - Date.parse(born)) / 864e5));
  const age = days < 14 ? `${days} ${days === 1 ? 'dag' : 'dagar'}` : days < 120 ? `${Math.round(days / 7)} veckor` : days < 730 ? `${Math.round(days / 30.4)} månader` : `${(days / 365).toLocaleString('sv-SE', { maximumFractionDigits: 1 })} år`;
  const diff = then ? then.nowSame - then.v : null;
  tab.innerHTML = `<div class="stats">
      <div class="stat"><b>${age}</b><span>gammal</span></div>
      <div class="stat"><b>${r.n}</b><span>matcher${r.n ? `, ${r.pct} % vinster` : ''}</span></div>
      <div class="stat"><b>${log.length}</b><span>dagar med ändringar</span></div>
      <div class="stat"><b>${krE(now)}</b><span>värd nu${diff != null && Math.abs(sek(diff)) >= 1 ? ` (${diff > 0 ? '+' : '−'}${krE(Math.abs(diff)).replace(/<[^>]*>/g, '')} sedan ${esc(then.day)})` : ''}</span></div>
    </div>
    <div class="card" style="margin-top:1rem"><h2>Lekens historia</h2>
      <ol class="timeline">${ev.map(e => `<li><span class="tl-ic">${e.ic}</span><div><div class="row"><b>${esc(e.t)}</b><span class="spacer"></span><span class="muted small">${esc(e.d)}</span></div>${e.s ? `<div class="small muted">${esc(e.s)}</div>` : ''}</div></li>`).join('')}</ol>
      ${!S.v14 ? '<p class="muted small">Ändringar syns när ändringsloggen är påslagen.</p>' : !log.length ? '<p class="muted small">Ändringar i leken dyker upp här från och med nu.</p>' : ''}</div>`;
}

// ---------- matchdetaljer (v14): placering, utslagen av, runda, hur ----------
const HOW_SV = { liv: 'Liv', gift: 'Gift', befal: 'Befälhavarskada', kombo: 'Kombo', gav: 'Gav upp' };
function detailsFields(px, g = {}) {
  if (!S.v14) return '';
  const det = g.details || {}, n = Math.max(2, g.players || 4);
  return `<details class="gdet" ${det.place || det.by || det.round || det.how ? 'open' : ''}><summary class="small">Mer om matchen (valfritt)</summary>
    <div class="row small" style="margin-top:.4rem;flex-wrap:wrap">
      <label>Placering<br><select id="${px}Place"><option value="">–</option>${Array.from({ length: 10 }, (_, i) => i + 1).map(i => `<option value="${i}" ${det.place === i ? 'selected' : ''} ${i > n ? 'hidden' : ''}>${i === 1 ? '1:a (vann)' : i + (i === 2 ? ':a' : ':e')}</option>`).join('')}</select></label>
      <label>Utslagen i runda<br><input type="number" id="${px}Round" min="1" max="99" value="${det.round || ''}" style="width:5rem"></label>
      <label>Hur<br><select id="${px}How"><option value="">–</option>${Object.entries(HOW_SV).map(([k, v]) => `<option value="${k}" ${det.how === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label style="flex:1;min-width:9rem">Utslagen av<br><input type="text" id="${px}By" list="${px}ByList" maxlength="40" value="${esc(det.by || '')}" placeholder="Namn" style="width:100%"><datalist id="${px}ByList"></datalist></label>
    </div>${det.order?.length ? `<p class="muted small">Utslagsordning: ${det.order.map(esc).join(' → ')}</p>` : ''}</details>`;
}
function readDetails(box, px, result, old = {}) {
  if (!S.v14 || !$('#' + px + 'Place', box)) return undefined;
  const v = id => $('#' + px + id, box)?.value.trim();
  const d = {};
  if (old.order) d.order = old.order;
  for (const k of ['min', 'mvp', 'mvpMe', 'play']) if (old[k] != null) d[k] = old[k];
  const place = +v('Place') || (result === 'win' ? 1 : 0);
  if (place) d.place = place;
  if (+v('Round')) d.round = +v('Round');
  if (v('How') && result !== 'win') d.how = v('How');
  if (v('By') && result !== 'win') d.by = v('By');
  return d;
}
function wireDetails(box, px, oppInput, playersInput) {
  const fill = () => {
    const dl = $('#' + px + 'ByList', box); if (dl) dl.innerHTML = parseOpps(oppInput.value).map(o => `<option value="${esc(o.name)}">`).join('');
    const n = +playersInput.value || 4; $$('#' + px + 'Place option', box).forEach(o => { if (o.value) o.hidden = +o.value > n; });
  };
  oppInput.addEventListener('input', fill); playersInput.addEventListener('input', fill); fill();
}
const detText = d => !d ? '' : [d.place ? `${d.place}:${d.place <= 2 ? 'a' : 'e'} plats` : '', d.by ? `utslagen av ${d.by}` : '', d.round ? `runda ${d.round}` : '', d.how ? HOW_SV[d.how]?.toLowerCase() : '', d.mvp ? `⭐ ${d.mvpMe ? 'du' : d.mvp} gjorde snyggaste spelet${d.play ? ': ' + d.play : ''}` : ''].filter(Boolean).join(', ');

// ---------- lekanalys ----------
// Motståndare skrivs som "Jonte (Atraxa), Kalle (Krenko)": namnet före parentesen, befälhavaren i den.
function parseOpps(text) {
  // dela inte inuti parenteser: "Oskar (Talrand, Sky Summoner)" är en motståndare
  const parts = []; let depth = 0, cur = '';
  const src = String(text || '').replace(/ (och|mot) /gi, ',');
  for (const ch of src) {
    if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1);
    if (!depth && /[,;&\n]/.test(ch)) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(t => t.trim()).filter(Boolean).map(t => {
    const m = t.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    return { name: (m ? m[1] : t).trim(), cmdr: m ? m[2].trim() : '' };
  });
}
const gameKey = g => g.deck_id || 'x:' + g.deck_name;
function recBy(games, keysOf) {
  const out = {};
  for (const g of games) for (const [k, label] of keysOf(g)) {
    const r = out[k] = out[k] || { label, n: 0, win: 0, loss: 0, draw: 0 };
    r.n++; r[g.result]++;
  }
  return Object.values(out).map(r => ({ ...r, pct: Math.round(r.win / r.n * 100) }));
}
function viewAnalysis(sel) {
  setNav('matcher');
  const decks = {};
  for (const g of S.games) decks[gameKey(g)] = decks[gameKey(g)] || g.deck_name;
  if (sel && !decks[sel]) sel = '';
  const games = S.games.filter(g => !sel || gameKey(g) === sel);
  const asc = games.slice().sort((a, b) => (a.played_on < b.played_on ? -1 : a.played_on > b.played_on ? 1 : 0));
  const tot = deckRecord(games);
  let best = 0, run = 0;
  for (const g of asc) { run = g.result === 'win' ? run + 1 : 0; best = Math.max(best, run); }
  let cur = 0; const lastRes = asc.at(-1)?.result;
  for (let i = asc.length - 1; i >= 0 && asc[i].result === lastRes; i--) cur++;
  const mins = games.map(g => +(String(g.notes || '').match(/(\d+) min/) || [])[1]).filter(x => x > 0);
  const avgMin = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null;
  const bucket = n => n <= 2 ? ['2', '2 spelare'] : n <= 4 ? ['3', '3–4 spelare'] : ['5', '5 eller fler'];
  const byPl = recBy(games, g => [bucket(g.players)]).sort((a, b) => a.label.localeCompare(b.label));
  const real = o => o.name && !/^spelare \d+$/i.test(o.name);
  const opp = recBy(games, g => [...new Map(parseOpps(g.opponents).filter(real).map(o => [o.name.toLowerCase(), o.name])).entries()]).sort((a, b) => b.n - a.n || b.pct - a.pct);
  const cmd = recBy(games, g => [...new Map(parseOpps(g.opponents).filter(o => o.cmdr).map(o => [o.cmdr.toLowerCase(), o.cmdr])).entries()]).sort((a, b) => b.n - a.n || b.pct - a.pct);
  const months = recBy(games, g => [[g.played_on.slice(0, 7), g.played_on.slice(0, 7)]]).sort((a, b) => b.label.localeCompare(a.label)).slice(0, 12);
  const perDeck = sel ? [] : recBy(games, g => [[gameKey(g), g.deck_name]]).sort((a, b) => b.n - a.n);
  // din leks bracket (som den ser ut nu) för Commander-lekar
  const brOf = g => { const dk = S.decks.find(x => x.id === g.deck_id); return dk && dk.format === 'commander' ? bracketInfo(dk).b : null; };
  const byBr = sel ? [] : recBy(games, g => { const b = brOf(g); return b ? [[String(b), `${b} – ${BRACKET_SV[b]}`]] : []; }).sort((a, b) => a.label.localeCompare(b.label));
  const form = list => list.map(g => `<span class="form ${esc(g.result)}" title="${esc(g.played_on)}: ${RES_SV[g.result]}${g.opponents ? ' mot ' + esc(g.opponents) : ''}"></span>`).join('');
  const bar = p => `<div class="wbar"><div style="width:${p}%"></div></div>`;
  const table = (rows, head, kind) => `<div class="table-scroll"><table class="small"><thead><tr><th>${head}</th><th class="num">Matcher</th><th class="num">V–F–O</th><th class="num">Vinst</th><th style="width:30%"></th></tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.n < 3 ? 'few' : ''}${kind ? ' clickable' : ''}" ${kind ? `data-vs="${esc(kind)}" data-who="${esc(r.label)}" title="Visa matcherna"` : ''}><td>${esc(r.label)}${kind ? '&nbsp;<span class="muted">›</span>' : ''}</td><td class="num">${r.n}</td><td class="num">${r.win}–${r.loss}–${r.draw}</td><td class="num"><b>${r.pct} %</b></td><td>${bar(r.pct)}</td></tr>`).join('')}</tbody></table></div>`;
  // några meningar om det som sticker ut (minst 3 matcher)
  const tips = [], enough = opp.filter(r => r.n >= 3);
  if (enough.length >= 2) {
    const s = enough.slice().sort((a, b) => b.pct - a.pct);
    if (s[0].pct > s.at(-1).pct) tips.push(`Du vinner oftast mot <b>${esc(s[0].label)}</b> (${s[0].pct} %) och har svårast mot <b>${esc(s.at(-1).label)}</b> (${s.at(-1).pct} %).`);
  }
  const cmdOk = cmd.filter(r => r.n >= 3);
  if (cmdOk.length >= 2) { const s = cmdOk.slice().sort((a, b) => a.pct - b.pct); if (s[0].pct < tot.pct) tips.push(`Svårast befälhavare att möta: <b>${esc(s[0].label)}</b> (du vinner ${s[0].pct} % av ${s[0].n} matcher).`); }
  const brOk = byBr.filter(r => r.n >= 3);
  if (brOk.length >= 2) { const s = brOk.slice().sort((a, b) => b.pct - a.pct); if (s[0].pct > s.at(-1).pct) tips.push(`Dina lekar i bracket ${esc(s[0].label)} vinner oftast (${s[0].pct} %).`); }
  const plOk = byPl.filter(r => r.n >= 3);
  if (plOk.length >= 2) { const s = plOk.slice().sort((a, b) => b.pct - a.pct); if (s[0].pct > s.at(-1).pct) tips.push(`${sel ? 'Leken' : 'Du'} går bäst med ${esc(s[0].label.toLowerCase())} (${s[0].pct} %), sämst med ${esc(s.at(-1).label.toLowerCase())} (${s.at(-1).pct} %).`); }
  const last10 = deckRecord(asc.slice(-10));
  if (asc.length >= 15) tips.push(`Senaste 10 matcherna: ${last10.pct} % vinster, mot ${tot.pct} % totalt.`);
  if (perDeck.length >= 2) { const s = perDeck.filter(r => r.n >= 3).sort((a, b) => b.pct - a.pct); if (s.length >= 2) tips.push(`Bästa leken är <b>${esc(s[0].label)}</b> (${s[0].pct} % på ${s[0].n} matcher).`); }
  $('#app').innerHTML = `<div class="row"><a href="#/matcher" class="icon-btn dh-back" aria-label="Tillbaka">←</a><h1>Analys</h1></div>${gameTabs('')}
    <div class="row" style="margin-top:1rem"><label class="small">Lek <select id="anDeck"><option value="">Alla lekar</option>${Object.entries(decks).sort((a, b) => a[1].localeCompare(b[1])).map(([k, n]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      ${sel && !sel.startsWith('x:') && S.decks.some(d => d.id === sel) ? `<a class="btn small" href="#/lek/${esc(sel)}">Öppna leken</a>` : ''}</div>
    ${!games.length ? '<div class="card empty" style="margin-top:1rem">Inga matcher loggade än. Logga matcher under Mina matcher eller avsluta en match i livräknaren.</div>' : `
    <div class="stats s3" style="margin-top:1rem">
      <div class="stat"><b>${tot.pct} %</b><span>vinster (${tot.win} av ${tot.n})</span></div>
      <div class="stat"><b>${cur}</b><span>${lastRes === 'win' ? 'vinster' : lastRes === 'loss' ? 'förluster' : 'oavgjorda'} i rad just nu</span></div>
      <div class="stat"><b>${best}</b><span>längsta vinstsviten</span></div>
      ${avgMin ? `<div class="stat"><b>${avgMin} min</b><span>snittlängd (${mins.length} matcher från livräknaren)</span></div>` : ''}
    </div>
    <div class="grid nem-row" style="margin-top:1rem">${sel ? '' : nemesisCard(games)}${tips.length ? `<div class="card"><h2>Det här sticker ut</h2>${tips.map(t => `<p class="small" style="margin:.3rem 0">${t}</p>`).join('')}</div>` : ''}</div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Form</h2><div class="formrow">${form(asc.slice(-30))}</div><p class="muted small">De senaste ${Math.min(30, asc.length)} matcherna, äldst till vänster. Grön vinst, röd förlust, grå oavgjort.</p></div>
        ${perDeck.length ? `<div class="card"><h2>Per lek</h2>${table(perDeck, 'Lek')}</div>` : ''}
        <div class="card"><h2>Antal spelare</h2>${table(byPl, 'Spelare')}</div>
        ${outCard(games)}
        ${byBr.length ? `<div class="card"><h2>Per bracket</h2>${table(byBr, 'Din leks bracket')}<p class="muted small">Bracket som leken har nu, uppskattad av Manakeep.</p></div>` : ''}
        <div class="card"><h2>Per månad</h2>${table(months, 'Månad')}</div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Mot motståndare</h2>${opp.length ? table(opp, 'Motståndare', 'opp') : '<p class="muted small">Skriv vilka ni spelade mot i fältet Mot när du loggar, t.ex. <i>Jonte (Atraxa), Kalle (Krenko)</i>.</p>'}</div>
        <div class="card"><h2>Mot befälhavare</h2>${cmd.length ? table(cmd, 'Befälhavare', 'cmd') : '<p class="muted small">Skriv motståndarens befälhavare inom parentes, t.ex. <i>Jonte (Atraxa)</i>, så syns hur det går mot olika lekar.</p>'}</div>
        <p class="muted small">Vinst räknas när du vann matchen. Rader med färre än 3 matcher är ljusare, de säger inte så mycket än.</p>
      </div>
    </div>`}`;
  $('#anDeck').onchange = e => { location.hash = '#/matcher/analys' + (e.target.value ? '/' + encodeURIComponent(e.target.value) : ''); };
  // tryck på en motståndare eller befälhavare: alla matcher mot dem
  $$('[data-vs]').forEach(tr => tr.onclick = () => {
    const who = tr.dataset.who.toLowerCase(), byCmd = tr.dataset.vs === 'cmd';
    const list = games.filter(g => parseOpps(g.opponents).some(o => (byCmd ? o.cmdr : o.name).toLowerCase() === who)).sort((a, b) => b.played_on.localeCompare(a.played_on));
    const r = deckRecord(list);
    openModal(`<div class="row"><h2 style="margin:0">Mot ${esc(tr.dataset.who)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
      <p class="small">${r.win} vinster, ${r.loss} förluster${r.draw ? `, ${r.draw} oavgjorda` : ''} av ${r.n} matcher (${r.pct} %).</p>
      <div class="table-scroll"><table class="small"><thead><tr><th>Datum</th><th>Din lek</th><th>Resultat</th><th>Mot</th></tr></thead><tbody>
      ${list.map(g => `<tr><td class="muted">${esc(g.played_on)}</td><td>${esc(g.deck_name || '')}</td><td><span class="pill ${g.result === 'win' ? 'good' : g.result === 'loss' ? 'bad' : ''}">${RES_SV[g.result]}</span></td><td>${esc(g.opponents)}</td></tr>`).join('')}</tbody></table></div>`);
  });
}

// ---------- önskelista med bevakning ----------
// billigaste engelska ej-foil, annars billigaste engelska, annars billigaste
const bestOffer = r => r && r.offers && (r.offers.find(o => !o.foil && !o.lang) || r.offers.find(o => !o.lang) || r.offers[0]);
async function saveWish(w) {
  const row = await api('/api/wishlist', { method: 'PUT', body: w });
  const i = S.wishlist.findIndex(x => x.name === row.name);
  if (i >= 0) S.wishlist[i] = { ...S.wishlist[i], ...row }; else S.wishlist.push(row);
  updateWishBadge();
  return row;
}
async function addToWishlist(name, qty = 1, quiet) {
  if (!S.v3) return;
  const ex = S.wishlist.find(w => w.name === name);
  await saveWish({ name, qty: Math.max(ex?.qty || 0, qty) });
  if (!quiet) toast(`♥ ${name} på önskelistan`);
}
// Kollar de svenska butikerna för kort som inte kollats på ett dygn. Larmar när ett kort kommit in i lager eller
// när priset gått ner till maxpriset.
async function checkWishlist(force) {
  if (!S.v3 || checkWishlist.busy) return;
  const due = S.wishlist.filter(w => force || !w.checked_at || Date.now() - Date.parse(w.checked_at) > 20 * 3600e3).slice(0, 40);
  if (!due.length) return;
  checkWishlist.busy = true;
  try {
    for (const w of due) {
      const r = await alaraFor(w.name).catch(() => null);
      if (!r) continue;
      const o = bestOffer(r), price = o ? o.price : null;
      const wasOk = w.in_stock && (w.max_price == null || (w.last_price != null && w.last_price <= w.max_price));
      const isOk = !!o && (w.max_price == null || price <= w.max_price);
      await saveWish({ name: w.name, in_stock: !!o, last_price: price, checked_at: new Date().toISOString(), alert: w.alert || (isOk && !wasOk) });
    }
  } finally { checkWishlist.busy = false; }
  if (location.hash.startsWith('#/onskelista')) render();
}
function updateWishBadge() {
  const a = $('[data-nav=onskelista]'); if (!a) return;
  const n = S.wishlist.filter(w => w.alert).length;
  a.innerHTML = `Önskelista${n ? ` <span class="badge">${n}</span>` : ''}`;
  updateBell();
}
function viewWishlist() {
  setNav('onskelista');
  if (!S.v3) { $('#app').innerHTML = '<div class="card empty">Önskelistan kräver en uppdatering av databasen.</div>'; return; }
  const unknown = S.wishlist.map(w => w.name).filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unknown.length && !viewWishlist.loading) { viewWishlist.loading = true; ensureCards(unknown).catch(() => {}).finally(() => { viewWishlist.loading = false; render(); }); }
  const list = S.wishlist.slice().sort((a, b) => (b.alert - a.alert) || a.name.localeCompare(b.name));
  const alerts = list.filter(w => w.alert).length, drops = Object.fromEntries(wishDrops().map(d => [d.name, d]));
  $('#app').innerHTML = `<div id="wl"><div class="row"><h1>Önskelista</h1><span class="spacer"></span>
      ${alerts ? `<button class="btn small" id="wSeen">Markera ${alerts} nyheter som sedda</button>` : ''}<button class="btn small" id="wCheck" ${checkWishlist.busy ? 'disabled' : ''}>${checkWishlist.busy ? 'Kollar…' : '↻ Kolla butikerna nu'}</button></div>
    <div class="grid cols-2" style="margin-top:1rem">
      <div class="card">
        <div class="row" style="margin-bottom:.6rem"><div class="add-bar" id="wAdd"></div></div>
        ${list.length ? `<div class="table-scroll"><table class="wish-table"><thead><tr><th>Kort</th><th class="num">Antal</th><th class="num" title="Larma när priset i en svensk butik är högst så här mycket">Maxpris</th><th>Svensk butik</th><th>Kollad</th><th></th></tr></thead><tbody>
        ${list.map(w => `<tr data-name="${esc(w.name)}" class="${w.alert ? 'alert' : ''}"><td class="w-name">${w.alert ? '<span class="badge">Nytt</span> ' : ''}<span data-img="${esc(S.cards[w.name]?.image || scryImg(w.name))}">${esc(w.name)}</span><div class="muted small">ca ${krE(S.cards[w.name]?.eur)}${drops[w.name] ? ` <span class="pill good" title="Var ${krE(drops[w.name].from)}">↓ ${Math.round((1 - drops[w.name].to / drops[w.name].from) * 100)} %</span>` : ''}</div></td>
          <td class="num w-qty"><label><span class="w-lbl">Antal</span><input type="number" min="1" max="99" value="${w.qty || 1}" style="width:4rem" data-wq aria-label="Antal"></label></td>
          <td class="num w-max"><label><span class="w-lbl">Maxpris</span><input type="number" min="0" step="1" value="${w.max_price ?? ''}" placeholder="kr" style="width:5.5rem" data-wp aria-label="Maxpris"></label></td>
          <td class="w-shop">${w.in_stock == null ? '<span class="muted small">ej kollat</span>' : w.in_stock ? `<a href="${esc(bestOffer(S.alara[w.name])?.url || `https://www.alaragames.se/search?q=${encodeURIComponent(w.name)}`)}" target="_blank" rel="noopener"><b>${kr(w.last_price)}</b></a>${bestOffer(S.alara[w.name])?.shop ? ` <span class="muted small">${esc(bestOffer(S.alara[w.name]).shop)}</span>` : ''}${w.max_price != null && w.last_price <= w.max_price ? ' <span class="pill good">under maxpris</span>' : ''}` : '<span class="pill warn">ej i lager</span>'}</td>
          <td class="small muted w-at">${w.checked_at ? new Date(w.checked_at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : ''}</td>
          <td class="num w-act"><button class="btn small" data-wgot title="Köpt – lägg i samlingen och ta bort från listan">Köpt ✓</button> <button class="icon-btn" data-wdel title="Ta bort">✕</button></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">Önskelistan är tom. Lägg till kort här, från ett korts ruta eller från Köpa-fliken i en lek.</p>'}
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Lägg till från en lek</h2>
          <p class="small muted">Alla kort du saknar i leken hamnar på listan.</p>
          <div class="row"><select id="wDeck" style="flex:1">${S.decks.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select><button class="btn small" id="wDeckGo" ${S.decks.length ? '' : 'disabled'}>Lägg till</button></div></div>
        <div class="card"><h2>Så fungerar bevakningen</h2>
          <p class="small">När du öppnar appen kollas lagret hos Alara, Manatorsk, Dragon's Lair och Mythic Market för kort som inte kollats det senaste dygnet. Kommer ett kort in i lager, eller sjunker priset till ditt maxpris, markeras det med <span class="badge">Nytt</span> och syns i menyn.</p>
          <p class="small muted">Utan maxpris larmar appen när kortet kommer in i lager.</p></div>
      </div></div></div>`;
  addCardUI($('#wAdd'), async name => { await ensureCards([name]).catch(() => {}); await addToWishlist(name); render(); }, 'Lägg till kort på önskelistan…');
  if ($('#wSeen')) $('#wSeen').onclick = async () => { for (const w of S.wishlist.filter(x => x.alert)) await saveWish({ name: w.name, alert: false }); render(); };
  $('#wCheck').onclick = () => { const p = checkWishlist(true); render(); p.then(render); };
  $('#wDeckGo').onclick = async () => {
    const d = S.decks.find(x => x.id === $('#wDeck').value); if (!d) return;
    const miss = missingCards(d);
    for (const m of miss) await addToWishlist(m.name, m.missing, true);
    toast(`${miss.length} kort på önskelistan`); render();
  };
  $('#wl').addEventListener('change', async e => {
    const tr = e.target.closest('tr[data-name]'); if (!tr) return;
    if (e.target.matches('[data-wq]')) await saveWish({ name: tr.dataset.name, qty: Math.max(1, +e.target.value || 1) });
    if (e.target.matches('[data-wp]')) await saveWish({ name: tr.dataset.name, max_price: e.target.value === '' ? null : Math.max(0, +e.target.value) });
  });
  $('#wl').addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-name]'); if (!tr) return;
    const name = tr.dataset.name, w = S.wishlist.find(x => x.name === name);
    if (e.target.closest('[data-wgot]')) {
      await setOwned(name, (S.collection[name] || 0) + (w?.qty || 1));
      await api('/api/wishlist?name=' + encodeURIComponent(name), { method: 'DELETE' });
      S.wishlist = S.wishlist.filter(x => x.name !== name); updateWishBadge(); toast(`${name} lagt i samlingen`); render();
    }
    if (e.target.closest('[data-wdel]')) {
      await api('/api/wishlist?name=' + encodeURIComponent(name), { method: 'DELETE' });
      S.wishlist = S.wishlist.filter(x => x.name !== name); updateWishBadge(); render();
    }
  });
}

// ---------- utlånat ----------
async function addLoan(name, qty, borrower) {
  const l = await api('/api/loans', { method: 'POST', body: { name, qty, borrower, lent_on: localDay() } });
  S.loans.unshift(l); toast(`↗ ${name} utlånat till ${borrower}`);
}
async function returnLoan(id) {
  await api('/api/loans/' + id, { method: 'DELETE' });
  S.loans = S.loans.filter(l => l.id !== id); toast('Tillbaka hos dig');
}

// ---------- proxyutskrift ----------
function printProxies(names) {
  if (!names.length) return toast('Inga kort att skriva ut');
  const big = n => typeof n === 'object' ? n.img : (S.cards[n]?.image || '').replace('/normal/', '/large/') || scryImg(n, 'large');
  const el = document.createElement('div');
  el.id = 'print';
  const pages = [];
  for (let i = 0; i < names.length; i += 9) pages.push(names.slice(i, i + 9));
  el.innerHTML = pages.map(p => `<div class="sheet">${p.map(n => `<img src="${esc(big(n))}" alt="${esc(n.name || n)}">`).join('')}</div>`).join('');
  document.body.appendChild(el);
  toast(`Förbereder ${names.length} kort…`);
  const imgs = $$('img', el);
  const loaded = Promise.all(imgs.map(i => i.complete && i.naturalWidth ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  Promise.race([loaded, new Promise(r => setTimeout(r, 15000))]).then(() => {
    const done = () => { el.remove(); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    print();
    setTimeout(done, 120000); // reserv om afterprint aldrig kommer (syns ändå bara vid utskrift)
  });
}

// ---------- skanna kort med kameran ----------
// delar som sällan används (Regler, Set) laddas först när man öppnar dem, så att appen startar fortare
const lazyLoaded = {};
function lazyView(file, has, run, nav) {
  if (has()) return run();
  setNav(nav);
  $('#app').innerHTML = `<div class="card">${skel('Laddar…', 4)}</div>`;
  const v = ($('script[src*="app.js"]')?.getAttribute('src').match(/\?v=\w+/) || [''])[0];
  (lazyLoaded[file] = lazyLoaded[file] || loadScript(file + '.js' + v)).then(() => render(), e => { delete lazyLoaded[file]; $('#app').innerHTML = `<div class="card empty">${esc(e.message)}. <a href="javascript:location.reload()">Försök igen</a></div>`; });
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Kunde inte ladda ' + src)); document.head.appendChild(s); });
}
async function ocrWorker() {
  if (ocrWorker.w) return ocrWorker.w;
  if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
  const w = await window.Tesseract.createWorker('eng');
  // en rad text, bara tecken som finns i kortnamn
  await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÁÂÄÉÍÓÖÚÛàáâäéíóöúû',- ", preserve_interword_spaces: '1' });
  return (ocrWorker.w = w);
}
// Klipper ut den del av kamerabilden som syns i den gula rutan. Videon visas med object-fit: cover,
// så rutans läge på skärmen måste räknas om till kamerans egna pixlar.
function scanCrop(video, guide) {
  const vw = video.videoWidth, vh = video.videoHeight, vr = video.getBoundingClientRect(), gr = guide.getBoundingClientRect();
  const k = Math.max(vr.width / vw, vr.height / vh) || 1;
  const ox = (vw * k - vr.width) / 2, oy = (vh * k - vr.height) / 2;
  let sx = (gr.left - vr.left + ox) / k, sy = (gr.top - vr.top + oy) / k, sw = gr.width / k, sh = gr.height / k;
  if (!(sw > 0 && sh > 0)) { sx = vw * 0.08; sy = vh * 0.30; sw = vw * 0.84; sh = vh * 0.15; } // ingen layout (test)
  return { sx, sy, sw, sh };
}
// Två sätt att tvätta bilden, de klarar olika kort: 'sv' = uppskalat svartvitt (Otsu, ljus text på mörk botten vänds),
// 'grå' = gråskala med förstärkt kontrast. Pixlarna räknas för hand eftersom Safari saknar ctx.filter.
function scanPrep(video, { sx, sy, sw, sh }, mode = 'sv') {
  const scale = mode === 'sv' ? Math.min(4, Math.max(1, 160 / sh)) : 1.5;
  const cv = document.createElement('canvas');
  cv.width = Math.round(sw * scale); cv.height = Math.round(sh * scale);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  let img;
  try { img = ctx.getImageData(0, 0, cv.width, cv.height); } catch { return cv; }
  const d = img.data, n = d.length / 4, gray = new Uint8Array(n), hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) { const g = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0; gray[i] = g; hist[g]++; }
  if (mode === 'grå') {
    for (let i = 0; i < n; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.max(0, Math.min(255, (gray[i] - 128) * 1.4 + 128));
    ctx.putImageData(img, 0, 0);
    return cv;
  }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; th = t; }
  }
  const darkBg = gray.filter(g => g < th).length > n / 2; // mest mörkt = ljus text
  for (let i = 0; i < n; i++) { const on = gray[i] >= th; const v = on !== darkBg ? 255 : 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  ctx.putImageData(img, 0, 0);
  return cv;
}
// tänkbara namn ur textläsarens rad: hela raden, utan skräp i kanterna, utan sista ordet (manakostnad)
function scanCandidates(text) {
  const line = (text || '').split('\n').map(s => s.replace(/[^A-Za-zÀ-ÿ',\- ]/g, ' ').replace(/\s+/g, ' ').trim()).sort((a, b) => b.length - a.length)[0] || '';
  const small = /^(of|the|to|in|and|from|with|a|an|for|on|at|into)$/;
  // kortnamn: ord med stor bokstav, småord emellan. Skräp från ramen och manasymboler hamnar i kanterna.
  const words = line.split(' ').filter(w => w.length > 2 || small.test(w));
  while (words.length && (words[0].length < 3 || !/^[A-ZÀ-Ý]/.test(words[0]))) words.shift();
  while (words.length && (words[words.length - 1].length < 3 || !/^[A-ZÀ-Ý]/.test(words[words.length - 1]))) words.pop();
  // hela raden först, sedan utan de sista orden (oftast manakostnad som lästs som bokstäver)
  const out = [];
  for (let k = words.length; k >= Math.max(1, words.length - 2); k--) out.push(words.slice(0, k).join(' '));
  return [...new Set(out)].filter(s => s.length >= 4);
}
function scanModal() {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Kameran går inte att använda i den här webbläsaren', 4000);
  let stream, added = [], auto = true, busy = false, hitShown = false, lastAdd = { name: '', at: 0 }, timer;
  try { auto = localStorage.getItem('lv-scan-auto') !== '0'; } catch {}
  openModal(`<div class="row"><h2 style="margin:0">Skanna kort</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <div class="scan"><video playsinline muted autoplay></video><div class="guide"></div></div>
    <p class="small muted">Håll kortet så att <b>namnraden</b> fyller den gula rutan. Håll stilla en sekund. Bra ljus hjälper, undvik reflexer på foilkort.</p>
    <div class="row"><button class="btn primary" id="scRead" disabled>Startar kameran…</button><label class="small"><input type="checkbox" id="scAuto" ${auto ? 'checked' : ''}> Läs automatiskt</label>
      <button class="btn small" id="scTorch" hidden>🔦 Lampa</button><span id="scMsg" class="small"></span></div>
    <div id="scHit"></div><div id="scLog" class="small muted"></div>`, async box => {
    const video = $('video', box), guide = $('.guide', box), btn = $('#scRead', box), msg = $('#scMsg', box);
    const stop = () => { clearTimeout(timer); stream && stream.getTracks().forEach(t => t.stop()); };
    const obs = new MutationObserver(() => { if ($('#modal').hidden || !video.isConnected) { stop(); obs.disconnect(); if (added.length) render(); } });
    obs.observe($('#modal'), { attributes: true, childList: true, subtree: true });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      video.srcObject = stream;
    } catch (e) { btn.textContent = 'Ingen kamera'; msg.textContent = 'Tillåt kameran i webbläsaren och försök igen.'; return; }
    // lampa och autofokus där telefonen klarar det
    const track = stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {};
    if (caps.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (caps.torch) {
      let on = false; const tb = $('#scTorch', box); tb.hidden = false;
      tb.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); tb.classList.toggle('primary', on); };
    }
    btn.textContent = 'Laddar textläsaren…';
    try { await ocrWorker(); } catch (e) { btn.textContent = 'Fel'; msg.textContent = e.message; return; }
    btn.disabled = false; btn.textContent = '📷 Läs';
    const add = async (card, foil) => {
      S.cards[card.name] = { ...card }; delete S.cards[card.name].print;
      await setOwned(card.name, (S.collection[card.name] || 0) + 1);
      if (foil && card.print) {
        const pr = printsOf(card.name).map(p => ({ ...p })), same = pr.find(p => p.id === card.print.id && p.foil);
        if (same) same.qty++; else pr.push({ id: card.print.id, set: card.print.set, cn: card.print.cn, foil: true, qty: 1, eur: card.print.eur_foil ?? null });
        await savePrints(card.name, pr).catch(e => toast('Foil sparades inte: ' + e.message, 4000));
      }
      added.unshift(card.name + (foil ? ' ✦' : '')); lastAdd = { name: card.name, at: Date.now() };
      $('#scLog', box).textContent = 'Tillagt: ' + added.slice(0, 8).join(', ') + (added.length > 8 ? '…' : '');
      $('#scHit', box).innerHTML = ''; msg.textContent = ''; hitShown = false; loop();
    };
    const showHit = card => {
      hitShown = true; navigator.vibrate?.(40);
      $('#scHit', box).innerHTML = `<div class="row" style="margin-top:.6rem">${card.thumb ? `<img src="${esc(card.thumb)}" alt="" style="width:90px;border-radius:5px">` : ''}
        <div><b>${esc(card.name)}</b><div class="small muted">Du har ${S.collection[card.name] || 0} · ca ${krE(card.eur)}</div>
        <div class="row" style="margin-top:.4rem"><button class="btn primary" id="scAdd">+1</button>${S.v4 && card.print ? `<button class="btn" id="scFoil" title="Som foil, version ${esc(card.print.set.toUpperCase())} – går att ändra i samlingen">+1 foil</button>` : ''}<button class="btn small" id="scWrong">Fel kort</button><button class="btn small" id="scSkip">Hoppa över</button></div></div></div>`;
      $('#scAdd', box).onclick = () => add(card, false);
      if ($('#scFoil', box)) $('#scFoil', box).onclick = () => add(card, true);
      $('#scSkip', box).onclick = () => { lastAdd = { name: card.name, at: Date.now() }; $('#scHit', box).innerHTML = ''; hitShown = false; loop(); };
      $('#scWrong', box).onclick = () => {
        $('#scHit', box).innerHTML = '<div class="add-bar" id="scFix" style="margin-top:.6rem"></div>';
        addCardUI($('#scFix', box), async name => { await ensureCards([name]).catch(() => {}); if (S.cards[name]) showHit(S.cards[name]); }, 'Skriv rätt namn…').focus();
      };
    };
    const read = async manual => {
      if (busy || !video.videoWidth || hitShown) return;
      busy = true; if (manual) { btn.disabled = true; msg.textContent = 'Läser…'; }
      try {
        const w = await ocrWorker(), crop = scanCrop(video, guide);
        // knappen provar båda sätten, automatläget växlar mellan dem för varje bild
        const modes = manual ? ['sv', 'grå'] : [(read.flip = !read.flip) ? 'sv' : 'grå'];
        let seen = '';
        for (const mode of modes) {
          const { data } = await w.recognize(scanPrep(video, crop, mode));
          const cands = data.confidence >= (manual ? 25 : 40) ? scanCandidates(data.text) : [];
          seen = seen || cands[0] || '';
          for (const q of cands) {
            const card = await api('/api/fuzzy?q=' + encodeURIComponent(q)).catch(() => ({ notFound: true }));
            if (card.notFound || !card.name) continue;
            // samma kort som nyss lades till: vänta tills ett nytt kort hålls upp
            if (!manual && card.name === lastAdd.name && Date.now() - lastAdd.at < 4000) return;
            msg.textContent = ''; showHit(card); return;
          }
        }
        if (manual) msg.textContent = seen ? `Läste ”${seen}” men hittade inget kort. Försök igen.` : 'Hittade ingen text. Flytta kortet så att namnet fyller rutan.';
      } catch (e) { msg.textContent = 'Fel: ' + e.message; }
      finally { busy = false; btn.disabled = false; }
    };
    const loop = () => { clearTimeout(timer); if (auto && video.isConnected) timer = setTimeout(async () => { await read(false); loop(); }, 700); };
    btn.onclick = () => read(true);
    $('#scAuto', box).onchange = e => { auto = e.target.checked; try { localStorage.setItem('lv-scan-auto', auto ? '1' : '0'); } catch {} loop(); };
    loop();
  });
}

// ---------- prislarm ----------
// Kort jag äger som stigit mycket (värdeloggen: senaste mätningen mot den närmast en vecka bakåt)
// och önskekort som blivit billigare än det högsta priset sedan senast (sparas i telefonen).
const alarmPct = () => { try { const v = localStorage.getItem('lv-alarm'); return v == null ? 25 : +v || 0; } catch { return 25; } };
const ALARM_MIN_KR = 20;
function priceRises() {
  const pct = alarmPct(), log = S.valueLog;
  if (!pct || !log || log.length < 2) return [];
  const now = log[0], cut = Date.parse(now.day) - 7 * 864e5;
  const then = log.find(x => Date.parse(x.day) <= cut) || log[log.length - 1];
  return Object.keys(now.prices || {}).filter(n => S.collection[n] && then.prices?.[n] > 0)
    .map(n => ({ name: n, from: then.prices[n], to: now.prices[n], since: then.day, day: now.day }))
    .filter(m => m.to >= m.from * (1 + pct / 100) && sek(m.to - m.from) >= ALARM_MIN_KR)
    .sort((a, b) => (b.to - b.from) - (a.to - a.from));
}
const wishBase = () => { try { return JSON.parse(localStorage.getItem('lv-wish-base') || '{}') || {}; } catch { return {}; } };
const saveWishBase = b => { try { localStorage.setItem('lv-wish-base', JSON.stringify(b)); } catch {} };
function wishDrops() {
  const pct = alarmPct(); if (!pct || !S.v3) return [];
  const base = wishBase(), out = []; let changed = false;
  for (const w of S.wishlist) {
    const e = S.cards[w.name]?.eur; if (e == null) continue;
    if (base[w.name] == null || e > base[w.name]) { base[w.name] = e; changed = true; continue; }
    if (e <= base[w.name] * (1 - pct / 100) && sek(base[w.name] - e) >= 5) out.push({ name: w.name, from: base[w.name], to: e });
  }
  for (const n of Object.keys(base)) if (!S.wishlist.some(w => w.name === n)) { delete base[n]; changed = true; }
  if (changed) saveWishBase(base);
  return out;
}
const riseSeen = () => { try { return localStorage.getItem('lv-rise-seen') || ''; } catch { return ''; } };
function markAlarmsSeen() {
  try { if (S.valueLog?.[0]) localStorage.setItem('lv-rise-seen', S.valueLog[0].day); } catch {}
  const base = wishBase();
  for (const d of wishDrops()) base[d.name] = d.to; // nästa larm räknas från dagens pris
  saveWishBase(base);
}
function alarmNotes() {
  const out = [], rises = priceRises();
  if (rises.length) {
    const m = rises[0], isNew = riseSeen() < m.day, up = x => Math.round((x.to / x.from - 1) * 100);
    out.push(rises.length === 1
      ? { at: Date.parse(m.day) || 0, href: '#/samling', isNew, text: `${m.name} har stigit i värde`, sub: `${krE(m.from)} → ${krE(m.to)} (+${up(m)} %) sedan ${m.since}` }
      : { at: Date.parse(m.day) || 0, href: '#/samling', isNew, text: `${rises.length} av dina kort har stigit i värde`, sub: rises.slice(0, 3).map(x => `${x.name} +${up(x)} %`).join(', ') + ` sedan ${m.since}` });
  }
  for (const d of wishDrops())
    out.push({ at: Date.now(), href: '#/onskelista', isNew: true, text: `${d.name} har blivit billigare`, sub: `${krE(d.from)} → ${krE(d.to)} · önskelistan` });
  return out;
}

// ---------- säkerhetskopia ----------
// Allt eget som en fil. Inläsning lägger bara till det som saknas, inget tas bort eller skrivs över.
function backupData() {
  return {
    app: 'lekverkstan', version: 1, exported: new Date().toISOString(),
    decks: S.decks.map(d => ({ id: d.id, name: d.name, format: d.format, notes: d.notes || '', cards: d.cards, versions: d.versions || [], built: !!d.built, public: !!d.public, cover: d.cover || '', log: d.log || [] })),
    deckNotes: (S.deckNotes || []).map(n => ({ deck: n.deck, body: n.body, created: n.created })),
    collection: S.collection, trade: S.trade || {},
    prints: Object.fromEntries(Object.entries(S.colmeta || {}).filter(([, m]) => m?.prints?.length).map(([n, m]) => [n, m.prints])),
    wishlist: S.wishlist.map(w => ({ name: w.name, qty: w.qty, max_price: w.max_price ?? null })),
    loans: S.loans.map(l => ({ name: l.name, qty: l.qty, borrower: l.borrower, lent_on: l.lent_on, note: l.note || '' })),
    games: S.games.map(g => ({ deck_id: g.deck_id, deck_name: g.deck_name, played_on: g.played_on, result: g.result, players: g.players, opponents: g.opponents || '', notes: g.notes || '', details: g.details || {} })),
  };
}
async function downloadBackup() {
  let notesOk = true;
  if (S.cloud && S.v20) { try { S.deckNotes = await api('/api/deck-notes'); } catch { notesOk = !!S.deckNotes; } }
  const blob = new Blob([JSON.stringify(backupData(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `manakeep-${localDay()}.json`;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  try { localStorage.setItem('lv-backup-at', String(Date.now())); } catch {}
  toast(notesOk ? 'Säkerhetskopian laddas ner' : 'Säkerhetskopian laddas ner, men anteckningarna gick inte att hämta och är inte med', notesOk ? 2200 : 6000);
}
function restorePlan(b) {
  if (!b || b.app !== 'lekverkstan' || !Array.isArray(b.decks)) throw new Error('Filen är ingen säkerhetskopia från Manakeep');
  const str = (v, n) => String(v ?? '').slice(0, n);
  const sig = d => str(d.name, 80) + '|' + JSON.stringify((d.cards || []).map(c => [String(c?.name), c?.qty | 0, c?.board]).sort());
  const have = new Set(S.decks.map(sig)), ids = new Set(S.decks.map(d => d.id));
  const decks = b.decks.filter(d => d && typeof d.name === 'string' && Array.isArray(d.cards) && !ids.has(d.id) && !have.has(sig(d))).slice(0, 200);
  const col = Object.fromEntries(Object.entries(b.collection && typeof b.collection === 'object' ? b.collection : {})
    .map(([n, q]) => [str(n, 150), Math.max(0, Math.min(999, q | 0))]).filter(([n, q]) => n && q > (S.collection[n] || 0)));
  const after = n => Math.max(S.collection[n] || 0, col[n] || 0);
  const prints = S.v4 ? Object.entries(b.prints || {}).filter(([n, p]) => Array.isArray(p) && p.length && !S.colmeta?.[n]?.prints?.length && after(n)) : [];
  const trade = Object.entries(b.trade || {}).map(([n, q]) => [n, Math.min(q | 0, after(n))]).filter(([n, q]) => q > (S.trade?.[n] || 0));
  const wish = S.v3 ? (Array.isArray(b.wishlist) ? b.wishlist : []).filter(w => w?.name && !S.wishlist.some(x => x.name === w.name)) : [];
  const gk = g => [g.played_on, g.deck_name, g.result, g.opponents || '', g.notes || ''].join('|');
  const gHave = new Set(S.games.map(gk));
  const games = (Array.isArray(b.games) ? b.games : []).filter(g => g?.deck_name && ['win', 'loss', 'draw'].includes(g.result) && !gHave.has(gk(g)));
  const lk = l => [l.name, l.borrower, l.lent_on].join('|');
  const loans = S.v3 ? (Array.isArray(b.loans) ? b.loans : []).filter(l => l?.name && l.borrower && !S.loans.some(x => lk(x) === lk(l))) : [];
  // anteckningar hör till en lek: samma lek, en likadan lek som redan finns, eller en som läggs till nu
  const deckId = Object.fromEntries(b.decks.filter(d => d && Array.isArray(d.cards)).map(d => [d.id, ids.has(d.id) ? d.id : S.decks.find(x => sig(x) === sig(d))?.id || null]));
  const nHave = new Set((S.deckNotes || []).map(n => n.deck + '|' + n.body));
  const notes = S.cloud && S.v20 ? (Array.isArray(b.deckNotes) ? b.deckNotes : []).filter(n => typeof n?.body === 'string' && n.body.trim() && n.deck in deckId)
    .map(n => ({ from: n.deck, deck: deckId[n.deck], body: n.body, created: n.created }))
    .filter(n => n.deck ? !nHave.has(n.deck + '|' + n.body.trim()) : decks.some(d => d.id === n.from)).slice(0, 2000) : [];
  return { decks, col, prints, trade, wish, games, loans, notes, exported: str(b.exported, 30) };
}
async function runRestore(plan, step) {
  const idMap = {};
  for (const d of plan.decks) {
    const nd = await api('/api/decks', { method: 'POST', body: { name: d.name, format: d.format } });
    idMap[d.id] = nd.id;
    await api('/api/decks/' + nd.id, { method: 'PUT', body: { name: d.name, format: fmtChoices().includes(d.format) ? d.format : 'commander', notes: String(d.notes || ''), cards: d.cards, versions: Array.isArray(d.versions) ? d.versions : [], ...(S.v6 ? { built: !!d.built } : {}), ...(d.public === true ? { public: true } : {}), ...(typeof d.cover === 'string' && d.cover ? { cover: d.cover } : {}), ...(S.v14 && Array.isArray(d.log) ? { log: d.log } : {}) } });
    step();
  }
  if (Object.keys(plan.col).length) { await api('/api/collection', { method: 'PUT', body: plan.col }); step(); }
  for (const [name, prints] of plan.prints) await api('/api/prints', { method: 'PUT', body: { name, prints } }).catch(() => {});
  if (plan.trade.length) await api('/api/trade', { method: 'PUT', body: Object.fromEntries(plan.trade) }).catch(() => {});
  for (const w of plan.wish) { await api('/api/wishlist', { method: 'PUT', body: { name: String(w.name), qty: Math.max(1, w.qty | 0), ...(w.max_price != null ? { max_price: +w.max_price } : {}) } }); step(); }
  for (const g of plan.games) { await api('/api/games', { method: 'POST', body: { ...g, deck_id: idMap[g.deck_id] || (S.decks.some(d => d.id === g.deck_id) ? g.deck_id : null) } }); step(); }
  for (const l of plan.loans) { await api('/api/loans', { method: 'POST', body: l }); step(); }
  for (const n of plan.notes) { await api('/api/deck-notes', { method: 'POST', body: { deck: n.deck || idMap[n.from], body: n.body, created: n.created } }); step(); }
}
async function restoreFile(file) {
  let plan;
  if (S.cloud && S.v20) { try { S.deckNotes = await api('/api/deck-notes'); } catch (e) { return toast('Kunde inte ladda: ' + e.message, 4500); } }
  try { plan = restorePlan(JSON.parse(await file.text())); } catch (e) { return toast(e instanceof SyntaxError ? 'Filen gick inte att läsa' : e.message, 4500); }
  const n = plan.decks.length + Object.keys(plan.col).length + plan.prints.length + plan.trade.length + plan.wish.length + plan.games.length + plan.loans.length + plan.notes.length;
  const li = (k, t) => k ? `<li>${t}</li>` : '';
  openModal(`<div class="row"><h2 style="margin:0">Läs in säkerhetskopia</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    <p class="small muted">Kopian är från ${esc(plan.exported.slice(0, 10) || 'okänt datum')}. Bara det som saknas läggs till. Inget tas bort och inget du har nu skrivs över.</p>
    ${n ? `<ul class="small">${li(plan.decks.length, `${plan.decks.length} lekar som saknas: ${esc(plan.decks.slice(0, 5).map(d => d.name).join(', '))}${plan.decks.length > 5 ? '…' : ''}`)}
      ${li(Object.keys(plan.col).length, `${Object.keys(plan.col).length} kort i samlingen där kopian har fler ex`)}
      ${li(plan.prints.length, `versioner för ${plan.prints.length} kort`)}${li(plan.trade.length, `${plan.trade.length} kort till byte`)}
      ${li(plan.wish.length, `${plan.wish.length} kort på önskelistan`)}${li(plan.games.length, `${plan.games.length} matcher`)}${li(plan.loans.length, `${plan.loans.length} utlånade kort`)}${li(plan.notes.length, `${plan.notes.length} anteckningar`)}</ul>
      <div class="progress" id="rsProg" hidden><div style="width:0"></div></div>
      <div class="row"><span class="spacer"></span><button class="btn primary" id="rsGo">Lägg till</button></div>`
      : '<p><b>Allt i kopian finns redan.</b> Det finns inget att lägga till.</p>'}`, box => {
    if (!$('#rsGo', box)) return;
    $('#rsGo', box).onclick = async () => {
      $('#rsGo', box).disabled = true; $('#rsProg', box).hidden = false;
      const total = plan.decks.length + (Object.keys(plan.col).length ? 1 : 0) + plan.wish.length + plan.games.length + plan.loans.length + plan.notes.length || 1;
      let done = 0;
      try {
        await runRestore(plan, () => { done++; $('div', $('#rsProg', box)).style.width = Math.min(100, done / total * 100) + '%'; });
        toast('Säkerhetskopian är inläst', 3000);
        setTimeout(() => location.reload(), 800);
      } catch (e) { toast('Avbröts: ' + e.message + '. Det som hann läggas till ligger kvar, läs in filen igen för resten.', 6000); $('#rsGo', box).disabled = false; }
    };
  });
}

// ---------- notisklockan ----------
// Samlar det som hänt: önskekort i lager, bokningar på mina kort, svar på mina bokningar och pågående delad match.
const seenAt = () => { try { return +localStorage.getItem('lv-book-seen') || 0; } catch { return 0; } };
// sedd = nu, eller senaste bokningens tid om serverns klocka ligger före telefonens
function markBookingsSeen() {
  const t = Math.max(Date.now(), ...(S.bookings || []).map(b => Date.parse(b.updated) || 0));
  try { localStorage.setItem('lv-book-seen', String(t)); } catch {}
}
function notifications() {
  const out = [], seen = seenAt();
  for (const w of S.wishlist.filter(x => x.alert))
    out.push({ at: Date.parse(w.checked_at) || 0, href: '#/onskelista', isNew: true, text: `${w.name} finns i lager i en svensk butik`, sub: w.last_price != null ? `${kr(w.last_price)}${w.max_price != null ? ` · ditt maxpris ${kr(w.max_price)}` : ''}` : 'Önskelista' });
  for (const b of S.bookings || []) {
    const at = Date.parse(b.updated) || 0;
    if (!b.mine && b.status === 'requested') out.push({ at, href: '#/utforska/bokningar', isNew: true, text: `${b.other} vill boka ${b.qty} × ${b.name}`, sub: b.note ? `”${b.note}”` : 'Svara under Bokningar' });
    else if (b.mine && ['accepted', 'declined', 'done'].includes(b.status)) out.push({ at, href: '#/utforska/bokningar', isNew: at > seen, text: `${b.other} ${b.status === 'accepted' ? 'godkände' : b.status === 'declined' ? 'nekade' : 'har lämnat över'} ${b.name}`, sub: [b.moved && b.status !== 'done' ? 'Kortet ligger nu i din samling' : '', b.reply ? `”${b.reply}”` : ''].filter(Boolean).join(' · ') || BOOK_SV[b.status] });
  }
  const evSeen = eventsSeenAt();
  for (const e of (S.events || []).filter(x => !x.mine && eventActive(x))) {
    const at = Date.parse(e.updated) || 0;
    if (e.chosen) out.push({ at, href: '#/matcher/spelkvall', isNew: at > evSeen, text: `${e.title}: ${evDate(e.chosen)}`, sub: e.place || `${e.ownerName} har bestämt tiden` });
    else if (at > evSeen) out.push({ at, href: '#/matcher/spelkvall', isNew: true, text: `${e.ownerName} bjuder in: ${e.title}`, sub: 'Säg vilka tider du kan' });
  }
  out.push(...alarmNotes());
  if (typeof tourNotes === 'function') out.push(...tourNotes());
  const ls = lifeState();
  if (ls?.room && ls.players) out.push({ at: Date.now(), href: '#/liv/' + ls.room, isNew: false, text: 'Pågående delad match', sub: `Kod ${ls.room} · tryck för att gå tillbaka` });
  return out.sort((a, b) => b.isNew - a.isNew || b.at - a.at);
}
function updateBell() {
  const b = $('#bell'); if (!b) return;
  const n = notifications().filter(x => x.isNew).length;
  b.innerHTML = `🔔${n ? `<span class="badge">${n}</span>` : ''}`;
  b.title = n ? `${n} nya notiser` : 'Notiser';
  if ($('#notes')) drawNotes();
}
function drawNotes() {
  let el = $('#notes');
  if (!el) { el = document.createElement('div'); el.id = 'notes'; el.className = 'notes'; document.body.appendChild(el); }
  const list = notifications(), anyNew = list.some(x => x.isNew);
  el.innerHTML = `<div class="row" style="padding:.6rem .8rem;border-bottom:1px solid var(--border)"><b>Notiser</b><span class="spacer"></span>${anyNew ? '<button class="btn small" id="notesSeen">Markera som lästa</button>' : ''}</div>
    ${list.length ? list.map(x => `<a class="note ${x.isNew ? 'new' : ''}" href="${esc(x.href)}">${esc(x.text)}<small>${esc(x.sub || '')}</small></a>`).join('')
      : `<p class="muted small" style="padding:.8rem">Inget nytt. Här hamnar önskekort som kommer i lager eller blir billigare, kort du äger som stiger i värde${S.cloud ? ', bokningar i bytesbörsen, svar på dina bokningar och spelkvällar' : ''}.</p>`}`;
  if ($('#notesSeen')) $('#notesSeen').onclick = async e => {
    e.stopPropagation();
    markBookingsSeen(); markEventsSeen(); markAlarmsSeen();
    for (const w of S.wishlist.filter(x => x.alert)) await saveWish({ name: w.name, alert: false }).catch(() => {});
    updateWishBadge(); updateBookBadge(); updateBell();
  };
}
// mobil: menyn fälls ut från ☰-knappen och stängs när man valt något
(() => {
  const top = $('.top'), btn = $('#menuBtn'), nav = $('.top nav');
  if (!top || !btn || !nav) return;
  const set = open => { top.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', open ? 'Stäng menyn' : 'Meny'); };
  btn.onclick = e => { e.stopPropagation(); set(!top.classList.contains('open')); };
  // "Mer" i flikraden längst ner öppnar samma meny
  if ($('#bnMore')) $('#bnMore').onclick = e => { e.stopPropagation(); set(!top.classList.contains('open')); if (top.classList.contains('open')) scrollTo({ top: 0, behavior: 'smooth' }); };
  nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  addEventListener('hashchange', () => set(false));
  document.addEventListener('click', e => { if (top.classList.contains('open') && !top.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  // en prick på knappen när något i menyn har en siffra (bokningar, önskelista)
  const dot = () => btn.classList.toggle('has-badge', !!nav.querySelector('.badge'));
  new MutationObserver(dot).observe(nav, { childList: true, subtree: true }); dot();
})();
$('#bell').onclick = e => {
  e.stopPropagation();
  if ($('#notes')) return $('#notes').remove();
  drawNotes();
  syncNotes();
};
document.addEventListener('click', e => { const n = $('#notes'); if (n && (!n.contains(e.target) || e.target.closest('a.note'))) setTimeout(() => n.remove(), 0); });
// håll klockan aktuell: hämta bokningar varannan minut och när appen kommer tillbaka i förgrunden
function syncNotes() {
  if (!S.cloud || S.offline) return;
  if (S.v4) loadBookings(true).then(updateBell);
  if (S.v7) loadEvents(true).then(updateBell);
  if (S.v13 && typeof loadTours === 'function') loadTours(true).then(updateBell);
}
setInterval(() => { if (document.visibilityState === 'visible') syncNotes(); }, 120000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNotes(); });

// ---------- tema ----------
// färgteman efter Magics fem färger: [nyckel, namn, färgprov]
const COLOR_THEMES = [['plains', 'Vit', '#f3e3b0'], ['island', 'Blå', '#2f7fd0'], ['swamp', 'Svart', '#2a2430'], ['mountain', 'Röd', '#d9483a'], ['forest', 'Grön', '#2f9a52']];
// gillen: två färger var
const GUILD_THEMES = [['azorius', 'Azorius', 'linear-gradient(135deg, #f3e3b0 50%, #2f7fd0 50%)'], ['dimir', 'Dimir', 'linear-gradient(135deg, #2f7fd0 50%, #2a2430 50%)'], ['rakdos', 'Rakdos', 'linear-gradient(135deg, #2a2430 50%, #d9483a 50%)'], ['gruul', 'Gruul', 'linear-gradient(135deg, #d9483a 50%, #2f9a52 50%)'], ['selesnya', 'Selesnya', 'linear-gradient(135deg, #2f9a52 50%, #f3e3b0 50%)'], ['orzhov', 'Orzhov', 'linear-gradient(135deg, #f3e3b0 50%, #2a2430 50%)'], ['izzet', 'Izzet', 'linear-gradient(135deg, #2f7fd0 50%, #d9483a 50%)'], ['golgari', 'Golgari', 'linear-gradient(135deg, #2a2430 50%, #2f9a52 50%)'], ['boros', 'Boros', 'linear-gradient(135deg, #d9483a 50%, #f3e3b0 50%)'], ['simic', 'Simic', 'linear-gradient(135deg, #2f9a52 50%, #2f7fd0 50%)']];
const THEMES = ['light', 'dark', ...COLOR_THEMES.map(t => t[0]), ...GUILD_THEMES.map(t => t[0])];
function setTheme(t) {
  if (t !== 'auto' && !THEMES.includes(t)) t = 'auto';
  try { if (t === 'auto') localStorage.removeItem('lv-theme'); else localStorage.setItem('lv-theme', t); } catch {}
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  // statusfältet på telefonen följer temats bakgrund
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  $('meta[name=theme-color]')?.setAttribute('content', bar || '#1f1a2e');
}
const themeNow = () => document.documentElement.dataset.theme || 'auto';
setTheme(themeNow());

// ---------- installera som app ----------
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (/^#\/(profil|installningar)/.test(location.hash)) render(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
async function loadRate() {
  try { const c = JSON.parse(localStorage.getItem('lv-rate')); if (c && Date.now() - c.at < 24 * 3600e3) { S.rate = c.sek; return; } } catch {}
  try {
    const r = await fetch('https://api.frankfurter.dev/v1/latest?from=EUR&to=SEK');
    const j = await r.json();
    if (j.rates?.SEK) { S.rate = j.rates.SEK; try { localStorage.setItem('lv-rate', JSON.stringify({ at: Date.now(), sek: S.rate })); } catch {} }
  } catch {}
}

// ---------- router ----------
// ---------- färgkällor ----------
const WUBRG = ['W', 'U', 'B', 'R', 'G'];
const LAND_COLOR = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
// färger ett kort kan ge, inom lekens färgidentitet
function manaColors(info, identity = WUBRG) {
  const out = new Set(), text = info?.oracle_text || '';
  for (const m of text.matchAll(/\badd\b[^.\n]*/gi)) {
    for (const s of m[0].match(/\{[WUBRG]\}/g) || []) out.add(s[1]);
    if (/any (one )?(color|type)/i.test(m[0])) identity.forEach(c => out.add(c));
  }
  if (mainType(info) === 'Land') {
    const type = info.type_line || '', search = text.match(/search your library for [^.]*/i)?.[0] || '';
    let hit = false;
    for (const [w, c] of Object.entries(LAND_COLOR)) {
      if (type.includes(w)) out.add(c);
      if (search.includes(w)) { out.add(c); hit = true; }
    }
    if (search && !hit && /basic land/i.test(search)) identity.forEach(c => out.add(c));
  }
  return [...out].filter(c => identity.includes(c));
}
// källor per färg jämfört med hur mycket färgen används
function colorCheck(deck, pips) {
  const play = deck.cards.filter(c => c.board === 'main' || c.board === 'commander');
  const cmd = play.filter(c => c.board === 'commander');
  const identity = cmd.length ? WUBRG.filter(c => cmd.some(x => S.cards[x.name]?.color_identity?.includes(c))) : WUBRG.filter(c => pips[c]);
  const rows = identity.map(c => ({ c, pips: pips[c] || 0, lands: 0, other: 0 }));
  let lands = 0;
  for (const c of play) {
    if (c.board === 'commander') continue;
    const info = S.cards[c.name], isLand = mainType(info) === 'Land';
    if (isLand) lands += c.qty;
    else if ((info?.cmc ?? 9) > 3) continue;
    const colors = manaColors(info, identity);
    for (const r of rows) if (colors.includes(r.c)) r[isLand ? 'lands' : 'other'] += c.qty;
  }
  const total = rows.reduce((a, r) => a + r.pips, 0) || 1;
  for (const r of rows) {
    r.want = r.pips ? Math.min(lands, Math.max(Math.round(lands * .3), Math.round(lands * (r.pips / total) * 1.25))) : 0;
    r.low = r.lands < r.want - 2;
  }
  return rows;
}

// ---------- budget ----------
// välj de viktigaste saknade korten inom taket: befälhavare, sedan roller under mallen, sedan populära kort och lågt pris
function budgetPlan(deck, miss, max, priceOf) {
  const commander = deck.format === 'commander';
  const need = { Länder: 0, ...Object.fromEntries(ROLE_ORDER.map(k => [k, 0])) };
  if (commander) {
    const have = { cards: deck.cards.filter(c => !miss.some(m => m.name === c.name)) };
    const now = roleCounts(have);
    for (const [k, t] of Object.entries(ROLE_TARGET)) need[k] = Math.max(0, t[0] - (now[k] || 0));
  }
  const incl = {};
  for (const e of Object.values(S.edhrec)) for (const l of e.lists) for (const c of l.cards) if (c.incl != null) incl[c.name] = Math.max(incl[c.name] || 0, c.incl);
  const left = miss.flatMap(m => Array(m.missing).fill(m.name)).map(name => ({ name, price: priceOf(name), card: deck.cards.find(c => c.name === name) }));
  const noPrice = left.filter(x => x.price == null).length;
  const pool = left.filter(x => x.price != null);
  const picks = [];
  let rest = max;
  const score = x => {
    if (x.card?.board === 'commander') return 100;
    const land = mainType(S.cards[x.name]) === 'Land';
    return (land && need.Länder > 0 ? 3 : 0) + rolesOf(x.card || { name: x.name }).reduce((a, r) => a + (need[r] > 0 ? 3 : 0), 0) + (incl[x.name] || 0) * 3;
  };
  while (pool.length) {
    let best = -1, top = -Infinity;
    pool.forEach((x, i) => {
      if (x.price > rest) return;
      const v = score(x) - x.price / Math.max(1, max) * 2;
      if (v > top) { top = v; best = i; }
    });
    if (best < 0) break;
    const [x] = pool.splice(best, 1);
    picks.push(x); rest -= x.price;
    if (mainType(S.cards[x.name]) === 'Land') need.Länder--;
    for (const r of rolesOf(x.card || { name: x.name })) need[r]--;
  }
  return { picks, cost: max - rest, skipped: pool.length, noPrice };
}

// ---------- plockguide ----------
function pickGuide(deck) {
  const need = {};
  for (const c of deck.cards) if (c.board !== 'maybe') need[c.name] = (need[c.name] || 0) + c.qty;
  const out = { bin: [], from: {}, miss: [], basics: 0 };
  for (const [name, qty] of Object.entries(need).sort((a, b) => a[0].localeCompare(b[0]))) {
    if (S.basicsOwned && BASICS.has(name)) { out.basics += qty; continue; }
    const fromBin = Math.min(qty, free(name, deck));
    if (fromBin) out.bin.push({ name, qty: fromBin });
    let rest = qty - fromBin, phys = owned(name) - fromBin;
    if (!deck.built) for (const x of builtIn(name)) {
      const take = Math.min(rest, x.qty, Math.max(0, phys));
      if (!take) continue;
      (out.from[x.id] = out.from[x.id] || { name: x.name, cards: [] }).cards.push({ name, qty: take });
      rest -= take; phys -= take;
    }
    if (rest > 0) out.miss.push({ name, qty: rest });
  }
  return out;
}
function pickModal(deck) {
  const key = 'lv-pick-' + deck.id;
  let done = {};
  try { done = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const g = pickGuide(deck), from = Object.entries(g.from);
  const row = (c, src) => { const k = src + '|' + c.name; return `<li><label class="row small"><input type="checkbox" data-pick="${esc(k)}" ${done[k] ? 'checked' : ''}> ${c.qty} × ${esc(c.name)}</label></li>`; };
  const list = (cards, src) => `<ul class="picks">${cards.map(c => row(c, src)).join('')}</ul>`;
  openModal(`<div class="row"><h2 style="margin:0">Plockguide: ${esc(deck.name)}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    ${g.bin.length ? `<h3>Ur samlingen (${g.bin.reduce((a, c) => a + c.qty, 0)})</h3>${list(g.bin, 'bin')}` : ''}
    ${from.map(([id, x]) => `<h3>Ta ur ${esc(x.name)} (${x.cards.reduce((a, c) => a + c.qty, 0)})</h3>${list(x.cards, id)}`).join('')}
    ${g.basics ? `<p class="small muted">Dessutom ${g.basics} basländer.</p>` : ''}
    ${g.miss.length ? `<h3>Saknas (${g.miss.reduce((a, c) => a + c.qty, 0)})</h3><p class="small">${g.miss.map(c => `${c.qty} × ${esc(c.name)}`).join(', ')}</p>` : ''}
    ${from.length ? `<h3>Byt tillbaka efteråt</h3><ul class="small" style="margin:.2rem 0;padding-left:1.1rem">${from.map(([, x]) => `<li><b>${esc(x.name)}</b>: ${x.cards.map(c => esc(c.name)).join(', ')}</li>`).join('')}</ul>
      <p class="muted small">Du behåller listan här så länge korten är kvar i ${esc(from.map(([, x]) => x.name).join(', '))}.</p>` : ''}
    <div class="row" style="margin-top:.8rem"><button class="btn small" id="pickClear">Börja om</button><span class="spacer"></span>${S.v6 && !deck.built ? '<button class="btn primary small" id="pickBuilt">Leken är ihopbyggd</button>' : ''}</div>`, box => {
    box.addEventListener('change', e => {
      if (!e.target.matches('[data-pick]')) return;
      done[e.target.dataset.pick] = e.target.checked;
      try { localStorage.setItem(key, JSON.stringify(done)); } catch {}
    });
    $('#pickClear', box).onclick = () => { try { localStorage.removeItem(key); } catch {} pickModal(deck); };
    if ($('#pickBuilt', box)) $('#pickBuilt', box).onclick = async () => {
      deck.built = true;
      try { await api('/api/decks/' + deck.id, { method: 'PUT', body: { built: true } }); toast('Leken är markerad som ihopbyggd'); }
      catch (err) { deck.built = false; toast('Kunde inte spara: ' + err.message); }
      closeModal(); render();
    };
  });
}

// ---------- bygg från samlingen ----------
// en Commander-lek av lediga kort: mallens roller först, bäst EDHREC-värde, sedan länder och basländer. Tomma platser fylls med populära kort du saknar.
function buildPlan(cmd, edh, opt = {}) {
  const info = S.cards[cmd], identity = info.color_identity || [];
  const ex = opt.exclude || new Set(), force = [...(opt.force || [])].filter(n => n !== cmd && !ex.has(n) && S.cards[n]);
  const fits = c => c && c.legalities?.commander === 'legal' && (c.color_identity || []).every(x => identity.includes(x));
  const score = {};
  for (const l of edh?.lists || []) for (const c of l.cards) score[c.name] = Math.max(score[c.name] || 0, (c.incl || 0) + Math.max(0, c.synergy || 0));
  const val = n => score[n] || score[n.split(' // ')[0]] || 0;
  const cand = Object.keys(S.collection).filter(n => n !== cmd && !BASICS.has(n) && !ex.has(n) && (free(n) > 0 || force.includes(n)) && fits(S.cards[n]))
    .sort((a, b) => val(b) - val(a) || (S.cards[a].cmc || 0) - (S.cards[b].cmc || 0) || a.localeCompare(b));
  const land = n => mainType(S.cards[n]) === 'Land';
  const chosen = new Set(force.filter(n => !land(n)));
  for (const [role, t] of Object.entries(ROLE_TARGET)) {
    if (role === 'Länder') continue;
    let n = 0;
    for (const c of cand) {
      if (n >= t[0]) break;
      if (land(c) || !rolesOf({ name: c }).includes(role)) continue;
      if (!chosen.has(c)) chosen.add(c);
      n++;
    }
  }
  const rest = cand.filter(c => !land(c) && !chosen.has(c));
  const good = rest.filter(c => val(c) > 0 || rolesOf({ name: c }).length);
  for (const c of [...good, ...rest.filter(x => !good.includes(x))]) { if (chosen.size >= 62) break; chosen.add(c); }
  const spells = [...chosen];
  const fl = force.filter(land);
  const lands = [...fl, ...cand.filter(c => land(c) && !fl.includes(c) && (manaColors(S.cards[c], identity).length || val(c) > 0))].slice(0, 37);
  // tomma platser bland icke-länder: populära kort som inte är lediga
  const missing = [];
  const known = new Set([cmd, ...spells, ...lands]);
  const pop = [];
  for (const l of edh?.lists || []) {
    if (/land/i.test(l.header)) continue;
    for (const c of l.cards) pop.push(c);
  }
  pop.sort((a, b) => (b.incl || 0) - (a.incl || 0));
  for (const c of pop) {
    if (opt.noBuy || spells.length + missing.length >= 62) break;
    if (!known.has(c.name) && !BASICS.has(c.name) && !ex.has(c.name)) { known.add(c.name); missing.push(c.name); }
  }
  // resten är basländer efter hur mycket färgerna används
  const pips = Object.fromEntries(WUBRG.map(c => [c, 0]));
  for (const n of spells) for (const s of (S.cards[n].mana_cost || '').match(/\{[^}]+\}/g) || []) for (const ch of s.slice(1, -1).split('/')) if (pips[ch] !== undefined) pips[ch]++;
  const free99 = 99 - spells.length - missing.length - lands.length;
  const nb = Math.max(0, Math.min(free99, 37 - lands.length));
  const colors = identity.length ? identity : [];
  const BASIC_OF = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const total = colors.reduce((a, c) => a + pips[c] + 1, 0) || 1;
  const basics = {};
  let placed = 0;
  colors.forEach((c, i) => {
    const n = i === colors.length - 1 ? nb - placed : Math.round(nb * (pips[c] + 1) / total);
    if (n > 0) { basics[BASIC_OF[c]] = n; placed += n; }
  });
  if (!colors.length && nb) basics.Wastes = nb;
  return { cmd, spells, lands, missing, basics, nb, gap: Math.max(0, free99 - nb), usedEdh: !!edh, score: val };
}
function planDeckCards(p) {
  return [{ name: p.cmd, qty: 1, board: 'commander' },
    ...[...p.spells, ...p.lands, ...p.missing].map(name => ({ name, qty: 1, board: 'main' })),
    ...Object.entries(p.basics).map(([name, qty]) => ({ name, qty, board: 'main' }))];
}
// kortpoolen: alla kort i samlingen som passar befälhavaren, med EDHREC-andel, grupperade på typ
function poolHtml(p, st) {
  const info = S.cards[p.cmd], id = info?.color_identity || [], edh = st.edh;
  const sc = {}; for (const l of edh?.lists || []) for (const c of l.cards) { const k = c.name.split(' // ')[0]; sc[k] = Math.max(sc[k] || 0, c.incl || 0); }
  const incl = n => Math.round((sc[n.split(' // ')[0]] || 0) * 100);
  const inPlan = new Set([...p.spells, ...p.lands]);
  const inDecks = n => S.decks.filter(dk => dk.cards.some(c => c.name === n && c.board !== 'maybe')).map(dk => dk.name);
  const fits = n => n !== p.cmd && !BASICS.has(n) && S.cards[n]?.legalities?.commander === 'legal' && (S.cards[n].color_identity || []).every(x => id.includes(x));
  const all = Object.keys(S.collection).filter(fits), freeL = all.filter(n => free(n) > 0), list = st.poolAll ? all : freeL;
  const groups = {};
  for (const n of list) (groups[mainType(S.cards[n])] ||= []).push(n);
  const order = [...TYPE_ORDER, 'Other'].filter(t => groups[t]);
  return `<div class="card" id="poolBox" style="margin-top:1rem"><div class="row"><h2 style="margin:0"><span class="step">3</span> Lägg till fler ur samlingen</h2><span class="spacer"></span>
      <div class="seg small"><button data-pool="lediga" class="${st.poolAll ? '' : 'on'}">Lediga (${freeL.length})</button><button data-pool="alla" class="${st.poolAll ? 'on' : ''}">Alla jag har (${all.length})</button></div></div>
    <p class="small muted nohelp">Alla kort i samlingen som passar färgerna. Tryck <b>+</b> för att ta med ett kort, <b>✓</b> för att ta bort det.${edh ? ' Procenten är hur stor andel av lekarna på EDHREC med den här befälhavaren som har kortet.' : ''}${st.poolAll ? ' Kort som sitter i ihopbyggda lekar visas med lekens namn.' : ''}</p>
    <div class="pool">${order.map(t => `<section><h3>${esc(TYPE_SV[t] || t)} <span class="muted small">(${groups[t].length})</span></h3><ul class="pool-list">${groups[t].sort((a, b) => incl(b) - incl(a) || a.localeCompare(b)).map(n => {
      const dks = st.poolAll && free(n) <= 0 ? inDecks(n) : [];
      const on = inPlan.has(n);
      return `<li class="${on ? 'in' : ''}"><button class="pool-tog" data-ptog="${esc(n)}" aria-pressed="${on}" aria-label="${on ? 'Ta bort ur förslaget' : 'Ta med i förslaget'}">${on ? '✓' : '+'}</button><span data-popen="${esc(n)}" data-img="${esc(ownImg(n))}">${esc(n)}</span>${dks.length ? ` <span class="muted small">i ${esc(dks.join(', '))}</span>` : ''}<span class="spacer"></span>${incl(n) ? `<span class="small ${incl(n) >= 30 ? 'good' : 'muted'}">${incl(n)} %</span>` : ''}</li>`;
    }).join('')}</ul></section>`).join('') || '<p class="muted">Inga kort i samlingen passar.</p>'}</div></div>`;
}
// ---------- Modern-metan ----------
// docs/data/modern-meta.json skrivs varje måndag av GitHub Actions (scripts/modern-meta.mjs) från MTGTop8.
// Varje arketyp har main/side: [namn, snittantal, andel av listorna].
async function modernMeta() {
  if (S.modernMeta) return S.modernMeta;
  const r = await fetch('data/modern-meta.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Kunde inte hämta Modern-metan');
  const m = await r.json();
  if (!Array.isArray(m.archetypes)) throw new Error('Modern-metan saknas');
  return (S.modernMeta = m);
}
const faceKey = n => String(n || '').split(' // ')[0].toLowerCase();
// samlingens namn per framsida, så att "Fable of the Mirror-Breaker" hittar kortet hur det än är skrivet
const colIndex = () => { const o = {}; for (const n of Object.keys(S.collection)) o[faceKey(n)] = n; return o; };
// en typisk lista: kort i minst hälften av listorna med snittantal, fylld eller kapad till rätt storlek
function metaList(a, key = 'main', size = 60) {
  const rows = a[key] || [], out = [];
  let n = 0;
  for (const [name, avg, frac] of rows) if (frac >= .5) { const q = Math.max(1, Math.round(avg)); out.push([name, q]); n += q; }
  for (const [name, avg, frac] of rows) { if (n >= size) break; if (frac >= .5) continue; const q = Math.min(size - n, Math.max(1, Math.round(avg))); out.push([name, q]); n += q; }
  for (let i = out.length - 1; n > size && i >= 0; i--) { const d = Math.min(out[i][1] - 1, n - size); out[i][1] -= d; n -= d; }
  while (n > size && out.length) { n -= out.pop()[1]; }
  return out;
}
// hur mycket av en lista man har lediga (basländer räknas som att man har dem)
function metaFit(list, idx = colIndex()) {
  let have = 0, total = 0, eur = 0, priced = true, haveNB = 0, totalNB = 0;
  const rows = list.map(([name, q]) => {
    const key = idx[faceKey(name)], basic = BASICS.has(name);
    const h = basic ? q : Math.min(q, key ? free(key) : 0), need = q - h, c = S.cards[key || name];
    if (need) { if (c?.eur != null) eur += c.eur * need; else priced = false; }
    have += h; total += q; if (!basic) { haveNB += h; totalNB += q; }
    return { name: key || name, q, have: h, need, owned: key ? owned(key) : 0 };
  });
  return { rows, have, total, need: total - have, eur, priced, haveNB, totalNB };
}
const cropOf = n => (S.cards[n]?.image || '').replace('/normal/', '/art_crop/');
// lekens ansikte: det mest spelade kortet som inte är ett land
const metaFace = a => (a.main.find(([n, , f]) => f >= .75 && S.cards[n] && mainType(S.cards[n]) !== 'Land') || a.main.find(([n]) => S.cards[n] && mainType(S.cards[n]) !== 'Land') || a.main[0])[0];
const fmtSeg = st => `<div class="seg" id="bdFmt" role="group" aria-label="Format" style="margin:.2rem 0 .8rem"><button data-fmt="commander" class="${st.fmt !== 'modern' ? 'on' : ''}">Commander</button><button data-fmt="modern" class="${st.fmt === 'modern' ? 'on' : ''}">Modern</button></div>`;
function bindFmt(st) { $('#bdFmt').onclick = e => { const b = e.target.closest('[data-fmt]'); if (b && st.fmt !== b.dataset.fmt) { st.fmt = b.dataset.fmt; render(); } }; }

function viewBuildModern(st) {
  const head = `<div class="row"><a href="#/lekar" class="icon-btn dh-back" aria-label="Tillbaka">←</a><h1>Bygg från samlingen</h1></div>${fmtSeg(st)}`;
  const m = S.modernMeta;
  if (!m || st.mLoading) {
    $('#app').innerHTML = head + (st.mErr ? `<div class="card empty">${esc(st.mErr)}</div>` : `<div class="card bd-step"><h2><span class="step">1</span> Välj lek ur metan</h2>${skel('Hämtar Modern-metan…', 6)}</div>`);
    bindFmt(st);
    if (!st.mLoading && !st.mErr) {
      st.mLoading = true;
      modernMeta().then(mm => ensureCards([...new Set(mm.archetypes.flatMap(a => [...a.main, ...a.side].map(r => r[0])))].filter(n => !BASICS.has(n))).catch(() => {}))
        .catch(e => { st.mErr = e.message; }).finally(() => { st.mLoading = false; if (location.hash.startsWith('#/bygg')) render(); });
    }
    return;
  }
  const idx = colIndex();
  const all = m.archetypes.map(a => { const main = metaList(a, 'main', 60), side = metaList(a, 'side', 15); return { a, main, side, fit: metaFit(main, idx), sfit: metaFit(side, idx) }; });
  const sorted = all.slice().sort(st.mSort === 'meta' ? (x, y) => y.a.share - x.a.share : (x, y) => y.fit.haveNB - x.fit.haveNB || x.fit.eur - y.fit.eur);
  const cur = all.find(x => x.a.name === st.arch);
  const price = f => f.need && f.eur ? `${f.priced ? '' : 'minst '}${krE(f.eur)}` : '';
  const GROUP_SV = { AGGRO: 'Aggro', CONTROL: 'Kontroll', COMBO: 'Kombo' };
  const row = r => `<li class="${r.need ? '' : 'have'}"><span class="q">${r.q}</span><span class="nm" data-popen="${esc(r.name)}" data-img="${esc(r.have ? ownImg(r.name) : S.cards[r.name]?.image || scryImg(r.name))}">${esc(r.name)}</span><span class="spacer"></span>${r.need ? `<span class="small ${r.have ? 'warn' : 'muted'}">${r.have ? `har ${r.have}, ` : ''}saknar ${r.need}${S.cards[r.name]?.eur != null ? ' · ' + krE(S.cards[r.name].eur * r.need) : ''}</span>` : '<span class="small good">✓ har</span>'}</li>`;
  const byType = rows => { const g = {}; for (const r of rows) (g[BASICS.has(r.name) ? 'Land' : mainType(S.cards[r.name])] ||= []).push(r);
    return [...TYPE_ORDER, 'Other'].filter(t => g[t]).map(t => `<h4>${esc(TYPE_SV[t] || t)} <span class="muted">${g[t].reduce((s, r) => s + r.q, 0)}</span></h4><ul class="bd-list mt-list">${g[t].map(row).join('')}</ul>`).join(''); };
  let plan = '';
  if (cur) {
    const inList = new Set(cur.main.map(r => faceKey(r[0]))), flex = cur.a.main.filter(([n, , f]) => !inList.has(faceKey(n)) && f >= .25);
    const f = cur.fit;
    plan = `<div class="card bd-step bd-plan" id="bdPlan">
      ${cropOf(metaFace(cur.a)) ? `<div class="bd-banner" style="background-image:url('${esc(cropOf(metaFace(cur.a))).replace(/'/g, '%27')}')"><span class="notranslate">${esc(cur.a.name)}</span></div>` : ''}
      <h2><span class="step">2</span> <span class="notranslate">${esc(cur.a.name)}</span></h2>
      <div class="stats s3"><div class="stat"><b>${f.have} / ${f.total}</b><span>från samlingen</span></div><div class="stat"><b>${f.need}</b><span>att skaffa${price(f) ? ' · ' + price(f) : ''}</span></div><div class="stat"><b>${cur.a.share} %</b><span>av metan</span></div></div>
      <p class="small muted">En typisk lista, sammanställd av ${cur.a.lists} lekar från turneringar de ${esc(m.period)}. <a href="${esc(cur.a.url)}" target="_blank" rel="noopener">Se listorna på MTGTop8</a></p>
      <details class="bd-cards" ${st.openCards !== false ? 'open' : ''}><summary><b>Huvudleken</b> <span class="muted small">60 kort</span></summary>${byType(f.rows)}</details>
      <details class="bd-cards"><summary><b>Sidoleken</b> <span class="muted small">${cur.sfit.total} kort · har ${cur.sfit.have}${price(cur.sfit) ? ` · saknas för ${price(cur.sfit)}` : ''}</span></summary><ul class="bd-list mt-list">${cur.sfit.rows.map(row).join('')}</ul></details>
      ${flex.length ? `<details class="bd-cards"><summary><b>Flexplatser</b> <span class="muted small">kort som en del listor spelar</span></summary><ul class="bd-list mt-list">${flex.map(([n, avg, fr]) => { const k = idx[faceKey(n)]; return `<li><span class="nm" data-popen="${esc(k || n)}">${esc(k || n)}</span><span class="spacer"></span><span class="small muted">${Math.round(fr * 100)} % av listorna${k && free(k) ? ' · <span class="good">du har</span>' : ''}</span></li>`; }).join('')}</ul></details>` : ''}
      <label class="chk small"><input type="checkbox" id="bdSide" ${st.noSide ? '' : 'checked'}> Ta med sidoleken</label>
      <div class="bd-make"><input type="text" id="bdName" maxlength="80" value="${esc(st.name || cur.a.name)}" aria-label="Lekens namn"><button class="btn primary" id="bdMake">Skapa leken</button>${f.need && S.v3 ? '<button class="btn" id="bdWish">♥ Saknade till önskelistan</button>' : ''}</div>
    </div>`;
  }
  $('#app').innerHTML = `${head}
    <div class="card bd-step"><div class="row"><h2 style="margin:0"><span class="step">1</span> Välj lek ur metan</h2><span class="spacer"></span>
      <div class="seg small" id="mtSort"><button data-ms="have" class="${st.mSort !== 'meta' ? 'on' : ''}">Mest jag har</button><button data-ms="meta" class="${st.mSort === 'meta' ? 'on' : ''}">Mest spelad</button></div></div>
      <p class="small muted">De vanligaste Modern-lekarna på turneringar de ${esc(m.period)}, enligt MTGTop8 (uppdaterat ${esc(m.updated)}). Basländer räknas inte, och inte heller kort i ihopbyggda lekar.</p>
      <div class="bd-cmds">${(st.mAll || sorted.length <= 8 ? sorted : sorted.slice(0, 8).concat(cur && sorted.indexOf(cur) >= 8 ? [cur] : [])).map(x => `<button class="bd-cmd ${st.arch === x.a.name ? 'on' : ''}" data-arch="${esc(x.a.name)}">${cropOf(metaFace(x.a)) ? `<span class="bd-art" style="background-image:url('${esc(cropOf(metaFace(x.a))).replace(/'/g, '%27')}')"></span>` : ''}<span class="bd-txt"><b class="notranslate">${esc(x.a.name)}</b><span class="small muted">har ${x.fit.haveNB} av ${x.fit.totalNB} kort${price(x.fit) ? ' · ' + price(x.fit) : ''}</span><span class="small muted">${x.a.share} % av metan · ${GROUP_SV[x.a.group] || ''}</span></span></button>`).join('')}</div>
      ${!st.mAll && sorted.length > 8 ? `<p style="margin:.6rem 0 0"><button class="btn small" id="mtAll">Visa alla ${sorted.length} lekar</button></p>` : ''}
    </div>
    ${plan}`;
  bindFmt(st);
  if ($('#mtAll')) $('#mtAll').onclick = () => { st.mAll = true; render(); };
  $('#mtSort').onclick = e => { const b = e.target.closest('[data-ms]'); if (b) { st.mSort = b.dataset.ms; render(); } };
  $$('[data-arch]').forEach(b => b.onclick = () => {
    st.arch = b.dataset.arch; st.name = ''; render();
    if (matchMedia('(max-width: 900px)').matches) $('#bdPlan')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  });
  if (!cur) return;
  $('#bdPlan').onclick = e => { const o = e.target.closest('[data-popen]'); if (o) cardModal(o.dataset.popen); };
  $('#bdPlan .bd-cards').ontoggle = e => { st.openCards = e.target.open; };
  $('#bdName').oninput = e => { st.name = e.target.value; };
  $('#bdSide').onchange = e => { st.noSide = !e.target.checked; };
  if ($('#bdWish')) $('#bdWish').onclick = async () => {
    $('#bdWish').disabled = true;
    const need = [...cur.fit.rows, ...(st.noSide ? [] : cur.sfit.rows)].filter(r => r.need && !BASICS.has(r.name) && !(r.owned >= r.q));
    try { for (const r of need) await addToWishlist(r.name, r.q, true); toast(`♥ ${need.length} kort på önskelistan`); }
    catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
    $('#bdWish').disabled = false;
  };
  $('#bdMake').onclick = async () => {
    $('#bdMake').disabled = true;
    try {
      const d = await api('/api/decks', { method: 'POST', body: { name: $('#bdName').value.trim() || cur.a.name, format: 'modern' } });
      d.cards = [...cur.fit.rows.map(r => ({ name: r.name, qty: r.q, board: 'main' })), ...(st.noSide ? [] : cur.sfit.rows.map(r => ({ name: r.name, qty: r.q, board: 'side' })))];
      await api('/api/decks/' + d.id, { method: 'PUT', body: d });
      S.decks.unshift(d); postActivity('deck', `byggde en ny lek ur samlingen: ${d.name}`, 'deck-' + d.id); viewBuild.st = null;
      location.hash = '#/lek/' + d.id;
    } catch (err) { $('#bdMake').disabled = false; toast('Kunde inte skapa: ' + err.message, 4000); }
  };
}

// Förbättra-fliken för Modern: jämför leken med den arketyp den liknar mest
async function drawMetaPlan(deck, box) {
  let m;
  try { m = await modernMeta(); } catch (e) { box.innerHTML = `<h2>Jämför med metan</h2><p class="muted small">${esc(e.message)}</p>`; return; }
  if (!box.isConnected) return;
  const mine = {};
  for (const c of deck.cards) if (c.board === 'main') mine[faceKey(c.name)] = (mine[faceKey(c.name)] || 0) + c.qty;
  const sim = list => { let o = 0, t = 0; for (const [n, q] of list) if (!BASICS.has(n)) { t += q; o += Math.min(q, mine[faceKey(n)] || 0); } return t ? o / t : 0; };
  const ranked = m.archetypes.map(a => { const list = metaList(a); return { a, list, s: sim(list) }; }).sort((x, y) => y.s - x.s);
  drawMetaPlan.pick ||= {};
  const cur = ranked.find(x => x.a.name === drawMetaPlan.pick[deck.id]) || ranked[0];
  if (!cur) { box.innerHTML = '<h2>Jämför med metan</h2><p class="muted small">Ingen metadata än.</p>'; return; }
  const want = cur.list.map(([n, q]) => ({ n, q, have: mine[faceKey(n)] || 0 })).filter(r => r.q > r.have && !BASICS.has(r.n));
  const unk = want.map(r => r.n).filter(n => !S.cards[n] && !S.notFound.has(n));
  if (unk.length && !drawMetaPlan.loading) { drawMetaPlan.loading = true; ensureCards(unk).catch(() => {}).finally(() => { drawMetaPlan.loading = false; if (box.isConnected) drawMetaPlan(deck, box); }); }
  const inMeta = new Set(cur.a.main.map(r => faceKey(r[0])));
  const odd = Object.keys(mine).filter(k => !inMeta.has(k) && !BASICS.has(deck.cards.find(c => faceKey(c.name) === k)?.name)).map(k => deck.cards.find(c => faceKey(c.name) === k).name);
  const idx = colIndex(), fracOf = n => cur.a.main.find(r => faceKey(r[0]) === faceKey(n))?.[2] || 0;
  box.innerHTML = `<h2>Jämför med metan</h2>
    <p class="small">${cur.s >= .3 ? 'Liknar mest' : 'Liknar ingen vanlig lek särskilt mycket. Närmast är'} <b class="notranslate">${esc(cur.a.name)}</b>: ${Math.round(cur.s * 100)} % av korten är desamma. Den är ${cur.a.share} % av metan.</p>
    <label class="small">Jämför med <select id="mtPick">${ranked.slice(0, 12).map(x => `<option class="notranslate" value="${esc(x.a.name)}" ${x === cur ? 'selected' : ''}>${esc(x.a.name)} (${Math.round(x.s * 100)} %)</option>`).join('')}</select></label>
    ${want.length ? `<h3>Spelas i metan men inte hos dig</h3><table class="small"><tbody>${want.map((r, i) => { const k = idx[faceKey(r.n)], fr = k ? free(k, deck) : 0; return `<tr${i >= 10 && !drawMetaPlan.all ? ' hidden' : ''}><td><span data-img="${esc(S.cards[k || r.n]?.image || scryImg(r.n))}">${esc(r.n)}</span><div class="muted">${r.q} st i ${Math.round(fracOf(r.n) * 100)} % av listorna${r.have ? `, du har ${r.have}` : ''}</div></td><td class="num">${fr ? '<span class="pill good">har</span>' : S.cards[r.n]?.eur != null ? krE(S.cards[r.n].eur * (r.q - r.have)) : ''}</td><td class="num">${fr ? `<button class="btn small" data-gadd="${esc(k)}">+ Lägg till</button>` : ''}</td></tr>`; }).join('')}</tbody></table>${want.length > 10 && !drawMetaPlan.all ? `<button class="btn small" id="mtMore">Visa alla ${want.length}</button>` : ''}` : '<p class="good small">Du har alla kort som listorna brukar spela.</p>'}
    ${odd.length ? `<h3>Ovanliga val</h3><p class="small muted nohelp">Kort i din lek som ingen av listorna för ${esc(cur.a.name)} spelar: ${odd.map(esc).join(', ')}.</p>` : ''}
    <p class="small muted nohelp">Från MTGTop8, turneringar de ${esc(m.period)} (uppdaterat ${esc(m.updated)}). <a href="${esc(cur.a.url)}" target="_blank" rel="noopener">Se listorna</a></p>`;
  if ($('#mtMore', box)) $('#mtMore', box).onclick = () => { drawMetaPlan.all = true; drawMetaPlan(deck, box); };
  $('#mtPick', box).onchange = e => { drawMetaPlan.pick[deck.id] = e.target.value; drawMetaPlan(deck, box); };
}

function viewBuild() {
  setNav('lekar');
  const st = viewBuild.st || (viewBuild.st = {});
  const names = Object.keys(S.collection);
  if (names.some(n => !S.cards[n] && !S.notFound.has(n)) && !viewBuild.loading) {
    viewBuild.loading = true;
    $('#app').innerHTML = '<div class="card empty">Läser in din samling…</div>';
    ensureCards(names).catch(e => toast(e.message)).finally(() => { viewBuild.loading = false; render(); });
    return;
  }
  if (st.fmt === 'modern') return viewBuildModern(st);
  // hur många lediga kort i samlingen som passar varje befälhavare (färgidentitet och lagligt i Commander)
  const fitCount = cmd => { const id = S.cards[cmd]?.color_identity || []; return names.filter(n => n !== cmd && !BASICS.has(n) && free(n) > 0 && S.cards[n]?.legalities?.commander === 'legal' && (S.cards[n].color_identity || []).every(x => id.includes(x))).length; };
  const options = names.filter(n => canCommand(S.cards[n]) && !/Background/.test(S.cards[n].type_line) && free(n) > 0).map(n => ({ n, fit: fitCount(n) })).sort((a, b) => b.fit - a.fit || a.n.localeCompare(b.n)).map(x => x.n);
  const fitOf = Object.fromEntries(options.map(n => [n, fitCount(n)]));
  const p = st.plan;
  const counts = p ? roleCounts({ cards: planDeckCards(p) }) : null;
  const missVal = p ? p.missing.reduce((a, n) => a + (S.cards[n]?.eur || 0), 0) : 0;
  const art = n => (S.cards[n]?.image || '').replace('/normal/', '/art_crop/');
  // korten i förslaget, grupperade på typ, med ✕ för att ta bort
  const cardRow = (n, buy) => `<li><span class="nm" data-popen="${esc(n)}" data-img="${esc(buy ? S.cards[n]?.image || scryImg(n) : ownImg(n))}">${esc(n)}</span>${buy ? `<span class="muted small">${krE(S.cards[n]?.eur)}</span>` : ''}<button class="icon-btn" data-bx="${esc(n)}" title="Ta bort ur förslaget" aria-label="Ta bort ${esc(n)}">✕</button></li>`;
  const byType = (list, buy) => {
    const g = {}; for (const n of list) (g[mainType(S.cards[n])] ||= []).push(n);
    return [...TYPE_ORDER, 'Other'].filter(t => g[t]).map(t => `<h4>${esc(TYPE_SV[t] || t)} <span class="muted">${g[t].length}</span></h4><ul class="bd-list">${g[t].sort((a, b) => a.localeCompare(b)).map(n => cardRow(n, buy)).join('')}</ul>`).join('');
  };
  const own = p ? p.spells.length + p.lands.length : 0, total = p ? 1 + own + p.missing.length + p.nb : 0;
  $('#app').innerHTML = `<div class="row"><a href="#/lekar" class="icon-btn dh-back" aria-label="Tillbaka">←</a><h1>Bygg från samlingen</h1></div>${fmtSeg(st)}
    <p class="muted small">Välj en befälhavare, så föreslår Manakeep en Commander-lek av kort du redan har lediga.</p>
    <div class="card bd-step"><h2><span class="step">1</span> Välj befälhavare</h2>
      <div class="add-bar" id="bdCmd"></div>
      ${options.length ? `<p class="small muted" style="margin:.6rem 0 .3rem">Befälhavare du har lediga – flest passande kort först:</p>
        <div class="bd-cmds">${options.slice(0, 60).map(n => `<button class="bd-cmd ${st.cmd === n ? 'on' : ''}" data-bcmd="${esc(n)}" title="${fitOf[n]} lediga kort i samlingen passar">${art(n) ? `<span class="bd-art" style="background-image:url('${esc(art(n)).replace(/'/g, '%27')}')"></span>` : ''}<span class="bd-txt"><b>${esc(n)}</b><span class="small muted">${fitOf[n]} kort passar</span></span></button>`).join('')}</div>`
        : '<p class="small muted">Du har ingen ledig befälhavare i samlingen. Sök fram vilken befälhavare som helst ovan – du behöver inte äga den.</p>'}
      <p class="muted small" style="margin-bottom:0">Kort i ihopbyggda lekar räknas inte som lediga.</p>
    </div>
    ${st.busy ? `<div class="card bd-step" id="bdBusy"><h2><span class="step">2</span> Förslaget</h2><p class="muted small">Hämtar populära kort för ${esc(st.cmd || '')} från EDHREC…</p>${skel('Bygger leken…', 6)}</div>` : ''}
    ${p && !st.busy ? `<div class="card bd-step bd-plan" id="bdPlan">
      ${art(p.cmd) ? `<div class="bd-banner" style="background-image:url('${esc(art(p.cmd)).replace(/'/g, '%27')}')"><span>${esc(p.cmd)}</span></div>` : ''}
      <h2><span class="step">2</span> Förslaget</h2>
      <div class="stats s3"><div class="stat"><b>${own + 1}</b><span>från samlingen</span></div><div class="stat"><b>${p.missing.length}</b><span>att skaffa${p.missing.length ? ` · ${krE(missVal)}` : ''}</span></div><div class="stat"><b>${p.nb}</b><span>basländer</span></div></div>
      <label class="chk small"><input type="checkbox" id="bdBuy" ${st.noBuy ? '' : 'checked'}> Fyll ut med populära kort jag inte har</label>
      ${p.gap ? `<p class="warn small">${p.gap} platser är tomma (leken har ${total} av 100 kort). Lägg till fler ur samlingen nedan, eller fyll på i leken efteråt.</p>` : ''}
      ${p.usedEdh ? '' : '<p class="warn small">EDHREC har ingen sida för den här befälhavaren, så valet bygger bara på rollerna.</p>'}
      <div class="bd-roles">${Object.entries(ROLE_TARGET).map(([k, t]) => `<div class="bd-role"><span>${k}</span><div class="ownbar"><div style="width:${Math.min(100, counts[k] / t[1] * 100)}%;${counts[k] < t[0] ? 'background:var(--warn)' : ''}"></div></div><b class="${counts[k] < t[0] ? 'warn' : 'good'}">${counts[k]}</b><span class="muted small">${t[0]}–${t[1]}</span></div>`).join('')}</div>
      <details class="bd-cards" ${st.openCards ? 'open' : ''}><summary><b>Visa korten</b> <span class="muted small">– tryck ✕ för att byta ut ett kort</span></summary>
        <h3>Från samlingen <span class="muted small">${own}</span></h3>${byType([...p.spells, ...p.lands]) || '<p class="muted small">–</p>'}
        ${p.missing.length ? `<h3>Att skaffa <span class="muted small">${p.missing.length} · ${krE(missVal)}</span></h3><p class="small muted">Populära kort för ${esc(p.cmd)} som du inte har lediga. De hamnar under Köpa i leken.</p>${byType(p.missing, true)}` : ''}
        <h3>Basländer <span class="muted small">${p.nb}</span></h3><p class="small">${Object.entries(p.basics).map(([n, q]) => `${q} ${esc(n)}`).join(' · ') || '–'}</p>
        ${(st.exclude?.size || 0) + (st.force?.size || 0) ? `<p class="small"><button class="btn small" id="bdReset">Ångra mina ändringar (${st.exclude.size + (st.force?.size || 0)})</button></p>` : ''}
      </details>
      <div class="bd-make"><input type="text" id="bdName" maxlength="80" value="${esc(st.name || p.cmd)}" aria-label="Lekens namn"><button class="btn primary" id="bdMake">Skapa leken</button></div>
    </div>` : ''}
    ${p && !st.busy ? poolHtml(p, st) : ''}`;
  bindFmt(st);
  // bygger om förslaget direkt när man ändrar något
  const rebuild = () => { st.plan = buildPlan(st.cmd, st.edh, st); render(); };
  const toggle = n => {
    st.exclude ||= new Set(); st.force ||= new Set();
    const inPlan = [...st.plan.spells, ...st.plan.lands, ...st.plan.missing].includes(n);
    if (inPlan) { st.exclude.add(n); st.force.delete(n); } else { st.exclude.delete(n); st.force.add(n); }
    rebuild();
  };
  if ($('#bdPlan')) {
    $('#bdPlan').onclick = e => {
      const x = e.target.closest('[data-bx]'); if (x) { st.openCards = true; return toggle(x.dataset.bx); }
      const o = e.target.closest('[data-popen]'); if (o) return cardModal(o.dataset.popen);
      if (e.target.id === 'bdReset') { st.exclude = new Set(); st.force = new Set(); rebuild(); }
    };
    $('.bd-cards').ontoggle = e => { st.openCards = e.target.open; };
    $('#bdBuy').onchange = e => { st.noBuy = !e.target.checked; rebuild(); };
    $('#bdName').oninput = e => { st.name = e.target.value; };
  }
  if ($('#poolBox')) $('#poolBox').onclick = e => {
    const t = e.target.closest('[data-pool]'); if (t) { st.poolAll = t.dataset.pool === 'alla'; return render(); }
    const g = e.target.closest('[data-ptog]'); if (g) return toggle(g.dataset.ptog);
    const o = e.target.closest('[data-popen]'); if (o) cardModal(o.dataset.popen);
  };
  const choose = async name => {
    st.cmd = name; st.busy = true; st.plan = null; st.exclude = new Set(); st.force = new Set(); st.name = ''; render();
    if (matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => $('#bdBusy')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
    try {
      await ensureCards([name]);
      if (!S.cards[name]) throw new Error('Hittar inte kortet');
      const edh = await edhrecFor([name]).catch(() => null);
      const pop = (edh?.lists || []).flatMap(l => l.cards.map(c => c.name));
      await ensureCards(pop.filter(n => !BASICS.has(n))).catch(() => {});
      st.edh = edh; st.plan = buildPlan(name, edh, st);
    } catch (e) { toast(e.message, 4000); }
    st.busy = false; render();
    if (st.plan && matchMedia('(max-width: 900px)').matches) $('#bdPlan')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };
  addCardUI($('#bdCmd'), choose, 'Sök befälhavare…');
  $$('[data-bcmd]').forEach(b => b.onclick = () => choose(b.dataset.bcmd));
  if ($('#bdMake')) $('#bdMake').onclick = async () => {
    $('#bdMake').disabled = true;
    try {
      const d = await api('/api/decks', { method: 'POST', body: { name: $('#bdName').value.trim() || p.cmd, format: 'commander' } });
      d.cards = planDeckCards(p);
      await api('/api/decks/' + d.id, { method: 'PUT', body: d });
      S.decks.unshift(d); postActivity('deck', `byggde en ny lek ur samlingen: ${d.name}`, 'deck-' + d.id); viewBuild.st = null;
      location.hash = '#/lek/' + d.id;
    } catch (e) { $('#bdMake').disabled = false; toast('Kunde inte skapa: ' + e.message, 4000); }
  };
}

// ---------- samlingens värde över tid ----------
const todayStr = () => localDay();
async function valueSnapshot() {
  if (!S.v7 || S.offline || valueSnapshot.busy || valueSnapshot.done === todayStr()) return;
  valueSnapshot.busy = true;
  try {
    if (!S.valueLog) { S.valueLog = await api('/api/value-log'); if (location.hash.startsWith('#/samling')) render(); }
    const names = Object.keys(S.collection);
    if (names.length && !S.valueLog.some(x => x.day === todayStr())) {
      await ensureCards(names, true); // färska priser en gång per dygn
      const eurOf = Object.fromEntries(names.filter(n => S.cards[n]?.eur != null).map(n => [n, S.cards[n].eur]));
      const prices = Object.fromEntries(Object.entries(eurOf).filter(([, v]) => v >= .5).sort((a, b) => b[1] - a[1]).slice(0, 300));
      const row = await api('/api/value-log', { method: 'PUT', body: { value_eur: names.reduce((a, n) => a + colValue(n), 0), cards: names.reduce((a, n) => a + S.collection[n], 0), prices } });
      S.valueLog.unshift(row);
      if (location.hash.startsWith('#/samling')) render();
    }
    valueSnapshot.done = todayStr();
  } catch { valueSnapshot.done = todayStr(); } finally { valueSnapshot.busy = false; }
}
function lineChart(pts, title) {
  const W = 420, H = 170, pad = 8, base = H - 20;
  const vals = pts.map(p => p.v), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const X = i => pad + (W - pad * 2) * (pts.length > 1 ? i / (pts.length - 1) : .5), Y = v => 22 + (base - 30) * (1 - (v - lo) / span);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  const step = (W - pad * 2) / Math.max(1, pts.length - 1), last = pts[pts.length - 1];
  return `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" role="img"><line class="axis" x1="0" x2="${W}" y1="${base}" y2="${base}"></line>
    <path class="line" d="${line}"></path><circle class="dot" cx="${X(pts.length - 1)}" cy="${Y(last.v)}" r="4"></circle>
    ${pts.map((p, i) => `<g data-tip="${esc(title(p))}"><rect class="hit" x="${X(i) - step / 2}" y="0" width="${step}" height="${base}"></rect></g>`).join('')}
    <text x="0" y="${H - 5}">${esc(pts[0].day)}</text><text x="${W}" y="${H - 5}" text-anchor="end">${esc(last.day)}</text></svg><div class="tip" hidden></div></div>`;
}
// störst prisändring per kort mellan senaste mätningen och den som ligger närmast 30 dagar bakåt
function priceMoves(log, days = 30) {
  if (!log || log.length < 2) return [];
  const now = log[0], cut = Date.parse(now.day) - days * 864e5;
  const then = log.find(x => Date.parse(x.day) <= cut) || log[log.length - 1];
  return Object.keys(now.prices || {}).filter(n => then.prices?.[n] != null && then.prices[n] !== now.prices[n])
    .map(n => ({ name: n, from: then.prices[n], to: now.prices[n], diff: now.prices[n] - then.prices[n], since: then.day }));
}
function valueCard() {
  if (!S.v7) return '';
  const log = S.valueLog;
  if (!log) return '<div class="card"><h2>Värdeutveckling</h2><p class="muted small">Hämtar…</p></div>';
  if (log.length < 2) return '<div class="card"><h2>Värdeutveckling</h2><p class="small">Värdet sparas en gång per dygn. Kurvan visas när det finns två mätningar.</p></div>';
  const per = valueCard.per || 30, cut = Date.parse(log[0].day) - per * 864e5;
  const inPer = per >= 365 ? log.slice(0, 365) : log.filter(x => Date.parse(x.day) >= cut);
  const asc = (inPer.length >= 2 ? inPer : log.slice(0, 2)).slice().reverse(), pts = asc.map(x => ({ day: x.day, v: x.value_eur, cards: x.cards }));
  const diff = pts[pts.length - 1].v - pts[0].v, moves = priceMoves(log, per);
  // prisändring på kort som fanns med i båda mätningarna (utan nya kort)
  const priceDiff = moves.reduce((a, m) => a + m.diff * (S.collection[m.name] || 1), 0);
  const inDeck = new Set(S.decks.flatMap(dk => dk.cards.filter(c => c.board !== 'maybe').map(c => c.name)));
  const tradeIdeas = moves.filter(m => m.diff > 0 && S.collection[m.name] && !inDeck.has(m.name) && !(S.trade[m.name] > 0) && m.to >= m.from * 1.2 && sek(m.diff) >= 10)
    .sort((a, b) => b.diff - a.diff).slice(0, 5);
  const up = moves.filter(m => m.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 5), down = moves.filter(m => m.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 5);
  const row = m => `<tr><td>${esc(m.name)}</td><td class="num muted">${krE(m.from)} → ${krE(m.to)}</td><td class="num ${m.diff > 0 ? 'good' : 'warn'}">${m.diff > 0 ? '+' : '−'}${krE(Math.abs(m.diff))}</td><td class="num muted">${m.from ? (m.diff > 0 ? '+' : '') + Math.round(m.diff / m.from * 100) + ' %' : ''}</td></tr>`;
  return `<div class="card" id="valCard"><div class="row"><h2 style="margin:0">Värdeutveckling</h2><span class="spacer"></span>
      <div class="seg small" id="valPer">${[[7, 'Vecka'], [30, 'Månad'], [365, 'År']].map(([k, l]) => `<button data-per="${k}" class="${per === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <p class="small"><b>${diff >= 0 ? '+' : '−'}${krE(Math.abs(diff))}</b> sedan ${esc(pts[0].day)}${moves.length ? ` · varav prisändringar <b class="${priceDiff >= 0 ? 'good' : 'warn'}">${priceDiff >= 0 ? '+' : '−'}${krE(Math.abs(priceDiff))}</b>` : ''}</p>
    ${lineChart(pts, p => `${p.day}: ${krE(p.v)}, ${p.cards} kort`)}
    <p class="muted small">Kurvan stiger också när du lägger till kort. "Prisändringar" räknar bara kort du hade vid båda mätningarna.</p>
    ${tradeIdeas.length ? `<h3>Bra att byta bort</h3><p class="muted small">Har stigit mycket och sitter inte i någon lek.</p><table class="small"><tbody>${tradeIdeas.map(m => `<tr><td>${esc(m.name)}</td><td class="num good">+${Math.round(m.diff / m.from * 100)} %</td><td class="num">${krE(m.to)}</td>${S.cloud ? `<td class="num"><button class="btn small" data-totrade="${esc(m.name)}">Till byte</button></td>` : ''}</tr>`).join('')}</tbody></table>` : ''}
    ${up.length ? `<h3>Mest upp sedan ${esc(up[0].since)}</h3><table class="small"><tbody>${up.map(row).join('')}</tbody></table>` : ''}
    ${down.length ? `<h3>Mest ner sedan ${esc(down[0].since)}</h3><table class="small"><tbody>${down.map(row).join('')}</tbody></table>` : ''}
    <details class="small"><summary>Visa som tabell</summary><table><tbody>${asc.slice().reverse().slice(0, 60).map(x => `<tr><td>${esc(x.day)}</td><td class="num">${krE(x.value_eur)}</td><td class="num muted">${x.cards} kort</td></tr>`).join('')}</tbody></table></details></div>`;
}

// ---------- topplista ----------
function leaderboard(rows) {
  const people = {}, decks = {};
  const add = (o, g) => { o.n++; if (g.result === 'win') o.win++; };
  for (const g of rows) {
    const p = people[g.player] = people[g.player] || { name: g.player, n: 0, win: 0, decks: {} };
    add(p, g);
    add(p.decks[g.deck_name] = p.decks[g.deck_name] || { name: g.deck_name, n: 0, win: 0 }, g);
    add(decks[g.player + '|' + g.deck_name] = decks[g.player + '|' + g.deck_name] || { player: g.player, name: g.deck_name, n: 0, win: 0 }, g);
  }
  const pct = x => x.n ? x.win / x.n : 0;
  const list = Object.values(people).map(p => ({ ...p, pct: pct(p), best: Object.values(p.decks).sort((a, b) => b.win - a.win || pct(b) - pct(a))[0] })).sort((a, b) => b.win - a.win || b.pct - a.pct);
  // vem mot vem: matcher där motståndarens namn står i Mot-fältet
  const names = list.map(p => p.name), vs = [];
  const has = (text, name) => (text || '').toLowerCase().split(/[,;&]| och | mot /).some(t => t.trim() === name.toLowerCase() || t.trim().startsWith(name.toLowerCase() + ' '));
  for (const a of names) for (const b of names) {
    if (a >= b) continue;
    const r = { a, b, n: 0, wa: 0, wb: 0 };
    for (const g of rows) {
      if (g.player === a && has(g.opponents, b)) { r.n++; if (g.result === 'win') r.wa++; }
      if (g.player === b && has(g.opponents, a) && g.result === 'win') r.wb++;
    }
    if (r.n) vs.push(r);
  }
  return { list, decks: Object.values(decks).map(d => ({ ...d, pct: pct(d) })).sort((a, b) => b.pct - a.pct || b.n - a.n), vs };
}
function tabLeader(el) {
  const shareBox = `<label class="small row"><input type="checkbox" id="shareGames" ${S.profile.share ? 'checked' : ''}> Visa mina matcher i topplistan</label>
    <p class="muted small">Andra ser resultat, lek, datum och vilka du mötte, men inte dina anteckningar. ${S.profile.name ? '' : 'Sätt ditt namn under <a href="#/profil">Profil</a> först.'}</p>`;
  const draw = all => {
    // säsonger: kvartal. Pågående först, sedan de som har matcher, sist Alla
    const cur = seasonOf(localDay());
    const seasons = [...new Set([cur, ...all.map(g => seasonOf(g.played_on))])].sort().reverse();
    const sel = tabLeader.season || cur;
    const rows = sel === 'alla' ? all : all.filter(g => seasonOf(g.played_on) === sel);
    const t = leaderboard(rows);
    const past = seasons.filter(k => k < cur).map(k => ({ k, top: leaderboard(all.filter(g => seasonOf(g.played_on) === k)).list[0] })).filter(x => x.top);
    const rec = S.v15 ? groupRecords(all) : [];
    // kompisar i spelgruppen som inte delar sina matcher syns inte – säg det, i stället för att listan ser tom ut
    const shown = new Set(all.map(g => (g.player || '').toLowerCase()));
    const hidden = [...new Map((S.groups || []).flatMap(gr => gr.members || []).filter(m => !m.me && m.name && !shown.has(m.name.toLowerCase())).map(m => [m.id, m.name])).values()];
    const andList = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' och ' + a[a.length - 1] : a[0];
    const hiddenNote = hidden.length ? `<p class="small next" style="margin:.6rem 0"><span>👥 <b class="notranslate">${esc(andList(hidden))}</b> ${hidden.length > 1 ? 'syns inte här än. De behöver slå på' : 'syns inte här än. Hen behöver slå på'} <b>Visa mina matcher i topplistan</b> här på sin egen topplista. Matcher man loggar syns bara för en själv tills man gör det.</span></p>` : '';
    el.innerHTML = `${!S.profile.share ? `<div class="next" style="margin-bottom:.8rem"><span>Du syns inte i topplistan. Slå på <b>Visa mina matcher i topplistan</b> så räknas dina matcher med.</span></div>` : ''}<div class="row small" style="margin-bottom:.6rem;flex-wrap:wrap"><span class="muted">Säsong</span><div class="seg" id="seasonSeg">${seasons.slice(0, 6).map(k => `<button data-season="${k}" class="${sel === k ? 'on' : ''}">${esc(seasonName(k))}${k === cur ? ' (nu)' : ''}</button>`).join('')}<button data-season="alla" class="${sel === 'alla' ? 'on' : ''}">Alla</button></div></div>
      <div class="grid cols-2"><div class="grid" style="align-content:start">
      <div class="card"><h2>Topplista${sel === 'alla' ? '' : ' · ' + esc(seasonName(sel))}</h2>${sel === cur ? `<p class="muted small">Säsongen pågår till ${['', '31 mars', '30 juni', '30 september', '31 december'][+cur.slice(-1)]}. Flest segrar vinner.</p>` : ''}${t.list.length ? `<div class="table-scroll"><table><thead><tr><th>#</th><th>Spelare</th><th class="num">Vinster</th><th class="num">Matcher</th><th class="num">Andel</th><th>Bästa lek</th></tr></thead><tbody>
        ${t.list.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b></td><td class="num">${p.win}</td><td class="num">${p.n}</td><td class="num">${Math.round(p.pct * 100)} %</td><td class="small">${esc(p.best?.name || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Ingen delar sina matcher än.</p>'}
        ${hiddenNote}${shareBox}</div>
      ${t.vs.length ? `<div class="card"><h2>Vem mot vem</h2><table class="small"><tbody>${t.vs.map(v => `<tr><td>${esc(v.a)}</td><td class="num"><b>${v.wa}–${v.wb}</b></td><td>${esc(v.b)}</td></tr>`).join('')}</tbody></table>
        <p class="muted small">Räknas när namnet står i Mot-fältet, som i delade matcher.</p></div>` : ''}</div>
      <div class="card" style="align-self:start"><h2>Bästa lekar</h2>${t.decks.length ? `<div class="table-scroll"><table><thead><tr><th>Lek</th><th>Spelare</th><th class="num">V/M</th><th class="num">Andel</th></tr></thead><tbody>
        ${t.decks.slice(0, 15).map(d => `<tr><td>${esc(d.name)}</td><td class="small">${esc(d.player)}</td><td class="num">${d.win}/${d.n}</td><td class="num">${Math.round(d.pct * 100)} %</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Inga matcher än.</p>'}</div></div>
      <div class="grid cols-2" style="margin-top:1rem">
        <div class="grid" style="align-content:start">
          ${past.length ? `<div class="card"><h2>Säsongsvinnare</h2><table class="small"><tbody>${past.map(x => `<tr><td>${esc(seasonName(x.k))}</td><td>🏆 <b>${esc(x.top.name)}</b></td><td class="num muted">${x.top.win} segrar</td></tr>`).join('')}</tbody></table></div>` : ''}
          ${rec.length ? `<div class="card"><h2>Spelgruppens rekord</h2><table class="small records"><tbody>${rec.map(([ic, what, who, val, when]) => `<tr><td>${ic}</td><td>${esc(what)}</td><td><b>${esc(who)}</b><div class="muted">${esc(val)}${when ? ' · ' + esc(when) : ''}</div></td></tr>`).join('')}</tbody></table><p class="muted small">Genom alla säsonger, bland dem som delar sina matcher. Matchlängd finns för matcher spelade med livräknaren.</p></div>` : ''}
        </div>
        ${badgesCard(all)}
      </div>`;
    $('#seasonSeg').onclick = e => { const b = e.target.closest('[data-season]'); if (!b) return; tabLeader.season = b.dataset.season; draw(all); };
    $('#shareGames').onchange = async e => {
      if (!S.profile.name) { e.target.checked = false; return toast('Sätt ditt namn under Profil först', 3500); }
      try { await api('/api/profile', { method: 'PUT', body: { name: S.profile.name, share: e.target.checked } }); S.profile.share = e.target.checked; render(); }
      catch (err) { e.target.checked = !e.target.checked; toast('Kunde inte spara: ' + err.message, 4000); }
    };
  };
  el.innerHTML = skel('Hämtar…');
  api('/api/leaderboard').then(rows => { if (el.isConnected) draw(rows); }).catch(e => { if (el.isConnected) el.innerHTML = `<div class="card empty">Kunde inte hämta: ${esc(e.message)}</div>`; });
}

// ---------- push-notiser (v16) ----------
function pushSend(kind, args = {}, to = []) {
  if (!S.cloud || !S.v16 || S.offline) return;
  api('/api/push', { method: 'POST', body: { kind, args, to } }).catch(() => {});
}
const PUSH_KINDS = [['event', 'Nya spelkvällar i spelgruppen'], ['tour', 'Inbjudningar till turneringar'], ['booking', 'Bokningar av kort och svar på dina'], ['feed', 'Allt i aktivitetsflödet (nya lekar, segrar i rad, märken)']];
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
// notiserna hör till kontot: stäng av dem på den här enheten när man loggar ut
async function pushStop() {
  const sub = await pushSub(); if (!sub) return;
  await api('/api/push-sub', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {});
  try { await sub.unsubscribe(); localStorage.removeItem('lv-push-prefs'); } catch {}
}
async function pushSub() { try { const r = await navigator.serviceWorker.getRegistration(); return r ? await r.pushManager.getSubscription() : null; } catch { return null; } }
async function renderPush(box) {
  if (!box) return;
  if (!pushOk()) {
    box.innerHTML = isIos() && !standalone()
      ? '<p class="small">På iPhone fungerar notiser när Manakeep ligger på hemskärmen: tryck på <b>Dela</b> i Safari och välj <b>Lägg till på hemskärmen</b>. Öppna sedan Manakeep därifrån och kom tillbaka hit.</p>'
      : '<p class="small muted">Den här webbläsaren kan inte ta emot notiser.</p>';
    return;
  }
  if (Notification.permission === 'denied') { box.innerHTML = '<p class="small warn">Notiser är blockerade för Manakeep. Tillåt dem i webbläsarens eller telefonens inställningar och ladda om sidan.</p>'; return; }
  const sub = await pushSub();
  if (!sub) {
    box.innerHTML = `<p class="small">Få en notis på den här enheten när något händer i spelgruppen, även när appen är stängd.</p><button class="btn primary" id="pushOn">🔔 Slå på notiser</button>`;
    $('#pushOn', box).onclick = async () => {
      $('#pushOn', box).disabled = true;
      try {
        if (await Notification.requestPermission() !== 'granted') { renderPush(box); return; }
        const reg = await navigator.serviceWorker.ready;
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(window.LV_CONFIG.VAPID_PUBLIC) });
        const j = s.toJSON(), prefs = { event: true, tour: true, booking: true, feed: false };
        await api('/api/push-sub', { method: 'PUT', body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, prefs } });
        try { localStorage.setItem('lv-push-prefs', JSON.stringify(prefs)); } catch {}
        toast('Notiserna är påslagna'); renderPush(box);
      } catch (err) { toast('Kunde inte slå på notiser: ' + err.message, 5000); renderPush(box); }
    };
    return;
  }
  let prefs = null;
  try { prefs = JSON.parse(localStorage.getItem('lv-push-prefs') || 'null'); } catch {}
  if (!prefs) { prefs = (await api('/api/push-sub?endpoint=' + encodeURIComponent(sub.endpoint)).catch(() => null))?.prefs || { event: true, tour: true, booking: true, feed: false }; }
  box.innerHTML = `<p class="small good">✓ Notiser är på för den här enheten.</p>
    ${PUSH_KINDS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-pp="${k}" ${prefs[k] ? 'checked' : ''}> ${l}</label>`).join('')}
    <div class="row" style="margin-top:.5rem"><button class="btn small" id="pushTest">Skicka en testnotis</button><span class="spacer"></span><button class="btn small" id="pushOff">Stäng av på den här enheten</button></div>`;
  box.onchange = async e => {
    if (!e.target.matches('[data-pp]')) return;
    prefs = { ...prefs, [e.target.dataset.pp]: e.target.checked };
    const j = sub.toJSON();
    try { await api('/api/push-sub', { method: 'PUT', body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, prefs } }); localStorage.setItem('lv-push-prefs', JSON.stringify(prefs)); }
    catch (err) { e.target.checked = !e.target.checked; toast('Kunde inte spara: ' + err.message, 4000); }
  };
  $('#pushTest', box).onclick = async () => {
    try { const r = await api('/api/push', { method: 'POST', body: { kind: 'test' } }); toast(r?.sent ? 'Testnotisen är skickad' : 'Ingen notis skickades – prova att stänga av och slå på igen', 4000); }
    catch (err) { toast('Kunde inte skicka: ' + err.message, 5000); }
  };
  $('#pushOff', box).onclick = async () => {
    try { await api('/api/push-sub', { method: 'DELETE', body: { endpoint: sub.endpoint } }); } catch {}
    try { await sub.unsubscribe(); localStorage.removeItem('lv-push-prefs'); } catch {}
    toast('Notiserna är avstängda på den här enheten'); renderPush(box);
  };
}

// ---------- gemenskap: aktivitetsflöde, märken, rekord och säsonger (v15) ----------
function postActivity(kind, text, key) {
  if (!S.cloud || !S.v15 || S.offline || S.profile?.activity === false) return;
  api('/api/activity', { method: 'POST', body: { kind, text, key } }).then(r => { if (!/^quiz-/.test(key)) S.activity = null; if (r && kind !== 'cards' && !/^quiz-/.test(key)) pushSend('feed', { text }); }).catch(() => {});
}
// segrar i rad just nu (nyaste först)
const winStreak = games => { const l = games.slice().sort((a, b) => b.played_on.localeCompare(a.played_on) || String(b.created || '').localeCompare(String(a.created || ''))); let n = 0; while (l[n]?.result === 'win') n++; return { n, from: l[n - 1]?.played_on }; };
const bestStreak = games => { const l = games.slice().sort((a, b) => a.played_on.localeCompare(b.played_on) || String(a.created || '').localeCompare(String(b.created || ''))); let best = 0, run = 0, end = ''; for (const g of l) { run = g.result === 'win' ? run + 1 : 0; if (run > best) { best = run; end = g.played_on; } } return { n: best, end }; };
function afterGameSaved(g) {
  nemesisBeaten(g);
  const s = winStreak(S.games);
  if (s.n >= 3) postActivity('streak', `har vunnit ${s.n} matcher i rad 🔥`, 'streak-' + s.from);
  checkBadges();
}
function cardsAdded(n) {
  if (!(n > 0)) return;
  const day = localDay();
  let c = { day, n: 0 };
  try { const o = JSON.parse(localStorage.getItem('lv-cards-day') || 'null'); if (o?.day === day) c = o; } catch {}
  const before = c.n; c.n += n;
  try { localStorage.setItem('lv-cards-day', JSON.stringify(c)); } catch {}
  // en rad per dag som uppdateras; skickas när det blivit minst 5 och sedan vid var tionde
  if (c.n >= 5 && (before < 5 || Math.floor(c.n / 10) > Math.floor(before / 10))) postActivity('cards', `la till ${c.n} kort i samlingen`, 'cards-' + day);
}

// märken: räknas fram ur matcher, lekar och samling. games: true = går att räkna ur topplistans rader (för andra i gruppen)
const BADGES = [
  { id: 'first', icon: '🏆', name: 'Första segern', desc: 'Vinn en match', games: true, ok: x => x.wins >= 1 },
  { id: 'm10', icon: '🎲', name: '10 matcher', desc: 'Spela 10 matcher', games: true, ok: x => x.n >= 10 },
  { id: 'm50', icon: '🎲', name: '50 matcher', desc: 'Spela 50 matcher', games: true, ok: x => x.n >= 50 },
  { id: 'm100', icon: '🎲', name: '100 matcher', desc: 'Spela 100 matcher', games: true, ok: x => x.n >= 100 },
  { id: 'w10', icon: '⭐', name: '10 segrar', desc: 'Vinn 10 matcher', games: true, ok: x => x.wins >= 10 },
  { id: 'w25', icon: '⭐', name: '25 segrar', desc: 'Vinn 25 matcher', games: true, ok: x => x.wins >= 25 },
  { id: 'w50', icon: '🌟', name: '50 segrar', desc: 'Vinn 50 matcher', games: true, ok: x => x.wins >= 50 },
  { id: 's3', icon: '🔥', name: 'Het', desc: 'Vinn 3 matcher i rad', games: true, ok: x => x.streak >= 3 },
  { id: 's5', icon: '🔥', name: 'Brinner', desc: 'Vinn 5 matcher i rad', games: true, ok: x => x.streak >= 5 },
  { id: 'd5', icon: '🎨', name: 'Mångsidig', desc: 'Vinn med 5 olika lekar', games: true, ok: x => x.winDecks >= 5 },
  { id: 'big', icon: '👑', name: 'Kung av bordet', desc: 'Vinn mot minst 4 andra', games: true, ok: x => x.bigWin },
  { id: 'night', icon: '🌙', name: 'Maratonkväll', desc: 'Spela 5 matcher samma dag', games: true, ok: x => x.maxDay >= 5 },
  { id: 'tour', icon: '🥇', name: 'Turneringsvinnare', desc: 'Vinn en match i en turnering', ok: x => x.tourWin },
  { id: 'c500', icon: '📚', name: 'Samlare', desc: '500 kort i samlingen', ok: x => x.cards >= 500 },
  { id: 'c2000', icon: '📚', name: 'Arkivarie', desc: '2 000 kort i samlingen', ok: x => x.cards >= 2000 },
  { id: 'v1k', icon: '💰', name: 'Värdefull', desc: 'Samlingen är värd 1 000 kr', ok: x => x.value >= 1000 },
  { id: 'v10k', icon: '💎', name: 'Skattkammare', desc: 'Samlingen är värd 10 000 kr', ok: x => x.value >= 10000 },
  { id: 'b5', icon: '🧱', name: 'Byggare', desc: '5 ihopbyggda lekar', ok: x => x.built >= 5 },
  { id: 'wubrg', icon: '🌈', name: 'Regnbåge', desc: 'En lek med alla fem färger', ok: x => x.rainbow },
  { id: 'budget', icon: '🪙', name: 'Snålvarg', desc: 'Vinn med en lek värd under 300 kr', ok: x => x.budgetWin },
  { id: 'mvp1', icon: '⭐', name: 'Bordets stjärna', desc: 'Röstas fram för matchens snyggaste spel', ok: x => x.mvp >= 1 },
  { id: 'mvp5', icon: '🌠', name: 'Showman', desc: 'Matchens snyggaste spel 5 gånger', ok: x => x.mvp >= 5 },
];
function gameStats(games) {
  const wins = games.filter(g => g.result === 'win'), days = {};
  for (const g of games) days[g.played_on] = (days[g.played_on] || 0) + 1;
  return { n: games.length, wins: wins.length, streak: bestStreak(games).n, winDecks: new Set(wins.map(g => g.deck_id || g.deck_name)).size,
    bigWin: wins.some(g => g.players >= 5), maxDay: Math.max(0, ...Object.values(days)) };
}
function myBadgeStats() {
  const x = gameStats(S.games);
  x.tourWin = S.games.some(g => g.result === 'win' && /^tur-/.test(g.match_id || ''));
  const names = Object.keys(S.collection);
  x.cards = names.reduce((a, n) => a + S.collection[n], 0);
  x.value = sek(names.reduce((a, n) => a + colValue(n), 0));
  x.built = S.decks.filter(dk => dk.built).length;
  x.rainbow = S.decks.some(dk => new Set(dk.cards.filter(c => c.board !== 'maybe').flatMap(c => S.cards[c.name]?.color_identity || [])).size === 5);
  x.mvp = S.games.filter(g => g.details?.mvpMe).length;
  x.budgetWin = S.games.some(g => g.result === 'win' && (dk => dk && dk.cards.length >= 40 && sek(deckValue(dk)) < 300)(S.decks.find(dk => dk.id === g.deck_id)));
  return x;
}
// nya märken: visas en gång och läggs i gruppens flöde
function checkBadges() {
  if (!S.decks || !Object.keys(S.cards).length) return [];
  const x = myBadgeStats(), have = BADGES.filter(b => b.ok(x));
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem('lv-badges-seen') || 'null'); } catch {}
  const fresh = seen ? have.filter(b => !seen.includes(b.id)) : [];
  try { localStorage.setItem('lv-badges-seen', JSON.stringify(have.map(b => b.id))); } catch {}
  for (const b of fresh) { toast(`${b.icon} Nytt märke: ${b.name}`, 4000); postActivity('badge', `fick märket ${b.icon} ${b.name}`, 'badge-' + b.id); }
  return have;
}

// säsonger = kvartal
const seasonOf = day => { const y = day.slice(0, 4), q = Math.floor((+day.slice(5, 7) - 1) / 3) + 1; return `${y}-Q${q}`; };
const seasonName = k => `${['', 'Vinter–vår', 'Vår–sommar', 'Sommar–höst', 'Höst–vinter'][+k.slice(-1)]} ${k.slice(0, 4)}`;

// gruppens rekord ur topplistans rader
function groupRecords(rows) {
  const by = {}; for (const g of rows) (by[g.player] ||= []).push(g);
  const rec = [];
  const streaks = Object.entries(by).map(([p, l]) => ({ p, ...bestStreak(l) })).sort((a, b) => b.n - a.n);
  if (streaks[0]?.n >= 2) rec.push(['🔥', 'Flest segrar i rad', `${streaks[0].p}`, `${streaks[0].n} i rad`, streaks[0].end]);
  const timed = rows.filter(g => g.details?.min > 0);
  if (timed.length) {
    const long = timed.reduce((a, g) => g.details.min > a.details.min ? g : a);
    rec.push(['⏳', 'Längsta match', long.player, `${long.details.min} min`, long.played_on]);
    const wins = timed.filter(g => g.result === 'win');
    if (wins.length) { const fast = wins.reduce((a, g) => g.details.min < a.details.min ? g : a); rec.push(['⚡', 'Snabbaste seger', fast.player, `${fast.details.min} min`, fast.played_on]); }
  }
  const day = {}; for (const g of rows) { const k = g.player + '|' + g.played_on; day[k] = (day[k] || 0) + 1; }
  const md = Object.entries(day).sort((a, b) => b[1] - a[1])[0];
  if (md && md[1] >= 3) rec.push(['🌙', 'Flest matcher på en dag', md[0].split('|')[0], `${md[1]} matcher`, md[0].split('|')[1]]);
  const dk = {}; for (const g of rows) { const k = g.player + '|' + g.deck_name; (dk[k] ||= { n: 0, w: 0 }); dk[k].n++; if (g.result === 'win') dk[k].w++; }
  const most = Object.entries(dk).sort((a, b) => b[1].n - a[1].n)[0];
  if (most) rec.push(['🃏', 'Mest spelade lek', most[0].split('|')[0], `${most[0].split('|')[1]} · ${most[1].n} matcher`, '']);
  const bestW = Object.entries(dk).filter(([, v]) => v.n >= 5).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n)[0];
  if (bestW) rec.push(['🎯', 'Bästa lek (minst 5 matcher)', bestW[0].split('|')[0], `${bestW[0].split('|')[1]} · ${Math.round(bestW[1].w / bestW[1].n * 100)} %`, '']);
  const pl = Object.entries(by).map(([p, l]) => ({ p, n: l.length })).sort((a, b) => b.n - a.n)[0];
  if (pl) rec.push(['🎲', 'Flest matcher totalt', pl.p, `${pl.n} matcher`, '']);
  const wd = Object.entries(by).map(([p, l]) => ({ p, n: new Set(l.filter(g => g.result === 'win').map(g => g.deck_name)).size })).sort((a, b) => b.n - a.n)[0];
  if (wd?.n >= 2) rec.push(['🎨', 'Vunnit med flest lekar', wd.p, `${wd.n} olika lekar`, '']);
  return rec;
}
const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 60 ? `${Math.max(1, m)} min sedan` : m < 1440 ? `${Math.round(m / 60)} tim sedan` : m < 2880 ? 'i går' : new Date(t).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }); };
function tabActivity(el) {
  if (!S.v15) { el.innerHTML = ''; return; }
  const draw = () => {
    const nameOf = id => id === S.profile?.id ? 'Du' : S.users?.find(u => u.id === id)?.name || 'Någon';
    const list = S.activity || [];
    el.innerHTML = `<div class="card"><div class="row"><h2 style="margin:0">Aktivitet</h2><span class="spacer"></span>
        <label class="small"><input type="checkbox" id="shareAct" ${S.profile.activity !== false ? 'checked' : ''}> Dela min aktivitet</label></div>
      ${list.length ? `<ul class="feed">${list.slice(0, 30).map(a => `<li><span class="feed-ic">${(/^quiz-/.test(a.key || '') ? '🎯' : /^mvp-/.test(a.key || '') ? '⭐' : /^nem-/.test(a.key || '') ? '😈' : '') || { deck: '🛠', streak: '🔥', cards: '📦', badge: '🏅', win: '🏆' }[a.kind] || '•'}</span><span><b>${esc(nameOf(a.owner))}</b> ${esc(a.text)}</span><span class="spacer"></span><span class="muted small">${esc(ago(a.created))}</span></li>`).join('')}</ul>`
        : '<p class="muted small">Här syns när någon i spelgruppen bygger en lek, vinner flera i rad, lägger in kort eller får ett märke.</p>'}
      <p class="muted small">Bara spelgruppen ser flödet. Stänger du av delningen syns inget nytt från dig.</p></div>`;
    $('#shareAct', el).onchange = async e => {
      try { await api('/api/profile', { method: 'PUT', body: { name: S.profile.name, activity: e.target.checked } }); S.profile.activity = e.target.checked; toast(e.target.checked ? 'Din aktivitet syns för spelgruppen' : 'Din aktivitet delas inte längre'); }
      catch (err) { e.target.checked = !e.target.checked; toast('Kunde inte spara: ' + err.message, 4000); }
    };
  };
  if (S.activity) draw(); else { el.innerHTML = '<div class="card"><h2>Aktivitet</h2><p class="muted">Hämtar…</p></div>'; }
  api('/api/activity').then(r => { S.activity = r || []; if (el.isConnected) draw(); }).catch(() => { S.activity = []; if (el.isConnected) draw(); });
}
function badgesCard(rows) {
  const mine = new Set(checkBadges().map(b => b.id));
  const by = {}; for (const g of rows || []) (by[g.player] ||= []).push(g);
  const others = Object.entries(by).filter(([p]) => p !== S.profile?.name).map(([p, l]) => { const x = gameStats(l); return { p, b: BADGES.filter(b => b.games && b.ok(x)) }; }).filter(o => o.b.length).sort((a, b) => b.b.length - a.b.length);
  return `<div class="card"><h2>Märken</h2>
    <p class="small">Du har <b>${mine.size}</b> av ${BADGES.length}.</p>
    <div class="badges">${BADGES.map(b => `<div class="badge-tile ${mine.has(b.id) ? 'got' : ''}" title="${esc(b.desc)}"><span class="badge-ic">${b.icon}</span><b>${esc(b.name)}</b><span class="muted small">${esc(b.desc)}</span></div>`).join('')}</div>
    ${others.length ? `<h3>Spelgruppen</h3><table class="small"><tbody>${others.map(o => `<tr><td>${esc(o.p)}</td><td>${o.b.map(b => `<span title="${esc(b.name)}">${b.icon}</span>`).join(' ')}</td><td class="num muted">${o.b.length}</td></tr>`).join('')}</tbody></table>
      <p class="muted small">Andras märken räknas ur matcherna de delar i topplistan.</p>` : ''}</div>`;
}

// ---------- spelkväll ----------
const evDate = o => new Date(o).toLocaleString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
async function loadEvents(force) {
  if (!S.cloud || !S.v7) { S.events = []; return; }
  if (S.events && !force) return;
  S.events = await api('/api/events').catch(() => S.events || []);
}
const eventsSeenAt = () => { try { return +localStorage.getItem('lv-event-seen') || 0; } catch { return 0; } };
function markEventsSeen() {
  const t = Math.max(Date.now(), ...(S.events || []).map(e => Date.parse(e.updated) || 0));
  try { localStorage.setItem('lv-event-seen', String(t)); } catch {}
}
const eventActive = e => [...e.options, e.chosen].filter(Boolean).some(o => Date.parse(o) > Date.now() - 864e5);
// bord med 3–4 spelare (5 om det bara är fem), lekar med närmast samma bracket tillsammans
function podsOf(list) {
  const n = list.length;
  const threes = n <= 5 ? 0 : (4 - n % 4) % 4;
  const sizes = n <= 5 ? (n ? [n] : []) : [...Array((n - 3 * threes) / 4).fill(4), ...Array(threes).fill(3)];
  const sorted = list.slice().sort((a, b) => (a.bracket ?? 2.5) - (b.bracket ?? 2.5) || a.name.localeCompare(b.name));
  return sizes.map(k => sorted.splice(0, k));
}
function eventHtml(e) {
  const mine = e.replies.find(r => r.mine), goers = o => e.replies.filter(r => r.dates.includes(o));
  const replies = e.chosen ? goers(e.chosen) : e.replies.filter(r => r.dates.length);
  return `<div class="card" data-ev="${esc(e.id)}"><div class="row"><h2 style="margin:0">${esc(e.title)}</h2><span class="spacer"></span>${e.mine ? '<button class="icon-btn" data-evdel title="Ta bort">✕</button>' : ''}</div>
    <p class="muted small">${esc(e.ownerName)} bjuder in${e.place ? ` · ${esc(e.place)}` : ''}</p>
    ${e.note ? `<p class="small">${esc(e.note)}</p>` : ''}
    ${e.chosen ? `<p><span class="pill good">Bestämt</span> <b>${esc(evDate(e.chosen))}</b></p>` : ''}
    <table class="small"><tbody>${e.options.map(o => `<tr><td style="width:1.6rem"><input type="checkbox" data-evdate="${esc(o)}" aria-label="Jag kan ${esc(evDate(o))}" ${mine?.dates.includes(o) ? 'checked' : ''}></td>
      <td><b>${esc(evDate(o))}</b><div class="muted">${goers(o).map(r => esc(r.name)).join(', ') || 'Ingen än'}</div></td>
      <td class="num">${goers(o).length}</td>${e.mine ? `<td class="num"><button class="btn small" data-evpick="${esc(o)}">${e.chosen === o ? 'Valt' : 'Välj'}</button></td>` : ''}</tr>`).join('')}</tbody></table>
    <p><label class="small">Min lek<br><select data-evdeck style="width:100%"><option value="">Vet inte än</option>${S.decks.map(d => `<option value="${d.id}" ${mine?.deck_name === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label></p>
    ${replies.some(r => r.deck_name) ? `<p class="small muted">${replies.filter(r => r.deck_name).map(r => `${esc(r.name)}: ${esc(r.deck_name)}${r.bracket ? ` (bracket ${r.bracket})` : ''}`).join(' · ')}</p>` : ''}
    ${e.mine && e.chosen ? `<button class="btn small" data-evpods>${e.pods.length ? 'Dela in borden igen' : 'Dela in bord'}</button>` : ''}
    ${e.pods.length ? `<h3>Bord</h3><div class="grid cols-2">${e.pods.map((p, i) => `<div><b>Bord ${i + 1}</b><ul class="small" style="margin:.2rem 0;padding-left:1.1rem">${p.map(x => `<li>${esc(x.name)}${x.deck ? ` – ${esc(x.deck)}` : ''}${x.bracket ? ` (${x.bracket})` : ''}</li>`).join('')}</ul></div>`).join('')}</div>` : ''}</div>`;
}
function tabEvents(el) {
  if (!S.events) { el.innerHTML = skel('Hämtar…'); loadEvents(true).then(() => el.isConnected && render()); return; }
  markEventsSeen(); updateBell();
  const list = S.events.filter(eventActive);
  el.innerHTML = `<div class="grid cols-2"><div class="grid" style="align-content:start">${list.map(eventHtml).join('') || '<div class="card empty">Inga spelkvällar planerade.</div>'}</div>
    <div class="card" style="align-self:start"><h2>Ny spelkväll</h2>
      <p><input type="text" id="evTitle" maxlength="80" placeholder="T.ex. Commander hos Jonte" style="width:100%"></p>
      <p><input type="text" id="evPlace" maxlength="120" placeholder="Plats (valfritt)" style="width:100%"></p>
      <p class="small muted" style="margin-bottom:.2rem">Föreslå upp till tre tider:</p>
      ${[0, 1, 2].map(() => '<p style="margin:.2rem 0"><input type="datetime-local" data-evopt style="width:100%"></p>').join('')}
      <p><input type="text" id="evNote" maxlength="500" placeholder="Meddelande (valfritt)" style="width:100%"></p>
      <p class="row"><span class="spacer"></span><button class="btn primary" id="evNew">Bjud in</button></p>
      <p class="muted small">Alla inloggade ser spelkvällen. Klockan visar den för dem.</p></div></div>`;
  const reload = async () => { await loadEvents(true); render(); };
  const reply = async (e, patch) => {
    const mine = e.replies.find(r => r.mine);
    try {
      await api(`/api/events/${e.id}/reply`, { method: 'PUT', body: { dates: mine?.dates || [], deck_name: mine?.deck_name || '', bracket: mine?.bracket ?? null, ...patch } });
    } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
    reload();
  };
  const evOf = t => S.events.find(x => x.id === t.closest('[data-ev]')?.dataset.ev);
  el.addEventListener('change', async ev => {
    const e = evOf(ev.target); if (!e) return;
    if (ev.target.matches('[data-evdate]')) {
      const mine = e.replies.find(r => r.mine), o = ev.target.dataset.evdate;
      const dates = (mine?.dates || []).filter(x => x !== o);
      if (ev.target.checked) dates.push(o);
      reply(e, { dates });
    }
    if (ev.target.matches('[data-evdeck]')) {
      const d = S.decks.find(x => x.id === ev.target.value);
      if (!d) return reply(e, { deck_name: '', bracket: null });
      await ensureCards(d.cards.map(c => c.name)).catch(() => {});
      reply(e, { deck_name: d.name, bracket: d.format === 'commander' ? bracketInfo(d).b : null });
    }
  });
  el.addEventListener('click', async ev => {
    const t = ev.target;
    if (t.id === 'evNew') {
      const title = $('#evTitle').value.trim(), options = $$('[data-evopt]').map(i => i.value).filter(Boolean);
      if (!title) return toast('Skriv en rubrik');
      if (!options.length) return toast('Föreslå minst en tid');
      if (!S.profile.name) return toast('Sätt ditt namn under Profil först', 3500);
      try { await api('/api/events', { method: 'POST', body: { title, place: $('#evPlace').value.trim(), note: $('#evNote').value.trim(), options: [...new Set(options)] } }); toast('Spelkvällen är skapad'); pushSend('event', { title }); reload(); }
      catch (err) { toast('Kunde inte skapa: ' + err.message, 4000); }
      return;
    }
    const e = evOf(t); if (!e) return;
    const put = async body => { try { await api('/api/events/' + e.id, { method: 'PUT', body }); } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); } reload(); };
    if (t.closest('[data-evdel]')) { if (confirm('Ta bort spelkvällen?')) { await api('/api/events/' + e.id, { method: 'DELETE' }).catch(err => toast(err.message)); reload(); } return; }
    const p = t.closest('[data-evpick]');
    if (p) return put({ chosen: e.chosen === p.dataset.evpick ? '' : p.dataset.evpick, pods: [] });
    if (t.closest('[data-evpods]')) {
      const list = e.replies.filter(r => r.dates.includes(e.chosen));
      if (!list.length) return toast('Ingen har svarat ja på den tiden');
      put({ pods: podsOf(list).map(p => p.map(r => ({ name: r.name, deck: r.deck_name, bracket: r.bracket }))) });
    }
  });
}
// Spelgrupp: hantering, flöde, spelkvällar och topplistan på samma sida
function viewGroup() {
  setNav('kompisar');
  if (S.v11 && !S.groups) { $('#app').innerHTML = `<div class="row"><h1>Community</h1></div>${friendTabs('grupp')}<div class="card">${skel('Laddar spelgrupper…', 4)}</div>`; loadGroups().then(() => { if (/^#\/(kompisar|matcher\/(grupp|topplista|spelkvall))/.test(location.hash)) render(); }, () => { S.groups = []; render(); }); return; }
  if (S.v11 && !S.groups.length) {
    $('#app').innerHTML = `<div class="row"><h1>Community</h1></div>${friendTabs('grupp')}
      <div class="card" style="margin-top:1rem"><h2>Spela med kompisarna</h2>
        <p>I en spelgrupp ser ni varandras publika lekar och kort till byte, planerar spelkvällar, delar livräknaren och tävlar i topplistan.</p>
        <p class="small muted">Inget av ditt syns för någon annan förrän du är med i en spelgrupp.</p></div>
      <div class="card grp-manage"><div id="groups">${skel('Laddar spelgrupper…', 2)}</div></div>`;
    renderGroups();
    return;
  }
  $('#app').innerHTML = `<div class="row"><h1>Community</h1></div>${friendTabs('grupp')}${S.v11 ? `<details class="card grp-manage"><summary><b>👥 Dina spelgrupper</b> <span class="small muted">– skapa, gå med, bjud in</span></summary>
    <p class="small muted">Dina publika lekar, bytesbörsen, ditt namn, spelkvällar, topplistan och bytesförslag syns bara för dem du delar en spelgrupp med. Bjud in någon genom att skicka spelgruppens länk${S.v12 ? '. Den som inte har konto kan skapa ett direkt med länken eller koden' : ' eller kod'}.</p>
    <div id="groups">${skel('Laddar spelgrupper…', 2)}</div></details>` : ''}${S.v15 ? '<div id="grpA" style="margin-bottom:1rem"></div>' : ''}<h2>Spelkvällar</h2><div id="grpE"></div><h2 style="margin-top:1.5rem">Topplista</h2><div id="grpL"></div>`;
  if (S.v15) tabActivity($('#grpA'));
  if ($('#groups')) renderGroups();
  tabEvents($('#grpE')); tabLeader($('#grpL'));
}
function viewTourPage() {
  setNav('matcher');
  $('#app').innerHTML = `<div class="row"><h1>Spela</h1></div>${gameTabs('turnering')}<div id="grp" style="margin-top:1rem"></div>`;
  tabTour($('#grp'));
}
// ---------- Community: inlägg, kortsök, spelarsök och event utanför den egna gruppen ----------
const POST_KINDS = { post: ['💬', 'Inlägg'], wanted: ['🔎', 'Söker'], offer: ['⇄', 'Erbjuder'], event: ['📅', 'Event'] };
async function loadPosts(force) {
  if (!S.cloud || !S.v20) { S.posts = []; return; }
  if (S.posts && !force && Date.now() - loadPosts.at < 60000) return;
  const r = await api('/api/posts').catch(() => ({ posts: [], admin: false }));
  S.posts = r.posts || []; S.postAdmin = !!r.admin; loadPosts.at = Date.now();
}
const fmtWhen = t => new Date(t).toLocaleString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function postHtml(p) {
  const [ic, lbl] = POST_KINDS[p.kind] || POST_KINDS.post;
  const myTrade = p.card && S.trade[p.card], myNeed = p.card && S.decks.filter(d => missingCards(d).some(m => m.name === p.card)).map(d => d.name);
  return `<article class="card post" data-id="${esc(p.id)}">
    <div class="row small"><span class="pill k-${p.kind}">${ic} ${lbl}</span><a href="#/community/spelare/${esc(p.owner)}" class="notranslate"><b>${esc(p.ownerName)}</b></a><span class="muted">${ago(p.created)}${p.edited ? ' · ändrat' : ''}</span><span class="spacer"></span>
      ${p.mine ? '<button class="icon-btn" data-pedit title="Ändra" aria-label="Ändra">✎</button>' : ''}${p.mine || S.postAdmin ? '<button class="icon-btn" data-pdel title="Ta bort" aria-label="Ta bort">✕</button>' : ''}</div>
    ${p.kind === 'event' && p.event_at ? `<div class="post-ev"><b>${fmtWhen(p.event_at)}</b>${p.place ? ` · ${esc(p.place)}` : ''}</div>` : ''}
    ${p.card ? `<div class="post-card"><span class="chip notranslate" data-img="${esc(S.cards[p.card]?.image || scryImg(p.card))}">${esc(p.card)}</span>
      ${p.kind === 'wanted' && myTrade && !p.mine ? `<span class="small good">Du har ${myTrade} till byte</span>` : ''}
      ${p.kind === 'offer' && myNeed?.length && !p.mine ? `<span class="small good">Saknas i ${esc(myNeed.slice(0, 2).join(', '))}</span>` : ''}
      ${S.cards[p.card]?.eur != null ? `<span class="muted small">ca ${krE(S.cards[p.card].eur)}</span>` : ''}</div>` : ''}
    <div class="post-body">${esc(p.body)}</div>
    ${p.replies.length ? `<ul class="post-replies">${p.replies.map(r => `<li data-rid="${esc(r.id)}"><a href="#/community/spelare/${esc(r.owner)}" class="notranslate"><b>${esc(r.ownerName)}</b></a> <span class="muted small">${ago(r.created)}</span>${r.mine || p.mine || S.postAdmin ? ' <button class="icon-btn" data-rdel title="Ta bort svar" aria-label="Ta bort svar">✕</button>' : ''}<div>${esc(r.body)}</div></li>`).join('')}</ul>` : ''}
    <form class="row post-reply" data-reply><input type="text" maxlength="1000" placeholder="Svara…" aria-label="Svara" style="flex:1"><button class="btn small">Svara</button></form>
  </article>`;
}
function composerHtml(d) {
  const k = d.kind || 'post';
  return `<div class="card composer"><div class="seg" id="pcKind" role="group" aria-label="Typ av inlägg">${Object.entries(POST_KINDS).map(([key, [ic, l]]) => `<button data-k="${key}" class="${key === k ? 'on' : ''}">${ic} ${l}</button>`).join('')}</div>
    ${k === 'wanted' || k === 'offer' ? `<div id="pcCard" style="margin-top:.5rem;position:relative"></div>${d.card ? `<p class="small" style="margin:.3rem 0">Kort: <b class="notranslate">${esc(d.card)}</b> <button class="btn small" id="pcCardX">Ta bort</button></p>` : ''}` : ''}
    ${k === 'event' ? `<div class="row" style="margin-top:.5rem"><label class="small">När <input type="datetime-local" id="pcAt" value="${esc(d.at || '')}"></label><input type="text" id="pcPlace" maxlength="120" placeholder="Var? t.ex. Alara Göteborg" value="${esc(d.place || '')}" style="flex:1"></div>` : ''}
    <textarea id="pcBody" maxlength="2000" style="min-height:80px;margin-top:.5rem;font-family:inherit" placeholder="${k === 'wanted' ? 'Vad söker du? Vad kan du byta med?' : k === 'offer' ? 'Vad har du? Pris eller byte?' : k === 'event' ? 'Vad är det för event? Format, kostnad, anmälan…' : 'Skriv något till alla i Manakeep…'}">${esc(d.body || '')}</textarea>
    <div class="row"><span class="muted small">Syns för alla inloggade i Manakeep.</span><span class="spacer"></span><button class="btn primary" id="pcGo" ${S.profile.name ? '' : 'disabled'}>Publicera</button></div>
    ${S.profile.name ? '' : '<p class="small warn">Sätt ditt namn under <a href="#/profil">Profil</a> för att kunna skriva.</p>'}</div>`;
}
function bindComposer(box) {
  const d = viewCommunity.draft || (viewCommunity.draft = {});
  const keep = () => { d.body = $('#pcBody', box)?.value || ''; if ($('#pcAt', box)) d.at = $('#pcAt', box).value; if ($('#pcPlace', box)) d.place = $('#pcPlace', box).value; };
  $('#pcKind', box).onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; keep(); d.kind = b.dataset.k; render(); };
  if ($('#pcCard', box)) addCardUI($('#pcCard', box), name => { keep(); d.card = name; render(); }, d.card ? 'Byt kort…' : 'Vilket kort? (valfritt)');
  if ($('#pcCardX', box)) $('#pcCardX', box).onclick = () => { keep(); d.card = ''; render(); };
  $('#pcGo', box).onclick = async () => {
    keep();
    const kind = d.kind || 'post';
    if (!d.body.trim()) return $('#pcBody', box).focus();
    if (kind === 'event' && !d.at) return toast('Välj när eventet är', 3000);
    $('#pcGo', box).disabled = true;
    try {
      const p = await api('/api/posts', { method: 'POST', body: { kind, body: d.body, card: kind === 'wanted' || kind === 'offer' ? d.card || '' : '', event_at: d.at, place: d.place } });
      S.posts.unshift({ ...p, mine: true, ownerName: S.profile.name, replies: [] });
      viewCommunity.draft = { kind }; toast('Publicerat'); render();
    } catch (e) { $('#pcGo', box).disabled = false; toast('Kunde inte publicera: ' + e.message, 4500); }
  };
}
function editPostModal(p) {
  openModal(`<div class="row"><h2 style="margin:0">Ändra inlägg</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="Stäng">✕</button></div>
    ${p.kind === 'event' ? `<div class="row"><label class="small">När <input type="datetime-local" id="peAt" value="${p.event_at ? new Date(Date.parse(p.event_at) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}"></label><input type="text" id="pePlace" maxlength="120" value="${esc(p.place || '')}" style="flex:1"></div>` : ''}
    <textarea id="peBody" maxlength="2000" style="min-height:120px;width:100%;font-family:inherit">${esc(p.body)}</textarea>
    <div class="row"><span class="spacer"></span><button class="btn primary" id="peGo">Spara</button></div>`, box => {
    $('#peGo', box).onclick = async () => {
      try {
        const n = await api('/api/posts/' + p.id, { method: 'PUT', body: { kind: p.kind, card: p.card || '', body: $('#peBody', box).value, event_at: $('#peAt', box)?.value || p.event_at, place: $('#pePlace', box)?.value ?? p.place } });
        Object.assign(p, n); closeModal(); render();
      } catch (e) { toast(e.message, 4000); }
    };
  });
}
function bindPosts(box) {
  box.addEventListener('submit', async e => {
    const f = e.target.closest('[data-reply]'); if (!f) return;
    e.preventDefault();
    const inp = $('input', f), body = inp.value.trim(); if (!body) return;
    if (!S.profile.name) return toast('Sätt ditt namn under Profil först', 3500);
    const p = S.posts.find(x => x.id === f.closest('.post').dataset.id);
    inp.disabled = true;
    try { const r = await api(`/api/posts/${p.id}/reply`, { method: 'POST', body: { body } }); p.replies.push({ ...r, mine: true, ownerName: S.profile.name }); render(); }
    catch (err) { inp.disabled = false; toast('Kunde inte svara: ' + err.message, 4000); }
  });
  box.addEventListener('click', async e => {
    const art = e.target.closest('.post'); if (!art) return;
    const p = S.posts.find(x => x.id === art.dataset.id); if (!p) return;
    if (e.target.closest('[data-pedit]')) editPostModal(p);
    if (e.target.closest('[data-pdel]')) {
      if (!confirm(p.mine ? 'Ta bort inlägget?' : `Ta bort inlägget från ${p.ownerName}?`)) return;
      try { await api('/api/posts/' + p.id, { method: 'DELETE' }); S.posts = S.posts.filter(x => x !== p); render(); } catch (err) { toast(err.message, 4000); }
    }
    const rd = e.target.closest('[data-rdel]');
    if (rd) {
      const id = rd.closest('li').dataset.rid;
      if (!confirm('Ta bort svaret?')) return;
      try { await api('/api/replies/' + id, { method: 'DELETE' }); p.replies = p.replies.filter(r => r.id !== id); render(); } catch (err) { toast(err.message, 4000); }
    }
  });
}
const visBox = () => S.v20 ? `<label class="chk small"><input type="checkbox" data-commvis ${S.profile.community ? 'checked' : ''}><span style="flex:1;min-width:12rem">Synas i community – andra ser mig i spelarlistan och kan se mina publika lekar och kort till byte</span></label>` : '';
async function setCommunityVis(on, el) {
  if (on && !S.profile.name) { if (el) el.checked = false; return toast('Sätt ditt namn under Profil först', 3500); }
  try { await api('/api/profile', { method: 'PUT', body: { name: S.profile.name, community: on } }); S.profile.community = on; toast(on ? 'Nu kan andra hitta dig i community' : 'Du syns inte längre i spelarlistan'); }
  catch (err) { if (el) el.checked = !on; toast('Kunde inte spara: ' + err.message, 4000); }
}
document.addEventListener('change', e => { if (e.target.matches('[data-commvis]')) setCommunityVis(e.target.checked, e.target); });

function viewCommunity(sub, arg) {
  setNav('kompisar');
  sub = ['kort', 'spelare', 'event'].includes(sub) ? sub : '';
  if (!S.cloud || !S.v20) { if (!sub) { location.replace('#/kompisar'); return; } }
  $('#app').innerHTML = `<div class="row"><h1>Community</h1><span class="spacer"></span>${sub === '' || sub === 'event' ? '<button class="btn small" id="reload">↻ Uppdatera</button>' : ''}</div>
    ${friendTabs(sub || 'flode')}<div id="cm"></div>`;
  const on = $('#app .tabs a.on'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 16;
  if ($('#reload')) $('#reload').onclick = async () => { await loadPosts(true); render(); };
  const cm = $('#cm');
  if (!S.cloud) { cm.innerHTML = '<div class="card empty">Community finns bara i molnversionen.</div>'; return; }
  if (!S.v20) { cm.innerHTML = '<div class="card empty"><b>Community är på väg.</b><br>Den kommer när databasen är uppdaterad (v20).</div>'; return; }
  if (sub === 'spelare') return arg ? commPlayer(cm, arg) : commPlayers(cm);
  if (sub === 'kort') return commCards(cm);
  if (!S.posts) { cm.innerHTML = skel('Hämtar inlägg…', 3); loadPosts().then(async () => { await ensureCards(S.posts.map(p => p.card).filter(Boolean)).catch(() => {}); if (location.hash.startsWith('#/community')) render(); }); return; }
  const d = viewCommunity.draft || (viewCommunity.draft = {});
  if (sub === 'event') {
    if (!d.kind || d.kind !== 'event') d.kind = 'event';
    const now = Date.now() - 6 * 3600e3;
    const evs = S.posts.filter(p => p.kind === 'event' && p.event_at);
    const up = evs.filter(p => Date.parse(p.event_at) >= now).sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at)), past = evs.filter(p => Date.parse(p.event_at) < now);
    cm.innerHTML = `<div class="grid cols-2"><div>${up.length ? up.map(postHtml).join('') : '<div class="card empty">Inga kommande event. Lägg upp ett, t.ex. en turnering, en draft eller en öppen spelkväll.</div>'}
      ${past.length ? `<details class="card"><summary class="muted">Tidigare event (${past.length})</summary>${past.map(postHtml).join('')}</details>` : ''}</div>
      <div>${composerHtml(d)}</div></div>`;
    bindComposer(cm); bindPosts(cm); return;
  }
  const f = viewCommunity.filter || '', q = (viewCommunity.q || '').toLowerCase();
  const list = S.posts.filter(p => (!f || (f === 'mine' ? p.mine || p.replies.some(r => r.mine) : p.kind === f)) && (!q || [p.body, p.card, p.ownerName, p.place].some(x => String(x || '').toLowerCase().includes(q))));
  cm.innerHTML = `<div class="grid cols-2"><div>
      <div class="row" style="margin-bottom:.6rem;flex-wrap:wrap"><div class="seg" id="pfKind">${[['', 'Alla'], ['wanted', 'Söker'], ['offer', 'Erbjuder'], ['post', 'Inlägg'], ['mine', 'Mina']].map(([k, l]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('')}</div>
        <input type="search" id="pfQ" placeholder="Sök i inlägg och kort…" value="${esc(viewCommunity.q || '')}" style="flex:1;min-width:10rem"></div>
      ${list.length ? list.map(postHtml).join('') : `<div class="card empty">${S.posts.length ? 'Inga inlägg matchar.' : 'Inga inlägg än. Bli först! Fråga efter ett kort, erbjud något till byte eller tipsa om ett event.'}</div>`}</div>
    <div>${composerHtml(d)}<div class="card small muted"><p style="margin-top:0">Community är för alla i Manakeep, inte bara din spelgrupp. Var schysst – inlägg som bryter mot det tas bort.</p>${visBox()}</div></div></div>`;
  $('#pfKind').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; viewCommunity.filter = b.dataset.f; render(); };
  let t; $('#pfQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { viewCommunity.q = e.target.value; render(); const i = $('#pfQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  bindComposer(cm); bindPosts(cm);
}
function commCards(cm) {
  const st = commCards.st || (commCards.st = { q: '', res: null, busy: false });
  if (S.v4 && !S.bookings) loadBookings().then(() => location.hash.startsWith('#/community/kort') && render()).catch(() => {});
  const myB = r => (S.bookings || []).find(b => b.mine && b.seller === r.owner && b.name === r.name && ['requested', 'accepted'].includes(b.status));
  const miss = st.q ? null : [...new Set(S.decks.flatMap(d => missingCards(d).map(m => m.name)))].slice(0, 12);
  cm.innerHTML = `<div class="card"><div id="ccSearch" style="position:relative"></div>
    <p class="small muted">Söker bland korten som andra lagt till byte – i dina spelgrupper och hos alla som valt att synas i community.</p>
    ${miss?.length ? `<p class="small">Saknas i dina lekar: ${miss.map(n => `<button class="chip notranslate" data-ccq="${esc(n)}">${esc(n)}</button>`).join(' ')}</p>` : ''}</div>
    <div id="ccRes">${st.busy ? skel('Söker…', 2) : st.res == null ? '' : st.res.length ? `<div class="card"><h2>${esc(st.q)}</h2><div class="table-scroll"><table><thead><tr><th>Kort</th><th class="num">Antal</th><th>Har</th><th></th></tr></thead><tbody>${st.res.map((r, i) => `<tr>
        <td><span class="notranslate" data-img="${esc(S.cards[r.name]?.image || scryImg(r.name))}">${esc(r.name)}</span><div class="muted small">ca ${krE(S.cards[r.name]?.eur)}</div></td><td class="num">${r.qty}</td>
        <td><a href="#/community/spelare/${esc(r.owner)}" class="notranslate">${esc(r.player)}</a>${r.mate ? ' <span class="pill">din grupp</span>' : ''}</td>
        <td class="num">${S.v4 ? (b => b ? `<span class="pill ${b.status === 'accepted' ? 'good' : ''}">${BOOK_SV[b.status]}</span>` : `<button class="btn small" data-ccbook="${i}">Fråga om byte</button>`)(myB(r)) : ''}</td></tr>`).join('')}</tbody></table></div></div>`
      : `<div class="card empty">Ingen har <b>${esc(st.q)}</b> till byte just nu.<br><button class="btn small" id="ccWant" style="margin-top:.5rem">🔎 Skriv ett Söker-inlägg</button></div>`}</div>`;
  const run = async q => {
    st.q = q; st.busy = true; render();
    try { st.res = await api('/api/community/cards?q=' + encodeURIComponent(q)); await ensureCards([...new Set(st.res.map(r => r.name))]).catch(() => {}); }
    catch (e) { st.res = []; toast(e.message, 4000); }
    st.busy = false; if (location.hash.startsWith('#/community/kort')) render();
  };
  addCardUI($('#ccSearch'), run, st.q ? `Sök igen (nu: ${st.q})` : 'Sök kort, t.ex. Sol Ring…');
  cm.onclick = e => {
    const c = e.target.closest('[data-ccq]'); if (c) return run(c.dataset.ccq);
    const b = e.target.closest('[data-ccbook]');
    if (b) { const r = st.res[+b.dataset.ccbook]; if (!S.bookings) return toast('Hämtar bokningar, försök igen', 2500); bookModal({ owner: r.owner, ownerName: r.player, name: r.name, qty: r.qty }); }
    if (e.target.closest('#ccWant')) { viewCommunity.draft = { kind: 'wanted', card: st.q }; location.hash = '#/community'; }
  };
}
// spelare som själva valt att synas i community: hela listan (50 åt gången) och sök på namn
function commPlayers(cm) {
  const st = commPlayers.st || (commPlayers.st = { q: '', res: null, all: null, more: false, busy: false });
  if (st.all == null && !st.busy) {
    st.busy = true;
    api('/api/community/players').then(r => { st.all = r || []; st.more = st.all.length >= 50; }, e => { st.all = []; toast(e.message, 4000); })
      .finally(() => { st.busy = false; if (location.hash.startsWith('#/community/spelare')) render(); });
  }
  const list = st.q ? st.res : st.all;
  const row = u => `<li><a href="#/community/spelare/${esc(u.user_id)}"><b class="notranslate">${esc(u.name)}</b></a>${u.user_id === S.profile.id ? ' <span class="pill">du</span>' : ''}${u.decks != null ? `<span class="muted small">${u.decks} publika lekar · ${u.trades} kort till byte</span>` : ''}</li>`;
  cm.innerHTML = `<div class="card"><div class="row"><input type="search" id="cpQ" placeholder="Sök spelare på namn…" value="${esc(st.q)}" style="flex:1"><button class="btn primary" id="cpGo">Sök</button>${st.q ? '<button class="btn" id="cpClear">Visa alla</button>' : ''}</div>
      <p class="small muted">Här syns bara de som själva valt att synas i community.</p>${visBox()}</div>
    <div id="cpRes">${list == null ? `<div class="card">${skel('Hämtar spelare…', 3)}</div>`
      : list.length ? `<div class="card">${st.q ? `<p class="small muted" style="margin-top:0">${list.length} träffar på "${esc(st.q)}"</p>` : `<p class="small muted" style="margin-top:0">${list.length}${st.more ? '+' : ''} spelare</p>`}<ul class="cp-list">${list.map(row).join('')}</ul>
        ${!st.q && st.more ? `<button class="btn small" id="cpMore" style="margin-top:.6rem">Visa fler</button>` : ''}</div>`
      : `<div class="card empty">${st.q ? 'Ingen som syns i community heter så.' : 'Ingen har valt att synas i community än.'}</div>`}</div>`;
  const go = async () => {
    const q = $('#cpQ').value.trim();
    if (!q) { st.q = ''; return render(); }
    if (q.length < 2) return toast('Skriv minst 2 tecken', 2500);
    st.q = q;
    try { st.res = await api('/api/community/players?q=' + encodeURIComponent(q)); } catch (e) { st.res = []; toast(e.message, 4000); }
    render();
  };
  $('#cpGo').onclick = go; $('#cpQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  if ($('#cpClear')) $('#cpClear').onclick = () => { st.q = ''; st.res = null; render(); };
  if ($('#cpMore')) $('#cpMore').onclick = async e => {
    e.target.disabled = true;
    try { const r = await api('/api/community/players?offset=' + st.all.length) || []; st.all.push(...r.filter(x => !st.all.some(y => y.user_id === x.user_id))); st.more = r.length >= 50; }
    catch (err) { toast(err.message, 4000); }
    render();
  };
}
function commPlayer(cm, id) {
  const c = commPlayer.cache || (commPlayer.cache = {});
  if (!(id in c)) {
    cm.innerHTML = skel('Hämtar spelaren…', 3);
    api('/api/community/player/' + id).then(async p => {
      c[id] = p;
      if (p) { S.commDecks = S.commDecks || {}; for (const d of p.decks) S.commDecks[d.id] = d; await ensureCards([...p.trades.map(t => t.name), ...p.decks.flatMap(d => d.cards.filter(x => x.board !== 'side' && x.board !== 'maybe').map(x => x.name))]).catch(() => {}); }
      if (location.hash.includes(id)) render();
    }, e => { c[id] = null; toast(e.message, 4000); render(); });
    return;
  }
  const p = c[id];
  if (!p) { cm.innerHTML = '<div class="card empty">Spelaren syns inte i community. <a href="#/community/spelare">Tillbaka</a></div>'; return; }
  if (S.v4 && !S.bookings) loadBookings().then(() => location.hash.includes(id) && render()).catch(() => {});
  const myB = t => (S.bookings || []).find(b => b.mine && b.seller === p.id && b.name === t.name && ['requested', 'accepted'].includes(b.status));
  const need = new Set(S.decks.flatMap(d => missingCards(d).map(m => m.name)));
  const me = p.id === S.profile.id;
  const ui = commPlayer.ui?.id === id ? commPlayer.ui : (commPlayer.ui = { id, f: '', all: false });
  // korten du saknar först, sedan i bokstavsordning
  const trades = p.trades.map((t, i) => ({ ...t, i, need: need.has(t.name) && !me })).sort((a, b) => b.need - a.need || a.name.localeCompare(b.name));
  const nNeed = trades.filter(t => t.need).length, LIM = 24;
  const tradeLi = t => `<li><span class="notranslate cp-tn" data-img="${esc(S.cards[t.name]?.image || scryImg(t.name))}">${t.qty > 1 ? t.qty + ' ' : ''}${esc(t.name)}</span>${t.need ? ' <span class="pill good">du saknar</span>' : ''}<span class="spacer"></span><span class="muted small">${krE(S.cards[t.name]?.eur)}</span>
    ${S.v4 && !me ? (b => b ? ` <span class="pill">${BOOK_SV[b.status]}</span>` : ` <button class="btn small" data-cpbook="${t.i}">Fråga</button>`)(myB(t)) : ''}</li>`;
  const tradeList = () => {
    const f = ui.f.trim().toLowerCase(), hit = f ? trades.filter(t => t.name.toLowerCase().includes(f)) : trades;
    const show = f || ui.all ? hit : hit.slice(0, LIM);
    return hit.length ? `<ul class="cp-trades">${show.map(tradeLi).join('')}</ul>${show.length < hit.length ? `<button class="btn small" id="cpAll" style="margin-top:.6rem">Visa alla ${hit.length} kort</button>` : ''}` : '<p class="muted small">Inget kort matchar.</p>';
  };
  cm.innerHTML = `<div class="row" style="margin:.4rem 0"><a href="#/community/spelare" class="icon-btn dh-back" aria-label="Tillbaka">←</a><h2 style="margin:0" class="notranslate">${esc(p.name)}</h2>${me ? '<span class="pill">du</span>' : ''}</div>
    <h3>Publika lekar</h3>${p.decks.length ? `<div class="deck-grid cp-decks">${p.decks.map(d => { const art = deckArt(d), share = ownedShare(d); return `<a class="card deck-tile" href="#/publik/${d.id}"><div class="art" style="${art ? `background-image:url('${esc(art).replace(/'/g, '%27')}')` : ''}"></div>
        <div class="body"><b>${esc(d.name)}</b><div class="row small" style="margin-top:.3rem"><span class="pill">${FORMAT_SV[d.format]}</span><span class="pill">${deckTotal(d)} kort</span></div>
        ${me ? '' : `<div class="ownbar"><div style="width:${share * 100}%"></div></div><div class="muted small">Du äger ${Math.round(share * 100)} %</div>`}</div></a>`; }).join('')}</div>` : '<p class="muted">Inga publika lekar.</p>'}
    <div class="card" style="margin-top:1rem"><div class="row"><h2 style="margin:0">Till byte <span class="muted small">${p.trades.length} kort${nNeed ? ` · ${nNeed} som du saknar` : ''}</span></h2><span class="spacer"></span>
        ${p.trades.length > 8 ? `<input type="search" id="cpTF" placeholder="Filtrera…" value="${esc(ui.f)}" style="max-width:14rem">` : ''}</div>
      <div id="cpT">${p.trades.length ? tradeList() : '<p class="muted">Inga kort till byte.</p>'}</div></div>`;
  if ($('#cpTF')) $('#cpTF').oninput = e => { ui.f = e.target.value; $('#cpT').innerHTML = tradeList(); };
  $('#cpT').addEventListener('click', e => { if (e.target.id === 'cpAll') { ui.all = true; $('#cpT').innerHTML = tradeList(); } });
  cm.onclick = e => { const b = e.target.closest('[data-cpbook]'); if (!b) return; if (!S.bookings) return toast('Hämtar bokningar, försök igen', 2500); const t = p.trades[+b.dataset.cpbook]; bookModal({ owner: p.id, ownerName: p.name, name: t.name, qty: t.qty }); };
}

const gameTabs = sub => `<div class="tabs">${[['liv', 'Livräknare', '#/liv'], ['', 'Matcher', '#/matcher'], ['turnering', 'Turnering', '#/matcher/turnering']].map(([k, l, href]) => `<a class="${k === sub ? 'on' : ''}" href="${href}">${l}</a>`).join('')}</div>`;
// Community: flödet, spelgruppen, publika lekar, byten och spelare – en flikrad
const friendTabs = sub => {
  const n = S.v4 ? bookingAlerts() : 0, cm = S.cloud && S.v20;
  const top = [...(cm ? [['flode', 'Flöde', '#/community']] : []), ['grupp', 'Spelgrupp', '#/kompisar'], ['lekar', 'Lekar', '#/utforska/lekar'], ['byte', 'Byten' + (n ? ` <span class="badge">${n}</span>` : ''), '#/utforska/byte'], ...(cm ? [['spelare', 'Spelare', '#/community/spelare']] : [])];
  const cur = ['byte', 'kort', 'forslag', 'bokningar'].includes(sub) ? 'byte' : sub === 'event' ? 'flode' : sub;
  const seg = list => `<div class="seg subtabs">${list.map(([k, l, href]) => `<a class="${k === sub ? 'on' : ''}" href="${href}">${l}</a>`).join('')}</div>`;
  const subs = cur === 'byte' ? seg([['byte', 'Bytesbörs', '#/utforska/byte'], ...(cm ? [['kort', 'Sök hos alla', '#/community/kort']] : []), ['forslag', 'Förslag', '#/utforska/forslag'], ...(S.v4 ? [['bokningar', 'Bokningar' + (n ? ` <span class="badge">${n}</span>` : ''), '#/utforska/bokningar']] : [])])
    : cur === 'flode' ? seg([['flode', 'Alla inlägg', '#/community'], ['event', 'Event', '#/community/event']]) : '';
  return `<div class="tabs">${top.map(([k, l, href]) => `<a class="${k === cur ? 'on' : ''}" href="${href}">${l}</a>`).join('')}</div>${subs}`;
};

function render() {
  const h = location.hash.slice(1) || '/';
  const scroll = scrollY;
  let m;
  if (!h.startsWith('/liv')) { document.body.classList.remove('life-on'); wakeLock(false); }
  if (h.startsWith('/liv')) viewLife((h.match(/^\/liv\/([A-Z0-9]{6})$/) || [])[1]);
  else if (h.startsWith('/onskelista')) viewWishlist();
  else if ((m = h.match(/^\/lek\/([\w-]+)/))) { if (render.deck !== m[1]) { render.deck = m[1]; S.tab = 'lista'; tabBuy.sel = null; } viewDeck(m[1]); }
  else if ((m = h.match(/^\/publik\/([\w-]+)/))) viewPublicDeck(m[1]);
  else if ((m = h.match(/^\/jamfor\/([\w-]+)\/([\w-]+)/))) viewCompare(m[1], m[2]);
  else if (h.startsWith('/utforska')) viewExplore(h.split('/')[2]);
  else if (h.startsWith('/kompisar')) viewGroup();
  else if (h.startsWith('/community')) viewCommunity(h.split('/')[2], h.split('/')[3]);
  else if (h.startsWith('/matcher')) viewGames(h.split('/')[2], h.split('/')[3]);
  else if (h.startsWith('/bygg')) viewBuild();
  else if (h.startsWith('/regler')) lazyView('rules', () => typeof viewRules === 'function', () => viewRules(h.split('/')[2]), 'regler');
  else if (h.startsWith('/draft')) { location.replace('#/matcher/turnering'); return; }
  else if ((m = h.match(/^\/gruppkod\/([\w-]{4,20})$/))) viewJoinLink(decodeURIComponent(m[1]));
  else if (h.startsWith('/samling')) viewCollection();
  else if (h.startsWith('/quiz')) { location.replace('#/samling'); return; }
  else if ((m = h.match(/^\/set(?:\/([\w-]{2,8}))?\/?$/))) { const code = m[1] || ''; lazyView('sets', () => typeof viewSets === 'function', () => viewSets(code), 'set'); }
  else if (h.startsWith('/installningar') || h.startsWith('/profil')) viewSettings();
  else if (h.startsWith('/om')) viewAbout();
  else if (h.startsWith('/lekar')) viewDecks();
  else viewHome();
  if (render.last === h) scrollTo(0, scroll); else scrollTo(0, 0);
  render.last = h;
}
addEventListener('hashchange', () => { $('#preview').hidden = true; if (!$('#modal').hidden) closeModal(); render(); });
