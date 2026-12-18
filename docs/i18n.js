// Manakeep language support. The app is written in Swedish; when English is
// chosen this file translates the page on the fly with the dictionary in
// lang-en.js (window.LV_EN), watching the DOM with a MutationObserver.
(() => {
  let lang = 'sv';
  try {
    const saved = localStorage.getItem('lv-lang');
    if (saved === 'en') lang = saved;
  } catch {}
  window.LV_LANG = lang;
  window.lvSetLang = l => { try { localStorage.setItem('lv-lang', l); } catch {} location.reload(); };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-lang-set]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.langSet !== lang) window.lvSetLang(b.dataset.langSet);
  });
  window.LV_T = s => s;
  if (lang !== 'en') return;
  document.documentElement.lang = 'en';
  try {
    const src = document.currentScript && document.currentScript.getAttribute('src');
    if (src && document.readyState === 'loading') document.write('<script src="' + src.replace('i18n.js', 'lang-en.js') + '"><\/script>');
  } catch {}

  const HAS_TEXT = /[A-Za-zÅÄÖåäöÉé]/;
  const cache = new Map();
  let EX = {}, PAT = [];

  function load() {
    if (!window.LV_EN) return false;
    EX = window.LV_EN.ex;
    // Compile "{n}" patterns to regexes; a literal piece is used as a cheap pre-filter.
    PAT = window.LV_EN.pat.map(([sv, en]) => {
      const order = [];
      const re = new RegExp('^' + sv.split(/(\{\d+\})/).map(p => {
        if (/^\{\d+\}$/.test(p)) { order.push(p); return '(.*?)'; }
        return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^ | $/g, ' ?');
      }).join('') + '$', 's');
      const lit = sv.split(/\{\d+\}/).sort((a, b) => b.length - a.length)[0].trim();
      return { re, en, order, lit };
    }).sort((a, b) => b.lit.length - a.lit.length);
    return true;
  }

  const has = k => Object.prototype.hasOwnProperty.call(EX, k);
  function core(s, depth) {
    if (has(s)) return EX[s];
    const pm = s.match(/^(.*[^\s:.,])([:.,]+)$/);
    if (pm && has(pm[1])) return EX[pm[1]] + pm[2];
    if (has(s + '.')) return EX[s + '.'].replace(/\.$/, '');
    if (depth > 3) return null;
    for (const p of PAT) {
      if (p.lit && !s.includes(p.lit)) continue;
      const m = p.re.exec(s);
      if (!m) continue;
      let out = p.en;
      p.order.forEach((ph, i) => { const c = m[i + 1]; out = out.split(ph).join(tr(c, depth + 1)); });
      return out.replace(/ {2,}/g, ' ').trim();
    }
    // Capitalisation differs from the dictionary ("kort" vs "Kort").
    const flip = s[0] === s[0].toUpperCase() ? s[0].toLowerCase() + s.slice(1) : s[0].toUpperCase() + s.slice(1);
    if (has(flip)) { const t = EX[flip]; return s[0] === s[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t[0].toLowerCase() + t.slice(1); }
    // Translate the pieces of a joined string: "A · B", "A: B", "A. B".
    for (const sep of [/\s+·\s+/, /(?<=[.!?:])\s+/]) {
      const parts = s.split(sep);
      if (parts.length < 2) continue;
      const t = parts.map(x => tr(x, depth + 1));
      if (t.some((x, i) => x !== parts[i])) return t.join(sep.source.includes('·') ? ' · ' : ' ');
    }
    // Emoji, numbers or brackets around a known phrase: "📦 valda …", "(snitt högst 3,5)".
    const wm = s.match(/^([^A-Za-zÅÄÖåäö]*)(.*?)([^A-Za-zÅÄÖåäö…]*)$/);
    if (wm && (wm[1] || wm[3]) && wm[2] && depth < 4) { const t = tr(wm[2], depth + 1); if (t !== wm[2]) return wm[1] + t + wm[3]; }
    // A known phrase followed or preceded by a number-ish rest, e.g. "mål 36–38".
    if (s.length < 200) {
      const sp = [...s.matchAll(/ /g)].map(m => m.index);
      for (const i of sp) {
        const head = s.slice(0, i), rest = s.slice(i + 1);
        if (has(head) && /\d/.test(rest)) return EX[head] + ' ' + tr(rest, depth + 1);
      }
      for (const i of sp.reverse()) {
        const head = s.slice(0, i), tail = s.slice(i + 1);
        if (has(tail) && /\d|[–(]/.test(head)) return tr(head, depth + 1) + ' ' + EX[tail];
      }
    }
    return null;
  }

  // Translate one string, keeping its surrounding whitespace.
  function tr(s, depth = 0) {
    if (!s || !HAS_TEXT.test(s)) return s;
    const hit = cache.get(s);
    if (hit !== undefined) return hit;
    const lead = s.match(/^\s*/)[0], trail = s.slice(lead.length).match(/\s*$/)[0];
    const body = s.slice(lead.length, s.length - trail.length).replace(/\s+/g, ' ');
    let out = core(body, depth);
    if (out == null && /\n/.test(s)) out = s.split('\n').map(l => tr(l, depth + 1)).join('\n');
    else out = out == null ? s : lead + out + trail;
    if (cache.size > 20000) cache.clear();
    cache.set(s, out);
    return out;
  }
  window.LV_T = s => (load.done || (load.done = load())) ? tr(String(s)) : s;

  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
  const done = new WeakMap();
  const skip = el => !el || SKIP.has(el.nodeName) || el.isContentEditable || el.closest?.('.notranslate,[translate="no"]');

  function text(node) {
    const v = node.nodeValue;
    if (done.get(node) === v || skip(node.parentElement)) return;
    const t = tr(v);
    done.set(node, t);
    if (t !== v) node.nodeValue = t;
  }
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v && HAS_TEXT.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
    if (el.nodeName === 'INPUT' && /^(button|submit)$/.test(el.type) && el.value) { const t = tr(el.value); if (t !== el.value) el.value = t; }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || skip(root)) return;
    attrs(root);
    const w = document.createTreeWalker(root, 5, { acceptNode: n => n.nodeType === 1 && skip(n) ? 2 : 1 });
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? text(n) : attrs(n);
  }

  const mo = new MutationObserver(list => {
    if (!load.done && !(load.done = load())) return;
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes' && !skip(m.target)) attrs(m.target);
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener('DOMContentLoaded', () => { if (load.done || (load.done = load())) walk(document.documentElement); });

  // Dialogs built from Swedish strings.
  const wrap = name => { const f = window[name]; if (f) window[name] = (msg, ...rest) => f.call(window, msg == null ? msg : window.LV_T(msg), ...rest); };
  ['alert', 'confirm', 'prompt'].forEach(wrap);

  // Dates with month or weekday names: show them in English.
  for (const fn of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
    const orig = Date.prototype[fn];
    Date.prototype[fn] = function (loc, opt) {
      if (loc === 'sv-SE' && opt && (opt.month === 'short' || opt.month === 'long' || opt.weekday || opt.dateStyle)) loc = 'en-GB';
      return orig.call(this, loc, opt);
    };
  }
})();
