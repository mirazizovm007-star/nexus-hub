'use strict';
// Rapoo M50 Plus (приёмник 24AE:2015). Приёмник не сообщает ни заряд, ни сон, поэтому видим только, вставлен ли он.
class Rapoo {
  match(all) { return all.filter((d) => d.vendorId === 0x24ae && d.productId === 0x2015 && d.usagePage === 0xff00 && d.usage === 0x0e); }
  async status() { return { found: true, on: true }; }
  async write() { /* в эту мышь записывать нечего */ }
}
module.exports = { Rapoo };
