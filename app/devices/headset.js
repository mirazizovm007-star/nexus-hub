'use strict';
// Наушники ATK N9 PRO: приёмник 373B:11CB, кабель 373B:11CA. Настройки идут через COM-порт.
const { DevError, clamp } = require('./common');
const pack = (cmd, sub, data = [], len) => { const b = Buffer.alloc(64); b[0] = len === undefined ? data.length + 2 : len; b[1] = cmd; b[2] = sub; b.set(data.map((x) => x & 255), 3); return b; };
const s8 = (n) => (n > 127 ? n - 256 : n);
function decode(eqId, eq, sur, eff, mic) {
  const mode = sur[3] === 1 ? 1 : eff[3] === 1 ? 2 : 0;
  return { snd: { mode, bands: [...eq.subarray(3, 13)].map((n) => clamp(s8(n), -12, 12)), eff: clamp(eff[4], 0, 3) }, mic: { mute: mic[3] === 1, vol: clamp(mic[4], 0, 100), mon: mic[5] === 1, monVol: clamp(mic[6], 0, 100) }, eqId };
}
class Headset {
  constructor(io) { this.io = io; }
  match(all) { return all.filter((d) => d.vendorId === 0x373b && (d.productId === 0x11cb || d.productId === 0x11ca)); }
  async run(all, fn, quiet) {
    if (!this.match(all).length) throw new DevError('none');
    const port = (await this.io.ports()).filter((p) => p.vendorId === 0x373b && (p.productId === 0x11cb || p.productId === 0x11ca)).sort((a, b) => a.productId - b.productId)[0]; if (!port) throw new DevError('none', 'нет COM-порта');
    let h; try { h = await this.io.openPort(port.path, quiet); } catch (e) { throw new DevError(/denied|busy|in use|lock/i.test(e.message) ? 'busy' : 'none', e.message); }
    try { return await fn((cmd, sub, data, len) => this.ask(h, cmd, sub, data, len)); } finally { await h.close(); }
  }
  async ask(h, cmd, sub, data, len) {
    for (let t = 0; t < 2; t++) {
      await h.write(pack(cmd, sub, data, len)); const end = Date.now() + 900;
      while (Date.now() < end) { const r = await h.read(end - Date.now()); if (r && r.length >= 5 && r[1] === cmd && r[2] === sub) return r; }
    }
    throw new DevError('sleep', 'наушники не ответили на ' + cmd + '/' + sub);
  }
  async status(all) {
    if (!this.match(all).length) return { found: false };
    return this.run(all, async (ask) => {
      const st = await ask(0, 4); if (st[4] !== 1) return { found: true, on: false };
      const b = (await ask(0, 3))[4]; return { found: true, on: true, bat: (b & 127) <= 100 ? b & 127 : null, chg: !!(b & 128) };
    }, true);
  }
  async read(all) { return this.run(all, async (ask) => { const id = (await ask(3, 1))[3]; return decode(id, await ask(3, 2, [id]), await ask(5, 0), await ask(4, 0), await ask(2, 0, [1], 4)); }); }
  async write(all, group, data) {
    return this.run(all, async (ask) => {
      const st = await ask(0, 4); if (st[4] !== 1) throw new DevError('sleep');
      if (group === 'mic') { await ask(2, 32, [data.mute ? 1 : 0, clamp(data.vol, 0, 100), data.mon ? 1 : 0, clamp(data.monVol, 0, 100)]); const m = await ask(2, 0, [1], 4); if ((m[5] === 1) !== !!data.mon || m[6] !== clamp(data.monVol, 0, 100)) throw new DevError('verify'); return null; }
      if (group !== 'snd') throw new DevError('layout');
      const sur = (await ask(5, 0))[3] === 1, eff = await ask(4, 0);
      if (sur !== (data.mode === 1)) await ask(5, 32, [data.mode === 1 ? 1 : 0, 0, 0, 0]);
      if (data.mode === 2) await ask(4, 32, [clamp(data.eff, 0, 3)]); else if (eff[3] === 1) await ask(4, 33, [4]);
      if (data.mode === 0) { const v = data.bands.map((n) => clamp(n, -12, 12)); await ask(3, 32, [5, ...v]); const back = await ask(3, 2, [5]); if (v.some((n, i) => s8(back[3 + i]) !== n)) throw new DevError('verify'); } else {
        const ok = data.mode === 1 ? (await ask(5, 0))[3] === 1 : (await ask(4, 0))[3] === 1; if (!ok) throw new DevError('verify');
      }
      return null;
    });
  }
}
module.exports = { Headset, pack, decode };
