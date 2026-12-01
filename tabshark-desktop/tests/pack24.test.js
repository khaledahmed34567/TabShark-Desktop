'use strict';
/* Pack 24: QUIC connections. Synthetic packet metadata; the decoder is covered by quic.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack24.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack24, defined };
}

const q = (o) => Object.assign({ long: true, version: 1, versionName: 'QUIC v1', type: 'Initial', dcid: 'aa', scid: '', dcidLen: 8, scidLen: 0, tokenLen: 0, spin: null, keyPhase: null, pnLen: 1 }, o);
const pkt = (no, src, dst, quic) => ({ no, sec: no, nsec: 0, origLen: 100, m: { ipv: 4, ipSrc: src, ipDst: dst, proto: 'QUIC', quic } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p24quicconns');
  assert.equal(d.n, 'QUIC connections');
  assert.equal(d.ar, 'اتصالات QUIC');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Connection', 'Packets', 'Handshake', 'Data']));
  assert.equal(d.tr['Connection'], 'الاتصال');
  assert.ok(d.descAr.length > 100);
});

test('packets are grouped by connection ID, handshake and data apart', () => {
  const { T } = boot();
  const R = T.quicconns([
    pkt(1, '10.0.0.5', '1.1.1.1', q({ dcid: 'aabb', type: 'Initial' })),
    pkt(2, '10.0.0.5', '1.1.1.1', q({ dcid: 'aabb', type: 'Handshake' })),
    pkt(3, '1.1.1.1', '10.0.0.5', q({ dcid: 'aabb', long: false, type: '', spin: 0 })),
    pkt(4, '10.0.0.5', '1.1.1.1', q({ dcid: 'ccdd', type: 'Initial' }))
  ]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c[0], 'aabb');
  assert.equal(R.rows[0].c[1], 3);
  assert.equal(R.rows[0].c[2], 2, 'two long header packets');
  assert.equal(R.rows[0].c[3], 1, 'one short header packet');
  assert.equal(R.rows[0].no, 1);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['QUIC packets', 4]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Connections', 2]));
});

test('retries and 0-RTT are counted, and versions are collected', () => {
  const { T } = boot();
  const R = T.quicconns([
    pkt(1, 'a', 'b', q({ dcid: 'x', type: 'Retry' })),
    pkt(2, 'a', 'b', q({ dcid: 'x', type: '0-RTT', versionName: 'QUIC v2' }))
  ]);
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Retries', 1]));
  assert.equal(JSON.stringify(R.sum[4]), JSON.stringify(['0-RTT packets', 1]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Versions', 2]));
});

test('a packet with no connection ID still lands in a connection by flow', () => {
  const { T } = boot();
  const R = T.quicconns([pkt(1, '10.0.0.5', '1.1.1.1', q({ dcid: '', scid: '' }))]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c[0], '10.0.0.5>1.1.1.1');
});

test('a capture with no QUIC says so instead of showing an empty table', () => {
  const { T } = boot();
  const R = T.quicconns([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No QUIC/);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['QUIC packets', 0]));
});
