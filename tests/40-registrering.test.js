// Inloggningsrutan: öppen/stängd registrering, Discord/Google, robotkontroll, grupplänk via Discord
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const src = fs.readFileSync(path.join(DOCS, 'backend.js'), 'utf8')
  .replace("await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm')", 'window.FAKE_SB');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '✅ ' : '❌ ') + m); };
async function boot({ info = { open: false, full: false }, cfg = {}, url = 'https://manakeep.se/', signUp, signIn, session, store = {} } = {}) {
  const calls = [];
  const dom = new JSDOM('<!doctype html><body><header class="top"><nav></nav></header></body>', { url, runScripts: 'dangerously' });
  const w = dom.window, d = w.document;
  w.errors = []; w.addEventListener('error', e => w.errors.push(e.message));
  w.LV_CONFIG = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', ...cfg };
  const auth = {
    onAuthStateChange() {}, getSession: async () => ({ data: { session: session ? { user: session } : null } }), getUser: async () => ({ data: { user: session } }),
    signUp: async a => { calls.push(['signUp', a]); return signUp ? signUp(a) : { data: { session: null } }; },
    signInWithPassword: async a => { calls.push(['signIn', a]); return signIn ? signIn(a) : { error: { message: 'Invalid login credentials' } }; },
    signInWithOAuth: async a => { calls.push(['oauth', a]); return {}; },
    resetPasswordForEmail: async (e, o) => { calls.push(['reset', o]); return {}; },
  };
  w.FAKE_SB = { createClient: () => ({ auth, rpc: async n => { calls.push(['rpc', n]); return info === null ? { error: { message: 'missing' } } : { data: info }; } }) };
  for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
  w.eval(src);
  if (session) { await w.LV_READY; return { w, d }; }
  for (let i = 0; i < 40 && !d.querySelector('.auth form'); i++) await sleep(25);
  return { w, d, calls, f: d.querySelector('.auth form'), msg: () => d.querySelector('.auth .msg').textContent };
}
const submit = async (f, w) => { f.dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(30); };
(async () => {
  // 1. stängd registrering (som i dag), inga extra tjänster
  let t = await boot({ info: null });
  ok(t.f && !t.d.querySelector('[data-oauth]') && !t.d.querySelector('script[src*=turnstile]'), 'utan inställningar: ingen Discord/Google, ingen robotkontroll');
  t.d.querySelector('[data-m=up]').click();
  ok(t.f.querySelector("[name=invite]").required && /behövs en inbjudnings/.test(t.msg()), 'stängt: koden krävs');
  t.f.querySelector("[name=email]").value = 'a@b.se'; t.f.querySelector("[name=pw]").value = '12345678';
  await submit(t.f, t.w);
  ok(!t.calls.some(c => c[0] === 'signUp') && /Skriv din inbjudnings/.test(t.msg()), 'stängt utan kod: inget skickas');
  t.f.querySelector("[name=invite]").value = 'abcd-1234'; await submit(t.f, t.w);
  const su = t.calls.find(c => c[0] === 'signUp')?.[1];
  ok(su && su.options.data.invite === 'ABCD-1234' && su.options.emailRedirectTo === 'https://manakeep.se/' && !('captchaToken' in su.options), 'med kod: signUp med koden och återkomstadress');
  ok(/Nästan klart/.test(t.msg()), 'säger åt en att kolla mejlen');

  // 2. öppen registrering, Discord+Google, robotkontroll
  t = await boot({ info: { open: true, full: false }, cfg: { AUTH_PROVIDERS: ['discord', 'google', 'evil'], TURNSTILE_SITEKEY: '0xTEST' } });
  ok(t.d.querySelectorAll('[data-oauth]').length === 2, 'Discord och Google visas, okända hoppas över');
  ok(t.d.querySelector('script[src*="challenges.cloudflare.com/turnstile"]'), 'robotkontrollen laddas');
  t.d.querySelector('[data-m=up]').click();
  ok(!t.f.querySelector("[name=invite]").required && /valfritt/.test(t.f.querySelector("[name=invite]").placeholder), 'öppet: koden är valfri');
  t.f.querySelector("[name=email]").value = 'a@b.se'; t.f.querySelector("[name=pw]").value = '12345678';
  await submit(t.f, t.w);
  ok(!t.calls.some(c => c[0] === 'signUp') && /robotkontrollen/.test(t.msg()), 'väntar på robotkontrollen');
  let token = 'TOK1';
  t.w.turnstile = { render: (el, o) => { o.callback(token); return 7; }, reset: () => {} };
  t.w.lvTsReady();
  await submit(t.f, t.w);
  const su2 = t.calls.find(c => c[0] === 'signUp')?.[1];
  ok(su2 && su2.options.captchaToken === 'TOK1' && su2.options.data.invite === '', 'öppet utan kod: signUp med robottoken');
  t.d.querySelector('[data-oauth=discord]').click(); await sleep(20);
  const oa = t.calls.find(c => c[0] === 'oauth')?.[1];
  ok(oa && oa.provider === 'discord' && oa.options.redirectTo === 'https://manakeep.se/', 'Discord-knappen startar inloggning');

  // 3. full för i dag
  t = await boot({ info: { open: true, full: true } });
  t.d.querySelector('[data-m=up]').click();
  t.f.querySelector("[name=email]").value = 'a@b.se'; t.f.querySelector("[name=pw]").value = '12345678'; await submit(t.f, t.w);
  ok(!t.calls.some(c => c[0] === 'signUp') && /full för i dag/.test(t.msg()), 'fullt i dag: inget skickas utan kod');

  // 4. grupplänk + Discord sparas till efter inloggningen
  t = await boot({ info: { open: true, full: false }, cfg: { AUTH_PROVIDERS: ['discord'] }, url: 'https://manakeep.se/#/gruppkod/AB12-CD34' });
  t.d.querySelector('[data-oauth=discord]').click(); await sleep(20);
  ok(t.w.localStorage.getItem('lv-pending-group') === 'AB12-CD34', 'grupplänken sparas inför Discord');

  // 5. fel tillbaka från Discord/Google
  t = await boot({ info: { open: false, full: false }, url: 'https://manakeep.se/?error=server_error&error_description=Database+error+saving+new+user' });
  ok(/kräver en inbjudnings- eller gruppkod/.test(t.msg()) && t.w.location.search === '', 'stängt: begripligt fel efter Discord och adressen städas');

  // 6. inloggning med obekräftad e-post
  t = await boot({ signIn: () => ({ error: { message: 'Email not confirmed' } }) });
  t.f.querySelector("[name=email]").value = 'a@b.se'; t.f.querySelector("[name=pw]").value = '12345678'; await submit(t.f, t.w);
  ok(/Bekräfta din e-post/.test(t.msg()), 'obekräftad e-post förklaras');
  ok(!t.w.errors.length, 'inga fel ' + t.w.errors.join('; '));
  // annat konto på samma enhet: förra kontots livräknare och offlinekopia rensas, inställningar finns kvar
  const store = { 'lv-user': 'u1', 'lv-life': '{"players":["Stefan","Jonte"]}', 'lv-state': '{}', 'lv-quiz': '1', 'lv-theme': 'dark', 'lv-lang': 'en', 'lv-cards': '{}' };
  t = await boot({ session: { id: 'u2', email: 'ny@x.se' }, store });
  const ls = t.w.localStorage;
  ok(!ls.getItem('lv-life') && !ls.getItem('lv-state') && !ls.getItem('lv-quiz') && ls.getItem('lv-user') === 'u2', 'förra kontots data rensas');
  ok(ls.getItem('lv-theme') === 'dark' && ls.getItem('lv-lang') === 'en' && ls.getItem('lv-cards') === '{}', 'enhetens inställningar finns kvar');
  t = await boot({ session: { id: 'u1', email: 'a@x.se' }, store });
  ok(t.w.localStorage.getItem('lv-life'), 'samma konto behåller livräknaren');
  process.exit(fails ? 1 : 0);
})();
