// Manakeep – start: hämtar läget och ritar första sidan. Laddas sist, så att alla delar finns
'use strict';

(async () => {
  loadRate().then(() => S.decks.length && render());
  if (window.LV_READY) await window.LV_READY.catch(() => {}); // väntar på inloggning i molnläge
  let st;
  try {
    st = await api('/api/state');
    // senaste läget sparas så att lekarna går att titta på utan nät
    try { localStorage.setItem('lv-state', JSON.stringify({ ...st, decks: st.decks.map(({ versions, ...d }) => d) })); } catch {}
  } catch (e) {
    try { st = JSON.parse(localStorage.getItem('lv-state')); } catch {}
    if (!st) { $('#app').innerHTML = `<div class="card empty">Kunde inte ladda: ${esc(e.message)}</div>`; return; }
    S.offline = true;
    const b = document.createElement('div'); b.className = 'offline'; b.textContent = 'Ingen anslutning – du ser det senast sparade läget. Ändringar sparas inte.';
    document.body.insertBefore(b, $('#app'));
  }
  Object.assign(S, st);
  if (typeof updateProfBtn === 'function') updateProfBtn();
  S.decks.forEach(markDeckBase); // ändringsloggen jämför mot läget vid start
  if (!S.cloud) $$('[data-nav=kompisar]').forEach(a => a.remove());
  if (S.cloud && lifeState()?.room) roomJoin(lifeState().room);
  if (S.cloud && S.v13 && !S.offline && typeof loadTours === 'function') loadTours().then(updateBell);
  if (S.cloud && S.v4 && !S.offline) loadBookings().then(() => /^#\/(utforska|kompisar)/.test(location.hash) && render());
  if (S.cloud && S.v7 && !S.offline) loadEvents().then(updateBell);
  // namnet frågas efter i Kom igång-listan på startsidan
  if (!S.v3) $$('[data-nav=onskelista]').forEach(a => a.remove());
  updateWishBadge();
  updateNewsBadge();
  const names = new Set([...S.decks.flatMap(d => d.cards.map(c => c.name)), ...Object.keys(S.collection), ...S.wishlist.map(w => w.name)]);
  render();
  if (names.size) { await ensureCards([...names]).catch(() => {}); render(); }
  if (S.cloud && S.v15 && !S.offline) checkBadges(); // nya märken sedan sist
  if (!S.offline) checkWishlist();
  if (!S.offline && S.v7) valueSnapshot().then(updateBell); // värdeloggen behövs för prislarmen
})();
