'use strict';
// «Моего устройства нет в списке»: собирает сведения о незнакомом устройстве. Только слушает, никаких команд не отправляет.
const OURS = [[0x1a2c, null], [0x1d57, 0xfa60], [0x32c2, null], [0x373b, 0x11cb], [0x373b, 0x11ca], [0x373b, 0x10c9], [0x24ae, 0x2015], [0x1ea7, 0x0066], [0x32a2, 0x6621]];
const hex4 = (n) => (n || 0).toString(16).padStart(4, '0').toUpperCase(), bt = (d) => /00001812-0000|00001124-0000|bth(enum|le)/i.test(d.path || '');
// Обычные разделы «мышь» и «клавиатура» не открываем вовсе: набранный текст сюда попасть не может.
const safe = (d) => d.usagePage >= 0xff00 || d.usagePage === 0x0a || d.usagePage === 0x0b;
function unknown(all) {
  const m = new Map();
  for (const d of all) { if (!d.vendorId || OURS.some(([v, p]) => d.vendorId === v && (p === null || d.productId === p))) continue; const key = hex4(d.vendorId) + ':' + hex4(d.productId), o = m.get(key) || { key, name: '', link: '', kind: '', parts: [] }; m.set(key, o); o.parts.push(d); if (!o.name && d.product) o.name = String(d.product).trim(); if (d.usagePage === 1 && d.usage === 2) o.kind = 'mouse'; else if (d.usagePage === 1 && d.usage === 6 && !o.kind) o.kind = 'kbd'; }
  for (const o of m.values()) { const n = o.parts.map((d) => d.product || '').join(' '); o.link = o.parts.some(bt) ? 'bt' : /2\.4|wireless|receiver|dongle|nano/i.test(n) ? 'rf' : 'usb'; if (!o.name) o.name = 'USB ' + o.key; }
  return [...m.values()].filter((o) => o.kind || o.parts.some(safe));
}
class Probe {
  constructor(io, all, air, log) { this.io = io; this.all = all; this.air = air; this.log = log; this.end = null; this.last = null; }
  list() { return unknown(this.all()).map(({ key, name, link, kind }) => ({ key, name, link, kind })); }
  async run(key, ms, heard) {
    const o = unknown(this.all()).find((x) => x.key === key); if (!o || this.end) return null; let stop = false, n = 0; const parts = [], hs = [];
    const over = new Promise((r) => { const t = setTimeout(r, ms); this.end = () => { clearTimeout(t); r(); }; });
    try {
      const jobs = o.parts.map(async (d) => {
        const p = { page: hex4(d.usagePage), usage: hex4(d.usage), interface: d.interface, release: hex4(d.release), open: false, descriptor: '', reports: [] }; parts.push(p); if (!safe(d)) return;
        let h; try { h = await this.io.open(d.path, true); } catch { return; } p.open = true; hs.push(h); try { p.descriptor = (await h.descr()).toString('hex').slice(0, 4000); } catch { /* описания нет */ }
        const had = new Map(); while (!stop) { let r; try { r = await h.read(300); } catch { break; } if (!r) continue; n++; const x = Buffer.from(r).toString('hex'), q = had.get(x); if (q) q.n++; else if (had.size < 60) had.set(x, { at: Date.now() - this.from, n: 1 }); if (heard) heard(n); }
        p.reports = [...had].map(([data, q]) => ({ data, ...q }));
      });
      this.from = Date.now(); await over; stop = true; await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 1500))]);
    } finally { stop = true; for (const h of hs) await Promise.resolve(h.close()).catch(() => {}); this.end = null; }
    const air = (this.air() || []).find((x) => x.on && (hex4(x.vid) + ':' + hex4(x.pid) === key || (x.name && x.name === o.name)));
    this.last = { about: 'NEXUS HUB, сведения об устройстве. Набранного текста, имени компьютера и серийных номеров здесь нет.', name: o.name, code: o.key, link: o.link, kind: o.kind, maker: String((o.parts.find((d) => d.manufacturer) || {}).manufacturer || ''), battery: air && typeof air.bat === 'number' ? air.bat : null, service: parts.filter((p) => p.open).length, parts };
    this.log(`Проверка устройства ${o.key}: разделов ${parts.length}, сообщений ${n}`); const { name, code, link, battery, service } = this.last; return { name, code, link, battery, service, heard: n };
  }
  stop() { if (this.end) this.end(); }
  text(seen) { return this.last ? JSON.stringify({ ...this.last, seen }, null, 1).replace(/\n/g, '\r\n') : ''; }
}
module.exports = { Probe, unknown };
