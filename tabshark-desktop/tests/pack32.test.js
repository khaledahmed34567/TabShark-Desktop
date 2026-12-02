'use strict';
/* Pack 32: DHCP leases. Synthetic metadata; the DHCP option decoding is covered in dhcp.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack32.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack32, defined };
}

const pkt = (no, h) => ({ no, sec: no, nsec: 0, origLen: 300, m: { ipv: 4, dhcp: h } });
const offer = (o) => Object.assign({ op: 2, type: 2, chaddr: 'aa:bb:cc:00:00:05', hostname: 'laptop', yiaddr: '192.168.1.50', requested: '', server: '192.168.1.1', lease: 86400 }, o);

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p32dhcp');
  assert.equal(d.n, 'DHCP requests and replies per client');
  assert.equal(d.ar, 'طلبات وردود DHCP لكل عميل');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Client', 'Host name', 'Address', 'Server', 'Lease min']));
  assert.equal(d.tr['Lease min'], 'الإجارة (دقيقة)');
  assert.ok(d.descAr.length > 100);
});

test('one row per client with the offer, the server and the lease in minutes', () => {
  const { T } = boot();
  const R = T.dhcp([pkt(1, { op: 1, chaddr: 'aa:bb:cc:00:00:05', hostname: 'laptop' }), pkt(2, offer())]);
  assert.equal(R.rows.length, 1);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['aa:bb:cc:00:00:05', 'laptop', '192.168.1.50', '192.168.1.1', 1440]));
});

test('a client that only asked keeps its requested address', () => {
  const { T } = boot();
  const R = T.dhcp([pkt(1, { op: 1, chaddr: 'aa:bb:cc:00:00:07', hostname: 'phone', requested: '192.168.1.77' })]);
  assert.equal(R.rows[0].c[2], '192.168.1.77');
  assert.equal(R.rows[0].c[4], '');
});

test('the summary counts requests, replies, clients and servers', () => {
  const { T } = boot();
  const R = T.dhcp([pkt(1, { op: 1, chaddr: 'a' }), pkt(2, offer({ chaddr: 'a' })), pkt(3, { op: 1, chaddr: 'b' })]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Requests', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Replies', 1]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Clients', 2]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Servers', 1]));
});

test('a capture with no DHCP says so', () => {
  const { T } = boot();
  const R = T.dhcp([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No DHCP/);
});
