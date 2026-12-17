'use strict';
/* Pack 15: DHCP leases and 802.1Q VLAN tags, run on synthetic packet metadata. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack15.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack15, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec || 0, nsec: 0, origLen: o.len || 300, m: Object.assign({ ipSrc: '10.0.0.1', ipDst: '10.0.0.2' }, o.m) });
const dh = (type, name, extra) => Object.assign({ op: type === 2 || type === 5 ? 2 : 1, type, name, xid: 1, chaddr: 'aa:bb:cc:dd:ee:01', yiaddr: '0.0.0.0', ciaddr: '0.0.0.0', siaddr: '0.0.0.0', giaddr: '0.0.0.0' }, extra || {});

test('both tools are registered with the kit and carry Arabic text', () => {
  const { defined } = boot();
  /* the two tools this file is about keep the full check; every tool the pack now registers still needs its Arabic */
  for (const id of ['p15dhcp', 'p15vlan']) {
    const d = defined.find((x) => x.id === id);
    assert.ok(d, id + ' is registered');
    assert.ok(d.descAr && /[\u0600-\u06FF]/.test(d.descAr), d.id + ' has Arabic help');
    assert.ok(d.cols.length >= 4, d.id + ' has at least four columns');
  }
  for (const d of defined) assert.ok(d.ar && /[\u0600-\u06FF]/.test(d.ar), d.id + ' has an Arabic name');
});

test('leases: a full handshake is Bound with the address, server and lease; an offer without an ack is not', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { dhcp: dh(1, 'Discover') } }),
    pkt({ no: 2, m: { dhcp: dh(2, 'Offer', { yiaddr: '192.168.1.50', server: '192.168.1.1', lease: 86400 }) } }),
    pkt({ no: 3, m: { dhcp: dh(3, 'Request', { requested: '192.168.1.50' }) } }),
    pkt({ no: 4, m: { dhcp: dh(5, 'ACK', { yiaddr: '192.168.1.50', server: '192.168.1.1', lease: 86400, hostname: 'laptop-1' }) } }),
    pkt({ no: 5, m: { dhcp: dh(1, 'Discover', { chaddr: 'aa:bb:cc:dd:ee:02' }) } }),
    pkt({ no: 6, m: { dhcp: dh(2, 'Offer', { chaddr: 'aa:bb:cc:dd:ee:02', yiaddr: '192.168.1.60', server: '192.168.1.1', lease: 3600 }) } })
  ];
  const r = T.dhcp(P);
  assert.equal(r.rows.length, 2);
  const bound = r.rows.find((x) => x.c[0] === 'aa:bb:cc:dd:ee:01');
  assert.equal(bound.c[1], '192.168.1.50');
  assert.equal(bound.c[2], '192.168.1.1');
  assert.equal(bound.c[3], '1d');
  assert.equal(bound.c[4], 'laptop-1');
  assert.equal(bound.c[5], 'DORA');
  assert.equal(bound.c[6], 'Bound');
  const half = r.rows.find((x) => x.c[0] === 'aa:bb:cc:dd:ee:02');
  assert.equal(half.c[6], 'Offered, not ACKed');
  assert.equal(half.c[1], '192.168.1.60', 'the offered address is still shown');
  const sum = JSON.stringify(r.sum);
  assert.match(sum, /"Bound leases",1/);
  assert.match(sum, /"Offered, never ACKed",1/);
});

test('leases: a NAK is reported as a NAK, and an empty capture says so instead of showing nothing', () => {
  const { T } = boot();
  const r = T.dhcp([pkt({ no: 1, m: { dhcp: dh(1, 'Request') } }), pkt({ no: 2, m: { dhcp: dh(6, 'NAK', { server: '192.168.1.1' }) } })]);
  assert.equal(r.rows[0].c[6], 'NAK');
  assert.match(JSON.stringify(r.sum), /"NAKs",1/);
  const empty = T.dhcp([pkt({ no: 1, m: { tcp: {} } })]);
  assert.equal(empty.rows.length, 0);
  assert.match(empty.emptyNote, /No DHCP/);
});

test('vlans: one row per tag stack, priority and protocol kept, QinQ counted, untagged not listed', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, len: 100, m: { proto: 'TCP', vlans: [{ tpid: 0x8100, pcp: 5, vid: 100 }], vlan: 100, vlanStack: [100] } }),
    pkt({ no: 2, len: 100, m: { proto: 'UDP', vlans: [{ tpid: 0x8100, pcp: 0, vid: 100 }], vlan: 100, vlanStack: [100] } }),
    pkt({ no: 3, len: 200, m: { proto: 'TCP', vlans: [{ tpid: 0x88a8, pcp: 2, vid: 200 }, { tpid: 0x8100, pcp: 0, vid: 100 }], vlan: 100, vlanStack: [200, 100] } }),
    pkt({ no: 4, len: 60, m: { proto: 'ARP' } })
  ];
  const r = T.vlan(P);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].c[0], 'VLAN 100');
  assert.equal(r.rows[0].c[1], 2);
  assert.equal(r.rows[0].c[3], '0, 5', 'both priorities seen on that VLAN');
  assert.equal(r.rows[1].c[0], 'VLAN 200/100 (2 tags)');
  assert.equal(r.rows[1].c[1], 1);
  const sum = JSON.stringify(r.sum);
  assert.match(sum, /"Tagged frames",3/);
  assert.match(sum, /"Untagged frames",1/);
  assert.match(sum, /"Frames with stacked tags",1/);
  const empty = T.vlan([pkt({ no: 1, m: { proto: 'TCP' } })]);
  assert.equal(empty.rows.length, 0);
  assert.match(empty.emptyNote, /No 802.1Q/);
});
