// Маленький движок: разворачивает шаблон экрана и обновляет только то, что изменилось.
class DCLogic { constructor(p) { this.props = p || {}; this.state = {}; } setState(o) { this.state = Object.assign({}, this.state, typeof o === 'function' ? o(this.state) : o); if (this.changed) this.changed(); } }
const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const get = (path, scope) => { if (path === 'true') return true; if (path === 'false') return false; let v = scope; for (const p of path.split('.')) { if (v == null) return undefined; v = v[p]; } return v; };
const whole = (s) => { const m = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(s); return m && m[1]; };
const fill = (s, sc) => s.replace(HOLE, (_, p) => { const v = get(p, sc); return v == null || v === false ? '' : String(v); });
function expand(node, sc, out) {
  if (node.nodeType === 3) { const t = fill(node.data, sc); if (t.trim() || (t && out.length)) out.push({ text: t }); return; }
  if (node.nodeType !== 1) return;
  const tag = node.localName;
  if (tag === 'sc-if') { if (get(whole(node.getAttribute('value')), sc)) node.childNodes.forEach((c) => expand(c, sc, out)); return; }
  if (tag === 'sc-for') { const as = node.getAttribute('as'); (get(whole(node.getAttribute('list')), sc) || []).forEach((item, i) => { const s2 = Object.assign(Object.create(sc), { [as]: item, $index: i }); node.childNodes.forEach((c) => expand(c, s2, out)); }); return; }
  const v = { tag, ns: node.namespaceURI, attrs: {}, on: {}, kids: [] };
  for (const a of node.attributes) { const w = whole(a.value); if (/^data-on/.test(a.name)) v.on[a.name.slice(5)] = get(w, sc); else if (w) { const x = get(w, sc); if (x !== undefined && x !== null) v.attrs[a.name] = String(x); } else v.attrs[a.name] = fill(a.value, sc); }
  node.childNodes.forEach((c) => expand(c, sc, v.kids)); out.push(v);
}
function make(v) { if (v.text !== undefined) return document.createTextNode(v.text); const el = document.createElementNS(v.ns, v.tag); el._on = {}; update(el, { attrs: {}, on: {}, kids: [] }, v); return el; }
function update(el, a, b) {
  for (const k in a.attrs) if (!(k in b.attrs)) el.removeAttribute(k);
  for (const k in b.attrs) { if (a.attrs[k] !== b.attrs[k]) { if (k === 'style') el.style.cssText = b.attrs[k]; else el.setAttribute(k, b.attrs[k]); } if (k === 'value' && el.value !== b.attrs[k] && 'value' in el) el._val = b.attrs[k]; }
  el._on = b.on;
  for (const k in b.on) { const ev = k === 'onchange' ? 'input' : k.slice(2); el['_h' + ev] || (el['_h' + ev] = 1, el.addEventListener(ev, (e) => { const f = el._on[k]; if (f) f(e); })); }
  kids(el, a.kids, b.kids);
  if (el._val !== undefined) { el.value = el._val; delete el._val; }
}
function kids(el, a, b) {
  const nodes = [...el.childNodes];
  b.forEach((v, i) => { const o = a[i], n = nodes[i]; if (!o || !n) el.appendChild(make(v)); else if (o.text !== undefined && v.text !== undefined) { if (o.text !== v.text) n.data = v.text; } else if (o.tag && o.tag === v.tag && o.ns === v.ns) update(n, o, v); else el.replaceChild(make(v), n); });
  for (let i = nodes.length - 1; i >= b.length; i--) nodes[i].remove();
}
