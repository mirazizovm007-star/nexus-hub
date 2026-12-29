'use strict';
// История заряда и прогноз. Точка: [время, процент, 1 = заряжается]. Хранится 35 дней.
const fs = require('fs');
// Наушники сообщают заряд шагами по 10 и иногда прыгают туда и обратно: рост до 10% без зарядки считаем шумом.
const DAY = 864e5, KEEP = 35 * DAY, JUMP = 10;
// Прогноз по последним 14 дням: сколько процентов уходит за сутки, если не считать зарядку.
function forecast(list, now) {
  const p = list.filter((x) => now - x[0] < 14 * DAY); let time = 0, drop = 0, charged = null;
  for (let i = 1; i < list.length; i++) if (list[i][1] > list[i - 1][1] + JUMP || (list[i][2] && !list[i - 1][2])) charged = list[i][0];
  for (let i = 1; i < p.length; i++) { const [t0, a, c0] = p[i - 1], [t1, b, c1] = p[i], d = a - b; if (c0 || c1 || d < -JUMP) continue; time += t1 - t0; drop += d; }
  const span = p.length ? p[p.length - 1][0] - p[0][0] : 0, last = list[list.length - 1];
  if (!last || span < 3 * DAY || time < 1.5 * DAY || drop < 3) return { hours: null, day: null, charged };
  const perDay = drop / (time / DAY); return { hours: last[2] ? null : Math.min(24 * 365, last[1] / perDay * 24), day: Math.round(perDay * 10) / 10, charged };
}
class History {
  constructor(file, changed, low) { this.file = file; this.changed = changed; this.low = low; this.dev = {}; this.told = {}; this.fore = {}; this.live = {}; try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); for (const k in d.dev) if (Array.isArray(d.dev[k])) this.dev[k] = d.dev[k].filter((x) => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite)); this.told = d.told || {}; } catch { /* начинаем с пустой */ } for (const k in this.dev) this.count(k); }
  add(id, x) { if (!x || !x.found || !x.on || typeof x.bat !== 'number') { delete this.live[id]; return; } this.live[id] = [x.bat, x.chg ? 1 : 0]; this.point(id, true); }
  point(id, tell) {
    const [b, c] = this.live[id], l = this.dev[id] = this.dev[id] || [], now = Date.now(), a = l[l.length - 1], p = l[l.length - 2], same = (q) => q && q[1] === b && q[2] === c;
    if (a && now < a[0]) l.length = 0;
    if (same(a) && same(p)) a[0] = now; else { if (l.length && !same(a) && now - a[0] < 20000 && l.length > 1) l.pop(); l.push([now, b, c]); }
    while (l.length && now - l[0][0] > KEEP) l.shift(); if (l.length > 4000) l.splice(0, l.length - 4000);
    if (c || (a && b > a[1] + JUMP)) delete this.told[id];
    this.count(id); const f = this.fore[id]; if (tell && f.hours !== null && f.hours < 24 && !c && !this.told[id]) { this.told[id] = 1; this.low(id, b, f.hours); }
    this.save();
  }
  count(id) { const was = JSON.stringify(this.fore[id]); this.fore[id] = forecast(this.dev[id], Date.now()); if (was !== JSON.stringify(this.fore[id])) this.changed(this.fore); }
  // Раз в полчаса продлеваем ровные участки, иначе долгая работа без изменений выглядела бы паузой.
  tick() { for (const id of Object.keys(this.live)) this.point(id, true); }
  series(id) { return this.dev[id] || []; }
  save() { if (!this.timer) this.timer = setTimeout(() => this.flush(), 15000); }
  flush() { clearTimeout(this.timer); this.timer = null; try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ dev: this.dev, told: this.told })); fs.renameSync(this.file + '.tmp', this.file); } catch { /* запишем в другой раз */ } }
}
module.exports = { History, forecast };
