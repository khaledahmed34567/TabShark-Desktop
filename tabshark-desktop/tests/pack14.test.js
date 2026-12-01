'use strict';
/* Pack 14: keepalive probes and duplicate acknowledgements, run on synthetic packets. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack14.js'), 'utf8');
const SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10, PSH = 0x08;

function boot() {
  const defined = [];
  const ctx = {
    window: {
      TabSharkToolbox: { addAR() {}, t: s => s, esc: s => s, register() {} },
      TabSharkKit: { define: d => defined.push(d) }
    }
  };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { T: ctx.window.TabSharkPack14, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec, nsec: 0, origLen: o.len || 60, m: Object.assign({ ipSrc: '10.0.0.1', ipDst: '10.0.0.2' }, o.m) });

test('both tools are registered with the kit and carry Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 2);
  const ids = defined.map(d => d.id);
  assert.deepEqual(ids, ['p14keepalive', 'p14dupack']);
  for (const d of defined) {
    assert.ok(d.ar && /[\u0600-\u06FF]/.test(d.ar), d.id + ' has an Arabic name');
    assert.ok(d.descAr && /[\u0600-\u06FF]/.test(d.descAr), d.id + ' has Arabic help');
    assert.ok(d.cols.length >= 4);
  }
});

test('keepalives: an empty probe one sequence below the ack is counted, data and resets are not', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, sec: 0, m: { sp: 443, dp: 5000, tcp: { seq: 100, ack: 200, win: 500, len: 0, flags: ACK } } }),
    /* keepalive probe */
    pkt({ no: 2, sec: 30, m: { sp: 443, dp: 5000, tcp: { seq: 199, ack: 200, win: 500, len: 0, flags: ACK } } }),
    pkt({ no: 3, sec: 60, m: { sp: 443, dp: 5000, tcp: { seq: 199, ack: 200, win: 500, len: 0, flags: ACK } } }),
    /* carries data: not a keepalive */
    pkt({ no: 4, sec: 61, m: { sp: 443, dp: 5000, tcp: { seq: 200, ack: 200, win: 500, len: 40, flags: ACK | PSH } } }),
    /* a reset with the same shape: not a keepalive */
    pkt({ no: 5, sec: 62, m: { sp: 443, dp: 5000, tcp: { seq: 239, ack: 200, win: 0, len: 0, flags: RST } } }),
    /* different conversation */
    pkt({ no: 6, sec: 90, m: { ipSrc: '10.0.0.3', sp: 8080, dp: 5001, tcp: { seq: 9, ack: 10, win: 100, len: 0, flags: ACK } } })
  ];
  const r = T.keepalive(P);
  assert.equal(r.rows.length, 2, 'two conversations sent probes');
  assert.equal(r.rows[0].c[1], 2, 'two probes in the busy conversation');
  assert.equal(r.rows[0].c[2], '30.0', '30 seconds apart');
  assert.equal(r.rows[0].no, 2);
  assert.equal(r.rows[1].c[1], 1, 'the second conversation sent one');
  assert.equal(r.sum[1][1], 3);
});

test('duplicate ACKs: repeated acks count, a new ack resets the run, data segments do not count', () => {
  const { T } = boot();
  const ackPkt = (no, ack, extra) => pkt({ no, sec: no, m: { sp: 5000, dp: 443, tcp: Object.assign({ seq: 1, ack, win: 500, len: 0, flags: ACK }, extra || {}) } });
  const P = [
    ackPkt(1, 1000),
    ackPkt(2, 1000), ackPkt(3, 1000), ackPkt(4, 1000),   /* run of 3 duplicates */
    ackPkt(5, 2000),                                      /* new ack, run resets */
    ackPkt(6, 2000), ackPkt(7, 2000),                     /* run of 2, no fast retransmit */
    pkt({ no: 8, sec: 8, m: { sp: 5000, dp: 443, tcp: { seq: 1, ack: 2000, win: 500, len: 40, flags: ACK | PSH } } }),
    ackPkt(9, 2000, { flags: ACK | FIN })                 /* FIN never counts */
  ];
  const r = T.dupack(P);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].c[1], 5, 'five duplicate acknowledgements');
  assert.equal(r.rows[0].c[2], 3, 'longest run is three');
  assert.equal(r.rows[0].c[3], 1000, 'the ack number of the longest run');
  assert.equal(r.sum[2][1], 1, 'one fast-retransmit trigger');
});

test('an empty capture says so instead of failing', () => {
  const { T } = boot();
  assert.equal(T.keepalive([]).rows.length, 0);
  assert.equal(T.dupack([]).rows.length, 0);
  assert.match(T.dupack([]).emptyNote, /No duplicate acknowledgements/);
});
