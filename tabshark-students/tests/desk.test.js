'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../src/js/desk-core.js');
test('a TCP conversation adds up: every acknowledgment is the next byte the other side sends', () => {
  for (const lost of [false, true]) {
    const l = K.talk({ c: 1000, s: 4294967290, up: 300, down: 1200, lost }); let n = { c: 1000, s: 4294967290 };
    for (const p of l) { const o = p.from === 'c' ? 's' : 'c'; assert.equal(p.seq, n[p.from] >>> 0); if (p.ack !== null) assert.equal(p.ack, n[o] >>> 0); if (!p.lost) n[p.from] += p.len + (/SYN|FIN/.test(p.flags) ? 1 : 0); }
    assert.equal(l.length, lost ? 12 : 11); assert.equal(l.at(-1).client, 'TIME-WAIT'); assert.equal(l.at(-1).server, 'CLOSED');
  }
});
test('headers: the RFC 1071 example, the samples, and bytes that are not a packet', () => {
  assert.equal(K.checksum([0x00, 0x01, 0xf2, 0x03, 0xf4, 0xf5, 0xf6, 0xf7]), 0x220d);
  const s = Object.fromEntries(K.samples().map(([k, h]) => [k, K.read(K.bytes(h))])), f = (l, n, k) => l.find((x) => x.name === n).fields.find((x) => x[0] === k);
  assert.deepEqual(s['TCP SYN'].map((x) => [x.name, x.size]), [['Ethernet', 14], ['IPv4', 20], ['TCP', 24]]); assert.equal(f(s['TCP SYN'], 'TCP', 'Flags')[3], 'SYN'); assert.equal(f(s['TCP SYN'], 'TCP', 'Destination port')[3], 443); assert.equal(f(s['TCP SYN'], 'IPv4', 'Checksum')[4], true); assert.equal(f(s['TCP SYN'], 'IPv4', 'Total length')[3], 44);
  assert.equal(f(s.UDP, 'UDP', 'Destination port')[3], 53); assert.equal(f(s.ARP, 'ARP', 'Operation')[3], '1 request'); assert.equal(f(s.Ping, 'ICMP', 'Type')[3], '8 echo request');
  for (const l of Object.values(s)) for (const x of l) if (x.fields.length) assert.equal(x.fields.reduce((a, y) => a + y[2], 0), x.size * 8, x.name);
  const bad = K.bytes(K.samples()[2][1]); bad[8] = 63; assert.equal(f(K.read(bad), 'IPv4', 'Checksum')[4], false);
  assert.equal(K.bytes('45 0'), null); assert.equal(K.bytes('zz'), null); assert.deepEqual(K.read([1, 2, 3]).map((x) => x.name), ['Data']);
  for (let i = 0; i < 3000; i++) K.read(Array.from({ length: i % 90 }, () => Math.floor(Math.random() * 256)));
});
test('the average and what a target needs', () => {
  const r = K.gpa([{ h: 3, p: 4 }, { h: '2', p: '3' }, { h: 3, p: '' }]); assert.equal(r.hours, 5); assert.equal(r.value, 3.6); assert.equal(K.need(r, 3.8, 5), 4); assert.equal(K.gpa([]).value, null);
});
test('the timetable: what is on, what is next, across the end of the week, and what overlaps', () => {
  const l = [{ id: 1, day: 0, from: '09:00', to: '11:00' }, { id: 2, day: 3, from: '10:00', to: '12:00' }], at = (d, h, m) => new Date(2027, 0, 3 + d, h, m);
  let n = K.next(l, at(0, 10, 0)); assert.equal(n.row.id, 1); assert.ok(n.on); n = K.next(l, at(0, 11, 0)); assert.equal(n.row.id, 2); assert.equal(n.wait, 3 * 1440 - 60); n = K.next(l, at(6, 9, 0)); assert.equal(n.row.id, 1); assert.equal(n.wait, 1440);
  assert.equal(K.clash(l, { id: 3, day: 0, from: '10:30', to: '12:00' }).id, 1); assert.equal(K.clash(l, { id: 3, day: 0, from: '11:00', to: '12:00' }), null); assert.equal(K.mins('24:00'), null);
});
test('cards from lines', () => { assert.deepEqual(K.lines('a = b\n\nno\nq\tx\nس؛ج'), [{ q: 'a', a: 'b' }, { q: 'q', a: 'x' }, { q: 'س', a: 'ج' }]); });
test('ten tools, all named in both languages, and only in this app', () => {
  const fs = require('fs'), path = require('path'), s = fs.readFileSync(path.join(__dirname, '../src/js/desk.js'), 'utf8'), ids = [...s.slice(s.indexOf('var ALL = ')).matchAll(/\['([a-z]+)', '[A-Z0-9 ]+', '[^']+', '[^']+', '[^']+', '[^']+', \w+\]/g)].map((m) => m[1]); assert.equal(new Set(ids).size, 10);
});
