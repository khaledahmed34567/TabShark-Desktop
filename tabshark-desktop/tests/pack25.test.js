'use strict';
/* Pack 25: TLS certificates and their expiry. Synthetic certificate metadata; the DER parser
   itself is covered by tls-certs.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack25.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack25, defined };
}

const DAY = 86400000;
const cert = (o) => Object.assign({ subject: 'a.test', subjectAll: 'CN=a.test,O=x', issuer: 'CA', notAfter: '2026-12-31 00:00:00 UTC',
  notAfterMs: Date.UTC(2026, 11, 31), keyType: 'RSA', keyBits: 2048, curve: '', isCA: false, sans: [], serial: '01' }, o);
const pkt = (no, sec, certs) => ({ no, sec, nsec: 0, origLen: 100, m: { ipv: 4, ipSrc: '1.1.1.1', ipDst: '2.2.2.2', certs } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p25certs');
  assert.equal(d.n, 'TLS certificates');
  assert.equal(d.ar, 'شهادات TLS');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Subject', 'Issuer', 'Valid until', 'Days left', 'CA', 'Key', 'Bits']));
  assert.equal(d.tr['Days left'], 'الأيام المتبقية');
  assert.equal(d.tr['yes'], 'نعم');
  assert.ok(d.descAr.length > 100);
});

test('days left are counted from the capture, not from today', () => {
  const { T } = boot();
  const capSec = (Date.UTC(2026, 11, 21) / 1000);
  const R = T.certs([pkt(1, capSec, [cert({})])]);
  assert.equal(R.rows[0].c[3], 10);
  assert.equal(R.rows[0].c[2], '2026-12-31 00:00:00');
  assert.equal(R.rows[0].c[4], 'no');
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Certificates', 1]));
});

test('an expired certificate gets a negative number and is counted', () => {
  const { T } = boot();
  const capSec = Date.UTC(2027, 0, 5) / 1000;
  const R = T.certs([pkt(1, capSec, [cert({})])]);
  assert.ok(R.rows[0].c[3] < 0);
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Expired at capture time', 1]));
});

test('a certificate expiring within 30 days is counted separately', () => {
  const { T } = boot();
  const capSec = Date.UTC(2026, 11, 15) / 1000;
  const R = T.certs([pkt(1, capSec, [cert({})])]);
  assert.equal(JSON.stringify(R.sum[4]), JSON.stringify(['Expiring within 30 days', 1]));
});

test('the same certificate seen twice is listed once, and a chain is counted once', () => {
  const { T } = boot();
  const capSec = Date.UTC(2026, 11, 21) / 1000;
  const R = T.certs([pkt(1, capSec, [cert({}), cert({ subject: 'CA', subjectAll: 'CN=CA', isCA: true })]), pkt(2, capSec + 1, [cert({})])]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Chains', 2]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['CA certificates', 1]));
});

test('rows are sorted by the least time left', () => {
  const { T } = boot();
  const capSec = Date.UTC(2026, 11, 21) / 1000;
  const R = T.certs([pkt(1, capSec, [cert({ subject: 'long', subjectAll: 'CN=long', notAfterMs: Date.UTC(2027, 5, 1) }), cert({ subject: 'short', subjectAll: 'CN=short', notAfterMs: Date.UTC(2026, 11, 23) })])]);
  assert.equal(R.rows[0].c[0], 'short');
  assert.equal(R.rows[1].c[0], 'long');
});

test('a capture with no certificates says so', () => {
  const { T } = boot();
  const R = T.certs([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No certificates/);
});
