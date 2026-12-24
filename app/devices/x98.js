'use strict';
// Клавиатура X98 (1A2C:A034 кабель, 1A2C:8FFF приёмник).
const { wait, DevError, clamp } = require('./common');
const packet = (cmd, args = []) => { const b = Buffer.alloc(65); b.set([0, 0xaa, 0x55, 0xcc, 0x33, cmd], 0); b.set(args, 6); return b; };
const CHUNK = 54;
function chunks(base, data, count) { const all = Buffer.alloc(CHUNK * count); Buffer.from(data).copy(all); return Array.from({ length: count }, (_, i) => packet(base + i, all.subarray(i * CHUNK, (i + 1) * CHUNK))); }
function delayByte(up, ms) {
  const d = clamp(ms, 0, 31000); let count, base = 0;
  if (d <= 10) count = 1; else if (d <= 310) count = Math.floor(d / 10); else if (d <= 1550) { count = Math.floor(d / 50); base = 1; } else if (d <= 3100) { count = Math.floor(d / 100); base = 1; } else { count = Math.floor(d / 1000); base = 3; }
  return (up ? 128 : 0) | (base << 5) | (count & 31);
}
const light = (mode, bright, speed, dir, color) => packet(7, [mode - 1, clamp(bright, 1, 5) - 1, clamp(speed, 1, 5) - 1, dir ? 1 : 0, clamp(color, 0, 7)]);
const off = () => [[light(24, 1, 4, 0, 7), 10], [packet(0x0b), 10], ...chunks(0xf6, [], 6).map((p) => [p, 4])];
// Номер светодиода по коду клавиши, из раскладки программы производителя.
const LED = {4:59, 5:85, 6:87, 7:61, 8:54, 9:62, 10:63, 11:64, 12:49, 13:65, 14:66, 15:67, 16:83, 17:84, 18:48, 19:47, 20:56, 21:53, 22:60, 23:52, 24:50, 25:86, 26:55, 27:88, 28:51, 29:89, 30:17, 31:18, 32:19, 33:20, 34:21, 35:22, 36:23, 37:24, 38:25, 39:26, 40:70, 41:15, 42:29, 43:57, 44:94, 45:27, 46:28, 47:46, 48:45, 49:44, 51:68, 52:69, 53:16, 54:82, 55:81, 56:80, 57:58, 58:14, 59:13, 60:12, 61:11, 62:10, 63:9, 64:8, 65:7, 66:6, 67:5, 68:4, 69:3, 70:2, 71:1, 72:0, 73:30, 74:31, 75:32, 76:43, 77:42, 78:41, 79:101, 80:99, 81:100, 82:78, 83:33, 84:34, 85:35, 86:36, 87:37, 88:74, 89:77, 90:76, 91:75, 92:71, 93:72, 94:73, 95:40, 96:39, 97:38, 98:102, 99:103, 175:97, 224:91, 225:90, 226:93, 227:92, 228:98, 229:79, 230:95};
const custom = (d) => { const rgb = Buffer.alloc(324); for (const k of Object.keys(d.paint)) if (LED[k] !== undefined && /^[0-9a-f]{6}$/i.test(d.paint[k])) rgb.write(d.paint[k], LED[k] * 3, 'hex'); return [[light(24, d.bright, 4, 0, 7), 10], [packet(0x0b), 10], ...chunks(0xf6, rgb, 6).map((p) => [p, 4])]; };
const lightPlan = (d) => (d.bright < 1 ? off() : d.mode === 24 && d.paint ? custom(d) : [[light(clamp(d.mode, 1, 24), d.bright, d.speed, d.dir, d.color), 20]]);
const keyPlan = (d) => {
  if (d.reset) return [[packet(0x0f), 150]];
  if (Array.isArray(d.macro)) return [...chunks(0, [d.layer + 1, d.src, clamp(d.rep || 1, 1, 50), Math.min(60, d.macro.length), ...d.macro.slice(0, 60).flatMap(([code, up, ms]) => [code, delayByte(up, ms)])], 3).map((p) => [p, 20]), [null, 150]];
  return [[packet(4, [d.layer + 1, d.src, d.to]), 200]];
};
const plan = (group, d) => {
  if (group === 'light' || group === 'event') return lightPlan(d);
  if (group === 'sleep') return [[packet(0x0c, [clamp(d.v, 1, 4)]), 20]];
  if (group === 'resp') return [[packet(0x0d, [clamp(d.v, 1, 3)]), 20]];
  if (group === 'keys') return d.list.flatMap(keyPlan);
  throw new DevError('layout', 'нет такой группы: ' + group);
};
class X98 {
  constructor(io) { this.io = io; this.via = null; }
  match(all) { return all.filter((d) => d.vendorId === 0x1a2c && (d.productId === 0xa034 || d.productId === 0x8fff) && d.usagePage === 0xff02 && d.usage === 2); }
  async ask(path) {
    const h = await this.io.open(path, true);
    try {
      for (let i = 0; i < 12 && await h.read(1); i++);
      await h.write(packet(0x0e)); await wait(100);
      const end = Date.now() + 600;
      while (Date.now() < end) {
        let r = await h.read(150); if (!r) continue;
        if (r[0] === 0 && r[1] === 0xaa) r = r.subarray(1);
        if (r[0] === 0xaa && r[1] === 0x55 && r[2] === 0xcc && r[3] === 0x33 && r[4] === 0x0e) return { bat: r[5] <= 100 ? r[5] : null, state: r[6] };
      }
      return null;
    } finally { await h.close(); }
  }
  async status(all) {
    const list = this.match(all); if (!list.length) { this.via = null; return { found: false }; }
    list.sort((a, b) => (a.productId === 0x8fff ? 0 : 1) - (b.productId === 0x8fff ? 0 : 1));
    let last = null, error = null;
    for (const d of list) {
      let s = null; try { s = await this.ask(d.path); } catch (e) { error = e; }
      if (s && s.state !== 0) { this.via = d; return { found: true, on: true, wire: d.productId === 0xa034, bat: s.bat, full: s.state === 3 }; }
      if (s) last = s;
    }
    this.via = null; if (error && !last) throw error;
    return { found: true, on: false };
  }
  async write(all, group, data) {
    const st = await this.status(all); if (!st.found) throw new DevError('none'); if (!st.on) throw new DevError('sleep');
    const h = await this.io.open(this.via.path);
    try { for (const [p, ms] of plan(group, data)) { if (p) await h.write(p); await wait(ms); } } finally { await h.close(); }
    const after = await this.ask(this.via.path).catch(() => null);
    if (!after || after.state === 0) throw new DevError('sleep');
    return null;
  }
}
module.exports = { X98, plan, packet, delayByte, chunks };
