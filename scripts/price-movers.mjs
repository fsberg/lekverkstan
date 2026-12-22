// Räknar fram veckans prisraketer och skriver docs/data/price-movers.json.
// Källa: MTGJSON (öppna nedladdningsfiler, MIT) med Cardmarkets priser i euro, dag för dag i cirka tre månader.
// Körs av GitHub Actions. Användning: node scripts/price-movers.mjs [utfil] [prisfil.gz] [kortfil.gz]
import { createReadStream, writeFileSync, mkdirSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://mtgjson.com/api/v5/';
const UA = 'Manakeep/1.0 (+https://manakeep.se; weekly price summary)';
export const MIN_EUR = 3, MIN_DIFF = 1, MIN_PCT = 10, KEEP = 12;

async function open(file, url) {
  if (file) return createReadStream(file).pipe(createGunzip()).setEncoding('utf8');
  const r = await fetch(API + url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const src = Readable.fromWeb(r.body), gz = createGunzip();
  src.on('error', e => gz.destroy(e));
  return src.pipe(gz).setEncoding('utf8');
}
// CSV rad för rad, även med radbrytningar och dubbla citattecken i fälten
export async function* csvRows(stream) {
  let row = [], f = '', q = false, prevQ = false;
  for await (const s of stream) for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { q = false; prevQ = true; } else f += c; continue; }
    if (c === '"') { if (prevQ) f += '"'; q = true; prevQ = false; continue; }
    prevQ = false;
    if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f.replace(/\r$/, '')); yield row; row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); yield row; }
}
// prisfilen är för stor för JSON.parse, så den läses ett kort i taget
export async function* priceEntries(stream) {
  const re = /"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})":\{/g;
  let buf = '', id = null;
  const body = s => JSON.parse(s.replace(/[,\s]+$/, ''));
  for await (const s of stream) {
    const from = Math.max(0, buf.length - 48); buf += s;
    let start = 0, m; re.lastIndex = from;
    while ((m = re.exec(buf))) { if (id) yield [id, body(buf.slice(start, m.index))]; id = m[1]; start = m.index + m[0].length - 1; }
    buf = buf.slice(start);
  }
  if (id) yield [id, body(buf.replace(/\}\s*\}\s*$/, ''))];
}
const day = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
const median = a => a.length ? a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)] : null;
// medianen av tre dagar, så att en enstaka konstig dag inte blir en raket
const around = (h, d) => median([0, -1, -2].map(n => h[day(d, n)]).filter(x => x > 0));

// prints: [{ name, hist: { datum: pris } }]. Per kort jämförs billigaste tryckningen då och nu.
export function movers(prints, date) {
  const by = new Map();
  for (const p of prints) {
    const now = around(p.hist, date), old = around(p.hist, day(date, -7));
    if (now == null || old == null) continue; // bara tryckningar med pris båda veckorna
    if (around(p.hist, day(date, -21)) == null) continue; // nysläppta kort rasar nästan alltid, de räknas inte
    const e = by.get(p.name);
    if (!e) by.set(p.name, { name: p.name, now, old }); else { e.now = Math.min(e.now, now); e.old = Math.min(e.old, old); }
  }
  const r2 = x => Math.round(x * 100) / 100;
  const all = [...by.values()].map(e => ({ name: e.name, now: r2(e.now), old: r2(e.old), pct: Math.round((e.now / e.old - 1) * 100) }))
    .filter(e => Math.max(e.now, e.old) >= MIN_EUR && Math.abs(e.now - e.old) >= MIN_DIFF && Math.abs(e.pct) >= MIN_PCT);
  return { cards: by.size, up: all.filter(e => e.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, KEEP), down: all.filter(e => e.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, KEEP) };
}

async function main() {
  const [out = 'docs/data/price-movers.json', pf, cf] = process.argv.slice(2);
  const name = new Map(); let H;
  for await (const r of csvRows(await open(cf, 'csv/cards.csv.gz'))) {
    if (!H) { H = Object.fromEntries(r.map((k, i) => [k, i])); for (const k of ['uuid', 'name', 'availability', 'isFunny', 'isOversized', 'borderColor', 'side', 'language']) if (!(k in H)) throw new Error('Kolumnen saknas: ' + k); continue; }
    const g = k => r[H[k]];
    if (!/paper/.test(g('availability')) || g('isFunny') === 'true' || g('isOversized') === 'true' || g('borderColor') === 'gold' || (g('side') && g('side') !== 'a')) continue;
    if (g('language') && g('language') !== 'English') continue;
    name.set(g('uuid'), g('name'));
  }
  const prints = []; let date = '';
  for await (const [id, e] of priceEntries(await open(pf, 'AllPrices.json.gz'))) {
    const cm = e.paper?.cardmarket, h = cm?.retail?.normal;
    if (!h || !name.has(id) || (cm.currency && cm.currency !== 'EUR')) continue;
    for (const d in h) if (d > date) date = d;
    prints.push({ name: name.get(id), hist: h });
  }
  const m = movers(prints, date);
  console.log(`${name.size} tryckningar, ${prints.length} med pris, ${m.cards} kort, senaste pris ${date}, upp ${m.up.length}, ner ${m.down.length}`);
  if (m.cards < 10000) throw new Error('För få priser – har filerna ändrats?');
  if (Date.now() - Date.parse(date) > 10 * 864e5) throw new Error('Priserna är för gamla: ' + date);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ updated: date, from: day(date, -7), source: 'MTGJSON / Cardmarket', up: m.up, down: m.down }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
