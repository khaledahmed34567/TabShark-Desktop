'use strict';
/* Pack 30: retransmission timing. Synthetic metadata; the decoder is covered by retx.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack30b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack30, defined };
}

const pkt = (no, src, sp, dst, dp, delay) => ({ no, sec: no, nsec: 0, origLen: 100,
  m: { ipv: 4, ipSrc: src, sp, ipDst: dst, dp, retrans: true, retransDelay: delay } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p30retx');
  assert.ok(d, 'p30retx is registered');
  assert.equal(d.n, 'Retransmission timing');
  assert.equal(d.ar, 'توقيت إعادة الإرسال');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Direction', 'Retransmissions', 'Fastest ms', 'Slowest ms', 'Average ms']));
  assert.equal(d.tr['Slowest ms'], 'الأبطأ (مللي ثانية)');
  assert.ok(d.descAr.length > 100);
});

test('one row per direction with counts and waits in milliseconds', () => {
  const { T } = boot();
  const R = T.retx([pkt(1, '10.0.0.5', 50000, '10.0.0.9', 80, 0.35), pkt(2, '10.0.0.5', 50000, '10.0.0.9', 80, 0.01)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c[0], '10.0.0.5:50000 > 10.0.0.9:80');
  assert.equal(R.rows[0].c[1], 2);
  assert.equal(R.rows[0].c[2], 10);
  assert.equal(R.rows[0].c[3], 350);
  assert.equal(R.rows[0].c[4], 180);
});

test('a retransmission with no earlier copy is counted but adds no wait', () => {
  const { T } = boot();
  const R = T.retx([pkt(1, 'a', 1, 'b', 2, undefined), pkt(2, 'a', 1, 'b', 2, 0.2)]);
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['No earlier copy to compare', 1]));
  assert.equal(R.rows[0].c[2], 200);
});

test('the summary counts retransmissions, directions and the slowest wait', () => {
  const { T } = boot();
  const R = T.retx([pkt(1, 'a', 1, 'b', 2, 0.4), pkt(2, 'c', 3, 'd', 4, 0.05)]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Retransmissions', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Directions affected', 2]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Slowest wait', '400 ms']));
});

test('a capture with no retransmissions says so', () => {
  const { T } = boot();
  const R = T.retx([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No TCP retransmissions/);
});
