'use strict';
/* Pack 17: ICMP errors read back to the flow that failed, and SNMP community strings.
   Synthetic packet metadata; the decoders are covered by icmp-snmp-decode.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack17.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack17, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec || 0, nsec: 0, origLen: o.len || 120, m: Object.assign({ ipSrc: '192.168.1.1', ipDst: '10.0.0.5' }, o.m) });
const err = (type, code, orig) => ({ type, code, name: 'Destination unreachable', orig });
const snmp = (o) => Object.assign({ ver: 1, verName: 'v2c', community: 'public', pdu: 'GetRequest', reqid: 1 }, o || {});

test('both tools are registered with the kit and carry Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 2);
  assert.equal(JSON.stringify(defined.map((d) => d.id)), JSON.stringify(['p17icmp', 'p17snmp']));
  for (const d of defined) {
    assert.ok(d.ar && /[\u0600-\u06FF]/.test(d.ar), d.id + ' has an Arabic name');
    assert.ok(d.descAr && /[\u0600-\u06FF]/.test(d.descAr), d.id + ' has Arabic help');
    assert.ok(d.cols.length >= 5, d.id + ' has its columns');
  }
});

test('ICMP: errors group by destination and error, and show the flow that failed', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { icmp: err(3, 3, { src: '10.0.0.5', dst: '8.8.8.8', proto: 17, sp: 52344, dp: 53 }) } }),
    pkt({ no: 2, m: { icmp: err(3, 3, { src: '10.0.0.5', dst: '8.8.8.8', proto: 17, sp: 52345, dp: 53 }) } }),
    pkt({ no: 3, m: { icmp: err(3, 4, { src: '10.0.0.5', dst: '1.1.1.1', proto: 6, sp: 40000, dp: 443 }) } }),
    /* an echo reply is not an error and must not appear */
    pkt({ no: 4, m: { icmp: { type: 0, code: 0, name: 'Echo (ping) reply', orig: null } } }),
    /* an error without the embedded packet is skipped rather than guessed */
    pkt({ no: 5, m: { icmp: { type: 3, code: 1, name: 'Destination unreachable', orig: null } } })
  ];
  const r = T.icmp(P);
  assert.equal(r.rows.length, 2);
  const dns = r.rows.find((x) => x.c[0] === '8.8.8.8');
  assert.equal(dns.c[1], 'Unreachable: port');
  assert.equal(dns.c[2], 2);
  assert.match(dns.c[3], /UDP 10\.0\.0\.5:52344 -> 8\.8\.8\.8:53/);
  assert.match(dns.c[3], /\+1 more/, 'the second source port is counted, not listed');
  const frag = r.rows.find((x) => x.c[0] === '1.1.1.1');
  assert.equal(frag.c[1], 'Unreachable: fragmentation needed');
  assert.equal(JSON.stringify(r.sum.map((s) => s[1])), JSON.stringify([3, 2, 'Unreachable: port', 1]));
});

test('ICMP: TTL expired is named as such', () => {
  const { T } = boot();
  const r = T.icmp([pkt({ no: 1, m: { icmp: err(11, 0, { src: '10.0.0.5', dst: '9.9.9.9', proto: 17, sp: 1000, dp: 123 }) } })]);
  assert.equal(r.rows[0].c[1], 'TTL expired in transit');
});

test('SNMP: one row per device and community, defaults are called out, v3 has no community', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { ipDst: '10.0.0.2', snmp: snmp() } }),
    pkt({ no: 2, m: { ipDst: '10.0.0.2', snmp: snmp({ pdu: 'GetNextRequest' }) } }),
    pkt({ no: 3, m: { ipDst: '10.0.0.3', snmp: snmp({ community: 'public' }) } }),
    pkt({ no: 4, m: { ipDst: '10.0.0.3', snmp: snmp({ community: 's3cret', pdu: 'SetRequest' }) } }),
    pkt({ no: 5, m: { ipDst: '10.0.0.4', snmp: snmp({ ver: 3, verName: 'v3', community: '', pdu: 'v3 message' }) } })
  ];
  const r = T.snmp(P);
  assert.equal(r.rows.length, 4);
  const first = r.rows[0];
  assert.equal(first.c[0], '10.0.0.2');
  assert.equal(first.c[1], 'public');
  assert.equal(first.c[4], 2);
  assert.equal(first.c[5], 'default community name');
  const custom = r.rows.find((x) => x.c[1] === 's3cret');
  assert.equal(custom.c[5], '-', 'a non-default community is not flagged as default');
  const v3 = r.rows.find((x) => x.c[2] === 'v3');
  assert.equal(v3.c[1], '(v3)');
  assert.equal(v3.c[5], 'encrypted, no readable community');
  assert.equal(JSON.stringify(r.sum.map((s) => s[1])), JSON.stringify([5, 3, 2, 3]));
});

test('an empty capture gets an honest note from both tools', () => {
  const { T } = boot();
  for (const fn of ['icmp', 'snmp']) {
    const r = T[fn]([]);
    assert.equal(r.rows.length, 0, fn);
    assert.ok(r.emptyNote && r.emptyNote.length > 20, fn + ' explains the empty result');
  }
});
