'use strict';
/* Pack 29: ARP address pairs. Synthetic ARP metadata; the decoder is covered by arp.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack29b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack29, defined };
}

const a = (o) => Object.assign({ op: 2, sha: 'aa:bb:cc:00:00:01', spa: '10.0.0.1', tha: '00:00:00:00:00:00', tpa: '10.0.0.1', grat: false }, o);
const pkt = (no, x) => ({ no, sec: no, nsec: 0, origLen: 42, m: { ipv: 4, arp: x } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p29arp');
  assert.ok(d, 'p29arp is registered');
  assert.equal(d.n, 'ARP address pairs');
  assert.equal(d.ar, 'أزواج عناوين ARP');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Address', 'Hardware address', 'Claims', 'Also claimed by']));
  assert.equal(d.tr['Hardware address'], 'عنوان العتاد');
  assert.ok(d.descAr.length > 100);
});

test('one row per address and hardware address, with a count', () => {
  const { T } = boot();
  const R = T.arp([pkt(1, a()), pkt(2, a()), pkt(3, a({ sha: 'aa:bb:cc:00:00:66' }))]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['10.0.0.1', 'aa:bb:cc:00:00:01', 2, '']));
  assert.equal(R.rows[1].c[1], 'aa:bb:cc:00:00:66');
});

test('a conflict names the other hardware address on the row', () => {
  const { T } = boot();
  const R = T.arp([pkt(1, a()), pkt(2, a({ sha: 'aa:bb:cc:00:00:66', conflict: 'aa:bb:cc:00:00:01' }))]);
  assert.equal(R.rows[1].c[3], 'aa:bb:cc:00:00:01');
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Addresses claimed by more than one hardware address', 1]));
});

test('the summary counts addresses, hardware addresses and gratuitous announcements', () => {
  const { T } = boot();
  const R = T.arp([pkt(1, a({ grat: true })), pkt(2, a({ spa: '10.0.0.9', sha: 'aa:bb:cc:00:00:09' }))]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Addresses', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Hardware addresses', 2]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Gratuitous announcements', 1]));
});

test('a capture with no ARP says so', () => {
  const { T } = boot();
  const R = T.arp([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No ARP/);
});
