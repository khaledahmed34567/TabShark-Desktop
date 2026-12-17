'use strict';
/* Pack 23: IPv4 options usage. Synthetic packet metadata; the decoder itself is covered by
   ipv4-options.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack23b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack23b, defined };
}

const pkt = (no, src, dst, opts) => ({ no, sec: no, nsec: 0, origLen: 100, m: { ipv: 4, ipSrc: src, ipDst: dst, ip4opts: opts } });
const opt = (type, name, extra) => Object.assign({ type, name, len: 8 }, extra || {});

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p23ip4options');
  assert.equal(d.n, 'IPv4 options');
  assert.equal(d.ar, 'خيارات IPv4');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Option', 'Packets', 'Flows', 'Addresses']));
  assert.equal(d.tr['Record Route'], 'تسجيل المسار');
  assert.equal(d.tr['Addresses'], 'العناوين');
  assert.ok(d.descAr.length > 100);
});

test('each option type is counted once with its flows', () => {
  const { T } = boot();
  const R = T.ip4options([
    pkt(1, '10.0.0.5', '10.0.0.9', [opt(7, 'Record Route', { addrs: ['10.0.0.1', '10.0.0.2'] })]),
    pkt(2, '10.0.0.5', '10.0.0.9', [opt(7, 'Record Route', { addrs: ['10.0.0.1'] })]),
    pkt(3, '10.0.0.6', '10.0.0.9', [opt(148, 'Router Alert', { value: 0 })])
  ]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c[0], 'Record Route');
  assert.equal(R.rows[0].c[1], 2);
  assert.equal(R.rows[0].c[2], 1, 'one flow carries it');
  assert.equal(R.rows[0].no, 1);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Packets with IPv4 options', 3]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Option types', 2]));
});

test('a source route is counted as a source routed packet', () => {
  const { T } = boot();
  const R = T.ip4options([pkt(1, '10.0.0.5', '10.0.0.9', [opt(131, 'Loose Source Route', { addrs: ['192.0.2.1'] })])]);
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Source routed packets', 1]));
  assert.match(R.rows[0].c[3], /192\.0\.2\.1/);
});

test('a router alert shows its value in the address column', () => {
  const { T } = boot();
  const R = T.ip4options([pkt(1, '10.0.0.5', '224.0.0.22', [opt(148, 'Router Alert', { value: 0 })])]);
  assert.match(R.rows[0].c[3], /value 0/);
});

test('a capture with no options says so instead of showing an empty table', () => {
  const { T } = boot();
  const R = T.ip4options([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No IPv4 options/);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Packets with IPv4 options', 0]));
});

test('many addresses are cut to four with a count of the rest', () => {
  const { T } = boot();
  const R = T.ip4options([pkt(1, '10.0.0.5', '10.0.0.9', [opt(7, 'Record Route', { addrs: ['1.1.1.1', '2.2.2.2', '3.3.3.3', '4.4.4.4', '5.5.5.5', '6.6.6.6'] })])]);
  assert.match(R.rows[0].c[3], /\+2$/);
});
