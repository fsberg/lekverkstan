// Lager och pris för ett kortnamn i svenska butiker: Alara Games, Manatorsk, Dragon's Lair och Mythic Market.
// Kräver inloggad användare (verify_jwt). Butikernas sökning tillåter inte anrop direkt från webbläsaren, därför går det via här.
// Svaret sparas i 24 timmar och kan inte tvingas fram tidigare, så varje butik får högst en fråga per kort och dygn.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ALARA = 'https://www.alaragames.se';
const UA = 'Lekverkstan/1.0 (privat lekbyggare)';
const TTL_MS = 24 * 3600 * 1000;
const PER_MINUTE = 60;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// nya nycklar (sb_secret/sb_publishable) i första hand, gamla JWT-nycklar som reserv
const envKey = (json: string, legacy: string): string => { try { const k = JSON.parse(Deno.env.get(json) || '{}').default; if (k) return k; } catch { /* gamla formatet */ } return Deno.env.get(legacy)!; };
const admin = createClient(Deno.env.get('SUPABASE_URL')!, envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// "Sol Ring (Showcase) [Avatar ...]" matchar "Sol Ring", men inte art cards eller tokens
function titleMatches(title: string, name: string) {
  const t = title.toLowerCase(), n = name.toLowerCase();
  for (const cand of [n, n.split(' // ')[0]]) {
    if (!t.startsWith(cand)) continue;
    const rest = t.slice(cand.length).trimStart();
    if (rest === '' || rest.startsWith('[') || rest.startsWith('(') || rest.startsWith('//') || rest.startsWith('- ')) {
      return !/\bart card\b|\btoken\b|\bcheck(list)? card\b|\bsubstitute card\b/i.test(t.slice(cand.length));
    }
  }
  return false;
}

// Andra Shopify-butiker: butikens snabbsökning (en fråga per butik), bara varor i lager
const SHOPS = [
  { shop: 'Manatorsk', base: 'https://manatorsk.com' },
  { shop: "Dragon's Lair", base: 'https://dragonslair.se' },
  { shop: 'Mythic Market', base: 'https://mythicmarket.se' },
];
type Offer = { shop: string; title: string; condition: string; foil: boolean; price: number; url: string; set?: string; lang?: string; scry?: string; from?: boolean };
async function suggest(s: { shop: string; base: string }, name: string): Promise<Offer[]> {
  const url = `${s.base}/search/suggest.json?q=${encodeURIComponent(name.split(' // ')[0])}&resources[type]=product&resources[limit]=10` +
    '&resources[options][unavailable_products]=hide&resources[options][fields]=title';
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return [];
    const j = await r.json();
    const out: Offer[] = [];
    for (const p of j?.resources?.results?.products || []) {
      const t = decode(String(p.title || ''));
      if (!p.available || !/single|singel/i.test(p.type || '') || !titleMatches(t, name)) continue;
      const tags: string[] = p.tags || [];
      const tag = (k: string) => (tags.find(x => x.startsWith(k + '_')) || '').slice(k.length + 1);
      const dl = t.match(/\(([\w-]+)\) - ([A-Z0-9]{2,6})$/);
      const lang = tag('Lang');
      out.push({
        shop: s.shop, title: t, condition: '', from: Number(p.price_min) < Number(p.price_max),
        foil: /foil/i.test(t) || tag('Foil') === 'Foil', price: Number(p.price_min), url: `${s.base}/products/${p.handle}`,
        set: tag('Set') || (dl ? dl[2] : '') || (t.match(/\[([^\]]+)\]/) || [])[1] || (t.match(/ - ([^()]+)$/) || [])[1] || '',
        ...(lang && lang !== 'English' ? { lang } : {}),
        ...(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.test(p.handle) ? { scry: p.handle.slice(0, 36) } : {}),
      });
    }
    return out;
  } catch { return []; }
}

async function lookup(name: string) {
  const [alara, ...others] = await Promise.all([lookupAlara(name).catch(() => null), ...SHOPS.map(s => suggest(s, name))]);
  const offers = [...(alara?.offers || []), ...others.flat()].sort((a, b) => a.price - b.price).slice(0, 24);
  return { name, offers, ...(alara ? {} : { partial: true }), searchUrl: `${ALARA}/search?q=${encodeURIComponent(name)}`, shops: ['Alara', ...SHOPS.map(s => s.shop)] };
}

async function lookupAlara(name: string) {
  const url = `${ALARA}/search?type=product&filter.v.availability=1&sort_by=price-ascending&q=` +
    encodeURIComponent(`title:"${name.split(' // ')[0]}"`);
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} från Alara`);
  const html = await r.text();
  const handles = [...new Set([...html.matchAll(/"handle":"([^"]+)"/g)].map(m => m[1]))];
  const offers: Offer[] = [];
  for (const h of handles.slice(0, 8)) {
    const pr = await fetch(`${ALARA}/products/${h}.js`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (!pr.ok) continue;
    const p = await pr.json();
    if (!p.title || !titleMatches(decode(p.title), name)) continue;
    for (const v of p.variants || []) {
      if (!v.available) continue;
      offers.push({
        shop: 'Alara', set: (decode(p.title).match(/\[([^\]]+)\]/) || [])[1] || '',
        title: decode(p.title), condition: v.title,
        foil: /foil/i.test(v.title) || /foil/i.test(p.title),
        price: v.price / 100, url: `${ALARA}/products/${h}?variant=${v.id}`,
      });
    }
    if (offers.length >= 6) break;
  }
  offers.sort((a, b) => a.price - b.price);
  return { offers: offers.slice(0, 8) };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST krävs' }, 405);

  // vem anropar? (JWT är redan verifierad av plattformen, men vi behöver användar-id)
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u, error: ue } = await admin.auth.getUser(token);
  if (ue || !u?.user) return json({ error: 'Logga in först' }, 401);

  let body: { name?: string } = {};
  try { body = await req.json(); } catch { /* tomt */ }
  const name = String(body.name || '').trim().slice(0, 150);
  if (!name) return json({ error: 'name saknas' }, 400);
  const key = 'v2|' + name.toLowerCase(); // v2: alla butiker

  // högst en hämtning per kort och dygn, för alla användare tillsammans
  const { data: hit } = await admin.from('lv_alara_cache').select('result, fetched_at').eq('name', key).maybeSingle();
  if (hit && Date.now() - new Date(hit.fetched_at).getTime() < TTL_MS) return json({ ...hit.result, cached: true, at: hit.fetched_at });

  // enkel gräns per användare och minut, så att ingen råkar hamra på butiken
  const minute = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  const { data: use } = await admin.from('lv_alara_usage').select('calls').eq('user_id', u.user.id).eq('minute', minute).maybeSingle();
  if ((use?.calls || 0) >= PER_MINUTE) return json({ error: 'För många sökningar, vänta en minut' }, 429);
  await admin.from('lv_alara_usage').upsert({ user_id: u.user.id, minute, calls: (use?.calls || 0) + 1 });

  try {
    const result = { ...(await lookup(name)), at: new Date().toISOString() };
    // alla svar sparas ett dygn, även när någon butik inte svarade – annars kunde de andra frågas om och om igen
    await admin.from('lv_alara_cache').upsert({ name: key, result, fetched_at: result.at });
    return json(result);
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
});
