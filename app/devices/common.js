'use strict';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// code: none = не подключено, sleep = не отвечает, busy = занято другой программой, layout = незнакомый ответ, verify = не подтвердилось
class DevError extends Error { constructor(code, text) { super(text || code); this.code = code; } }
const sum = (b, from, to) => { let n = 0; for (let i = from; i <= to; i++) n += b[i]; return n & 0xffff; };
const hexs = (b) => Buffer.from(b).toString('hex').replace(/../g, '$& ').trim().replace(/( 00)+$/, ' ..');
const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
module.exports = { wait, DevError, sum, hexs, clamp };
