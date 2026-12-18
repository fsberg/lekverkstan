// Hämtar Modern-metan från MTGTop8 (robots.txt: Crawl-delay 5) och skriver docs/data/modern-meta.json.
// Körs en gång i veckan av GitHub Actions. Användning: node scripts/modern-meta.mjs [utfil]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const OUT = process.argv[2] || 'docs/data/modern-meta.json';
const BASE = 'https://www.mtgtop8.com/';
const META = 51; // senaste två månaderna
const MAX_ARCH = 30, LISTS = 4, MIN_SHARE = 1;
const UA = 'Manakeep/1.0 (+https://manakeep.se; weekly Modern meta summary)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(path) {
  const wait = last + 5500 - Date.now(); if (wait > 0) await sleep(wait);
  last = Date.now();
  for (let i = 0; i < 3; i++) {
    const r = await fetch(BASE + path, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (r?.ok) return (await r.text());
    await sleep(15000);
  }
  throw new Error('Kunde inte hämta ' + path);
}
const dec = s => s.replace(/&amp;/g, '&').replace(/&#039;|&#39;/g, "'").replace(/&quot;/g, '"').trim();
// MTGO-exporten skriver delade kort som "Wear/Tear"
const fixName = n => dec(n).replace(/\s*\/\/?\s*/g, m => m.includes('/') ? ' // ' : m);

const page = await get(`format?f=MO&meta=${META}`);
const arch = [];
let group = '';
for (const part of page.split(/(?=<div class=meta_arch)|(?=<div class=S14><a href=archetype\?)/)) {
  const g = part.match(/^<div class=meta_arch[^>]*>([A-Z]+)\s+\d+%/); if (g) { group = g[1]; continue; }
  const m = part.match(/^<div class=S14><a href=archetype\?a=(\d+)&meta=\d+&f=MO>([^<]+)<\/a><\/div>\s*<div>\s*<div[^>]*>([\d.]+) %/);
  if (m) arch.push({ id: +m[1], name: dec(m[2]), share: +m[3], group });
}
if (!arch.length) throw new Error('Hittade inga arketyper – har sidan ändrats?');
const pick = arch.filter(a => a.share >= MIN_SHARE).sort((a, b) => b.share - a.share).slice(0, MAX_ARCH);
console.log(`${arch.length} arketyper, hämtar ${pick.length}`);

const out = [];
for (const a of pick) {
  try {
    const html = await get(`archetype?a=${a.id}&meta=${META}&f=MO`);
    const ids = [...new Set([...html.matchAll(/event\?e=(\d+)&d=(\d+)&f=MO/g)].map(m => m[1] + ':' + m[2]))].slice(0, LISTS);
    const lists = [];
    for (const k of ids) {
      const d = k.split(':')[1];
      const txt = await get(`mtgo?d=${d}`);
      const main = {}, side = {}; let cur = main;
      for (const line of txt.split(/\r?\n/)) {
        if (/^sideboard/i.test(line.trim())) { cur = side; continue; }
        const m = line.match(/^(\d+)\s+(.+)$/); if (!m) continue;
        const n = fixName(m[2]); cur[n] = (cur[n] || 0) + +m[1];
      }
      const total = Object.values(main).reduce((s, q) => s + q, 0);
      if (total >= 55) lists.push({ main, side, url: `${BASE}event?e=${k.split(':')[0]}&d=${d}&f=MO` });
    }
    if (!lists.length) continue;
    const agg = key => {
      const all = {};
      for (const l of lists) for (const [n, q] of Object.entries(l[key])) (all[n] ||= []).push(q);
      return Object.entries(all).map(([n, qs]) => [n, Math.round(qs.reduce((s, q) => s + q, 0) / qs.length * 10) / 10, Math.round(qs.length / lists.length * 100) / 100])
        .sort((x, y) => y[2] - x[2] || y[1] - x[1] || x[0].localeCompare(y[0]));
    };
    out.push({ name: a.name, share: a.share, group: a.group, lists: lists.length, url: `${BASE}archetype?a=${a.id}&meta=${META}&f=MO`, deck: lists[0].url, main: agg('main'), side: agg('side') });
    console.log(`${a.name}: ${lists.length} listor`);
  } catch (e) { console.log(`${a.name}: ${e.message}`); }
}
if (out.length < 5) throw new Error('För få arketyper – skriver inte över filen');
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), source: 'MTGTop8', period: 'senaste två månaderna', archetypes: out }));
console.log(`Skrev ${OUT} (${out.length} arketyper)`);
