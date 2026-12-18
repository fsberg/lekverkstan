// Skickar push-notiser till gruppkamraters telefoner. Kräver inloggad användare (verify_jwt).
// Texten byggs här av en fast mall per sort, så att ingen kan skicka fritt text till andra.
// Mottagare måste dela en grupp med avsändaren (lv_mates). VAPID-nycklarna är hemligheter i Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL')!;
// nya nycklar (sb_secret/sb_publishable) i första hand, gamla JWT-nycklar som reserv
const envKey = (json: string, legacy: string): string => { try { const k = JSON.parse(Deno.env.get(json) || '{}').default; if (k) return k; } catch { /* gamla formatet */ } return Deno.env.get(legacy)!; };
const admin = createClient(URL_, envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
// nycklarna klistras in för hand: plocka ut själva nyckeln om mellanslag, radbrytningar eller citattecken följt med
const key = (n: string, min: number) => (String(Deno.env.get(n) || '').match(new RegExp(`[A-Za-z0-9_-]{${min},}`)) || [''])[0];
let vapidError = '';
try { webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'https://manakeep.se', key('VAPID_PUBLIC', 80), key('VAPID_PRIVATE', 40)); }
catch (e) { vapidError = (e as Error).message; console.error('VAPID:', vapidError); }

const APP = 'https://manakeep.se/';
const cut = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// sort → inställning hos mottagaren, titel och text
const KINDS: Record<string, { pref: string; group?: boolean; build: (from: string, a: Record<string, unknown>) => { title: string; body: string; url: string } }> = {
  event: { pref: 'event', group: true, build: (f, a) => ({ title: 'Ny spelkväll', body: `${f} föreslår: ${cut(a.title, 80)}`, url: APP + '#/matcher/grupp' }) },
  tour: { pref: 'tour', build: (f, a) => ({ title: 'Inbjudan till turnering', body: `${f} bjuder in dig till ${cut(a.name, 60)}`, url: APP + '#/matcher/turnering' }) },
  turn: { pref: 'tour', build: (f, a) => ({ title: 'Din tur i turneringen', body: `${cut(a.name, 60)}: nästa runda har börjat`, url: APP + '#/matcher/turnering' }) },
  booking: { pref: 'booking', build: (f, a) => ({ title: 'Någon vill boka ett kort', body: `${f} vill boka ${cut(a.name, 80)}`, url: APP + '#/utforska' }) },
  reply: { pref: 'booking', build: (f, a) => ({ title: a.status === 'accepted' ? 'Bokningen är godkänd' : 'Bokningen nekades', body: `${f} ${a.status === 'accepted' ? 'godkände' : 'nekade'} din bokning av ${cut(a.name, 80)}`, url: APP + '#/utforska' }) },
  feed: { pref: 'feed', group: true, build: (f, a) => ({ title: 'Manakeep', body: `${f} ${cut(a.text, 120)}`, url: APP + '#/matcher/grupp' }) },
  test: { pref: '', build: () => ({ title: 'Manakeep', body: 'Notiserna fungerar på den här enheten 🎉', url: APP }) },
};

// högst 40 utskick per avsändare och timme (per instans)
const sent = new Map<string, number[]>();
const limited = (id: string) => {
  const now = Date.now(), l = (sent.get(id) || []).filter(t => now - t < 3600e3);
  l.push(now); sent.set(id, l);
  return l.length > 40;
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Bara POST' }, 405);
  if (vapidError) return json({ error: 'Notisnyckeln i Supabase är felaktig: ' + vapidError }, 500);
  const auth = req.headers.get('Authorization') || '';
  const userDb = createClient(URL_, envKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await userDb.auth.getUser();
  if (!u?.user) return json({ error: 'Inte inloggad' }, 401);
  const me = u.user.id;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Fel format' }, 400); }
  const kind = KINDS[String(body.kind)];
  if (!kind) return json({ error: 'Okänd sort' }, 400);
  if (limited(me)) return json({ error: 'För många notiser just nu' }, 429);

  // mottagare: test → bara jag; grupp → alla kamrater; annars de angivna, om de är kamrater
  let to: string[] = [];
  if (body.kind === 'test') to = [me];
  else {
    const { data: mates, error } = await userDb.rpc('lv_mates');
    if (error) return json({ error: error.message }, 500);
    const set = new Set<string>((mates || []).map((x: unknown) => typeof x === 'string' ? x : Object.values(x as object)[0] as string));
    set.delete(me);
    to = kind.group ? [...set] : (Array.isArray(body.to) ? body.to as unknown[] : []).map(x => String(x)).filter(id => set.has(id));
  }
  to = [...new Set(to)].slice(0, 50);
  if (!to.length) return json({ sent: 0 });

  const { data: prof } = await admin.from('lv_profiles').select('display_name').eq('user_id', me).maybeSingle();
  const from = cut(prof?.display_name, 20) || 'Någon';
  const msg = kind.build(from, (body.args || {}) as Record<string, unknown>);
  const { data: subs, error: e2 } = await admin.from('lv_push_subs').select('endpoint, owner, p256dh, auth, prefs').in('owner', to);
  if (e2) return json({ error: e2.message }, 500);

  let n = 0;
  const gone: string[] = [];
  await Promise.all((subs || []).filter(s => !kind.pref || (s.prefs?.[kind.pref] ?? kind.pref !== 'feed')).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, tag: String(body.kind) }), { TTL: 3600 * 12, urgency: 'normal' });
      n++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      console.error('push', code, (err as Error).message);
      if (code === 404 || code === 410) gone.push(s.endpoint); // prenumerationen finns inte längre
    }
  }));
  if (gone.length) await admin.from('lv_push_subs').delete().in('endpoint', gone);
  return json({ sent: n });
});
