'use strict';
// Отпечаток списка подключённых устройств: Windows отдаёт его за доли миллисекунды, поэтому смотреть можно часто.
// Полный поиск запускается, только когда отпечаток изменился. Сами устройства при этом не открываются.
module.exports = function watch(log) {
  if (process.platform !== 'win32') return null;
  try {
    const koffi = require('koffi'), lib = koffi.load('cfgmgr32.dll');
    const size = lib.func('uint32_t __stdcall CM_Get_Device_Interface_List_SizeW(_Out_ uint32_t *len, const uint8_t *guid, const void *id, uint32_t flags)');
    const list = lib.func('uint32_t __stdcall CM_Get_Device_Interface_ListW(const uint8_t *guid, const void *id, uint8_t *buf, uint32_t len, uint32_t flags)');
    const HID = Buffer.from('b2551e4d6ff1cf1188cb001111000030', 'hex'), COM = Buffer.from('e0d1e0868980d0119ce408003e301f73', 'hex');
    const one = (guid) => {
      for (let i = 0; i < 3; i++) {
        const n = [0], a = size(n, guid, null, 0); if (a !== 0) throw new Error('код ' + a);
        const buf = Buffer.alloc((n[0] + 64) * 2), b = list(guid, null, buf, n[0] + 64, 0); if (b === 0) return buf.toString('utf16le').replace(/\0+$/, '');
        if (b !== 0x1a) throw new Error('код ' + b);
      }
      return '';
    };
    const sign = () => one(HID) + '|' + one(COM); if (!/hid#/i.test(sign())) throw new Error('пустой список');
    log('Слежение за подключением работает'); return sign;
  } catch (e) { log('Слежение за подключением недоступно: ' + e.message); return null; }
};
