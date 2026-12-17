'use strict';
/* Pack 35: IPv6 extension headers. Synthetic metadata; the decoder is covered in ip6ext.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack35b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack35, defined };
}

const pkt = (no, src, dst, ext) => ({ no, sec: no, nsec: 0, origLen: 90, m: { ipv: 6, ipSrc: src, ipDst: dst, ext } });
const h = (type, name) => ({ type, name, len: 8 });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p35ext');
  assert.ok(d, 'p35ext is registered');
  assert.equal(d.n, 'IPv6 extension chains');
  assert.equal(d.ar, 'سلاسل امتدادات IPv6');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Direction', 'Header', 'Packets']));
  assert.equal(d.tr['Fragment'], 'تجزئة');
  assert.ok(d.descAr.length > 100);
});

test('one row per direction and header kind, with counts', () => {
  const { T } = boot();
  const R = T.ext([pkt(1, 'a', 'b', [h(0, 'Hop-by-Hop'), h(43, 'Routing')]), pkt(2, 'a', 'b', [h(0, 'Hop-by-Hop')])]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['a > b', 'Hop-by-Hop', 2]));
  assert.equal(JSON.stringify(R.rows[1].c), JSON.stringify(['a > b', 'Routing', 1]));
});

test('the summary counts packets, pairs, routing headers and kinds', () => {
  const { T } = boot();
  const R = T.ext([pkt(1, 'a', 'b', [h(0, 'Hop-by-Hop'), h(43, 'Routing')]), pkt(2, 'c', 'd', [h(44, 'Fragment')])]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Packets with extension headers', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Direction and header pairs', 3]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Routing headers', 1]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Header kinds', 3]));
});

test('a capture with no extension headers says so', () => {
  const { T } = boot();
  const R = T.ext([{ no: 1, m: { ipv: 6, ipSrc: 'a', ext: [] } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No IPv6 extension headers/);
});
