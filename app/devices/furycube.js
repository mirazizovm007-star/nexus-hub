'use strict';
// Мышь Furycube A1 (приёмник 32C2:0027). Каждая запись проверяется чтением.
const { wait, DevError, clamp } = require('./common');
const pack = (op, args = []) => { const b = Buffer.alloc(16); b[0] = 0x0e; b[1] = op; b.set(args, 2); return b; };
function table(kind, r) {
  const t = [];
  // Датчик PAW3212 (мышь V45): таблицы в мыши нет, шаг 200 DPI, от 200 до 4800, как в программе производителя.
  if (kind === 0) for (let i = 0; i < 24; i++) t.push([200 + 200 * i, i]); else if (kind === 1) { for (let i = 2; i + 2 < 32; i += 3) { const v = r[i] | r[i + 1] << 8; if (!v) break; t.push([v, r[i + 2]]); } } else if (kind === 2) {
    const step = r[2] | r[3] << 8, n = r[4] | r[5] << 8, start = r[6] | r[7] << 8; if (!step || !n || n > 256 || !r[9]) throw new DevError('layout', 'таблица DPI');
    for (let i = 0; i < n; i++) t.push([start + step * i, (r[8] + r[9] * i) & 255]);
  } else throw new DevError('layout', 'тип DPI ' + kind);
  return t.filter((x) => x[1] !== 255);
}
const near = (t, v) => t.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a));
function decode(r60, r62, r63) {
  const t = table(r62[11], r63), codes = [...r62.subarray(3, 11)], on = codes.map((c, i) => [c, i]).filter(([c]) => c !== 255 && t.some((x) => x[1] === c)), m = r60[2] & 3, lv = r60[4 + m];
  const st = on.findIndex(([, i]) => i === (lv & 7));
  return { dpi: { dpis: on.map(([c]) => t.find((x) => x[1] === c)[0]), stage: st < 0 ? 0 : st, max: Math.max(...t.map((x) => x[0])), min: Math.min(...t.map((x) => x[0])) }, rate: { v: lv >> 4 & 3 }, adv: { sleep: r60[12] & 7, lod: r60[14] & 3, fast: !!(r60[14] & 16), eco: !!(r60[14] & 32), ripple: !!(r60[14] & 64), wake: !!(r60[14] & 128), line: !!(r60[15] & 1) }, led: { mode: r60[8] & 31, bright: r60[10] & 7, speed: r60[10] >> 4 & 7 } };
}
const setLevels = (r60, stage) => { const m = r60[2] & 3, a = [0, 0x0f]; for (let i = 0; i < 4; i++) a.push(i === m ? stage & 7 : r60[4 + i] & 7); return pack(0x60, a); };
const setRate = (r60, v) => { const m = r60[2] & 3, a = [0, 0xf0]; for (let i = 0; i < 4; i++) a.push(i === m ? clamp(v, 0, 3) * 0x50 : r60[4 + i] & 0xf0); return pack(0x60, a); };
const setAdv = (r60, d) => { const b = pack(0x60, [0x40]); b[12] = clamp(d.sleep, 0, 6) | r60[12] & 0x70; b[13] = r60[13] & 0x77; b[14] = clamp(d.lod, 0, 3) | (d.fast ? 16 : 0) | (d.eco ? 32 : 0) | (d.ripple ? 64 : 0) | (d.wake ? 128 : 0); b[15] = d.line ? 1 : 0; return b; };
const setLed = (r60, d) => { const b = pack(0x60); b[8] = clamp(d.mode, 0, 31) | r60[8] & 0x20 | 0xc0; b[10] = 0x88 | clamp(d.bright, 0, 7) | clamp(d.speed, 0, 7) << 4; b[11] = 8 | r60[11] & 7; return b; };
// Кнопки: первые 256 байт слоя. Номер кнопки * 2 = место двухбайтового действия, байт 31 = контрольная сумма.
const KEYS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11];
const xor = (b, n) => { let x = 0; for (let i = 0; i < n; i++) x ^= b[i]; return x; };
const goodBank = (b, mode) => b.length === 256 && (b[30] === mode || b[30] === 255) && xor(b, 32) === 0x5a;
const codesOf = (b) => Array.from({ length: 12 }, (_, i) => b.readUInt16LE(i * 2));
function putKeys(bank, codes) {
  const b = Buffer.from(bank); for (const i of KEYS) if (Number.isInteger(codes[i]) && codes[i] >= 0 && codes[i] <= 0xffff && codes[i] !== b.readUInt16LE(i * 2)) { if ((codes[i] & 0xc000) === 0x8000) throw new DevError('layout', 'макрос'); b.writeUInt16LE(codes[i], i * 2); }
  if (!KEYS.some((i) => b.readUInt16LE(i * 2) === 0x4181)) throw new DevError('layout', 'нет левого клика');
  b[31] = xor(b, 31) ^ 0x5a; return b;
}
const flashSum = (b) => { let n = 0xfa21; for (let i = 0; i < b.length; i += 2) n += b.readUInt16LE(i); return n & 0xffff; };
class Furycube {
  constructor(io) { this.io = io; }
  match(all) { return all.filter((d) => d.vendorId === 0x32c2 && d.productId === 0x0027 && d.usagePage === 0xff0f); }
  async run(all, fn, quiet) { const d = this.match(all)[0]; if (!d) throw new DevError('none'); const h = await this.io.open(d.path, quiet); try { return await fn((op, args, n) => this.ask(h, op, args, n)); } finally { await h.close(); } }
  async ask(h, op, args, tries = 3) {
    const p = pack(op, args);
    for (let t = 0; t < tries; t++) {
      for (let i = 0; i < 20 && await h.read(1); i++);
      await h.write(p); const end = Date.now() + (op === 0x50 || op === 0x53 ? 900 : op < 0x50 ? 200 : 400), flash = op >= 0x50 && op <= 0x53, same = op === 0x53 ? 1 : 3;
      while (Date.now() < end) { const r = await h.read(Math.max(10, end - Date.now())); if (r && r.length >= 32 && r[0] === 0x0e && r[1] === op && (!flash || r.subarray(2, 2 + same).equals(p.subarray(2, 2 + same)))) return Buffer.from(r); }
    }
    throw new DevError('sleep', 'нет ответа на ' + op.toString(16));
  }
  async status(all) {
    if (!this.match(all).length) return { found: false };
    const r = await this.run(all, (ask) => ask(0x20), true); const on = !!(r[9] & 128), bat = r[8] & 127;
    return { found: true, on, bat: on && bat <= 100 && bat > 0 ? bat : null, chg: !!(r[8] & 128) };
  }
  async read(all) {
    return this.run(all, async (ask) => {
      const s = await ask(0x20); if (!(s[9] & 128)) throw new DevError('sleep');
      const id = await ask(0x61); this.model = id.readUInt32BE(14);
      const r60 = await ask(0x60), set = decode(r60, await ask(0x62), await ask(0x63));
      try { set.btn = codesOf(await this.bank(ask, r60[2] & 3)); } catch (e) { this.io.log('Furycube кнопки: ' + e.message); }
      return set;
    });
  }
  async bank(ask, mode) {
    const all = []; for (let at = 0; at < 256; at += 27) { const n = Math.min(27, 256 - at), a = mode * 1024 + at, r = await ask(0x52, [a & 255, a >> 8, n]); all.push(r.subarray(5, 5 + n)); }
    const b = Buffer.concat(all); if (!goodBank(b, mode)) throw new DevError('layout', 'таблица кнопок ' + b.subarray(0, 32).toString('hex')); return b;
  }
  async putBank(ask, mode, b) {
    const n = mode * 4, a = mode * 1024, s = flashSum(b);
    if ((await ask(0x53, [n, n ^ 255, 0x55, 0xaa]))[4] !== 1) throw new DevError('verify', 'очистка');
    for (let at = 0; at < 256; at += 11) { const part = b.subarray(at, at + 11); await ask(0x51, [at, part.length, ...part]); }
    if ((await ask(0x50, [a & 255, a >> 8, 0, 0xa5, s & 255, s >> 8]))[5] !== 1) throw new DevError('verify', 'запись');
    if (!(await this.bank(ask, mode)).equals(b)) throw new DevError('verify', 'сверка');
  }
  async setKeys(ask, mode, codes) {
    const old = await this.bank(ask, mode), want = putKeys(old, codes); if (want.equals(old)) return;
    this.io.log('Furycube кнопки до записи: ' + old.toString('hex'));
    let err = null; for (const b of [want, want, old, old]) { try { await this.putBank(ask, mode, b); if (b === old) break; await ask(0x60, [0x80, 0]); return; } catch (e) { err = e; this.io.log('Furycube кнопки, повтор: ' + e.message); await wait(150); } }
    throw err || new DevError('verify', 'кнопки не записаны');
  }
  async write(all, group, data) {
    return this.run(all, async (ask) => {
      const s = await ask(0x20); if (!(s[9] & 128)) throw new DevError('sleep');
      const send = async (p, same) => { for (let t = 0; t < 3; t++) { await ask(p[1], p.subarray(2), 1).catch(() => {}); for (let i = 0; i < 3; i++) { await wait(60); if (await same().catch(() => false)) return; } } throw new DevError('verify'); };
      const r60 = await ask(0x60), now = () => ask(0x60);
      if (group === 'btn') await this.setKeys(ask, r60[2] & 3, data.codes);
      else if (group === 'rate') await send(setRate(r60, data.v), async () => { const b = await now(); return (b[4 + (b[2] & 3)] >> 4 & 3) === data.v; });
      else if (group === 'adv') { const p = setAdv(r60, data); await send(p, async () => { const b = await now(); return (b[12] & 0x77) === (p[12] & 0x77) && (b[14] & 0xf3) === (p[14] & 0xf3) && (b[15] & 1) === (p[15] & 1); }); } else if (group === 'led') { const p = setLed(r60, data); await send(p, async () => { const b = await now(); return (b[8] & 31) === (p[8] & 31) && (b[10] & 0x77) === (p[10] & 0x77); }); } else if (group === 'dpi') {
        const r62 = await ask(0x62), t = table(r62[11], await ask(0x63)), codes = [...r62.subarray(3, 11)], on = codes.map((c, i) => i).filter((i) => codes[i] !== 255 && t.some((x) => x[1] === codes[i]));
        data.dpis.slice(0, on.length).forEach((v, j) => { codes[on[j]] = near(t, v)[1]; });
        const want = Buffer.from(codes); if (!want.equals(r62.subarray(3, 11))) await send(pack(0x62, [0x80, ...codes]), async () => (await ask(0x62)).subarray(3, 11).equals(want));
        const st = on[clamp(data.stage, 0, on.length - 1)]; await send(setLevels(r60, st), async () => { const b = await now(); return (b[4 + (b[2] & 3)] & 7) === st; });
      } else throw new DevError('layout');
      return null;
    });
  }
}
module.exports = { Furycube, putKeys, codesOf, goodBank, flashSum, decode, table, setLevels, setRate, setAdv, setLed, pack };
