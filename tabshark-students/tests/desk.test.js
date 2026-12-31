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
test('the tools, all named in both languages, and only in this app', () => {
  const fs = require('fs'), path = require('path'), s = fs.readFileSync(path.join(__dirname, '../src/js/desk.js'), 'utf8'), ids = [...s.slice(s.indexOf('var ALL = ')).matchAll(/\['([a-z]+)', '[A-Z0-9 ]+', '[^']+', '[^']+', '[^']+', '[^']+', \w+\]/g)].map((m) => m[1]); assert.equal(new Set(ids).size, 16); for (const i of ids) assert.ok(s.slice(s.indexOf('var GROUPS')).includes("'" + i + "'"), i);
});
test('absences and the final', () => {
  assert.deepEqual(K.absent({ total: 24, limit: 25, missed: 2 }), { can: 6, left: 4 }); assert.equal(K.absent({ total: 10, limit: 25, missed: 3 }).left, -1); assert.equal(K.absent({ total: 100, limit: 7, missed: 0 }).can, 7);
  const r = K.finals([{ got: '15', out: '20' }, { got: '18', out: 20 }, { got: '', out: 10 }], 60, [30, 50, 85, 95]); assert.equal(r.all, 100); assert.deepEqual(r.list.map((x) => [x.need, x.ok]), [[0, true], [17, true], [52, true], [62, false]]); assert.deepEqual(K.finals([], '', [50]).list, []);
});
test('the calendar file: right days, long lines folded, commas escaped, finished work left out', () => {
  const t = K.ics([{ id: 1, day: 1, from: '09:00', to: '10:30', name: 'شبكات, نظري ' + 'ا'.repeat(60), room: 'A;1' }, { id: 2, day: 3, from: '08:05', to: '09:00', name: 'x' }], [{ id: 3, at: '2027-02-28', name: 'Quiz', done: 0 }, { id: 4, at: '2027-02-28', name: 'Old', done: 1 }], '2027-02-10', '2027-06-01', '20270101T000000Z');
  assert.match(t, /DTSTART:20270215T090000\r\nDTEND:20270215T103000\r\nRRULE:FREQ=WEEKLY;UNTIL=20270601T235959/); assert.match(t, /DTSTART:20270210T080500/); assert.match(t, /DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301/); assert.ok(!/Old/.test(t)); assert.match(t, /LOCATION:A\\;1/);
  for (const l of t.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75); assert.match(t.replace(/\r\n /g, ''), /شبكات\\, نظري ا{60}/);
});
test('a copy comes back as it was, and a file that hides markup does not', () => {
  const d = { notes: [{ id: 1, t: '<b>', b: 'a & "b"', at: 5 }], goal: 20, 'orca.now': 'say "hi" < 3', days: { '2027-01-01': { right: 3 } } }; assert.deepEqual(K.unpack(K.pack(d, 'x')), d);
  assert.equal(K.unpack('{}'), null); assert.equal(K.unpack('no'), null); assert.equal(K.unpack(K.pack({ goal: '<img src=x onerror=1>', week: [{ id: '" onclick="', from: '09:00' }], days: { '"><i>': 1 } })), null);
});
test('today: a lecture of today only, what is due this week, and what was done', () => {
  const now = new Date(2027, 0, 3, 10, 0), l = K.today({ now, day: '2027-01-03', week: [{ id: 1, day: 0, from: '12:00', to: '13:00', name: 'A' }], due: [{ at: '2027-01-20', name: 'far' }, { at: '2027-01-04', name: 'near' }, { at: '2027-01-01', name: 'late' }], mine: 0, cards: 50, did: { cards: 20 }, daily: [8, 10] });
  assert.deepEqual(l.map((x) => x.k), ['week', 'due', 'due', 'cards', 'day', 'focus']); assert.equal(l[0].wait, 120); assert.equal(l[1].left, -2); assert.ok(l[3].done && l[4].done && !l[5].done);
  assert.ok(!K.today({ now, day: '2027-01-03', week: [{ id: 1, day: 1, from: '09:00', to: '10:00', name: 'B' }], due: [], mine: 0, cards: 0, did: {}, daily: null }).some((x) => x.k === 'week'));
});
test('the side by side tables are whole in both languages', () => { for (const p of K.pairs) for (const r of p.rows) { assert.equal(r.length, 6, p.id); r.forEach((x) => assert.ok(x)); } });
