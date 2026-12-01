'use strict';
/* Pack 19: DHCPv6 addresses and lifetimes.
   Synthetic packet metadata; the decoder itself is covered by dhcp6-decode.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack19.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack19, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec || 0, nsec: 0, origLen: 120, m: Object.assign({ ipv: 6, ipSrc: 'fe80::2', ipDst: 'ff02::1:2' }, o.m) });
const d6 = (o) => Object.assign({ type: 1, name: 'Solicit', xid: 1, clientId: 'DUID-LL Ethernet aa:bb:cc:00:00:02', serverId: '', addrs: [], prefixes: [], dns: [], domain: [], fqdn: '', status: '', oro: [] }, o || {});

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p19dhcp6');
  assert.ok(/[\u0600-\u06FF]/.test(d.ar), 'Arabic name');
  assert.ok(/[\u0600-\u06FF]/.test(d.descAr), 'Arabic help');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Client', 'Address', 'Preferred / valid', 'DNS servers', 'Outcome']));
});

test('one client follows through solicit and advertise, and keeps the address it was given', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { dhcp6: d6({ name: 'Solicit' }) } }),
    pkt({ no: 2, m: { dhcp6: d6({ name: 'Advertise', serverId: 'DUID-LL Ethernet aa:bb:cc:00:00:01', addrs: [{ addr: '2001:db8::100', preferred: 3600, valid: 7200 }], dns: ['2001:4860:4860::8888'] }) } })
  ];
  const r = T.dhcp6(P);
  assert.equal(r.rows.length, 1, 'the same client is one row, not one per message');
  const row = r.rows[0];
  assert.equal(row.c[0], 'aa:bb:cc:00:00:02', 'the DUID is shown as the address a person recognises');
  assert.equal(row.c[1], '2001:db8::100');
  assert.equal(row.c[2], '3600s / 7200s', 'both lifetimes travel with the address');
  assert.equal(row.c[3], '2001:4860:4860::8888');
  assert.equal(row.c[4], 'answered (2)');
});

test('a client that was refused shows no address and the refusal is counted', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { dhcp6: d6({ name: 'Solicit' }) } }),
    pkt({ no: 2, m: { dhcp6: d6({ name: 'Reply', status: 'NoAddrsAvail' }) } })
  ];
  const r = T.dhcp6(P);
  assert.equal(r.rows[0].c[1], '-', 'no address is invented');
  assert.equal(r.rows[0].c[4], 'refused: NoAddrsAvail', 'the reason travels with the row');
  const s = {};
  r.sum.forEach((x) => { s[x[0]] = x[1]; });
  assert.equal(s['Refused or failed'], 1);
  assert.equal(s['Addresses handed out'], 0);
  assert.equal(s['Clients'], 1);
});

test('two clients and two servers are counted apart', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { dhcp6: d6({ clientId: 'DUID-LL Ethernet aa:bb:cc:00:00:02', addrs: [{ addr: '2001:db8::100', preferred: 3600, valid: 7200 }], serverId: 'DUID-LL Ethernet aa:bb:cc:00:00:01' }) } }),
    pkt({ no: 2, m: { dhcp6: d6({ clientId: 'DUID-LL Ethernet aa:bb:cc:00:00:03', addrs: [{ addr: '2001:db8::101', preferred: 1800, valid: 3600 }], serverId: 'DUID-LL Ethernet aa:bb:cc:00:00:09' }) } })
  ];
  const r = T.dhcp6(P);
  assert.equal(r.rows.length, 2);
  const s = {};
  r.sum.forEach((x) => { s[x[0]] = x[1]; });
  assert.equal(s['DHCPv6 messages'], 2);
  assert.equal(s['Clients'], 2);
  assert.equal(s['Servers'], 2);
  assert.equal(s['Addresses handed out'], 2);
});

test('a message with no client DUID falls back to its transaction id, and an empty capture says so', () => {
  const { T } = boot();
  const r = T.dhcp6([pkt({ no: 1, m: { dhcp6: d6({ clientId: '', xid: 0x2f3a1b }) } })]);
  assert.equal(r.rows.length, 1);
  assert.match(r.rows[0].c[0], /^transaction 0x2f3a1b$/);
  assert.equal(r.rows[0].c[4], 'waiting (Solicit)');
  assert.equal(T.dhcp6([]).rows.length, 0);
  assert.match(T.dhcp6([]).emptyNote, /No DHCPv6/);
});
