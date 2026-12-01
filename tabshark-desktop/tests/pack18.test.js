'use strict';
/* Pack 18: the IPv6 neighbour table the capture implies.
   Synthetic packet metadata; the decoder itself is covered by nd-ra-decode.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack18.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack18, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec || 0, nsec: 0, origLen: 100, m: Object.assign({ ipv: 6, ipSrc: 'fe80::2', ipDst: 'ff02::1' }, o.m) });
const nd = (type, o) => Object.assign({ type, name: 'nd', target: '', mac: '', flags: 0, router: null }, o || {});

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p18neigh');
  assert.ok(/[\u0600-\u06FF]/.test(d.ar), 'Arabic name');
  assert.ok(/[\u0600-\u06FF]/.test(d.descAr), 'Arabic help');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Address', 'Role', 'MAC', 'State', 'Router lifetime', 'Messages', 'First']));
});

test('the neighbour table pairs each address with its MAC and marks the routers', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { icmp6: nd(135, { target: 'fe80::3', mac: 'aa:bb:cc:00:00:02' }) } }),
    pkt({ no: 2, m: { ipSrc: 'fe80::1', icmp6: nd(134, { mac: 'aa:bb:cc:00:00:01', router: { hop: 64, lifetime: 1800, managed: 1, mac: 'aa:bb:cc:00:00:01' } }) } }),
    pkt({ no: 3, m: { ipSrc: 'fe80::3', icmp6: nd(136, { flags: 2, target: 'fe80::3', mac: 'aa:bb:cc:00:00:03' }) } }),
    /* an advertisement with the router bit set makes that address a router, not a host */
    pkt({ no: 4, m: { ipSrc: 'fe80::5', icmp6: nd(136, { flags: 6, target: 'fe80::5', mac: 'aa:bb:cc:00:00:05' }) } })
  ];
  const r = T.neigh(P);
  assert.equal(r.rows.length, 4);
  const router = r.rows.find((x) => x.c[0] === 'fe80::1');
  assert.equal(router.c[1], 'Router');
  assert.equal(router.c[2], 'aa:bb:cc:00:00:01');
  assert.equal(router.c[3], 'advertising');
  assert.equal(router.c[4], '1800s');
  const answered = r.rows.find((x) => x.c[0] === 'fe80::3');
  assert.equal(answered.c[1], 'Host');
  assert.equal(answered.c[2], 'aa:bb:cc:00:00:03');
  assert.equal(answered.c[3], 'reachable');
  const asker = r.rows.find((x) => x.c[0] === 'fe80::2');
  assert.equal(asker.c[3], 'resolving fe80::3', 'the solicitation says who is asking and about what');
  assert.equal(asker.c[2], 'aa:bb:cc:00:00:02');
  const routerNa = r.rows.find((x) => x.c[0] === 'fe80::5');
  assert.equal(routerNa.c[1], 'Router', 'the router bit of an advertisement decides the role');
  assert.equal(routerNa.c[3], 'reachable');
});

test('an unsolicited advertisement is stale, and an address with no answer keeps no MAC', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { ipSrc: 'fe80::7', icmp6: nd(136, { flags: 0, target: 'fe80::7', mac: 'aa:bb:cc:00:00:07' }) } }),
    pkt({ no: 2, m: { ipSrc: 'fe80::9', icmp6: nd(135, { target: 'fe80::8', mac: '' }) } })
  ];
  const r = T.neigh(P);
  const stale = r.rows.find((x) => x.c[0] === 'fe80::7');
  assert.equal(stale.c[3], 'stale');
  const asked = r.rows.find((x) => x.c[0] === 'fe80::9');
  assert.equal(asked.c[2], '-', 'no MAC was offered, so none is shown');
  assert.equal(r.sum.find((s) => s[0] === 'Stale entries')[1], 1);
});

test('the summary counts messages, addresses, routers and stale entries', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { icmp6: nd(135, { target: 'fe80::3', mac: 'aa:bb:cc:00:00:02' }) } }),
    pkt({ no: 2, m: { ipSrc: 'fe80::1', icmp6: nd(134, { mac: 'aa:bb:cc:00:00:01', router: { hop: 64, lifetime: 1800 } }) } }),
    pkt({ no: 3, m: { ipSrc: 'fe80::1', icmp6: nd(134, { mac: 'aa:bb:cc:00:00:01', router: { hop: 64, lifetime: 1800 } }) } }),
    pkt({ no: 4, m: { ipSrc: 'fe80::4', icmp6: nd(133, { mac: 'aa:bb:cc:00:00:04' }) } })
  ];
  const r = T.neigh(P);
  const s = {};
  r.sum.forEach((x) => { s[x[0]] = x[1]; });
  assert.equal(s['Neighbour discovery messages'], 4);
  assert.equal(s['Addresses seen'], 3);
  assert.equal(s['Routers'], 1);
  assert.equal(s['Addresses with a MAC'], 3);
  assert.equal(s['Router advertisements'], 2);
});

test('anything that is not neighbour discovery is ignored, and an empty capture says so', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { icmp6: nd(128) } }),
    pkt({ no: 2, m: { icmp6: nd(129) } }),
    pkt({ no: 3, m: {} })
  ];
  const r = T.neigh(P);
  assert.equal(r.rows.length, 0);
  assert.match(r.emptyNote, /No IPv6 neighbour discovery/);
  assert.equal(T.neigh([]).rows.length, 0);
});
