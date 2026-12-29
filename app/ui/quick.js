// Быстрое окно у часов и подсказка на экране. Данные приходят из программы, здесь только показ.
const q = document.getElementById('quick'), o = document.getElementById('osd'), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pic = (src) => { const i = el('img'); i.src = src; i.alt = ''; return i; }, look = (box, x) => { box.style.cssText = x.vars || ''; document.body.style.background = 'var(--bg)'; document.documentElement.style.cssText = x.vars || ''; };
const fit = (box) => { const send = () => window.mini.size(box.offsetHeight, box.offsetWidth); const wait = [...box.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))); Promise.all(wait).then(() => requestAnimationFrame(send)); setTimeout(send, 400); };
const pick = (list, n, on) => { const g = el('div', 'grid'); g.style.setProperty('--n', n); for (const x of list) { const b = el('button', 'opt', x.name); b.setAttribute('aria-pressed', String(!!x.on)); b.onclick = () => on(x); g.append(b); } return g; };
let old = '';
function quick(x) {
  const text = JSON.stringify(x); if (!x || text === old) return; old = text; look(q, x); document.documentElement.lang = x.lang; q.textContent = '';
  const h = el('div', 'qh'), open = el('button', 'btn', x.open); h.append(el('h1', '', 'NEXUS HUB'), open); open.onclick = () => window.mini.act({ open: 1 }); q.append(h);
  const box = el('div', 'qds'); if (!x.devs.length) box.append(el('p', 'note', x.none));
  for (const d of x.devs) { const r = el('div', 'qd'), t = el('span', 'grow'), bar = el('span', 'qb'), i = el('i'); t.append(el('b', '', d.name), el('small', '', d.sub)); i.style.cssText = `width:${d.n || 0}%;background:${d.c}`; bar.append(i); r.append(pic(d.img), t); if (d.n !== null) r.append(bar); r.append(el('b', 'qp', d.p)); box.append(r); }
  q.append(box);
  if (x.profs.length) { const s = el('section'); s.append(el('h2', '', x.profT), pick(x.profs, x.profs.length, (p) => window.mini.act({ prof: p.i }))); q.append(s); }
  for (const m of x.mice) { const s = el('section'); s.append(el('h2', '', 'DPI, ' + m.name), pick(m.dpis, Math.min(6, Math.max(3, m.dpis.length)), (p) => window.mini.act({ dpi: [m.k, p.i] }))); q.append(s); }
  fit(q);
}
function osd(x) {
  if (!x) return; look(o, x); o.textContent = ''; const t = el('div'); t.append(el('div', 'on', x.title), el('div', 'ov', x.value));
  if (x.n > 1) { const d = el('div', 'od'); for (let i = 0; i < x.n; i++) d.append(el('i', i === x.at ? 'on' : '')); t.append(d); }
  o.append(pic(x.img), t); fit(o);
}
window.mini.on(q ? quick : osd); window.mini.ready();
addEventListener('keydown', (e) => { if (e.key === 'Escape' && q) window.mini.act({ shut: 1 }); });
