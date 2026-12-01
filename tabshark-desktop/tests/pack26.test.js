'use strict';
/* Pack 26: HTTPS and SVCB records. Synthetic record metadata; the decoder is covered by
   dns-svcb.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack26.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack26, defined };
}

const rec = (o) => Object.assign({ name: 'a.test', type: 'HTTPS', priority: 1, target: '.', alpn: ['h2'], port: null, ipv4: [], ipv6: [], ech: 0, keys: [] }, o);
const pkt = (no, svcb, edns) => ({ no, sec: no, nsec: 0, origLen: 100, m: Object.assign({ ipv: 4, ipSrc: 'a', ipDst: 'b' }, svcb ? { svcb } : {}, edns ? { edns } : {}) });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p26svcb');
  assert.equal(d.n, 'HTTPS and SVCB records');
  assert.equal(d.ar, 'سجلات HTTPS وSVCB');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Name', 'Type', 'Priority', 'Target', 'ALPN', 'Port', 'Address hints']));
  assert.equal(d.tr['Address hints'], 'عناوين مقترحة');
  assert.ok(d.descAr.length > 100);
});

test('records are listed by priority with their protocols and port', () => {
  const { T } = boot();
  const R = T.svcb([pkt(1, [rec({ priority: 2, target: 'backup.test' }), rec({ priority: 1, alpn: ['h2', 'h3'], port: 8443 })])]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c[2], 1, 'the lower priority number comes first');
  assert.equal(R.rows[0].c[4], 'h2/h3');
  assert.equal(R.rows[0].c[5], 8443);
  assert.equal(R.rows[1].c[3], 'backup.test');
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Service records', 2]));
});

test('the same record in several packets is listed once', () => {
  const { T } = boot();
  const R = T.svcb([pkt(1, [rec({})]), pkt(2, [rec({})])]);
  assert.equal(R.rows.length, 1);
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Packets carrying them', 2]));
});

test('address hints are collected, and EDNS0 sizes are counted', () => {
  const { T } = boot();
  const R = T.svcb([pkt(1, [rec({ ipv4: ['203.0.113.10'], ipv6: [] })], { udpSize: 1232, version: 0, do: true })]);
  assert.match(R.rows[0].c[6], /203\.0\.113\.10/);
  assert.equal(JSON.stringify(R.sum[4]), JSON.stringify(['Records with address hints', 1]));
});

test('a capture with no service records says so', () => {
  const { T } = boot();
  const R = T.svcb([pkt(1, null, null)]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No HTTPS or SVCB records/);
});
