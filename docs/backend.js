// Molnläge för Manakeep (GitHub Pages + Supabase).
// Körs appen från den lokala servern (port 8793 eller tunneln) används server.js som förut.
// Annars ersätts appens api()-anrop med Supabase och Scryfall direkt från webbläsaren.
'use strict';
(function () {
  const C = window.LV_CONFIG || {};
  const local = location.port === '8793' || location.hostname.endsWith('trycloudflare.com');
  if (local || !C.SUPABASE_URL) return;

  let sb, user;
  let v2 = false, v4 = false, v7 = false, v8 = false, v10 = false, v11 = false, v12 = false, v13 = false, v14 = false, v15 = false, v16 = false, v17 = false, v20 = false;
// v14: ändringslogg per lek [{ d: 'YYYY-MM-DD', c: { kortnamn: +/-antal } }] och detaljer per match
  const cleanOrd = o => ({ q: Math.min(99, o.q | 0), from: String(o.from || '').slice(0, 40), at: String(o.at || '').slice(0, 10) });
  const cleanLog = a => (Array.isArray(a) ? a : []).slice(0, 100).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && e.c && typeof e.c === 'object')
    .map(e => ({ d: e.d, c: Object.fromEntries(Object.entries(e.c).slice(0, 150).map(([n, v]) => [String(n).slice(0, 150), Math.max(-99, Math.min(99, v | 0))]).filter(([, v]) => v)) }))
    .filter(e => Object.keys(e.c).length);
  const cleanDetails = o => {
    if (!o || typeof o !== 'object') return {};
    const r = {};
    if (o.place >= 1 && o.place <= 10) r.place = o.place | 0;
    if (o.round >= 1 && o.round <= 99) r.round = o.round | 0;
    if (typeof o.by === 'string' && o.by.trim()) r.by = o.by.trim().slice(0, 40);
    if (['liv', 'gift', 'befal', 'kombo', 'gav'].includes(o.how)) r.how = o.how;
    if (Array.isArray(o.order)) r.order = o.order.slice(0, 10).map(x => String(x).slice(0, 40));
    if (o.min >= 1 && o.min <= 999) r.min = o.min | 0;
    if (typeof o.mvp === 'string' && o.mvp.trim()) { r.mvp = o.mvp.trim().slice(0, 40); if (o.mvpMe === true) r.mvpMe = true; }
    if (typeof o.play === 'string' && o.play.trim()) r.play = o.play.trim().slice(0, 140);
    return r;
  };

  // dagens datum här, inte i UTC (annars blir det gårdagens datum strax efter midnatt)
  const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const colQty = {}; // egna antal, för att veta när ett kort läggs till (sortering på senast inlagt)
  let tradeMap = {}; // egna bytesantal, så att antal aldrig sänks under det som är till byte
  const SM_DEFAULT = 'https://www.svenskamagic.com/kortparmen/index.php?action=search&s_name={q}&tokens=1&special=1&basicland=1&order=name&n=1';
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---------- Scryfall direkt (tillåter anrop från webbläsare) ----------
  let lastScry = 0;
  async function scry(url, opts) {
    const wait = lastScry + 110 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastScry = Date.now();
    const r = await fetch(url, { ...opts, headers: { Accept: 'application/json', ...(opts?.headers || {}) } });
    if (!r.ok && r.status !== 404) throw new Error(`${r.status} från Scryfall`);
    return { status: r.status, body: await r.json() };
  }
  function slimCard(c) {
    const face = c.card_faces && c.card_faces[0];
    const img = c.image_uris || (face && face.image_uris) || {};
    return {
      name: c.name,
      mana_cost: c.mana_cost ?? (face ? face.mana_cost : ''),
      cmc: c.cmc || 0,
      type_line: c.type_line || (face ? face.type_line : ''),
      colors: c.colors || (face ? face.colors : []) || [],
      color_identity: c.color_identity || [],
      legalities: Object.fromEntries(['commander', 'modern', 'standard', 'pioneer', 'legacy', 'vintage', 'pauper', 'standardbrawl', 'paupercommander', 'oathbreaker'].map(k => [k, c.legalities?.[k]])),
      oracle_text: c.oracle_text ?? (c.card_faces || []).map(f => f.oracle_text).join('\n//\n'),
      image: img.normal || '', thumb: img.small || '',
      eur: c.prices?.eur ? Number(c.prices.eur) : (c.prices?.eur_foil ? Number(c.prices.eur_foil) : null),
      scryfall: c.scryfall_uri,
      any_number: /A deck can have any number of cards named/i.test(c.oracle_text || ''),
      commander_ok: /Legendary.*(Creature|Vehicle|Background)/.test((c.type_line || '').split(' // ')[0]) || (/Legendary.*Spacecraft/.test(c.type_line || '') && c.power != null) || /can be your commander/i.test(c.oracle_text || ''),
      eur_foil: c.prices?.eur_foil ? Number(c.prices.eur_foil) : null,
      id: c.id, set: c.set,
      game_changer: !!c.game_changer,
      v: 4, at: Date.now(),
    };
  }
  const slimPrint = c => ({
    id: c.id, set: c.set, set_name: c.set_name, cn: c.collector_number, released: c.released_at, lang: c.lang || 'en',
    eur: c.prices?.eur ? Number(c.prices.eur) : null, eur_foil: c.prices?.eur_foil ? Number(c.prices.eur_foil) : null,
    foil: (c.finishes || []).includes('foil') || (c.finishes || []).includes('etched'), nonfoil: (c.finishes || []).includes('nonfoil'),
    thumb: (c.image_uris || c.card_faces?.[0]?.image_uris || {}).small || '',
    extra: [c.border_color === 'borderless' && 'borderless', c.full_art && 'full art', ...(c.frame_effects || []).filter(f => ['showcase', 'extendedart', 'etched', 'inverted'].includes(f))].filter(Boolean),
  });
  const cleanPrints = a => (Array.isArray(a) ? a : []).slice(0, 30).filter(p => p && p.qty > 0).map(p => ({
    id: /^[0-9a-f-]{36}$/.test(p.id) ? p.id : null, set: String(p.set || '').slice(0, 10), cn: String(p.cn || '').slice(0, 12),
    foil: !!p.foil, qty: Math.min(999, p.qty | 0), eur: typeof p.eur === 'number' ? p.eur : null,
      ...(/^[a-z]{2,3}$/.test(p.lang) && p.lang !== 'en' ? { lang: p.lang } : {}),
  }));
  const cardCache = ls.get('lv-cards', {});
  function remember(s) {
    cardCache[s.name.toLowerCase()] = s;
    if (s.name.includes(' // ')) cardCache[s.name.split(' // ')[0].toLowerCase()] = s;
  }
  function persistCards() {
    const keys = Object.keys(cardCache);
    if (keys.length > 4000) for (const k of keys.slice(0, keys.length - 4000)) delete cardCache[k];
    ls.set('lv-cards', cardCache);
  }
  async function lookupCards(names, fresh) {
    const want = [...new Set(names.map(n => n.trim()).filter(Boolean))];
    // v3: billigaste utgåvan (prefer:eur-low), så att dyra specialutgåvor inte blåser upp värdet
    const missing = want.filter(n => fresh || cardCache[n.toLowerCase()]?.v !== 4 || Date.now() - (cardCache[n.toLowerCase()].at || 0) > 3 * 24 * 3600e3);
    const notFound = [], rest = [];
    // gamla priser hämtas om; går Scryfall inte att nå används de sparade
    try {
      for (let i = 0; i < missing.length; i += 25) {
        const part = missing.slice(i, i + 25);
        const q = '(' + part.map(n => '!"' + n.replace(/"/g, '') + '"').join(' or ') + ') prefer:eur-low';
        const { status, body } = await scry('https://api.scryfall.com/cards/search?q=' + encodeURIComponent(q));
        const got = new Set();
        if (status !== 404) for (const c of body.data || []) {
          const hit = part.find(n => n.toLowerCase() === c.name.toLowerCase() || n.toLowerCase() === c.name.split(' // ')[0].toLowerCase());
          if (hit) { remember(slimCard(c)); got.add(hit); }
        }
        rest.push(...part.filter(n => !got.has(n)));
      }
      for (let i = 0; i < rest.length; i += 75) {
        const { body } = await scry('https://api.scryfall.com/cards/collection', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifiers: rest.slice(i, i + 75).map(name => ({ name })) }),
        });
        for (const c of body.data || []) remember(slimCard(c));
        for (const nf of body.not_found || []) notFound.push(nf.name);
      }
    } catch (e) {
      if (!want.every(n => cardCache[n.toLowerCase()])) throw e;
    }
    if (missing.length) persistCards();
    const cards = {};
    for (const n of want) if (cardCache[n.toLowerCase()]) cards[n] = cardCache[n.toLowerCase()];
    return { cards, notFound };
  }

  // ---------- inloggning ----------
  // Discord/Google syns när de står i config.js AUTH_PROVIDERS (och är påslagna i Supabase).
  // Robotkontrollen (Cloudflare Turnstile) används när TURNSTILE_SITEKEY är ifylld.
  const PROVIDERS = { discord: 'Discord', google: 'Google' };
  const providers = () => (Array.isArray(C.AUTH_PROVIDERS) ? C.AUTH_PROVIDERS : []).filter(k => PROVIDERS[k]);
  let tsToken = '', tsId = null;
  function loadTurnstile(box) {
    if (!C.TURNSTILE_SITEKEY || !box) return;
    window.lvTsReady = () => {
      try {
        tsId = window.turnstile.render(box, { sitekey: C.TURNSTILE_SITEKEY, language: 'sv', theme: 'auto',
          callback: t => { tsToken = t; }, 'expired-callback': () => { tsToken = ''; }, 'error-callback': () => { tsToken = ''; } });
      } catch {}
    };
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=lvTsReady&render=explicit'; sc.async = true;
    document.head.appendChild(sc);
  }
  const tsReset = () => { tsToken = ''; try { if (tsId != null) window.turnstile.reset(tsId); } catch {} };
  const captcha = () => (C.TURNSTILE_SITEKEY ? { captchaToken: tsToken } : {});
  const back = () => location.origin + location.pathname;
  // fel som Supabase skickar tillbaka i adressen efter Discord/Google
  function redirectError() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
    const e = q.get('error_description') || h.get('error_description');
    if (e) history.replaceState(null, '', location.pathname);
    return e || '';
  }

  async function authScreen() {
    let info = { open: false, full: false };
    try { const r = await sb.rpc('lv_signup_info'); if (!r.error && r.data) info = r.data; } catch {}
    const prov = providers();
    const el = document.createElement('div');
    el.className = 'auth';
    el.innerHTML = `
      <div class="card auth-box">
        <div class="brand" style="justify-content:center;font-size:1.3rem;margin-bottom:.8rem"><img src="icon-96.png" alt=""> Manakeep</div>
        <div class="tabs" style="margin-top:0"><button data-m="in" class="on">Logga in</button><button data-m="up">Skapa konto</button></div>
        ${prov.length ? `<div class="oauth">${prov.map(k => `<button type="button" class="btn oauth-${k}" data-oauth="${k}">Fortsätt med ${PROVIDERS[k]}</button>`).join('')}</div>
        <p class="small muted or-line"><span>eller med e-post</span></p>` : ''}
        <form>
          <p><input type="email" name="email" placeholder="E-post" autocomplete="email" required style="width:100%"></p>
          <p><input type="password" name="pw" placeholder="Lösenord" autocomplete="current-password" required minlength="8" style="width:100%"></p>
          <p class="up-only" hidden><input type="text" name="invite" placeholder="${info.open ? 'Gruppkod (valfritt)' : 'Inbjudnings- eller gruppkod'}" style="width:100%;text-transform:uppercase"></p>
          <p class="up-only small muted" hidden>Vi sparar din e-post för inloggningen och det du lägger in i appen, på servrar i EU. Inget säljs eller delas, och du kan radera kontot när du vill under Profil.</p>
          <div class="ts"></div>
          <p class="msg small" hidden></p>
          <p><button class="btn primary" style="width:100%" type="submit">Logga in</button></p>
          <p class="small" style="text-align:center"><a href="#" data-forgot>Glömt lösenordet?</a></p>
        </form>
        <p class="small notranslate" style="text-align:center;margin-bottom:0"><a href="#" data-lang-set="${window.LV_LANG === 'en' ? 'sv' : 'en'}">${window.LV_LANG === 'en' ? '🇸🇪 Svenska' : '🇬🇧 English'}</a></p>
      </div>`;
    document.body.appendChild(el);
    let mode = 'in';
    const link = (location.hash.match(/^#\/gruppkod\/([A-Za-z0-9-]{4,20})$/) || [])[1];
    const f = el.querySelector('form'), msg = el.querySelector('.msg');
    const fe = { email: f.querySelector('[name=email]'), pw: f.querySelector('[name=pw]'), invite: f.querySelector('[name=invite]') };
    const say = (t, bad) => { msg.textContent = t; msg.hidden = !t; msg.style.color = bad ? 'var(--bad)' : 'var(--good)'; };
    loadTurnstile(el.querySelector('.ts'));
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      mode = b.dataset.m;
      el.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b));
      el.querySelectorAll('.up-only').forEach(x => { x.hidden = mode !== 'up'; });
      fe.invite.required = mode === 'up' && !info.open;
      fe.pw.autocomplete = mode === 'up' ? 'new-password' : 'current-password';
      f.querySelector('[type=submit]').textContent = mode === 'up' ? 'Skapa konto' : 'Logga in';
      say(mode === 'up' && !info.open ? 'Just nu behövs en inbjudnings- eller gruppkod för att skapa konto.' : mode === 'up' && info.full ? 'Det har skapats många konton i dag. Har du en gruppkod går det ändå, annars får du försöka i morgon.' : '');
    });
    if (link) {
      el.querySelector('[data-m=up]').click();
      fe.invite.value = link.toUpperCase();
      say('Du är inbjuden till en spelgrupp. Skapa ett konto här, eller välj Logga in om du redan har ett – då går du med i spelgruppen efteråt.');
    }
    const rErr = redirectError();
    if (rErr) say(/Database error/i.test(rErr)
      ? (info.open ? (info.full ? 'Registreringen är full för i dag. Försök igen i morgon.' : 'Kontot kunde inte skapas. Försök igen om en stund.')
        : 'Nya konton kräver en inbjudnings- eller gruppkod just nu. Skapa kontot med e-post och koden, så kan du koppla Discord eller Google senare.')
      : rErr, true);
    el.querySelectorAll('[data-oauth]').forEach(b => b.onclick = async () => {
      const code = (link || (mode === 'up' ? fe.invite.value.trim() : '')).toUpperCase();
      try { if (code) localStorage.setItem('lv-pending-group', code); } catch {}
      const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.oauth, options: { redirectTo: back() } });
      if (error) say(error.message, true);
    });
    el.querySelector('[data-forgot]').onclick = async e => {
      e.preventDefault();
      if (!fe.email.value) return say('Skriv din e-post först', true);
      if (C.TURNSTILE_SITEKEY && !tsToken) return say('Vänta tills robotkontrollen ovanför knappen är klar.', true);
      const { error } = await sb.auth.resetPasswordForEmail(fe.email.value, { redirectTo: back(), ...captcha() });
      tsReset();
      say(error ? error.message : 'Kolla mejlen efter en återställningslänk (titta även i skräpposten).', !!error);
    };
    return new Promise(resolve => {
      f.onsubmit = async e => {
        e.preventDefault();
        const btn = f.querySelector('[type=submit]');
        const email = fe.email.value.trim(), password = fe.pw.value, invite = fe.invite.value.trim().toUpperCase();
        if (mode === 'up' && !invite && !info.open) return say('Skriv din inbjudnings- eller gruppkod.', true);
        if (mode === 'up' && !invite && info.full) return say('Registreringen är full för i dag. Försök igen i morgon, eller använd en gruppkod.', true);
        if (C.TURNSTILE_SITEKEY && !tsToken) return say('Vänta tills robotkontrollen ovanför knappen är klar.', true);
        btn.disabled = true; say('');
        try {
          let res;
          if (mode === 'up') {
            res = await sb.auth.signUp({ email, password, options: { data: { invite }, emailRedirectTo: back(), ...captcha() } });
            if (res.error) throw res.error;
            if (!res.data.session) { say(`Nästan klart! Vi har skickat ett mejl till ${email}. Klicka på länken i det för att aktivera kontot (titta även i skräpposten).`); return; }
          } else {
            res = await sb.auth.signInWithPassword({ email, password, options: captcha() });
            if (res.error) throw res.error;
          }
          el.remove(); resolve(res.data.session.user);
        } catch (err) {
          const m = String(err.message || err);
          say(/Database error|invite|inbjudning/i.test(m) ? (invite ? 'Koden fungerar inte. Den kan vara använd, bytt eller stängd för nya konton – be om en ny.' : 'Kontot kunde inte skapas just nu. Försök igen senare.')
            : /captcha/i.test(m) ? 'Robotkontrollen gick inte igenom. Vänta en sekund och försök igen.'
            : /Email not confirmed/i.test(m) ? 'Bekräfta din e-post först – klicka på länken i mejlet vi skickade (titta även i skräpposten).'
            : /Invalid login/i.test(m) ? 'Fel e-post eller lösenord.'
            : /rate limit|too many/i.test(m) ? 'För många försök. Vänta en stund och försök igen.'
            : /already registered/i.test(m) ? 'Det finns redan ett konto med den e-posten.' : m, true);
        } finally { btn.disabled = false; tsReset(); }
      };
    });
  }

  async function newPasswordScreen() {
    const pw = prompt('Välj ett nytt lösenord (minst 8 tecken):');
    if (pw && pw.length >= 8) {
      const { error } = await sb.auth.updateUser({ password: pw });
      alert(error ? error.message : 'Lösenordet är bytt.');
    }
  }

  // biblioteket ligger i appen (docs/vendor), så att inloggningen inte hänger på någon annans server
  const loadSupabase = () => new Promise((yes, no) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/supabase-2.45.4.js?v=1';
    sc.onload = () => window.supabase?.createClient ? yes(window.supabase) : no(new Error('Kunde inte ladda appen'));
    sc.onerror = () => no(new Error('Kunde inte ladda appen'));
    document.head.appendChild(sc);
  });
  window.LV_READY = (async () => {
    const { createClient } = await loadSupabase();
    sb = createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    sb.auth.onAuthStateChange((ev, ses) => {
      if (ev === 'PASSWORD_RECOVERY') newPasswordScreen();
      // realtime (delad livräknare, turnering) måste få den nya token, annars nekas återanslutningen när den gamla gått ut
      if (ses?.access_token && (ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN')) { try { sb.realtime.setAuth(ses.access_token); } catch {} }
    });
    // en flik som legat i bakgrunden hinner inte alltid förnya token: kolla när den syns igen
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sb.auth.getSession().catch(() => {}); });
    const { data } = await sb.auth.getSession();
    // den sparade sessionen kan vara ogiltig (utgången eller borttagen) – kolla mot servern
    let ok = data.session?.user || null;
    if (ok) { const g = await sb.auth.getUser(); if (g.error && g.error.status && g.error.status < 500) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); ok = null; } else if (g.data?.user) ok = g.data.user; }
    user = ok || await authScreen();
    // Ett annat konto på samma enhet: rensa det som hör till förra kontot (livräknare, offlinekopia, sett-markeringar m.m.)
    // men behåll enhetens inställningar (tema, språk, ljud, kortcache).
    try {
      const prev = localStorage.getItem('lv-user');
      if (prev && prev !== user.id) {
        const KEEP = /^lv-(user|theme|lang|sound|help|cards|cards-day|rate|rules|sets|sm-url|scan-auto|view|sort|group|binder|price|alarm|pending-group)$/;
        Object.keys(localStorage).filter(k => k.startsWith('lv-') && !KEEP.test(k)).forEach(k => localStorage.removeItem(k));
        navigator.serviceWorker?.getRegistration?.().then(r => r?.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {});
      }
      localStorage.setItem('lv-user', user.id);
    } catch {}
    // grupplänk som följde med via Discord/Google: gå med i gruppen nu när man är inloggad
    try { const pg = localStorage.getItem('lv-pending-group'); if (pg) { localStorage.removeItem('lv-pending-group'); if (/^[A-Z0-9-]{4,20}$/.test(pg)) location.hash = '#/gruppkod/' + pg; } } catch {}
    // utloggning: knappen ligger på profilsidan
    window.LV_SIGNOUT = async () => { await sb.auth.signOut(); location.hash = '#/'; location.reload(); };
    // delad livräknare: broadcast-kanal i Supabase Realtime (inget sparas i databasen)
    window.LV_CHANNEL = name => sb.channel(name, { config: { broadcast: { self: false } } });
    window.LV_USER = { id: user.id };
  })();

  // ---------- appens api()-vägar mot Supabase ----------
  const fail = error => { if (error) throw new Error(error.message); };
  // Supabase lämnar högst 1000 rader per anrop – hämta sida för sida (build() ger en ny fråga varje gång)
  const allRows = async build => {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const r = await build().range(from, from + 999);
      if (r.error) return r;
      out.push(...(r.data || []));
      if (!r.data || r.data.length < 1000) return { data: out, error: null };
    }
  };
  // numeric-kolumner kommer som text från PostgREST
  const wishOut = x => ({ ...x, max_price: x.max_price == null ? null : Number(x.max_price), last_price: x.last_price == null ? null : Number(x.last_price) });
  // v17: egen lekbild. Utan databaskolumnen sparas den i webbläsaren.
  const cleanCover = s => typeof s === 'string' && s.length <= 300 && /^https:\/\/cards\.scryfall\.io\/art_crop\/(front|back)\/\w\/\w\/[0-9a-f-]{36}\.jpg(\?\d+)?$/.test(s) ? s : '';
  const localCovers = () => ls.get('lv-covers', {}) || {};
  // format databasen tar emot: fler från v20
  const FMT_ALL = ['commander', 'modern', 'standard', 'pioneer', 'legacy', 'vintage', 'pauper', 'brawl', 'paupercommander', 'oathbreaker', 'casual'];
  const FMT_OK = { includes: f => (v20 ? FMT_ALL : ['commander', 'modern']).includes(f) };
  const deckOut = d => ({ ...d, cover: d.cover || localCovers()[d.id] || '', created: Date.parse(d.created), updated: Date.parse(d.updated) });

  // ---------- spara lekar utan att skriva över det som ändrats på en annan enhet ----------
  // Allt i en lek som får sparas, tvättat. Bara fält som finns i b kommer med.
  function deckPatch(b) {
    const patch = {};
    if (typeof b.name === 'string') patch.name = b.name.slice(0, 80) || 'Ny lek';
    if (FMT_OK.includes(b.format)) patch.format = b.format;
    if (typeof b.notes === 'string') patch.notes = b.notes.slice(0, 5000);
    if (typeof b.public === 'boolean') patch.public = b.public;
    if (typeof b.built === 'boolean') patch.built = b.built;
    if (Array.isArray(b.versions)) patch.versions = b.versions.slice(0, 20);
    if (v14 && Array.isArray(b.log)) patch.log = cleanLog(b.log);
    if (v17 && (typeof b.cover === 'string' || b.cover === null)) patch.cover = cleanCover(b.cover) || null;
    if (Array.isArray(b.cards)) patch.cards = b.cards.filter(c => c && c.name).map(c => ({
      name: String(c.name).slice(0, 150), qty: Math.max(1, Math.min(99, c.qty | 0 || 1)),
      board: ['main', 'side', 'maybe', 'commander'].includes(c.board) ? c.board : 'main',
      ...(typeof c.cat === 'string' && c.cat ? { cat: c.cat.slice(0, 30) } : {}),
      ...(c.ord && c.ord.q > 0 ? { ord: { ...cleanOrd(c.ord), ...(Array.isArray(c.ord.more) && c.ord.more.some(o => o?.q > 0) ? { more: c.ord.more.filter(o => o?.q > 0).slice(0, 9).map(cleanOrd) } : {}) } } : {}),
    }));
    return patch;
  }
  // jämförbar text oavsett i vilken ordning fälten ligger (databasen sorterar om dem)
  const canon = x => Array.isArray(x) ? '[' + x.map(canon).join() + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => k + ':' + canon(x[k])).join() + '}' : JSON.stringify(x) ?? 'null';
  // listor slås ihop rad för rad: det jag ändrat sedan base gäller, resten tas från den andra enheten
  function mergeList(base, mine, theirs, key) {
    const group = l => { const m = new Map(); for (const x of l || []) { const k = key(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); } return m; };
    const B = group(base), M = group(mine), T = group(theirs), out = [];
    for (const k of new Set([...M.keys(), ...T.keys()])) out.push(...((canon(M.get(k)) !== canon(B.get(k)) ? M.get(k) : T.get(k)) || []));
    return out;
  }
  // ändringsloggen slås ihop per dag och kort
  function mergeLog(base, mine, theirs) {
    const rows = l => (l || []).flatMap(e => Object.entries(e.c).map(([n, v]) => ({ d: e.d, n, v }))), days = {};
    for (const x of mergeList(rows(base), rows(mine), rows(theirs), x => x.d + '|' + x.n)) (days[x.d] ||= {})[x.n] = x.v;
    return Object.keys(days).sort().reverse().slice(0, 100).map(d => ({ d, c: days[d] }));
  }
  // base = läget vi utgick från, mine = det vi vill spara, theirs = det som ligger i databasen nu
  function mergeDeck(base, mine, theirs) {
    const b = deckPatch(base), m = deckPatch(mine), t = deckPatch(theirs), out = {};
    for (const k of Object.keys(m)) {
      if (k === 'cards') out[k] = mergeList(b[k], m[k], t[k], c => c.board + '|' + c.name);
      else if (k === 'versions') out[k] = mergeList(b[k], m[k], t[k], v => String(v?.at)).sort((x, y) => String(y?.at).localeCompare(String(x?.at))).slice(0, 20);
      else if (k === 'log') out[k] = mergeLog(b[k], m[k], t[k]);
      else out[k] = canon(m[k]) !== canon(b[k]) || !(k in t) ? m[k] : t[k];
    }
    return out;
  }
  window.LV_MERGE = mergeDeck;
  const deckRows = new Map(); // id -> raden i databasen som den här fliken utgår från
  const keepRow = r => deckRows.set(r.id, JSON.parse(JSON.stringify(r))); // egen kopia: leken i minnet ändras hela tiden
  const deckJobs = new Map(); // id -> sparningar som väntar; en i taget per lek
  function saveDeck(id, patch) {
    const q = deckJobs.get(id) || { jobs: [], run: Promise.resolve() }, job = { patch };
    deckJobs.set(id, q); q.jobs.push(job);
    const p = q.run.then(() => runSave(id, q, job));
    q.run = p.catch(() => {});
    return p;
  }
  async function runSave(id, q, job) {
    q.jobs.shift();
    const base = deckRows.get(id), sent = job.patch;
    let patch = sent, expect = base;
    for (let i = 0; i < 5; i++) {
      // sparas bara om raden är den vi utgick från (databasen sätter ny tid i updated vid varje sparning)
      let up = sb.from('lv_decks').update(patch).eq('id', id);
      if (expect) up = up.eq('updated', expect.updated);
      const { data, error } = await up.select();
      fail(error);
      if (data?.length) {
        keepRow(data[0]);
        if (expect !== base) { // ihopslagen med en annan enhets ändringar: väntande sparningar och skärmen ska utgå från det nya
          const was = { ...base, ...sent };
          for (const j of q.jobs) j.patch = mergeDeck(was, j.patch, data[0]);
          window.dispatchEvent(new CustomEvent('lv-deck-merged', { detail: { id, was, deck: deckOut(data[0]) } }));
        }
        return data[0];
      }
      const now = expect ? await sb.from('lv_decks').select('*').eq('id', id).eq('owner', user.id).maybeSingle() : { data: null };
      fail(now.error);
      if (!now.data) throw new Error('Leken finns inte längre. Den kan ha tagits bort på en annan enhet.');
      expect = now.data;
      patch = mergeDeck(base, sent, expect);
    }
    throw new Error('Leken ändras på en annan enhet just nu. Försök igen.');
  }

  const route = async (path, opts = {}) => {
    const m = (opts.method || 'GET').toUpperCase();
    const body = opts.body || {};
    const url = new URL(path, location.origin);
    const p = url.pathname;

    if (p === '/api/state') {
      // Allt läses samtidigt. has() kollar om en tabell eller kolumn finns: saknas den (gammal databas) stängs bara den delen av.
      const has = async (table, col = 'id') => !(await sb.from(table).select(col).limit(0)).error;
      const [d, c, t, g, pr, w, l, cm, sh, wa, act, cmy, us, h6, h7, h10, h11, h12, h13, h14a, h14b, h15, h16, h17, h20] = await Promise.all([
        // bara egna rader – RLS släpper också igenom andras publika lekar och bytesrader
        sb.from('lv_decks').select('*').eq('owner', user.id).order('updated', { ascending: false }),
        allRows(() => sb.from('lv_collection').select('name, qty').eq('owner', user.id).order('name')),
        // v2
        allRows(() => sb.from('lv_collection').select('name, for_trade').eq('owner', user.id).gt('for_trade', 0).order('name')),
        sb.from('lv_games').select('*').order('played_on', { ascending: false }).order('created', { ascending: false }),
        sb.from('lv_profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
        // v3
        sb.from('lv_wishlist').select('*').order('created'),
        sb.from('lv_loans').select('*').order('lent_on', { ascending: false }),
        // v4: datum och utgåvor
        allRows(() => sb.from('lv_collection').select('name, added, prints').eq('owner', user.id).order('name')),
        // egna val i profilen: topplista (v7), bytesförslag (v8), aktivitet (v15), community (v20)
        sb.from('lv_profiles').select('share_games').eq('user_id', user.id).maybeSingle(),
        sb.from('lv_profiles').select('share_wants').eq('user_id', user.id).maybeSingle(),
        sb.from('lv_profiles').select('share_activity').eq('user_id', user.id).maybeSingle(),
        sb.from('lv_profiles').select('community').eq('user_id', user.id).maybeSingle(),
        // användare som går att välja som spelare (bara de som har ett namn)
        sb.from('lv_profiles').select('user_id, display_name').neq('display_name', '').limit(500),
        has('lv_decks', 'built'),       // v6: ihopbyggda lekar
        has('lv_events'),               // v7: spelkvällar
        has('lv_games', 'match_id'),    // v10: matcher loggas hos alla spelare
        has('lv_groups'),               // v11: grupper
        has('lv_groups', 'signup'),     // v12: gruppkoden fungerar som inbjudan, turneringsmatcher
        has('lv_tournaments'),          // v13: turneringar i molnet
        has('lv_decks', 'log'), has('lv_games', 'details'), // v14: ändringslogg per lek och matchdetaljer
        has('lv_activity'),             // v15: aktivitetsflöde
        has('lv_push_subs', 'endpoint'), // v16: push-notiser
        has('lv_decks', 'cover'),       // v17: egen lekbild
        has('lv_posts'),                // v20: egna anteckningar och community
      ]);
      fail(d.error); fail(c.error);
      v4 = !cm.error; v7 = h7 && !sh.error; v8 = !wa.error; v10 = h10;
      v11 = h11; v12 = v11 && h12; v13 = v12 && h13;
      v14 = h14a && h14b; v15 = v14 && !act.error && h15; v16 = v15 && h16; v17 = h17;
      v20 = !cmy.error && h20;
      for (const k of Object.keys(colQty)) delete colQty[k];
      for (const r of c.data) colQty[r.name] = r.qty;
      // läget hämtas ibland om bara för användarlistan: då ska lekarna i minnet fortfarande jämföras med det de utgick från
      for (const r of d.data) if (!deckRows.has(r.id)) keepRow(r);
      return {
        decks: d.data.map(deckOut),
        collection: Object.fromEntries(c.data.map(r => [r.name, r.qty])),
        trade: (v2 = !t.error, tradeMap = t.error ? {} : Object.fromEntries(t.data.map(r => [r.name, r.for_trade]))),
        games: g.error ? [] : g.data,
        wishlist: w.error ? [] : w.data.map(wishOut),
        loans: l.error ? [] : l.data,
        v3: !w.error, v4, v6: h6, v7, v8, v10, v11, v12, v13, v14, v15, v16, v17, v20,
        users: ((v10 && us.data) || []).map(r => ({ id: r.user_id, name: String(r.display_name || '').trim().slice(0, 20) })).filter(u => u.name),
        colmeta: v4 ? Object.fromEntries(cm.data.map(r => [r.name, { added: Date.parse(r.added), prints: r.prints || [] }])) : {},
        profile: { id: user.id, name: pr.data?.display_name || '', email: user.email, share: !!sh.data?.share_games, wants: !!wa.data?.share_wants, activity: v15 ? act.data?.share_activity !== false : false, community: v20 ? !!cmy.data?.community : false },
        cloud: true,
        settings: { svenskaMagicUrl: ls.get('lv-sm-url', SM_DEFAULT) },
      };
    }
    if (p === '/api/account' && m === 'DELETE') {
      const r = await sb.rpc('lv_delete_me');
      if (r.error && /lv_delete_me|function|schema cache/i.test(r.error.message)) throw new Error('funktionen är inte på plats i databasen än (v18)');
      fail(r.error);
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      return {};
    }
    if (p === '/api/profile' && m === 'PUT') {
      const name = String(body.name || '').trim().slice(0, 40);
      fail((await sb.from('lv_profiles').upsert({ user_id: user.id, display_name: name, ...(typeof body.share === 'boolean' ? { share_games: body.share } : {}), ...(v8 && typeof body.wants === 'boolean' ? { share_wants: body.wants } : {}), ...(v15 && typeof body.activity === 'boolean' ? { share_activity: body.activity } : {}), ...(v20 && typeof body.community === 'boolean' ? { community: body.community } : {}) })).error);
      return { name };
    }
    if (p === '/api/trade' && m === 'PUT') {
      for (const [name, n] of Object.entries(body)) {
        fail((await sb.from('lv_collection').update({ for_trade: Math.max(0, n | 0) }).eq('owner', user.id).eq('name', name)).error);
        if (n > 0) tradeMap[name] = n | 0; else delete tradeMap[name];
      }
      return {};
    }
    // andras publika lekar och bytesrader, med visningsnamn
    async function names(ids) {
      if (!ids.length) return {};
      if (v20) {
        const { data, error } = await sb.rpc('lv_names', { p_ids: [...new Set(ids)].slice(0, 500) });
        if (!error) return Object.fromEntries((data || []).map(r => [r.user_id, r.name]));
      }
      const { data } = await sb.from('lv_profiles').select('user_id, display_name').in('user_id', [...new Set(ids)]);
      return Object.fromEntries((data || []).map(r => [r.user_id, r.display_name]));
    }
    if (p === '/api/trade-wants') {
      if (!v8) return [];
      const { data, error } = await sb.rpc('lv_trade_wants');
      fail(error); return data;
    }
    // ---------- push-notiser (v16) ----------
    if (p === '/api/push-sub') {
      if (!v16) throw new Error('Notiser är inte påslagna i databasen');
      const ep = String(body.endpoint || url.searchParams.get('endpoint') || '').slice(0, 1000);
      if (!/^https:\/\//.test(ep)) throw new Error('Ogiltig prenumeration');
      if (m === 'GET') { const { data, error } = await sb.from('lv_push_subs').select('prefs').eq('endpoint', ep).maybeSingle(); fail(error); return data; }
      if (m === 'DELETE') { fail((await sb.from('lv_push_subs').delete().eq('endpoint', ep)).error); return { ok: true }; }
      const pf = body.prefs || {}, prefs = Object.fromEntries(['event', 'tour', 'booking', 'feed'].map(k => [k, !!pf[k]]));
      fail((await sb.from('lv_push_subs').upsert({ endpoint: ep, owner: user.id, p256dh: String(body.p256dh || '').slice(0, 200), auth: String(body.auth || '').slice(0, 100), prefs })).error);
      return { prefs };
    }
    if (p === '/api/push' && m === 'POST') {
      if (!v16) return { sent: 0 };
      const { data, error } = await sb.functions.invoke('push', { body: { kind: body.kind, args: body.args || {}, to: body.to || [] } });
      if (error) throw new Error(error.message || 'Kunde inte skicka notisen');
      return data;
    }
    // ---------- aktivitetsflöde (v15) ----------
    if (p === '/api/activity' && m === 'GET') {
      if (!v15) return [];
      const { data, error } = await sb.from('lv_activity').select('id, owner, kind, text, key, created').order('created', { ascending: false }).limit(80);
      fail(error); return data;
    }
    if (p === '/api/activity' && m === 'POST') {
      if (!v15) return null;
      const kind = ['deck', 'streak', 'cards', 'badge', 'win'].includes(body.kind) ? body.kind : null;
      const text = String(body.text || '').trim().slice(0, 200), key = String(body.key || '').slice(0, 80);
      if (!kind || !text || !key) return null;
      const { data, error } = await sb.from('lv_activity').upsert({ owner: user.id, kind, text, key, created: new Date().toISOString() }, { onConflict: 'owner,key' }).select().single();
      fail(error); return data;
    }
    if (p === '/api/leaderboard') {
      if (!v7) return [];
      const { data, error } = await sb.rpc('lv_leaderboard');
      fail(error); return data;
    }
    if (p === '/api/value-log' && m === 'GET') {
      if (!v7) return [];
      const { data, error } = await sb.from('lv_value_log').select('day, value_eur, cards, prices').order('day', { ascending: false }).limit(400);
      fail(error); return data.map(x => ({ ...x, value_eur: +x.value_eur }));
    }
    if (p === '/api/value-log' && m === 'PUT') {
      const { data, error } = await sb.from('lv_value_log').upsert({ owner: user.id, day: localDay(), value_eur: Math.max(0, +body.value_eur || 0), cards: Math.max(0, body.cards | 0), prices: body.prices || {} })
        .select('day, value_eur, cards, prices').single();
      fail(error); return { ...data, value_eur: +data.value_eur };
    }
    // ---------- grupper (v11) ----------
    if (p === '/api/groups' && m === 'GET') {
      const [g, mb] = await Promise.all([
        sb.from('lv_groups').select('id, name, owner, code, created' + (v12 ? ', signup' : '')).order('created'),
        sb.from('lv_group_members').select('group_id, user_id, joined').order('joined'),
      ]);
      fail(g.error); fail(mb.error);
      const ids = [...new Set(mb.data.map(x => x.user_id))];
      const pr = ids.length ? await sb.from('lv_profiles').select('user_id, display_name').in('user_id', ids) : { data: [] };
      const nm = Object.fromEntries((pr.data || []).map(x => [x.user_id, String(x.display_name || '').trim()]));
      return g.data.map(x => ({ ...x, mine: x.owner === user.id,
        members: mb.data.filter(y => y.group_id === x.id).map(y => ({ id: y.user_id, name: nm[y.user_id] || '', me: y.user_id === user.id, owner: y.user_id === x.owner })) }));
    }
    const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); fail(error); return data; };
    if (p === '/api/groups' && m === 'POST') return { id: await rpc('lv_group_create', { p_name: String(body.name || '').trim().slice(0, 40) }) };
    if (p === '/api/groups/join' && m === 'POST') return { id: await rpc('lv_group_join', { p_code: String(body.code || '').trim().toUpperCase().slice(0, 20) }) };
    const grm = p.match(/^\/api\/groups\/([0-9a-f-]{36})(\/leave|\/kick)?$/);
    if (grm && grm[2] === '/leave' && m === 'POST') { await rpc('lv_group_leave', { p_group: grm[1] }); return { ok: true }; }
    if (grm && grm[2] === '/kick' && m === 'POST') { await rpc('lv_group_kick', { p_group: grm[1], p_user: body.user }); return { ok: true }; }
    if (grm && !grm[2] && m === 'PUT') { await rpc('lv_group_update', { p_group: grm[1], p_name: String(body.name || ''), p_new_code: !!body.newCode, ...(v12 && typeof body.signup === 'boolean' ? { p_signup: body.signup } : {}) }); return { ok: true }; }
    if (grm && !grm[2] && m === 'DELETE') { await rpc('lv_group_delete', { p_group: grm[1] }); return { ok: true }; }

    // ---------- turneringar (v13) ----------
    if (p === '/api/tournaments' && m === 'GET') {
      if (!v13) return [];
      const [t, pl] = await Promise.all([
        sb.from('lv_tournaments').select('*').order('created', { ascending: false }).limit(50),
        sb.from('lv_tour_players').select('*'),
      ]);
      fail(t.error); fail(pl.error);
      const nm = await names(pl.data.map(x => x.user_id));
      return t.data.map(x => ({ ...x, mine: x.owner === user.id,
        players: pl.data.filter(y => y.tour_id === x.id).map(y => ({ id: y.user_id, name: String(nm[y.user_id] || 'Okänd').slice(0, 20), status: y.status, deck_id: y.deck_id, deck_name: y.deck_name, me: y.user_id === user.id, owner: y.user_id === x.owner })) }));
    }
    if (p === '/api/tournaments' && m === 'POST') {
      return { id: await rpc('lv_tour_create', { p_name: String(body.name || 'Turnering').trim().slice(0, 60) || 'Turnering', p_kind: body.kind === 'pod' ? 'pod' : 'duel',
        p_life: [20, 25, 30, 40].includes(+body.life) ? +body.life : 20, p_rounds: Math.max(1, Math.min(8, body.rounds | 0 || 3)), p_players: (body.players || []).slice(0, 31), p_deck: body.deck || null }) };
    }
    const tm = p.match(/^\/api\/tournaments\/([0-9a-f-]{36})(\/respond|\/start|\/log)?$/);
    if (tm && tm[2] === '/respond' && m === 'POST') { await rpc('lv_tour_respond', { p_tour: tm[1], p_accept: !!body.accept, p_deck: body.deck || null }); return { ok: true }; }
    if (tm && tm[2] === '/start' && m === 'POST') return { ver: await rpc('lv_tour_start', { p_tour: tm[1], p_state: body.state, p_rounds: body.rounds | 0 || null }) };
    if (tm && tm[2] === '/log' && m === 'POST') return { added: await rpc('lv_tour_log', { p_tour: tm[1], p_round: body.round | 0, p_index: body.index | 0 }) };
    if (tm && !tm[2] && m === 'PUT') return { ver: await rpc('lv_tour_save', { p_tour: tm[1], p_state: body.state, p_ver: body.ver | 0, p_done: !!body.done, p_rounds: body.rounds | 0 || null }) };
    if (tm && !tm[2] && m === 'DELETE') { await rpc('lv_tour_delete', { p_tour: tm[1] }); return { ok: true }; }

    if (p === '/api/events' && m === 'GET') {
      if (!v7) return [];
      const { data, error } = await sb.from('lv_events').select('*').order('created', { ascending: false }).limit(50);
      fail(error);
      const ids = data.map(e => e.id);
      const { data: reps, error: e2 } = ids.length ? await sb.from('lv_event_replies').select('*').in('event', ids) : { data: [] };
      fail(e2);
      const nm = await names([...data.map(e => e.owner), ...reps.map(r => r.user_id)]);
      return data.map(e => ({ ...e, mine: e.owner === user.id, ownerName: nm[e.owner] || 'Okänd',
        replies: reps.filter(r => r.event === e.id).map(r => ({ ...r, mine: r.user_id === user.id, name: nm[r.user_id] || 'Okänd' })) }));
    }
    const when = a => (Array.isArray(a) ? a : []).filter(x => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x)).slice(0, 6);
    if (p === '/api/events' && m === 'POST') {
      const { data, error } = await sb.from('lv_events').insert({ title: String(body.title || '').slice(0, 80), place: String(body.place || '').slice(0, 120), note: String(body.note || '').slice(0, 500), options: when(body.options) }).select().single();
      fail(error); return data;
    }
    const evm = p.match(/^\/api\/events\/([\w-]+)$/);
    if (evm && m === 'PUT') {
      const patch = { updated: new Date().toISOString() };
      if (typeof body.chosen === 'string') patch.chosen = when([body.chosen])[0] || null;
      if (Array.isArray(body.pods)) patch.pods = body.pods.slice(0, 20);
      const { data, error } = await sb.from('lv_events').update(patch).eq('id', evm[1]).select().single();
      fail(error); return data;
    }
    if (evm && m === 'DELETE') { fail((await sb.from('lv_events').delete().eq('id', evm[1])).error); return { ok: true }; }
    const rvm = p.match(/^\/api\/events\/([\w-]+)\/reply$/);
    if (rvm && m === 'PUT') {
      const { error } = await sb.from('lv_event_replies').upsert({ event: rvm[1], user_id: user.id, dates: when(body.dates), deck_name: String(body.deck_name || '').slice(0, 80), bracket: body.bracket >= 1 && body.bracket <= 5 ? body.bracket | 0 : null, updated: new Date().toISOString() });
      fail(error); return { ok: true };
    }
    // ---------- v20: egna anteckningar ----------
    if (p === '/api/deck-notes' && m === 'GET') {
      if (!v20) return [];
      const { data, error } = await sb.from('lv_deck_notes').select('*').eq('owner', user.id).order('created', { ascending: false }).limit(2000);
      fail(error); return data;
    }
    if (p === '/api/deck-notes' && m === 'POST') {
      if (!v20) throw new Error('Anteckningar kräver att databasen är uppdaterad (v20)');
      const { data, error } = await sb.from('lv_deck_notes').insert({ deck: body.deck, body: String(body.body || '').trim().slice(0, 4000), ...(Date.parse(body.created) < Date.now() ? { created: new Date(body.created).toISOString(), updated: new Date(body.created).toISOString() } : {}) }).select().single();
      fail(error); return data;
    }
    const dnm = p.match(/^\/api\/deck-notes\/([0-9a-f-]{36})$/);
    if (dnm && m === 'PUT') {
      const { data, error } = await sb.from('lv_deck_notes').update({ body: String(body.body || '').trim().slice(0, 4000), updated: new Date().toISOString() }).eq('id', dnm[1]).select().single();
      fail(error); return data;
    }
    if (dnm && m === 'DELETE') { fail((await sb.from('lv_deck_notes').delete().eq('id', dnm[1])).error); return { ok: true }; }
    // ---------- v20: community ----------
    if (p === '/api/posts' && m === 'GET') {
      if (!v20) return { posts: [], admin: false };
      const [{ data, error }, adm] = await Promise.all([sb.from('lv_posts').select('*').order('created', { ascending: false }).limit(150), sb.rpc('lv_admin')]);
      fail(error);
      const ids = data.map(x => x.id);
      const { data: reps, error: e2 } = ids.length ? await sb.from('lv_post_replies').select('*').in('post', ids).order('created') : { data: [] };
      fail(e2);
      const nm = await names([...data.map(x => x.owner), ...reps.map(x => x.owner)]);
      return { admin: !!adm.data, posts: data.map(x => ({ ...x, mine: x.owner === user.id, ownerName: nm[x.owner] || 'Okänd',
        replies: reps.filter(r => r.post === x.id).map(r => ({ ...r, mine: r.owner === user.id, ownerName: nm[r.owner] || 'Okänd' })) })) };
    }
    const kindOk = k => ['post', 'wanted', 'offer', 'event'].includes(k) ? k : 'post';
    const postBody = b => {
      const kind = kindOk(b.kind), at = kind === 'event' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(b.event_at || '') ? new Date(b.event_at).toISOString() : null;
      return { kind, body: String(b.body || '').trim().slice(0, 2000), card: String(b.card || '').trim().slice(0, 150) || null, event_at: at, place: kind === 'event' ? String(b.place || '').trim().slice(0, 120) || null : null };
    };
    if (p === '/api/posts' && m === 'POST') {
      if (!v20) throw new Error('Community kräver att databasen är uppdaterad (v20)');
      const { data, error } = await sb.from('lv_posts').insert(postBody(body)).select().single();
      fail(error); return data;
    }
    const pom = p.match(/^\/api\/posts\/([0-9a-f-]{36})(\/reply)?$/);
    if (pom && !pom[2] && m === 'PUT') {
      const { data, error } = await sb.from('lv_posts').update({ ...postBody(body), edited: new Date().toISOString() }).eq('id', pom[1]).select().single();
      fail(error); return data;
    }
    if (pom && !pom[2] && m === 'DELETE') {
      const { data, error } = await sb.from('lv_posts').delete().eq('id', pom[1]).select('id');
      fail(error); if (!data?.length) throw new Error('Inlägget kunde inte tas bort');
      return { ok: true };
    }
    if (pom && pom[2] && m === 'POST') {
      const { data, error } = await sb.from('lv_post_replies').insert({ post: pom[1], body: String(body.body || '').trim().slice(0, 1000) }).select().single();
      fail(error); return data;
    }
    const prm = p.match(/^\/api\/replies\/([0-9a-f-]{36})$/);
    if (prm && m === 'DELETE') {
      const { data, error } = await sb.from('lv_post_replies').delete().eq('id', prm[1]).select('id');
      fail(error); if (!data?.length) throw new Error('Svaret kunde inte tas bort');
      return { ok: true };
    }
    if (p === '/api/community/cards') {
      if (!v20) return [];
      return (await rpc('lv_card_search', { p_q: String(url.searchParams.get('q') || '').slice(0, 60) })) || [];
    }
    if (p === '/api/community/players') {
      if (!v20) return [];
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 40);
      if (q) return (await rpc('lv_player_search', { p_q: q })) || [];
      // alla som valt att synas, 50 åt gången (lv_player_list kommer med v21; innan dess bara namnen)
      const off = Math.max(0, Math.min(100000, parseInt(url.searchParams.get('offset'), 10) || 0));
      try { return (await rpc('lv_player_list', { p_offset: off })) || []; }
      catch {
        if (off) return [];
        const ids = (await rpc('lv_community_ids')) || [];
        const nm = ids.length ? (await rpc('lv_names', { p_ids: ids.slice(0, 500) })) || [] : [];
        return nm.filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name, 'sv')).slice(0, 50).map(x => ({ user_id: x.user_id, name: x.name, decks: null, trades: null }));
      }
    }
    const plm = p.match(/^\/api\/community\/player\/([0-9a-f-]{36})$/);
    if (plm) {
      const d = v20 ? await rpc('lv_player', { p_id: plm[1] }) : null;
      if (!d) return null;
      return { ...d, decks: (d.decks || []).map(x => ({ ...deckOut({ ...x, owner: d.id }), ownerName: d.name })) };
    }
    if (p === '/api/public-decks') {
      const { data, error } = await sb.from('lv_decks').select('id, owner, name, format, cards, notes, updated' + (v17 ? ', cover' : '')).eq('public', true).neq('owner', user.id).order('updated', { ascending: false }).limit(200);
      fail(error);
      const nm = await names(data.map(x => x.owner));
      return data.map(x => ({ ...deckOut(x), ownerName: nm[x.owner] || 'Okänd' }));
    }
    if (p === '/api/trades') {
      const { data, error } = await allRows(() => sb.from('lv_collection').select('owner, name, for_trade' + (v4 ? ', prints' : '')).gt('for_trade', 0).neq('owner', user.id).order('owner').order('name'));
      fail(error);
      const nm = await names(data.map(x => x.owner));
      return data.map(x => ({ name: x.name, qty: x.for_trade, owner: x.owner, ownerName: nm[x.owner] || 'Okänd', prints: x.prints || [] }));
    }
    // bokningar i bytesbörsen (v4): mina förfrågningar och förfrågningar på mina kort
    if (p === '/api/bookings' && m === 'GET') {
      if (!v4) return [];
      const { data, error } = await sb.from('lv_bookings').select('*').order('created', { ascending: false }).limit(300);
      fail(error);
      const nm = await names(data.map(x => (x.seller === user.id ? x.requester : x.seller)));
      return data.map(x => ({ ...x, mine: x.requester === user.id, other: nm[x.seller === user.id ? x.requester : x.seller] || 'Okänd' }));
    }
    if (p === '/api/bookings' && m === 'POST') {
      const { data, error } = await sb.from('lv_bookings').insert({
        seller: body.seller, name: String(body.name || '').slice(0, 150), qty: Math.max(1, Math.min(99, body.qty | 0 || 1)), note: String(body.note || '').slice(0, 300),
      }).select().single();
      if (error && /row-level security/i.test(error.message)) throw new Error('Kortet finns inte längre till byte');
      fail(error); return { ...data, mine: true };
    }
    const bm = p.match(/^\/api\/bookings\/([\w-]+)$/);
    if (bm && m === 'PUT') {
      const patch = { updated: new Date().toISOString() };
      if (['requested', 'accepted', 'declined', 'done', 'cancelled'].includes(body.status)) patch.status = body.status;
      if (typeof body.reply === 'string') patch.reply = body.reply.slice(0, 300);
      const { data, error } = await sb.from('lv_bookings').update(patch).eq('id', bm[1]).select().single();
      fail(error); return data;
    }
    if (bm && m === 'DELETE') { fail((await sb.from('lv_bookings').delete().eq('id', bm[1])).error); return { ok: true }; }
    if (p === '/api/games' && m === 'POST') {
      const row = {
        deck_id: body.deck_id || null, deck_name: String(body.deck_name || 'Okänd lek').slice(0, 80),
        played_on: body.played_on || localDay(), result: ['win', 'loss', 'draw'].includes(body.result) ? body.result : 'loss',
        players: Math.max(2, Math.min(10, body.players | 0 || 2)), opponents: String(body.opponents || '').slice(0, 300), notes: String(body.notes || '').slice(0, 1000),
        ...(v14 && body.details ? { details: cleanDetails(body.details) } : {}),
      };
      // från livräknaren: samma match kan redan vara loggad åt mig av någon annan, då fylls leken i
      if (v10 && (/^liv-\d{1,16}$/.test(body.match_id || '') || (v12 && /^tur-\d{1,16}$/.test(body.match_id || '')))) {
        const { data, error } = await sb.from('lv_games').upsert({ ...row, owner: user.id, match_id: body.match_id }, { onConflict: 'owner,match_id' }).select().single();
        fail(error); return data;
      }
      const { data, error } = await sb.from('lv_games').insert(row).select().single();
      fail(error); return data;
    }
    if (p === '/api/match-log' && m === 'POST') {
      if (!v10) return 0;
      const { data, error } = await sb.rpc('lv_log_match', { p_match: String(body.match || ''), p_players: (body.players || []).slice(0, 6), p_winner: body.winner == null ? null : body.winner | 0, p_minutes: Math.max(0, body.minutes | 0), ...(v12 && /^[0-3]-[0-3](-[0-3])?$/.test(body.score || '') ? { p_score: body.score } : {}) });
      fail(error); return data;
    }
    const gm = p.match(/^\/api\/games\/([\w-]+)$/);
    if (gm && m === 'DELETE') { fail((await sb.from('lv_games').delete().eq('id', gm[1])).error); return { ok: true }; }
    if (gm && m === 'PUT') {
      const patch = {};
      if ('deck_name' in body) Object.assign(patch, { deck_id: body.deck_id || null, deck_name: String(body.deck_name || 'Okänd lek').slice(0, 80) });
      if (/^\d{4}-\d{2}-\d{2}$/.test(body.played_on || '')) patch.played_on = body.played_on;
      if (['win', 'loss', 'draw'].includes(body.result)) patch.result = body.result;
      if ('players' in body) patch.players = Math.max(2, Math.min(10, body.players | 0 || 2));
      if ('opponents' in body) patch.opponents = String(body.opponents || '').slice(0, 300);
      if ('notes' in body) patch.notes = String(body.notes || '').slice(0, 1000);
      if (v14 && 'details' in body) patch.details = cleanDetails(body.details);
      const { data, error } = await sb.from('lv_games').update(patch).eq('id', gm[1]).select().single();
      fail(error); return data;
    }
    if (p === '/api/wishlist' && m === 'PUT') {
      const row = { owner: user.id, name: String(body.name || '').slice(0, 150) };
      for (const k of ['qty', 'max_price', 'last_price', 'in_stock', 'checked_at', 'alert', 'note']) if (k in body) row[k] = body[k];
      const { data, error } = await sb.from('lv_wishlist').upsert(row).select().single();
      fail(error); return wishOut(data);
    }
    if (p === '/api/wishlist' && m === 'DELETE') { fail((await sb.from('lv_wishlist').delete().eq('owner', user.id).eq('name', url.searchParams.get('name'))).error); return { ok: true }; }
    if (p === '/api/loans' && m === 'POST') {
      const { data, error } = await sb.from('lv_loans').insert({
        name: String(body.name || '').slice(0, 150), qty: Math.max(1, Math.min(99, body.qty | 0 || 1)), borrower: String(body.borrower || '').trim().slice(0, 60),
        lent_on: body.lent_on || localDay(), note: String(body.note || '').slice(0, 200),
      }).select().single();
      fail(error); return data;
    }
    const lm = p.match(/^\/api\/loans\/([\w-]+)$/);
    if (lm && m === 'DELETE') { fail((await sb.from('lv_loans').delete().eq('id', lm[1])).error); return { ok: true }; }
    if (p === '/api/decks' && m === 'POST') {
      const { data, error } = await sb.from('lv_decks').insert({
        name: String(body.name || 'Ny lek').slice(0, 80), format: FMT_OK.includes(body.format) ? body.format : 'commander',
      }).select().single();
      fail(error); keepRow(data); return deckOut(data);
    }
    const dm = p.match(/^\/api\/decks\/([\w-]+)$/);
    if (dm && m === 'PUT') {
      if (!v17 && typeof body.cover === 'string') { const cv = cleanCover(body.cover), all = localCovers(); if (cv) all[dm[1]] = cv; else delete all[dm[1]]; ls.set('lv-covers', all); }
      return deckOut(await saveDeck(dm[1], deckPatch(body)));
    }
    if (dm && m === 'DELETE') { const { error } = await sb.from('lv_decks').delete().eq('id', dm[1]); fail(error); return { ok: true }; }

    if (p === '/api/collection' && m === 'PUT') {
      const up = [], del = [];
      for (const [name, qty] of Object.entries(body)) {
        const n = Math.max(0, Math.min(999, qty | 0));
        if (n) up.push({ owner: user.id, name: name.slice(0, 150), qty: n, ...(v2 ? { for_trade: Math.min(tradeMap[name] || 0, n) } : {}), ...(v4 && n > (colQty[name] || 0) ? { added: new Date().toISOString() } : {}) });
        else del.push(name);
        if (n) colQty[name] = n; else delete colQty[name];
        if (tradeMap[name]) { if (n) tradeMap[name] = Math.min(tradeMap[name], n); else delete tradeMap[name]; }
      }
      if (up.length) fail((await sb.from('lv_collection').upsert(up)).error);
      if (del.length) fail((await sb.from('lv_collection').delete().eq('owner', user.id).in('name', del)).error);
      return {};
    }
    if (p === '/api/prints' && m === 'PUT') {
      if (!v4) throw new Error('Utgåvor kräver databasuppdateringen v4');
      const prints = cleanPrints(body.prints);
      fail((await sb.from('lv_collection').update({ prints }).eq('owner', user.id).eq('name', String(body.name || ''))).error);
      return { prints };
    }
    if (p === '/api/prints' && m === 'GET') {
      const name = url.searchParams.get('name') || '';
      // alla språk, flera sidor
      let { status, body: b } = await scry('https://api.scryfall.com/cards/search?unique=prints&include_multilingual=true&order=released&q=' + encodeURIComponent('!"' + name.replace(/"/g, '') + '"'));
      if (status === 404) return [];
      const data = [...(b.data || [])];
      for (let i = 0; i < 5 && b.has_more && b.next_page; i++) { ({ body: b } = await scry(b.next_page)); data.push(...(b.data || [])); }
      return data.filter(c => c.name.toLowerCase() === name.toLowerCase() || c.name.split(' // ')[0].toLowerCase() === name.toLowerCase()).map(slimPrint);
    }
    if (p === '/api/prices' && m === 'POST') {
      const out = {}, ids = [...new Set(body.ids || [])].filter(x => /^[0-9a-f-]{36}$/.test(x)).slice(0, 600);
      for (let i = 0; i < ids.length; i += 75) {
        const { body: b } = await scry('https://api.scryfall.com/cards/collection', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) }),
        });
        for (const c of b.data || []) out[c.id] = { eur: c.prices?.eur ? Number(c.prices.eur) : null, eur_foil: c.prices?.eur_foil ? Number(c.prices.eur_foil) : null };
      }
      return out;
    }
    if (p === '/api/settings' && m === 'PUT') {
      if (typeof body.svenskaMagicUrl === 'string') ls.set('lv-sm-url', body.svenskaMagicUrl.slice(0, 300) || SM_DEFAULT);
      return { svenskaMagicUrl: ls.get('lv-sm-url', SM_DEFAULT) };
    }

    if (p === '/api/cards') return lookupCards(Array.isArray(body.names) ? body.names.slice(0, 400) : [], !!body.fresh);
    if (p === '/api/search') {
      const { status, body: b } = await scry('https://api.scryfall.com/cards/search?order=edhrec&q=' + encodeURIComponent((url.searchParams.get('q') || '') + ' prefer:eur-low'));
      if (status === 404) return { cards: [], total: 0 };
      const cards = (b.data || []).slice(0, Math.min(175, +url.searchParams.get('max') || 60)).map(slimCard);
      cards.forEach(remember); persistCards();
      return { cards, total: b.total_cards || cards.length };
    }
    if (p === '/api/autocomplete') {
      const { body: b } = await scry('https://api.scryfall.com/cards/autocomplete?q=' + encodeURIComponent(url.searchParams.get('q') || ''));
      return b.data || [];
    }
    if (p === '/api/fuzzy') {
      const { status, body: b } = await scry('https://api.scryfall.com/cards/named?fuzzy=' + encodeURIComponent(url.searchParams.get('q') || ''));
      if (status === 404) return { notFound: true };
      const { cards } = await lookupCards([b.name]);
      return { ...(cards[b.name] || slimCard(b)), print: slimPrint(b) };
    }
    async function extern(payload) {
      const { data, error } = await sb.functions.invoke('extern', { body: payload });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).error || msg; } catch {}
        throw new Error(msg);
      }
      return data;
    }
    if (p === '/api/combos') return extern({ action: 'combos', commanders: body.commanders, main: body.main });
    if (p === '/api/archidekt') return extern({ action: 'archidekt', id: url.searchParams.get('id') });
    if (p === '/api/rules') return extern({ action: 'rules' });
    if (p === '/api/rulings') {
      const id = url.searchParams.get('id') || '';
      if (!/^[0-9a-f-]{36}$/.test(id)) return [];
      const { status, body: b } = await scry(`https://api.scryfall.com/cards/${id}/rulings`);
      return status === 404 ? [] : (b.data || []).map(r => ({ date: r.published_at, text: r.comment, source: r.source }));
    }
    if (p === '/api/alara') {
      const { data, error } = await sb.functions.invoke('alara', { body: { name: url.searchParams.get('name') } });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).error || msg; } catch {}
        throw new Error(msg);
      }
      return data;
    }
    throw new Error('okänd väg ' + p);
  };

  // Har inloggningen gått ut nekar databasen allt (401 / permission denied) och appen ser ut
  // att fungera men sparar inget. Förnya sessionen och försök igen, annars logga in på nytt.
  const authLost = e => /permission denied|JWT|not authenticated|401|403/i.test(String(e && e.message || e));
  let relogging = false;
  window.LV_BACKEND = async (path, opts) => {
    try { return await route(path, opts); }
    catch (e) {
      if (!authLost(e) || relogging) throw e;
      const r = await sb.auth.refreshSession().catch(err => ({ error: err }));
      const u = r.error ? null : (await sb.auth.getUser()).data?.user;
      if (u) { user = u; return await route(path, opts); }
      relogging = true;
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      alert('Du har blivit utloggad. Logga in igen så sparas allt som vanligt.');
      location.reload();
      throw new Error('Utloggad – logga in igen');
    }
  };
})();
