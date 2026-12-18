// Manakeep – regler och format (laddas efter app.js)
'use strict';

// ---------- regler ----------
const RULES_SV = {
  commander: `<h2>Commander i korthet</h2>
    <ul>
      <li><b>Leken:</b> exakt 100 kort inklusive befälhavaren. Bara ett exemplar av varje kort, utom basländer och kort som säger något annat (t.ex. Relentless Rats).</li>
      <li><b>Befälhavaren:</b> en legendarisk varelse, eller ett kort där det står att det kan vara befälhavare. Två befälhavare går bara med t.ex. <i>Partner</i>, <i>Friends forever</i>, <i>Choose a Background</i> eller <i>Doctor's companion</i>.</li>
      <li><b>Färgidentitet:</b> alla kort i leken måste hålla sig inom befälhavarens färgidentitet. Den räknas från manakostnaden <i>och</i> manasymboler i regeltexten.</li>
      <li><b>Start:</b> 40 liv. Befälhavaren börjar i <i>command zone</i>, utanför leken.</li>
      <li><b>Commander tax:</b> du kan spela befälhavaren från command zone. Den kostar {2} mer för varje gång du redan spelat den därifrån.</li>
      <li><b>Tillbaka till command zone:</b> om befälhavaren skulle hamna på kyrkogården, i exil, på handen eller i biblioteket får du flytta den till command zone i stället.</li>
      <li><b>Befälhavarskada:</b> en spelare som fått 21 stridsskada från samma befälhavare under matchen förlorar.</li>
      <li><b>Mulligan:</b> London-mulligan (dra 7, lägg lika många kort som du tagit mulligan under biblioteket). I multiplayer är första mulligan gratis.</li>
      <li><b>Förlust:</b> 0 liv, 10 giftmarkörer, 21 befälhavarskada, eller att du ska dra ur ett tomt bibliotek.</li>
      <li><b>Multiplayer:</b> alla mot alla. Du får attackera vilka motståndare du vill, och fördela anfallarna mellan dem.</li>
    </ul>`,
  turn: `<h2>Turens delar</h2>
    <ol>
      <li><b>Början:</b> <i>untap</i> (vänd upp dina kort), <i>upkeep</i> (förmågor som triggar "at the beginning of your upkeep"), <i>draw</i> (dra ett kort). I en match med två spelare drar den som börjar inget kort första turen. I multiplayer drar alla.</li>
      <li><b>Första huvudfasen:</b> spela länder (ett per tur), varelser, sorceries och andra kort.</li>
      <li><b>Strid:</b> början på striden → välj anfallare → försvararen väljer blockerare → skada (first strike delar ut skada före övriga) → slut på striden.</li>
      <li><b>Andra huvudfasen:</b> samma som den första.</li>
      <li><b>Slut:</b> <i>end step</i> (förmågor som triggar "at the beginning of the end step"), sedan <i>cleanup</i>: släng ner till 7 kort på handen, skada på varelser försvinner och "until end of turn"-effekter tar slut.</li>
    </ol>
    <h2>Stacken och prioritet</h2>
    <ul>
      <li>Spells och förmågor läggs på <b>stacken</b>. Alla får chans att svara (prioritet). Det som lades sist löses först.</li>
      <li><b>Instants</b> och förmågor kan spelas när du har prioritet, även på andras tur. Sorceries, varelser och liknande bara i din egen huvudfas när stacken är tom.</li>
      <li><b>Manaförmågor</b> (t.ex. att tappa ett land för mana) går inte via stacken och kan inte svaras på.</li>
      <li><b>Triggade förmågor</b> ("when", "whenever", "at") läggs på stacken nästa gång någon skulle få prioritet. Triggar flera samtidigt väljer varje spelare ordningen på sina egna.</li>
      <li>Ett spell som motverkas (<i>countered</i>) gör ingenting och läggs på kyrkogården.</li>
    </ul>`,
  modern: `<h2>Modern i korthet</h2>
    <ul>
      <li><b>Leken:</b> minst 60 kort. Högst 4 exemplar av varje kort, utom basländer och kort som säger något annat.</li>
      <li><b>Sidobräda:</b> upp till 15 kort. Mellan partierna i en match får du byta kort mellan leken och sidobrädan, så länge leken har minst 60 kort.</li>
      <li><b>Vilka kort:</b> kort från Eighth Edition (2003) och framåt, plus utgåvor gjorda direkt för Modern som Modern Horizons. Formatet roterar inte. Kolla alltid <a href="#/regler/bannade">bannlistan</a>.</li>
      <li><b>Start:</b> 20 liv, dra 7 kort. London-mulligan: dra 7 nya och lägg lika många kort som du tagit mulligan under biblioteket. Ingen gratis mulligan.</li>
      <li><b>Första turen:</b> den som börjar drar inget kort.</li>
      <li><b>Matcher:</b> spelas oftast bäst av tre partier. Förloraren av förra partiet väljer vem som börjar nästa.</li>
      <li><b>Förlust:</b> 0 liv, 10 giftmarkörer, eller att du ska dra ur ett tomt bibliotek.</li>
    </ul>`,
  formats: `<h2>Andra format</h2>
    <table><tbody>
      <tr><td><b>Standard</b></td><td>60 kort, högst 4 av varje, 15 i sidobrädan, 20 liv. Bara de senaste årens utgåvor – formatet roterar, så gamla utgåvor faller bort en gång om året.</td></tr>
      <tr><td><b>Pioneer</b></td><td>Som Modern men med kort från Return to Ravnica (2012) och framåt. Roterar inte.</td></tr>
      <tr><td><b>Pauper</b></td><td>60 kort, högst 4 av varje. Bara kort som har tryckts som <i>common</i>. Billigt att spela.</td></tr>
      <tr><td><b>Legacy</b></td><td>60 kort, högst 4 av varje. Nästan alla kort som någonsin gjorts är tillåtna, utom de på bannlistan.</td></tr>
      <tr><td><b>Vintage</b></td><td>Alla kort är tillåtna, men vissa är <i>restricted</i>: högst 1 exemplar.</td></tr>
      <tr><td><b>Limited</b></td><td>Draft eller sealed: du bygger leken av kort du öppnar på plats. Minst 40 kort, så många av varje som du har, basländer får du låna fritt. 20 liv.</td></tr>
      <tr><td><b>Brawl</b></td><td>Som Commander, men främst på MTG Arena: 60 kort med Standard-kort. Historic Brawl har 100 kort och fler tillåtna kort.</td></tr>
    </tbody></table>
    <p class="small muted">Manakeep bygger och kontrollerar Commander- och Modern-lekar.</p>`,
  brackets: `<h2>Commander Brackets</h2>
    <p class="muted">Wizards indelning för att hitta jämna matcher (beta, uppdaterad 14 december 2026). Det är förväntningar att prata om före matchen, inte hårda regler – bordet kan komma överens om annat.</p>
    <table><tbody>
      <tr><td><b>1</b></td><td><b>Exhibition</b> – tema och skoj före styrka, "rule of cool". Ungefär 9 turer att bygga upp innan man förlorar. Inga game changers, högst en avsiktlig extra tur, inga kombos med två kort, ingen massförstörelse av länder.</td></tr>
      <tr><td><b>2</b></td><td><b>Battlecruiser</b> – lugnt och framåt, man vinner steg för steg över flera turer. Ungefär 8 turer. Inga game changers, högst en avsiktlig extra tur, inga kombos med två kort, ingen massförstörelse av länder.</td></tr>
      <tr><td><b>3</b></td><td><b>Clash</b> – stabila lekar med tydlig plan och regelbunden störning. Ungefär 7 turer. Högst 3 game changers och ingen av dem snabb mana, högst en avsiktlig extra tur, inga kombos med två kort, ingen massförstörelse av länder.</td></tr>
      <tr><td><b>4</b></td><td><b>High-Power</b> – explosivt, kan vinna plötsligt nästan utan bräde. Ungefär 5 turer. Högst 6 game changers varav högst 3 snabb mana. Kombos och extra turer är okej, men ingen massförstörelse av länder.</td></tr>
      <tr><td><b>5</b></td><td><b>Unlimited</b> – inga begränsningar alls, man spelar för att vinna. Här ingår cEDH.</td></tr>
    </tbody></table>
    <p class="small muted"><b>Snabb mana</b> (game changers i kategorin "Permanent Fast Mana"): Ancient Tomb, Chrome Mox, Gaea's Cradle, Gemstone Caverns, Grim Monolith, Lion's Eye Diamond, Mana Vault, Mishra's Workshop, Mox Amber, Mox Diamond, Mox Opal, Serra's Sanctum. Sol Ring räknas inte – "varje Commander-lek får en Sol Ring".</p>
    <p class="small muted"><b>Extra turer:</b> frågan är om du tänker ta mer än en extra tur. Ett Time Warp går bra, två sådana kort (eller ett plus mycket återanvändning) gör det inte.</p>
    <p class="small muted">Manakeep uppskattar bracket i rutan Kontroll under fliken Lista i varje Commander-lek.</p>`,
};
// vanliga nyckelord: engelska namnet (som på korten) och en kort förklaring
const KEYWORDS = [
  ['Flying', 'Kan bara blockeras av varelser med flying eller reach.'],
  ['Reach', 'Kan blockera varelser med flying.'],
  ['Trample', 'Skada utöver det som dödar blockerarna går vidare till spelaren (eller planeswalkern) som anfölls.'],
  ['Deathtouch', 'All skada från den här varelsen räcker för att döda en varelse, även 1 skada.'],
  ['Lifelink', 'Skada som varelsen gör ger dig lika mycket liv.'],
  ['First strike', 'Gör stridsskada före varelser utan first strike.'],
  ['Double strike', 'Gör stridsskada två gånger: både med first strike och i vanlig ordning.'],
  ['Vigilance', 'Tappas inte när den anfaller.'],
  ['Haste', 'Kan anfalla och använda tap-förmågor samma tur som den kom in.'],
  ['Menace', 'Kan bara blockeras av två eller fler varelser.'],
  ['Defender', 'Kan inte anfalla.'],
  ['Flash', 'Kan spelas när du kan spela en instant.'],
  ['Hexproof', 'Kan inte bli mål för motståndarnas spells eller förmågor.'],
  ['Shroud', 'Kan inte bli mål för några spells eller förmågor, inte ens dina egna.'],
  ['Ward', 'När den blir mål för en motståndares spell eller förmåga motverkas det, om inte motståndaren betalar ward-kostnaden.'],
  ['Indestructible', 'Förstörs inte av "destroy" eller dödlig skada. Kan fortfarande offras, exilas eller dö av −X/−X.'],
  ['Protection', '"Protection from X": kan inte skadas, förtrollas, blockeras eller bli mål av något som är X.'],
  ['Equip', 'Betala kostnaden för att fästa utrustningen på en egen varelse. Bara när du kan spela en sorcery.'],
  ['Cascade', 'När du spelar kortet: vänd kort från biblioteket tills du hittar ett som inte är land med lägre manavärde. Du får spela det gratis.'],
  ['Convoke', 'Varje varelse du tappar betalar {1} eller en mana i varelsens färg.'],
  ['Cycling', 'Betala kostnaden och släng kortet från handen för att dra ett nytt.'],
  ['Kicker', 'En extra kostnad du kan välja att betala för en starkare effekt.'],
  ['Flashback', 'Kan spelas från kyrkogården för flashback-kostnaden. Exilas sedan.'],
  ['Scry', '"Scry N": titta på de N översta korten i biblioteket och lägg valfria under, resten tillbaka i valfri ordning.'],
  ['Surveil', '"Surveil N": titta på de N översta korten och lägg valfria på kyrkogården, resten tillbaka i valfri ordning.'],
  ['Mill', '"Mill N": lägg de N översta korten i biblioteket på kyrkogården.'],
  ['Proliferate', 'Välj valfritt antal permanenter och spelare och ge dem ett extra av varje sorts markör de redan har.'],
  ['Treasure', 'Token-artefakt: tappa och offra den för en mana i valfri färg.'],
  ['Clue', 'Token-artefakt: betala {2} och offra den för att dra ett kort. "Investigate" skapar en.'],
  ['Food', 'Token-artefakt: betala {2}, tappa och offra den för 3 liv.'],
  ['Landfall', 'Triggar när ett land kommer in under din kontroll.'],
  ['Storm', 'När du spelar kortet kopieras det en gång för varje annat spell som spelats tidigare under turen.'],
  ['Affinity', '"Affinity for artifacts": kostar {1} mindre för varje artefakt du kontrollerar.'],
  ['Delve', 'Varje kort du exilar från kyrkogården betalar {1} av kostnaden.'],
  ['Crew', '"Crew N": tappa varelser med sammanlagd styrka N eller mer så blir fordonet en varelse tills turen är slut.'],
  ['Annihilator', '"Annihilator N": när varelsen anfaller offrar försvarande spelare N permanenter.'],
  ['Exile', 'Kortet läggs utanför spelet. Det är inte på kyrkogården och kan bara komma tillbaka om något säger det.'],
  ['Sacrifice', 'Offra: lägg en egen permanent på kyrkogården. Kan inte stoppas av indestructible.'],
  ['Counter', 'Motverka ett spell eller en förmåga på stacken, så att det inte gör något.'],
  ['Token', 'En permanent som inte är ett kort. Försvinner om den lämnar slagfältet.'],
  ['Summoning sickness', 'En varelse kan inte anfalla eller använda tap-förmågor förrän du kontrollerat den sedan början av din senaste tur (se Haste).'],
  ['Legend rule', 'Har du två legendariska permanenter med samma namn väljer du en att behålla och lägger den andra på kyrkogården.'],
  ['ETB', '"Enters the battlefield" – när kortet kommer in på slagfältet.'],
  ['Dies', 'När en varelse läggs från slagfältet på kyrkogården.'],
];

// regelboken hämtas en gång och sparas i webbläsarens cache i 30 dagar
async function loadRules() {
  if (loadRules.r) return loadRules.r;
  let data;
  try {
    const c = await caches.open('lv-rules'), hit = await c.match('rules');
    if (hit) { const j = await hit.json(); if (Date.now() - j.at < 30 * 864e5) data = j; }
  } catch {}
  if (!data) {
    data = { ...(await api('/api/rules')), at: Date.now() };
    try { await (await caches.open('lv-rules')).put('rules', new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })); } catch {}
  }
  return (loadRules.r = { ...parseRules(data.text), url: data.url });
}
function parseRules(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const effective = (text.match(/These rules are effective as of ([^.]+)\./) || [])[1] || '';
  // innehållsförteckningen upprepar rubrikerna: själva reglerna börjar vid andra "Glossary"-fria förekomsten av 100.1.
  const start = lines.findIndex(l => /^100\.1\. /.test(l));
  const gStart = lines.findIndex((l, i) => i > start && /^Glossary\s*$/.test(l));
  const gEnd = lines.findIndex((l, i) => i > gStart && /^Credits\s*$/.test(l));
  const rules = [], sections = {};
  let sec = '';
  for (let i = Math.max(0, start - 6); i < (gStart > 0 ? gStart : lines.length); i++) {
    const l = lines[i].trim(); if (!l) continue;
    let m;
    if ((m = l.match(/^(\d)\. (.+)$/))) { sections[m[1]] = m[2]; continue; }
    if ((m = l.match(/^(\d{3})\. (.+)$/))) { sec = m[1]; sections[sec] = m[2]; continue; }
    if ((m = l.match(/^(\d{3}\.\d+[a-z]?)\.? (.+)$/))) { rules.push({ n: m[1], t: m[2], sec }); continue; }
    if (rules.length) rules[rules.length - 1].t += '\n' + l; // t.ex. "Example: …"
  }
  const glossary = [];
  if (gStart > 0) {
    let cur = null;
    for (let i = gStart + 1; i < (gEnd > 0 ? gEnd : lines.length); i++) {
      const l = lines[i].trim();
      if (!l) { cur = null; continue; }
      if (!cur) { cur = { term: l, t: '' }; glossary.push(cur); } else cur.t += (cur.t ? '\n' : '') + l;
    }
  }
  return { rules, sections, glossary, effective };
}
const ruleLinks = t => esc(t).replace(/\b(\d{3}\.\d+[a-z]?)\b/g, '<a href="#" data-rule="$1">$1</a>').replace(/\n/g, '<br>');
function hiliteRule(html, words) {
  // lookbehind finns inte i äldre Safari: då blir det bara ingen markering
  for (const w of words) if (w.length > 2) try { html = html.replace(new RegExp('(?![^<]*>)(?<!&[#a-z0-9]*)(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>'); } catch {}
  return html;
}

function viewRules(sub) {
  setNav('regler');
  const tabs = [['format', 'Format'], ['tur', 'Turen och stacken'], ['ord', 'Ordlista'], ['bok', 'Regelboken'], ['bannade', 'Bannade kort']];
  // gamla länkar #/regler/commander och #/regler/modern visar formatfliken
  if (sub === 'commander' || sub === 'modern' || sub === 'formats') { viewRules.fmt = sub; sub = 'format'; }
  if (sub === 'brackets') { viewRules.fmt = 'commander'; sub = 'format'; } // brackets ligger under Commander
  sub = tabs.some(t => t[0] === sub) ? sub : 'format';
  $('#app').innerHTML = `<div class="row"><h1>Regler</h1></div>
    <div class="tabs">${tabs.map(([k, l]) => `<a class="${k === sub ? 'on' : ''}" href="#/regler/${k}">${l}</a>`).join('')}</div><div id="rl"></div>`;
  const rl = $('#rl');
  if (sub === 'format') {
    const fmts = [['commander', 'Commander'], ['modern', 'Modern'], ['formats', 'Andra format']];
    const f = fmts.some(x => x[0] === viewRules.fmt) ? viewRules.fmt : 'commander';
    rl.innerHTML = `<div class="seg" id="fmtSeg" style="margin-bottom:.8rem">${fmts.map(([k, l]) => `<button data-fmt="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="card rules" style="max-width:820px">${RULES_SV[f]}${f === 'commander' ? '<div id="brackets" style="margin-top:1.4rem"></div>' + RULES_SV.brackets : ''}
      <p class="small muted">Förenklad sammanfattning. Det exakta står i <a href="#/regler/bok">regelboken</a>.</p></div>`;
    $('#fmtSeg').onclick = e => { const b = e.target.closest('[data-fmt]'); if (b) { viewRules.fmt = b.dataset.fmt; render(); } };
    return;
  }
  if (sub === 'tur') {
    rl.innerHTML = `<div class="card rules" style="max-width:820px">${RULES_SV.turn}
      <p class="small muted">Förenklad sammanfattning. Det exakta står i <a href="#/regler/bok">regelboken</a>.</p></div>`;
    return;
  }
  if (sub === 'ord') {
    const q = (viewRules.oq || '').toLowerCase();
    const mine = KEYWORDS.filter(([k, t]) => !q || k.toLowerCase().includes(q) || t.toLowerCase().includes(q));
    const gl = q && loadRules.r ? loadRules.r.glossary.filter(g => g.term.toLowerCase().includes(q)).slice(0, 30) : [];
    rl.innerHTML = `<div class="card" style="max-width:820px">
      <input type="search" id="oq" placeholder="Sök ett ord, t.ex. trample eller ward…" value="${esc(viewRules.oq || '')}" style="width:100%">
      ${mine.length ? `<table class="small" style="margin-top:.6rem"><tbody>${mine.map(([k, t]) => `<tr><td style="white-space:nowrap"><b>${esc(k)}</b></td><td>${esc(t)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${q ? (loadRules.r ? (gl.length ? `<h3>I regelbokens ordlista (engelska)</h3>${gl.map(g => `<p class="small"><b>${esc(g.term)}</b><br>${ruleLinks(g.t)}</p>`).join('')}` : (mine.length ? '' : '<p class="muted">Inga träffar.</p>'))
        : '<p class="muted small">Hämtar regelbokens ordlista…</p>') : '<p class="muted small">Skriv ett ord för att även söka i regelbokens hela ordlista.</p>'}</div>`;
    const inp = $('#oq');
    inp.oninput = () => { viewRules.oq = inp.value; clearTimeout(viewRules.t); viewRules.t = setTimeout(() => { render(); const i = $('#oq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    if (q && !loadRules.r) loadRules().then(render).catch(e => toast('Kunde inte hämta regelboken: ' + e.message, 4000));
    rl.onclick = e => { const a = e.target.closest('[data-rule]'); if (a) { e.preventDefault(); viewRules.q = a.dataset.rule; location.hash = '#/regler/bok'; } };
    return;
  }
  if (sub === 'bok') {
    if (!loadRules.r) {
      rl.innerHTML = '<div class="card"><p class="muted">Hämtar regelboken från Wizards (ungefär 1 MB, sparas sedan i telefonen)…</p></div>';
      loadRules().then(render).catch(e => { rl.innerHTML = `<div class="card empty">Kunde inte hämta regelboken: ${esc(e.message)}</div>`; });
      return;
    }
    const R = loadRules.r, q = (viewRules.q || '').trim();
    let hits = [], note = '';
    if (/^\d{3}(\.\d+[a-z]?)?\.?$/.test(q)) {
      const n = q.replace(/\.$/, '');
      hits = R.rules.filter(r => r.n === n || r.n.startsWith(n + (n.includes('.') ? '' : '.')) || (n.includes('.') && /^\d{3}\.\d+$/.test(n) && r.n.startsWith(n) && /[a-z]$/.test(r.n)));
    } else if (q) {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      hits = R.rules.filter(r => { const t = r.t.toLowerCase(); return words.every(w => t.includes(w)); });
      if (hits.length > 60) { note = `Visar 60 av ${hits.length} träffar – lägg till fler ord.`; hits = hits.slice(0, 60); }
    }
    const words = /^\d/.test(q) ? [] : q.split(/\s+/);
    rl.innerHTML = `<div class="card" style="max-width:900px">
      <div class="row"><input type="search" id="rq" placeholder="Sök på engelska, t.ex. commander tax, eller ett regelnummer som 903.8" value="${esc(q)}" style="flex:1"></div>
      <p class="small muted">Comprehensive Rules${R.effective ? `, gäller från ${esc(R.effective)}` : ''}. <a href="${esc(R.url)}" target="_blank" rel="noopener">Originalet hos Wizards</a></p>
      ${q ? (hits.length ? `${note ? `<p class="small warn">${esc(note)}</p>` : ''}${hits.map(r => `<div class="rule"><a href="#" data-rule="${r.n}"><b>${r.n}</b></a> <span class="muted small">${esc(R.sections[r.sec] || '')}</span><div>${hiliteRule(ruleLinks(r.t), words)}</div></div>`).join('')}` : '<p class="muted">Inga regler matchar.</p>')
        : `<h3>Snabbval</h3><div class="row small" style="flex-wrap:wrap">${[['100', 'Lekar och format'], ['903', 'Commander'], ['702', 'Nyckelord'], ['500', 'Turens delar'], ['506', 'Strid'], ['405', 'Stacken'], ['117', 'Prioritet'], ['104', 'Att vinna och förlora'], ['704', 'State-based actions'], ['613', 'Effekters ordning (lager)'], ['800', 'Multiplayer']].map(([n, l]) => `<a href="#" class="pill" data-rule="${n}">${n} ${l}</a>`).join('')}</div>`}</div>`;
    const inp = $('#rq');
    inp.oninput = () => { viewRules.q = inp.value; clearTimeout(viewRules.t); viewRules.t = setTimeout(() => { render(); const i = $('#rq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
    rl.onclick = e => { const a = e.target.closest('[data-rule]'); if (a) { e.preventDefault(); viewRules.q = a.dataset.rule; render(); } };
    return;
  }
  // bannade kort och game changers från Scryfall
  const lists = [['banned:commander', 'Commander'], ['is:gamechanger', 'Game changers'], ['banned:modern', 'Modern'], ['banned:standard', 'Standard'], ['banned:pioneer', 'Pioneer'],
    ['banned:pauper', 'Pauper'], ['banned:legacy', 'Legacy'], ['restricted:vintage', 'Vintage (restricted)']];
  const which = viewRules.ban || lists[0][0];
  const data = (viewRules.banData = viewRules.banData || {})[which];
  rl.innerHTML = `<div class="card"><div class="seg" id="banSeg">${lists.map(([k, l]) => `<button data-ban="${k}" class="${k === which ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${data ? `<p class="small muted">${data.length} kort${which === 'is:gamechanger' ? '. Wizards lista från 14 december 2026 – game changers påverkar en Commander-leks bracket.' : which.startsWith('restricted') ? ' – högst ett exemplar i leken.' : ' bannade.'}</p>
      <ul class="vgrid">${data.map(c => `<li data-name="${esc(c.name)}"><img loading="lazy" src="${esc(c.thumb)}" alt="${esc(c.name)}" data-img="${esc(c.image)}" data-open style="cursor:pointer"><div class="small">${esc(c.name)}</div></li>`).join('')}</ul>`
      : '<p class="muted">Hämtar från Scryfall…</p>'}</div>`;
  if (!data && which === 'is:gamechanger') ensureCards([...GAME_CHANGERS]).then(() => { viewRules.banData[which] = [...GAME_CHANGERS].map(n => S.cards[n]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)); render(); }).catch(e => toast(e.message, 4000));
  else if (!data) api('/api/search?max=175&q=' + encodeURIComponent(which)).then(r => { viewRules.banData[which] = r.cards.sort((a, b) => a.name.localeCompare(b.name)); for (const c of r.cards) S.cards[c.name] = S.cards[c.name] || c; render(); }).catch(e => toast(e.message, 4000));
  rl.onclick = e => {
    const b = e.target.closest('[data-ban]'); if (b) { viewRules.ban = b.dataset.ban; return render(); }
    const o = e.target.closest('[data-open]'); if (o) cardModal(o.closest('li').dataset.name);
  };
}
