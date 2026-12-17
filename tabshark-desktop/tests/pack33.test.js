'use strict';
/* Pack 33: SNMP agents. Synthetic metadata; the BER decoding is covered in snmp.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack33b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack33, defined };
}

const pkt = (no, src, s) => ({ no, sec: no, nsec: 0, origLen: 90, m: { ipv: 4, ipSrc: src, snmp: s } });
const s = (o) => Object.assign({ ver: 1, verName: 'v2c', community: 'public', pdu: 'GetRequest', reqid: 1, oids: [] }, o);

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p33snmp');
  assert.ok(d, 'p33snmp is registered');
  assert.equal(d.n, 'SNMP agents');
  assert.equal(d.ar, 'وكلاء SNMP');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Device', 'Version', 'Community', 'Requests', 'Responses']));
  assert.equal(d.tr['Community'], 'المجتمع');
  assert.ok(d.descAr.length > 100);
});

test('one row per device with version, community and request counts', () => {
  const { T } = boot();
  const R = T.snmp([pkt(1, '10.0.0.10', s()), pkt(2, '10.0.0.1', s({ pdu: 'Response', community: 'private' }))]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['10.0.0.10', 'v2c', 'public', 1, 0]));
  assert.equal(JSON.stringify(R.rows[1].c), JSON.stringify(['10.0.0.1', 'v2c', 'private', 0, 1]));
});

test('the summary counts devices, default communities, v3 and object identifiers', () => {
  const { T } = boot();
  const R = T.snmp([pkt(1, 'a', s({ oids: ['1.3.6.1', '1.3.6.2'] })), pkt(2, 'b', s({ ver: 3, verName: 'v3', community: '' }))]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Devices', 2]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Default communities', 1]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Version 3 messages', 1]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Distinct object identifiers', 2]));
});

test('a capture with no SNMP says so', () => {
  const { T } = boot();
  const R = T.snmp([{ no: 1, m: { ipv: 4, ipSrc: 'a' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No SNMP/);
});
