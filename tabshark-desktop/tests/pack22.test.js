'use strict';
/* Pack 22: who listens to which IPv6 multicast group. Synthetic packet metadata; the decoder
   itself is covered by mld.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack22.js'), 'utf8');

function boot() {
  const defined = [];
  const ctx = {
    window: {
      TabSharkToolbox: { addAR() {}, t: (s) => s, esc: (s) => s, register() {} },
      TabSharkKit: { define: (d) => defined.push(d) }
    }
  };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { T: ctx.window.TabSharkPack22, defined };
}

const pkt = (no, src, type, group, o) => ({
  no, sec: (o && o.sec) || 0, nsec: 0, origLen: 100,
  m: Object.assign({ ipv: 6, ipSrc: src, ipDst: 'ff02::1', mld: Object.assign({ type, code: 0, group, maxDelay: 0, v2: false, records: [], qrv: 0, qqic: 0, suppress: 0 }, o && o.mld) })
});

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p22mldgroups');
  assert.equal(d.n, 'IPv6 multicast groups over time');
  assert.equal(d.ar, 'مجموعات البث المتعدد IPv6 عبر الزمن');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Group', 'Listeners', 'Reports', 'Dones', 'Records', 'First (s)', 'Last (s)']));
  assert.equal(d.tr['Dones'], 'رسائل الانتهاء');
  assert.equal(d.tr['Group'], 'المجموعة');
  assert.equal(d.tr['Listeners'], 'المستمعون');
  assert.ok(d.descAr.length > 100);
});

test('listeners are counted per group, not per message', () => {
  const { T } = boot();
  const R = T.mldgroups([
    pkt(1, 'fe80::1', 130, 'ff02::1'),
    pkt(2, '2001:db8::10', 131, 'ff02::1:ff00:1234', { sec: 1 }),
    pkt(3, '2001:db8::10', 131, 'ff02::1:ff00:1234', { sec: 2 }),
    pkt(4, '2001:db8::11', 131, 'ff02::1:ff00:1234', { sec: 3 }),
    pkt(5, '2001:db8::10', 132, 'ff02::1:ff00:1234', { sec: 4 })
  ]);
  assert.equal(R.rows.length, 2);
  const g = R.rows[0];
  assert.equal(g.c[0], 'ff02::1:ff00:1234');
  assert.equal(g.c[1], 2, 'two hosts, four messages');
  assert.equal(g.c[2], 3, 'three reports');
  assert.equal(g.c[3], 1, 'one done');
  assert.equal(g.no, 2);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Multicast groups', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Hosts listening', 2]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Queries', 1]));
});

test('a v2 report adds the groups it names, with its record type', () => {
  const { T } = boot();
  const R = T.mldgroups([
    pkt(1, '2001:db8::10', 143, 'ff3e::1:5', { mld: { v2: true, records: [{ type: 3, sources: 2, group: 'ff3e::1:5' }, { type: 2, sources: 0, group: 'ff02::1:ff00:abcd' }] } })
  ]);
  assert.equal(R.rows.length, 2, 'the second record names a second group');
  const names = R.rows.map((r) => r.c[0]).sort();
  assert.equal(JSON.stringify(names), JSON.stringify(['ff02::1:ff00:abcd', 'ff3e::1:5']));
  const one = R.rows.filter((r) => r.c[0] === 'ff02::1:ff00:abcd')[0];
  assert.equal(one.c[4], 1, 'one v2 record for that group');
  assert.equal(one.c[1], 1);
});

test('a capture with no MLD says so instead of showing an empty table', () => {
  const { T } = boot();
  const R = T.mldgroups([{ no: 1, m: { ipv: 6, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No MLD traffic/);
});

test('a group row keeps its own counts and its first and last times', () => {
  const { T } = boot();
  const R = T.mldgroups([
    pkt(1, 'fe80::2', 131, 'ff02::1:3', { sec: 1 }),
    pkt(2, 'fe80::2', 132, 'ff02::1:3', { sec: 5 })
  ]);
  assert.equal(R.rows[0].c[2], 1, 'one report');
  assert.equal(R.rows[0].c[3], 1, 'one done');
  assert.equal(R.rows[0].c[5], '0.0', 'first seen, relative to the capture start');
  assert.equal(R.rows[0].c[6], '4.0', 'last seen');
});
