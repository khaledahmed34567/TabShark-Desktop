'use strict';
/* Pack 34: TLS alerts. Synthetic metadata; the decoder is covered in tlsalert.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack34b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack34, defined };
}

const pkt = (no, src, dst, a) => ({ no, sec: no, nsec: 0, origLen: 60, m: { ipv: 4, ipSrc: src, ipDst: dst, tlsAlert: a } });
const al = (lvl, name) => ({ level: lvl, levelName: lvl === 2 ? 'fatal' : 'warning', desc: 0, name });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p34alerts');
  assert.ok(d, 'p34alerts is registered');
  assert.equal(d.n, 'TLS alerts');
  assert.equal(d.ar, 'تنبيهات TLS');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Direction', 'Level', 'Description', 'Packets']));
  assert.equal(d.tr['Level'], 'المستوى');
  assert.ok(d.descAr.length > 100);
});

test('identical alerts are grouped with a count', () => {
  const { T } = boot();
  const R = T.alerts([pkt(1, 'a', 'b', al(2, 'handshake_failure')), pkt(2, 'a', 'b', al(2, 'handshake_failure')), pkt(3, 'a', 'b', al(1, 'close_notify'))]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['a > b', 'fatal', 'handshake_failure', 2]));
  assert.equal(R.rows[1].c[3], 1);
});

test('the summary counts alerts, fatal ones, warnings and distinct descriptions', () => {
  const { T } = boot();
  const R = T.alerts([pkt(1, 'a', 'b', al(2, 'unknown_ca')), pkt(2, 'c', 'd', al(1, 'close_notify'))]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Alerts', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Fatal', 1]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Warnings', 1]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Distinct descriptions', 2]));
});

test('a capture with no alerts says so', () => {
  const { T } = boot();
  const R = T.alerts([{ no: 1, m: { ipv: 4, ipSrc: 'a' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No TLS alerts/);
});
