'use strict';
// Устройства Bluetooth глазами Windows: имя, на связи ли, заряд, производитель и модель. Только чтение, радио не трогаем.
const key = (guid, pid) => { const [a, b, c, d, e] = guid.split('-'), k = Buffer.alloc(20); k.writeUInt32LE(parseInt(a, 16), 0); k.writeUInt16LE(parseInt(b, 16), 4); k.writeUInt16LE(parseInt(c, 16), 6); Buffer.from(d + e, 'hex').copy(k, 8); k.writeUInt32LE(pid, 16); return k; };
const NAME = key('b725f130-47ef-101a-a5f1-02608c9eebac', 10), FRIEND = key('a45c254e-df1c-4efd-8020-67d146a850e0', 14), LINK = key('83da6326-97a6-4088-9453-a1923f573b29', 15), BAT = key('104ea319-6ee2-4701-bd47-8ddbf425bbe5', 2);
// sys: ids(раздел) отдаёт имена узлов, prop(узел, ключ) отдаёт Buffer или null
function gather(sys) {
  const by = new Map();
  for (const part of ['BTHLE', 'BTHENUM', 'BTHLEDEVICE']) for (const id of sys.ids(part)) {
    const top = /^BTH(?:LE|ENUM)\\DEV_([0-9A-F]{12})\\/i.exec(id), m = top || /[_&]([0-9A-F]{12})(?:_C[0-9A-F]+|\\|$)/i.exec(id); if (!m || /^0+$/.test(m[1])) continue;
    const a = m[1].toUpperCase(), o = by.get(a) || { addr: a, name: '', on: false, bat: null, vid: 0, pid: 0 }; by.set(a, o);
    const v = /VID&([0-9A-F]{2})([0-9A-F]{4})_PID&([0-9A-F]{4})/i.exec(id); if (v) { o.vid = parseInt(v[2], 16); o.pid = parseInt(v[3], 16); }
    if (top) { const n = sys.prop(id, FRIEND) || sys.prop(id, NAME), l = sys.prop(id, LINK); if (n) o.name = n.toString('utf16le').replace(/\0+$/, '') || o.name; if (l && l[0]) o.on = true; }
    const b = sys.prop(id, BAT); if (b && b.length && b[0] <= 100 && (o.bat === null || top)) o.bat = b[0];
  }
  return [...by.values()];
}
function system() {
  const koffi = require('koffi'), lib = koffi.load('cfgmgr32.dll');
  const size = lib.func('uint32_t __stdcall CM_Get_Device_ID_List_SizeW(_Out_ uint32_t *len, str16 filter, uint32_t flags)'), list = lib.func('uint32_t __stdcall CM_Get_Device_ID_ListW(str16 filter, uint8_t *buf, uint32_t len, uint32_t flags)');
  const find = lib.func('uint32_t __stdcall CM_Locate_DevNodeW(_Out_ uint32_t *node, str16 id, uint32_t flags)'), get = lib.func('uint32_t __stdcall CM_Get_DevNode_PropertyW(uint32_t node, const uint8_t *key, _Out_ uint32_t *type, uint8_t *buf, _Inout_ uint32_t *len, uint32_t flags)');
  return {
    ids: (part) => { const n = [0]; if (size(n, part, 0x101) !== 0 || n[0] < 2) return []; const b = Buffer.alloc((n[0] + 256) * 2); return list(part, b, n[0] + 256, 0x101) === 0 ? b.toString('utf16le').split('\0').filter(Boolean) : []; },
    prop: (id, k) => { const n = [0]; if (find(n, id, 0) !== 0) return null; const b = Buffer.alloc(1024), len = [1024], t = [0]; return get(n[0], k, t, b, len, 0) === 0 ? b.subarray(0, len[0]) : null; },
  };
}
module.exports = { gather, make: (log) => { if (process.platform !== 'win32') return null; try { const s = system(); gather(s); log('Поиск по Bluetooth работает'); return () => gather(s); } catch (e) { log('Поиск по Bluetooth недоступен: ' + e.message); return null; } } };
