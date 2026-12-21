// Molnläge: Supabase-projektets adress och PUBLIKA nyckel (får finnas här – RLS skyddar datan).
// Aldrig service_role eller sb_secret. Tomt = bara lokalt läge.
window.LV_CONFIG = {
  SUPABASE_URL: 'https://mrczsglrrdbvpsiyjubg.supabase.co',
  // publika halvan av notisnyckeln (VAPID); den hemliga finns bara som hemlighet i Supabase
  VAPID_PUBLIC: 'BExsHm9zwQ8Sd2sK-yL9SpLNd3Bwa6pPafHc1bo1y_VVdrn1o2XngzEd4XFhl2z9AEYzBAOAsPjQb__3aLLCTjo',
  // Inloggning med andra konton, t.ex. ['discord', 'google'] – måste också vara påslagna i Supabase.
  AUTH_PROVIDERS: ['discord'],
  // Cloudflare Turnstile (robotkontroll): den PUBLIKA site key. Tom = ingen robotkontroll.
  TURNSTILE_SITEKEY: '0x4AAAAAAG17SZSHYS4MI-Ey',
  // Länk för frivilliga bidrag (t.ex. https://ko-fi.com/namn). Tom = ingen stöd-knapp visas.
  DONATE_URL: 'https://ko-fi.com/manakeep',
  SUPABASE_KEY: 'sb_publishable_DXJDL64kE2BYfi4W0sMNNw_L4HR6unH',
};
