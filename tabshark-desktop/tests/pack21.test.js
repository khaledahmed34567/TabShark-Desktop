'use strict';
/* Pack 21: ICMPv6 errors grouped by the destination that could not be reached.
   Synthetic packet metadata; the decoder itself is covered by icmpv6-errors.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack21.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack21, defined };
}

const orig = (o) => Object.assign({ src: '2001:db8::10', dst: '2001:db8:ffff::1', proto: 17, sp: 5000, dp: 443 }, o || {});
const err = (type, code, reason, o) => ({
  no: o && o.no || 1, sec: 0, nsec: 0, origLen: 100,
  m: { ipv: 6, ipSrc: 'fe80::1', ipDst: '2001:db8::10', error: true,
    icmp6: { type, code, name: 'ICMPv6', target: '', mac: '', flags: 0, router: null,
      orig: o && o.orig !== undefined ? o.orig : orig({ dst: o && o.dst, dp: o && o.dp }),
      reason, mtu: o && o.mtu !== undefined ? o.mtu : null } }
});

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p21ipv6err');
  assert.equal(d.n, 'IPv6 errors by destination');
  assert.equal(d.ar, 'أخطاء IPv6 حسب الوجهة');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Destination', 'Reason', 'Errors', 'Quoted flow']));
  assert.ok(d.descAr && d.descAr.length > 100, 'the Arabic description is written out');
  assert.equal(d.tr['Destination'], 'الوجهة');
  assert.equal(d.tr['port unreachable'], 'المنفذ غير قابل للوصول');
  assert.equal(d.tr['packet too big'], 'حزمة أكبر من المسموح');
  assert.equal(typeof d.fn, 'function');
});

test('errors are grouped by destination and reason, busiest first', () => {
  const { T } = boot();
  const P = [
    err(1, 4, 'port unreachable', { no: 4, dst: '2001:db8:ffff::1', dp: 443 }),
    err(1, 4, 'port unreachable', { no: 5, dst: '2001:db8:ffff::1', dp: 443 }),
    err(1, 4, 'port unreachable', { no: 6, dst: '2001:db8:dead::5', dp: 53 }),
    err(3, 0, 'hop limit exceeded in transit', { no: 7, dst: '2001:db8:ffff::1', dp: 443 })
  ];
  const R = T.ipv6err(P);
  assert.equal(R.rows.length, 3, 'two destinations, three reasons');
  assert.equal(R.rows[0].c[0], '2001:db8:ffff::1');
  assert.equal(R.rows[0].c[1], 'port unreachable');
  assert.equal(R.rows[0].c[2], 2);
  assert.equal(R.rows[0].no, 4, 'the row points at the first error for it');
  assert.equal(R.rows[0].tr[0], 0, 'the destination cell is left to right');
  assert.match(R.rows[0].c[3], /port 443/);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['ICMPv6 errors', 4]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Destinations unreachable', 2]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Distinct reasons', 3]));
});

test('a packet too big keeps its MTU on the row', () => {
  const { T } = boot();
  const R = T.ipv6err([err(2, 0, 'packet too big', { no: 9, dst: '2001:db8:bad::9', dp: 443, mtu: 1280 })]);
  assert.equal(R.rows[0].c[1], 'packet too big');
  assert.match(R.rows[0].c[3], /MTU 1280/);
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Packet too big', 1]));
});

test('an error with no quoted packet is counted but never given a destination', () => {
  const { T } = boot();
  const R = T.ipv6err([err(1, 3, 'address unreachable', { no: 11, orig: null })]);
  assert.equal(R.rows.length, 0, 'nothing is invented');
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['ICMPv6 errors', 1]));
  assert.equal(JSON.stringify(R.sum[4]), JSON.stringify(['Errors with no quoted packet', 1]));
});

test('a capture with no ICMPv6 errors says so instead of showing an empty table', () => {
  const { T } = boot();
  const R = T.ipv6err([{ no: 1, m: { ipv: 6, ipSrc: 'a', ipDst: 'b' } }, { no: 2, m: { icmp6: { type: 128, code: 0, name: 'Echo Request' } } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No ICMPv6 errors/);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['ICMPv6 errors', 0]));
});

test('one destination with several ports lists the ports, not a fake single flow', () => {
  const { T } = boot();
  const R = T.ipv6err([
    err(1, 4, 'port unreachable', { no: 1, dst: '2001:db8:ffff::1', dp: 443 }),
    err(1, 4, 'port unreachable', { no: 2, dst: '2001:db8:ffff::1', dp: 8443 })
  ]);
  assert.equal(R.rows.length, 1);
  assert.match(R.rows[0].c[3], /port 443, 8443/);
});
