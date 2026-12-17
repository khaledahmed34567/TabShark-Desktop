'use strict';
/* Pack 31: keepalives and zero window probes. Synthetic metadata; the decoder is in keepalive.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack31b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack31, defined };
}

const ka = (no, src, sp, dst, dp) => ({ no, sec: no, nsec: 0, origLen: 54, m: { ipv: 4, ipSrc: src, sp, ipDst: dst, dp, keepalive: true } });
const zw = (no, src, sp, dst, dp) => ({ no, sec: no, nsec: 0, origLen: 55, m: { ipv: 4, ipSrc: src, sp, ipDst: dst, dp, zeroWinProbe: true } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p31keep');
  assert.ok(d, 'p31keep is registered');
  assert.equal(d.n, 'Keepalives and probes');
  assert.equal(d.ar, 'الإبقاء والفحص');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Direction', 'Keepalives', 'Zero window probes', 'Last packet']));
  assert.equal(d.tr['Zero window probes'], 'فحص نافذة صفر');
  assert.ok(d.descAr.length > 100);
});

test('keepalives and probes are counted separately per direction', () => {
  const { T } = boot();
  const R = T.keep([ka(1, 'a', 1, 'b', 2), ka(2, 'a', 1, 'b', 2), zw(3, 'a', 1, 'b', 2)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c[0], 'a:1 > b:2');
  assert.equal(R.rows[0].c[1], 2);
  assert.equal(R.rows[0].c[2], 1);
  assert.equal(R.rows[0].c[3], 3, 'last packet number');
});

test('the summary counts both kinds and the directions', () => {
  const { T } = boot();
  const R = T.keep([ka(1, 'a', 1, 'b', 2), zw(2, 'c', 3, 'd', 4)]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Keepalives', 1]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Zero window probes', 1]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Directions', 2]));
});

test('a capture with neither says so', () => {
  const { T } = boot();
  const R = T.keep([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No keepalives or zero window probes/);
});
