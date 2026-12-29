'use strict';
// Обновление из файла: проверяет архив, сохраняет прежние файлы и только потом заменяет их.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
class UpError extends Error { constructor(code, text) { super(text || code); this.code = code; } }
function readZip(b) {
  let e = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65600); i--) if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new UpError('bad', 'не архив');
  const n = b.readUInt16LE(e + 10), out = new Map(); let p = b.readUInt32LE(e + 16), total = 0; if (n > 3000) throw new UpError('bad', 'слишком много файлов');
  for (let i = 0; i < n; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new UpError('bad', 'оглавление');
    const way = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), packed = b.readUInt32LE(p + 20), size = b.readUInt32LE(p + 24), nl = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + nl);
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); if (name.endsWith('/')) continue;
    if (/[\\:\0]/.test(name) || name.startsWith('/') || name.split('/').some((x) => x === '..' || x === '.' || !x)) throw new UpError('bad', 'имя ' + name);
    total += size; if (total > 200e6) throw new UpError('bad', 'слишком большой');
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + packed), data = way === 0 ? raw : way === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: size + 1 }) : null;
    if (!data || data.length !== size || zlib.crc32(data) !== crc) throw new UpError('bad', 'повреждён ' + name);
    out.set(name, data);
  }
  return out;
}
function open(file) {
  let files; try { files = readZip(fs.readFileSync(file)); } catch (e) { throw e.code === 'bad' ? e : new UpError('bad', e.message); }
  let pkg; try { pkg = JSON.parse(files.get('package.json').toString('utf8')); } catch { throw new UpError('bad', 'нет описания'); }
  if (pkg.name !== 'nexus-hub' || !/^\d+\.\d+\.\d+$/.test(pkg.version) || !files.has('main.js') || !files.has('ui/index.html')) throw new UpError('bad', 'это не обновление NEXUS HUB');
  return { files, version: pkg.version, news: pkg.news || {} };
}
// Самое новое обновление из папки, если оно новее установленного.
function find(dir, now) {
  let best = null, names = []; try { names = fs.readdirSync(dir).filter((f) => /^nexus-hub.*\.zip$/i.test(f)); } catch { return null; }
  for (const f of names) { try { const file = path.join(dir, f), u = open(file); if (newer(u.version, best ? best.version : now)) best = { file, version: u.version, news: u.news }; } catch { /* чужой или повреждённый файл */ } }
  return best;
}
function put(target, data) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try { fs.writeFileSync(target, data); } catch (e) { if (!fs.existsSync(target)) throw e; const old = `${target}.old${Date.now()}`; fs.renameSync(target, old); try { fs.writeFileSync(target, data); } catch (x) { fs.renameSync(old, target); throw x; } }
  if (!fs.readFileSync(target).equals(data)) throw new Error('не записан ' + target);
}
function install(file, app, keep) {
  const u = open(file), changed = [], fresh = [];
  for (const [name, data] of u.files) { const t = path.join(app, name); if (!fs.existsSync(t)) fresh.push([name, data]); else if (!fs.readFileSync(t).equals(data)) changed.push([name, data]); }
  for (const [name] of changed) { const to = path.join(keep, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(app, name), to); }
  const done = [];
  // package.json пишется последним: пока он прежний, обновление не считается установленным.
  const order = [...fresh, ...changed].sort((a, b) => (a[0] === 'package.json') - (b[0] === 'package.json'));
  try { for (const [name, data] of order) { done.push(name); put(path.join(app, name), data); } } catch (e) {
    for (const name of done) { const from = path.join(keep, name), t = path.join(app, name); try { if (fs.existsSync(from)) put(t, fs.readFileSync(from)); else if (fs.existsSync(t)) fs.unlinkSync(t); } catch { /* останется копия в папке */ } }
    throw new UpError('write', e.message);
  }
  return { version: u.version, count: order.length };
}
// Ручной возврат: прежние файлы меняются местами с нынешними.
function swap(from, app, keep) {
  const all = [], walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const r = path.join(rel, e.name); if (e.isDirectory()) walk(path.join(d, e.name), r); else all.push(r); } }; walk(from, '');
  if (!all.includes('package.json')) throw new UpError('bad', 'нет прежних файлов');
  for (const r of all) if (fs.existsSync(path.join(app, r))) { fs.mkdirSync(path.dirname(path.join(keep, r)), { recursive: true }); fs.copyFileSync(path.join(app, r), path.join(keep, r)); }
  try { for (const r of all.sort((a, b) => (a === 'package.json') - (b === 'package.json'))) put(path.join(app, r), fs.readFileSync(path.join(from, r))); } catch (e) { for (const r of all) { const k = path.join(keep, r); try { if (fs.existsSync(k)) put(path.join(app, r), fs.readFileSync(k)); } catch { /* останется копия */ } } throw new UpError('write', e.message); }
}
// Файлы, которые были заняты при прошлом обновлении.
function clean(dir) { let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } for (const d of list) { const p = path.join(dir, d.name); if (d.isDirectory()) clean(p); else if (/\.old\d{13}$/.test(d.name)) try { fs.unlinkSync(p); } catch { /* ещё занят */ } } }
// Хранятся две версии: установленная и одна прежняя. Старые файлы обновлений и копии удаляются.
function tidy(dir, now) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const d of list) { const m = d.isFile() && /^nexus-hub-(\d+\.\d+\.\d+)-update\.zip(\.part)?$/.exec(d.name); if (m && (m[2] || !newer(m[1], now))) try { fs.unlinkSync(path.join(dir, d.name)); } catch { /* в другой раз */ } }
  const old = list.filter((d) => d.isDirectory() && /^Прежняя версия \d+\.\d+\.\d+ \d{4}-\d\d-\d\d \d\d-\d\d-\d\d$/.test(d.name)).map((d) => d.name).sort((a, b) => (a.slice(-19) < b.slice(-19) ? 1 : -1));
  for (const n of old.slice(1)) try { fs.rmSync(path.join(dir, n), { recursive: true, force: true }); } catch { /* в другой раз */ }
}
module.exports = { tidy, open, find, install, newer, clean, swap };
