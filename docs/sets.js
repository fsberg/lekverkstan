// Manakeep – Set: alla set och korten i dem, direkt från Scryfall (gratis, tillåter anrop från webbläsaren)
'use strict';

const SET_TYPES = {
  vanliga: ['expansion', 'core', 'masters', 'draft_innovation', 'starter', 'funny'],
  commander: ['commander'],
};
const SET_HIDE = new Set(['token', 'memorabilia', 'minigame', 'alchemy', 'vanguard', 'treasure_chest']);
const RARITY_SV = { common: 'Vanlig', uncommon: 'Ovanlig', rare: 'Sällsynt', mythic: 'Mytisk', special: 'Special', bonus: 'Bonus' };
const RARITY_ORDER = ['mythic', 'rare', 'uncommon', 'common', 'special', 'bonus'];

let setScryLast = 0;
async function setScry(url) {
  const wait = setScryLast + 110 - Date.now(); // Scryfall vill ha högst ~10 anrop i sekunden
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  setScryLast = Date.now();
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (r.status === 404) return { data: [] };
  if (!r.ok) throw new Error(`${r.status} från Scryfall`);
  return r.json();
}

// listan över set sparas i telefonen ett dygn
async function loadSets() {
  if (loadSets.list) return loadSets.list;
  try {
    const c = JSON.parse(localStorage.getItem('lv-sets') || 'null');
    if (c && Date.now() - c.at < 24 * 3600e3 && Array.isArray(c.list)) return (loadSets.list = c.list);
  } catch {}
  const j = await setScry('https://api.scryfall.com/sets');
  const list = (j.data || []).filter(s => !s.digital && !SET_HIDE.has(s.set_type) && s.card_count > 0).map(s => ({
    code: s.code, name: s.name, type: s.set_type, released: s.released_at || '', count: s.card_count, icon: s.icon_svg_uri || '', parent: s.parent_set_code || '',
  })).sort((a, b) => b.released.localeCompare(a.released) || a.name.localeCompare(b.name));
  try { localStorage.setItem('lv-sets', JSON.stringify({ at: Date.now(), list })); } catch {}
  return (loadSets.list = list);
}

// korten i ett set (alla utgåvor med eget samlarnummer)
const setCache = {};
async function loadSetCards(code) {
  if (setCache[code]) return setCache[code];
  let url = 'https://api.scryfall.com/cards/search?unique=prints&order=set&q=' + encodeURIComponent('e:' + code);
  const out = [];
  for (let i = 0; url && i < 12; i++) {
    const j = await setScry(url);
    for (const c of j.data || []) {
      const img = c.image_uris || c.card_faces?.[0]?.image_uris || {};
      const eur = c.prices?.eur ? +c.prices.eur : null, foil = c.prices?.eur_foil ? +c.prices.eur_foil : null;
      out.push({ id: c.id, name: c.name, cn: c.collector_number, n: parseInt(c.collector_number, 10) || 0, rarity: c.rarity, thumb: img.small || '', image: img.normal || '',
        eur, eur_foil: foil, val: eur ?? foil, foilOnly: eur == null && foil != null, type: (c.type_line || c.card_faces?.[0]?.type_line || '').split(' — ')[0] });
    }
    url = j.has_more ? j.next_page : null;
  }
  out.sort((a, b) => a.n - b.n || a.cn.localeCompare(b.cn));
  setCache[code] = out;
  // namnen sparas så att set-listan kan visa hur många man har
  try {
    const seen = JSON.parse(localStorage.getItem('lv-setseen') || '{}');
    seen[code] = { at: Date.now(), names: [...new Set(out.map(c => c.name))] };
    const keep = Object.entries(seen).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
    localStorage.setItem('lv-setseen', JSON.stringify(Object.fromEntries(keep)));
  } catch {}
  return out;
}
function setSeen() { try { return JSON.parse(localStorage.getItem('lv-setseen') || '{}'); } catch { return {}; } }
// ex av just den här versionen (angivna i samlingen)
const printQty = c => printsOf(c.name).filter(p => p.id === c.id).reduce((a, p) => a + p.qty, 0);
// ex utan angiven version: de kan komma från vilket set som helst
const unknownQty = name => Math.max(0, (S.collection[name] || 0) - printsOf(name).reduce((a, p) => a + p.qty, 0));

function viewSets(code) {
  setNav('set');
  if (code) return viewSet(code);
  const st = viewSets.st = viewSets.st || { type: 'vanliga', q: '' };
  $('#app').innerHTML = `<div id="sets"><div class="row"><h1>Set</h1><span class="spacer"></span>
      <input type="search" id="setQ" placeholder="Sök set, t.ex. Duskmourn eller DSK" value="${esc(st.q)}" style="width:min(100%,300px)"></div>
    <div class="row small" style="margin:.6rem 0"><div class="seg" id="setType">${[['vanliga', 'Vanliga set'], ['commander', 'Commander'], ['ovrigt', 'Övrigt'], ['alla', 'Alla']].map(([k, l]) => `<button data-t="${k}" class="${st.type === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div id="setList"><div class="card"><p class="muted">Hämtar set från Scryfall…</p></div></div></div>`;
  const draw = list => {
    const box = $('#setList'); if (!box) return;
    const q = st.q.trim().toLowerCase(), seen = setSeen(), today = new Date().toISOString().slice(0, 10);
    const known = new Set([...SET_TYPES.vanliga, ...SET_TYPES.commander]);
    const shown = list.filter(s => (st.type === 'alla' || (st.type === 'ovrigt' ? !known.has(s.type) : SET_TYPES[st.type].includes(s.type)))
      && (!q || s.name.toLowerCase().includes(q) || s.code === q));
    if (!shown.length) { box.innerHTML = '<div class="card empty">Inga set matchar.</div>'; return; }
    let year = '';
    // påbörjade set: de du tittat på och har kort ur, mest klara först
    const started = !q ? list.map(s => { const nm = seen[s.code]?.names; const h = nm ? nm.filter(n => S.collection[n]).length : 0; return { s, h, n: nm?.length || 0 }; })
      .filter(x => x.h && x.n).sort((a, b) => b.h / b.n - a.h / a.n).slice(0, 8) : [];
    const startedHtml = started.length ? `<div class="card" style="margin-bottom:.8rem"><h2>Dina set</h2><div class="set-prog">${started.map(x => `<a href="#/set/${esc(x.s.code)}" class="set-prog-row">${x.s.icon ? `<img src="${esc(x.s.icon)}" alt="" class="set-icon">` : ''}<span class="set-prog-name">${esc(x.s.name)}</span><span class="bar"><span style="width:${Math.round(x.h / x.n * 100)}%"></span></span><span class="small muted">${x.h}/${x.n}</span></a>`).join('')}</div>
      <p class="muted small">Set du har öppnat och har kort ur. Öppna ett set för att se vad som saknas och vad det kostar.</p></div>` : '';
    box.innerHTML = startedHtml + shown.slice(0, 400).map(s => {
      const y = s.released.slice(0, 4), head = y !== year ? `${year ? '</div>' : ''}<h3 class="set-year">${esc(y || 'Okänt år')}</h3><div class="set-yr">` : ''; year = y;
      const names = seen[s.code]?.names, have = names ? names.filter(n => S.collection[n]).length : null;
      return `${head}<a class="set-tile" href="#/set/${esc(s.code)}">${s.icon ? `<img src="${esc(s.icon)}" alt="" loading="lazy">` : '<span></span>'}
        <span class="set-name"><b>${esc(s.name)}</b><span class="muted small">${esc(s.code.toUpperCase())} · ${esc(s.released)}${s.released > today ? ' · <span class="pill">kommer</span>' : ''}</span></span>
        <span class="muted small set-count">${have != null ? `<b class="${have ? 'good' : ''}">${have}</b> / ${names.length} kort` : `${s.count} kort`}</span></a>`;
    }).join('') + '</div>' + (shown.length > 400 ? `<p class="muted small">Visar 400 av ${shown.length}. Sök för att hitta fler.</p>` : '');
  };
  loadSets().then(draw, e => { const b = $('#setList'); if (b) b.innerHTML = `<div class="card empty">Kunde inte hämta set: ${esc(e.message)}</div>`; });
  $('#setQ').oninput = e => { st.q = e.target.value; if (loadSets.list) draw(loadSets.list); };
  $('#setType').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.type = b.dataset.t; $$('#setType button').forEach(x => x.classList.toggle('on', x === b)); if (loadSets.list) draw(loadSets.list); };
}

function viewSet(code) {
  code = code.toLowerCase();
  const st = viewSet.st = viewSet.st || { q: '', from: '', to: '', min: '', rar: '', own: 'alla', sort: 'nr', view: 'bilder' };
  if (viewSet.code !== code) { Object.assign(st, { q: '', from: '', to: '', min: '', rar: '' }); viewSet.code = code; }
  const meta = loadSets.list?.find(s => s.code === code);
  $('#app').innerHTML = `<div id="set1">
    <div class="row"><a href="#/set" class="btn small">← Alla set</a>
      <h1 style="margin:0 .4rem">${meta?.icon ? `<img src="${esc(meta.icon)}" alt="" class="set-icon">` : ''}${esc(meta?.name || code.toUpperCase())}</h1>
      <span class="muted small">${esc(code.toUpperCase())}${meta ? ' · ' + esc(meta.released) : ''}</span><span class="spacer"></span><span id="setHave" class="muted"></span></div>
    <div class="card" style="margin-top:.8rem">
      <div class="row small set-filters">
        <input type="search" id="sfQ" placeholder="Namn…" value="${esc(st.q)}" style="width:160px">
        <label>Nr <input type="number" id="sfFrom" min="0" placeholder="från" value="${esc(st.from)}" style="width:4.6rem"> – <input type="number" id="sfTo" min="0" placeholder="till" value="${esc(st.to)}" style="width:4.6rem"></label>
        <label>Värde minst <input type="number" id="sfMin" min="0" placeholder="0" value="${esc(st.min)}" style="width:4.6rem"> kr</label>
        <label>Sällsynthet <select id="sfRar"><option value="">Alla</option>${RARITY_ORDER.map(r => `<option value="${r}" ${st.rar === r ? 'selected' : ''}>${RARITY_SV[r]}</option>`).join('')}</select></label>
        <label>Sortera <select id="sfSort">${[['nr', 'Nummer'], ['namn', 'Namn'], ['varde', 'Värde']].map(([v, l]) => `<option value="${v}" ${st.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="row small" style="margin-top:.5rem">
        <div class="seg" id="sfOwn">${[['alla', 'Alla'], ['saknas', 'Kort jag saknar'], ['har', 'Kort jag har']].map(([k, l]) => `<button data-own="${k}" class="${st.own === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <span class="spacer"></span>
        <div class="seg" id="sfView">${[['bilder', 'Bilder'], ['lista', 'Lista']].map(([k, l]) => `<button data-v="${k}" class="${st.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>
      <div id="setRes" style="margin-top:.8rem"><p class="muted">Hämtar korten från Scryfall…</p></div>
    </div>
    <div class="card" id="setDone" style="margin-top:.8rem" hidden></div></div>`;
  if (!meta && !loadSets.list) loadSets().then(() => location.hash === '#/set/' + code && render()).catch(() => {});

  const draw = () => {
    const box = $('#setRes'), cards = setCache[code]; if (!box || !cards) return;
    // ett kort räknas bara en gång: en angiven version märks där den är, ex utan angiven version
    // märks (streckat) på kortets första version i setet, aldrig på alla versioner
    const first = {}; for (const c of cards) if (!(c.name in first)) first[c.name] = c.id;
    const cls = c => printQty(c) ? 'have' : unknownQty(c.name) && first[c.name] === c.id ? 'other' : 'lack';
    const here = {}; for (const c of cards) if (cls(c) !== 'lack') here[c.name] = true;
    const names = [...new Set(cards.map(c => c.name))], have = names.filter(n => here[n]).length;
    $('#setHave').innerHTML = names.length ? `Du har <b>${have}</b> av ${names.length} kort (${Math.round(have / names.length * 100)} %)` : '';
    drawDone(cards, here);
    const q = st.q.trim().toLowerCase(), from = st.from === '' ? -1 : +st.from, to = st.to === '' ? Infinity : +st.to, min = +st.min || 0;
    let list = cards.filter(c => (!q || c.name.toLowerCase().includes(q)) && c.n >= from && c.n <= to && (!min || (c.val != null && sek(c.val) >= min))
      && (!st.rar || c.rarity === st.rar) && (st.own === 'alla' || (st.own === 'har' ? cls(c) !== 'lack' : !here[c.name])));
    if (st.sort === 'namn') list = list.slice().sort((a, b) => a.name.localeCompare(b.name) || a.n - b.n);
    if (st.sort === 'varde') list = list.slice().sort((a, b) => (b.val ?? -1) - (a.val ?? -1));
    const sum = list.reduce((a, c) => a + (c.val || 0), 0);
    const info = `<p class="small muted">${list.length} av ${cards.length} kort${list.length ? ` · tillsammans ca ${krE(sum)}` : ''}${st.own === 'saknas' && list.length ? ' att köpa' : ''}.</p><p class="small muted" style="margin-top:-.4rem"><span class="set-key have"></span> du har just den här versionen · <span class="set-key other"></span> du har kortet men har inte angett utgåva</p>`;
    if (!list.length) { box.innerHTML = info + '<div class="empty">Inga kort med de filtren.</div>'; return; }
    const btns = c => `<button class="icon-btn" data-add="${esc(c.id)}" title="Lägg till ett ex av just den här versionen i samlingen">＋</button>${S.v3 ? `<button class="icon-btn" data-wish="${esc(c.id)}" title="Önskelista">${S.wishlist.some(w => w.name === c.name) ? '♥' : '♡'}</button>` : ''}`;
    box.innerHTML = info + (st.view === 'lista'
      ? `<div class="table-scroll"><table><thead><tr><th class="num">Nr</th><th>Kort</th><th>Sällsynthet</th><th class="num">Värde</th><th class="num">Har</th><th></th></tr></thead><tbody>
          ${list.map(c => `<tr data-id="${esc(c.id)}"><td class="num small">${esc(c.cn)}</td>
            <td><span data-img="${esc(c.image)}" data-open style="cursor:pointer">${esc(c.name)}</span><div class="muted small">${esc(c.type)}</div></td>
            <td class="small rar-${esc(c.rarity)}">${esc(RARITY_SV[c.rarity] || c.rarity)}</td>
            <td class="num small">${c.val != null ? krE(c.val) + (c.foilOnly ? ' <span class="foil" title="Finns bara i foil">✦</span>' : '') : '–'}</td>
            <td class="num">${printQty(c) ? `<b class="good" title="Du har just den här versionen">${printQty(c)}</b>` : cls(c) === 'other' ? `<span class="muted small" title="Versionen är inte angiven">${unknownQty(c.name)}?</span>` : ''}</td>
            <td class="nowrap">${btns(c)}</td></tr>`).join('')}</tbody></table></div>`
      : `<ul class="vgrid set-grid">${list.map(c => `<li data-id="${esc(c.id)}" class="${cls(c)}">
          ${c.thumb ? `<img loading="lazy" src="${esc(c.thumb)}" srcset="${esc(c.thumb)} 146w, ${esc(c.image)} 488w" sizes="(min-width: 900px) 230px, 46vw" alt="${esc(c.name)}" data-img="${esc(c.image)}" data-open>` : `<div class="noimg" data-open>${esc(c.name)}</div>`}
          ${printQty(c) ? `<span class="set-own" title="Du har ${printQty(c)} ex av just den här versionen">${printQty(c)}</span>` : cls(c) === 'other' ? `<span class="set-own other" title="Du har ${unknownQty(c.name)} ex utan angiven version. Tryck ＋ på rätt version, eller välj version i kortrutan.">${unknownQty(c.name)}?</span>` : ''}
          <div class="small set-cap"><span class="muted">#${esc(c.cn)}</span> <span class="rar-${esc(c.rarity)}" title="${esc(RARITY_SV[c.rarity] || '')}">●</span> ${c.val != null ? krE(c.val) : ''}<span class="spacer"></span>${btns(c)}</div></li>`).join('')}</ul>`);
  };

  // göra klart setet: vad som saknas, vad det kostar (billigaste versionen i setet) och knappar för att köpa
  const drawDone = (cards, here) => {
    const box = $('#setDone'); if (!box) return;
    const dn = viewSet.done = viewSet.done || { mode: 'set', max: '', rar: [] };
    const byName = {}; for (const c of cards) { const v = c.eur ?? c.eur_foil; if (!byName[c.name] || (v != null && (byName[c.name].v == null || v < byName[c.name].v))) byName[c.name] = { ...c, v }; }
    const ownAny = n => (S.collection[n] || 0) > 0;
    const lack = Object.values(byName).filter(c => !(dn.mode === 'set' ? here[c.name] : ownAny(c.name)))
      .filter(c => !dn.rar.length || dn.rar.includes(c.rarity)).filter(c => !dn.max || c.v == null || sek(c.v) <= +dn.max)
      .sort((a, b) => a.n - b.n);
    const total = Object.keys(byName).length, sum = lack.reduce((a, c) => a + (c.v || 0), 0), noPrice = lack.filter(c => c.v == null).length;
    const perR = {}; for (const c of lack) { const r = perR[c.rarity] ||= { n: 0, v: 0 }; r.n++; r.v += c.v || 0; }
    box.hidden = false;
    box.innerHTML = `<h2>Göra klart setet</h2>
      <div class="row small" style="flex-wrap:wrap">
        <div class="seg" id="sdMode"><button data-m="set" class="${dn.mode === 'set' ? 'on' : ''}">Version ur det här setet</button><button data-m="any" class="${dn.mode === 'any' ? 'on' : ''}">Vilken version som helst</button></div>
        <label>Högst <input type="number" id="sdMax" min="0" placeholder="–" value="${esc(dn.max)}" style="width:5rem"> kr/kort</label>
        <div class="seg" id="sdRar">${RARITY_ORDER.filter(r => perR[r] || dn.rar.includes(r) || cards.some(c => c.rarity === r)).map(r => `<button data-r="${r}" class="${dn.rar.includes(r) ? 'on' : ''}">${RARITY_SV[r]}</button>`).join('')}</div>
      </div>
      <p>${lack.length ? `Det saknas <b>${lack.length}</b> av ${total} kort${dn.max || dn.rar.length ? ' med de valen' : ''}. Billigaste versionerna kostar ca <b>${krE(sum)}</b>${noPrice ? ` (${noPrice} utan pris)` : ''}.` : `<b class="good">Du har alla ${dn.max || dn.rar.length ? 'kort med de valen' : 'kort i setet'}!</b>`}</p>
      ${lack.length ? `<table class="small"><tbody>${RARITY_ORDER.filter(r => perR[r]).map(r => `<tr><td class="rar-${r}">${RARITY_SV[r]}</td><td class="num">${perR[r].n} kort</td><td class="num">${krE(perR[r].v)}</td></tr>`).join('')}</tbody></table>
        <div class="row" style="margin-top:.6rem;flex-wrap:wrap"><button class="btn small" id="sdCopy">Kopiera lista för Cardmarket</button>${S.v3 ? `<button class="btn small" id="sdWish">♡ Lägg ${lack.length} på önskelistan</button>` : ''}<button class="btn small" id="sdShow">Visa bara de som saknas</button></div>` : ''}
      <p class="muted small">${dn.mode === 'set' ? 'Räknar kort där du angett en version ur setet. Ex utan angiven version räknas på kortets första version här.' : 'Räknar alla kort du har, oavsett vilket set de kommer från.'} Priser från Cardmarket via Scryfall.</p>`;
    $('#sdMode', box).onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; dn.mode = b.dataset.m; drawDone(cards, here); };
    $('#sdRar', box).onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; dn.rar = dn.rar.includes(b.dataset.r) ? dn.rar.filter(x => x !== b.dataset.r) : [...dn.rar, b.dataset.r]; drawDone(cards, here); };
    $('#sdMax', box).onchange = e => { dn.max = e.target.value; drawDone(cards, here); };
    if ($('#sdCopy', box)) $('#sdCopy', box).onclick = () => navigator.clipboard.writeText(lack.map(c => `1 ${c.name}`).join('\n')).then(() => toast(`${lack.length} kort kopierade – klistra in under Wants på Cardmarket`));
    if ($('#sdShow', box)) $('#sdShow', box).onclick = () => { st.own = 'saknas'; $$('#sfOwn button').forEach(x => x.classList.toggle('on', x.dataset.own === 'saknas')); draw(); $('#setRes').scrollIntoView({ behavior: 'smooth' }); };
    if ($('#sdWish', box)) $('#sdWish', box).onclick = async () => {
      if (lack.length > 40 && !confirm(`Lägga ${lack.length} kort på önskelistan?`)) return;
      $('#sdWish', box).disabled = true;
      let n = 0;
      for (const c of lack) { if (S.wishlist.some(w => w.name === c.name)) continue; await ensureCards([c.name]).catch(() => {}); await addToWishlist(c.name, 1, true).catch(() => {}); n++; }
      toast(`${n} kort lagda på önskelistan`); draw();
    };
  };
  const fail = e => { const b = $('#setRes'); if (b) b.innerHTML = `<div class="empty">Kunde inte hämta korten: ${esc(e.message)}</div>`; };
  if (setCache[code]) draw(); else loadSetCards(code).then(draw, fail);

  const soon = () => { clearTimeout(viewSet.t); viewSet.t = setTimeout(draw, 200); };
  $('#sfQ').oninput = e => { st.q = e.target.value; soon(); };
  $('#sfFrom').oninput = e => { st.from = e.target.value; soon(); };
  $('#sfTo').oninput = e => { st.to = e.target.value; soon(); };
  $('#sfMin').oninput = e => { st.min = e.target.value; soon(); };
  $('#sfRar').onchange = e => { st.rar = e.target.value; draw(); };
  $('#sfSort').onchange = e => { st.sort = e.target.value; draw(); };
  $('#sfOwn').onclick = e => { const b = e.target.closest('[data-own]'); if (!b) return; st.own = b.dataset.own; $$('#sfOwn button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#sfView').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; st.view = b.dataset.v; $$('#sfView button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#setRes').onclick = async e => {
    const el = e.target.closest('[data-add],[data-wish],[data-open]'); if (!el) return;
    const id = el.dataset.add || el.dataset.wish || el.closest('[data-id]')?.dataset.id;
    const c = setCache[code]?.find(x => x.id === id); if (!c) return;
    if (S.offline) { toast('Ingen anslutning – ändringar sparas inte'); return; }
    try {
      if (el.dataset.add) {
        await ensureCards([c.name]).catch(() => {});
        await setOwned(c.name, (S.collection[c.name] || 0) + 1);
        if (S.v4) {
          const pr = printsOf(c.name).map(p => ({ ...p })), hit = pr.find(p => p.id === c.id && !p.foil);
          if (hit) hit.qty++; else pr.push({ id: c.id, set: code, cn: c.cn, foil: c.foilOnly, qty: 1, eur: c.foilOnly ? c.eur_foil : c.eur });
          await savePrints(c.name, pr).catch(() => {});
        }
        toast(`+1 ${c.name} (${code.toUpperCase()} #${c.cn})`); draw();
      } else if (el.dataset.wish) {
        await ensureCards([c.name]).catch(() => {});
        await addToWishlist(c.name); draw();
      } else {
        await ensureCards([c.name]).catch(() => {});
        cardModal(c.name);
      }
    } catch (err) { toast('Kunde inte spara: ' + err.message, 4000); }
  };
}
