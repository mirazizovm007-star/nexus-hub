'use strict';
// Клавиатура Remax BT-08 на приёмнике 1EA7:0066. Приёмник не знает ни заряд, ни сон: заряд видно только по Bluetooth, поэтому он важнее.
class Remax {
  constructor() { this.airFirst = true; }
  match(all) { return all.filter((d) => d.vendorId === 0x1ea7 && d.productId === 0x0066 && d.usagePage === 0xffb5 && /jomaa/i.test(d.product || '')); }
  async status() { return { found: true, on: true }; }
  async write() { /* в эту клавиатуру записывать нечего */ }
}
module.exports = { Remax };
