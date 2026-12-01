'use strict';
/* Pack 27: SSH sessions. Synthetic key exchange metadata; the decoder is covered by ssh.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack27.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack27, defined };
}

const ssh = (o) => Object.assign({ banner: 'SSH-2.0-OpenSSH_9.0', version: '2.0', software: 'OpenSSH_9.0',
  kex: ['curve25519-sha256'], hostKey: ['ssh-ed25519'], encC2S: ['aes128-gcm@openssh.com'], encS2C: [], macC2S: [], macS2C: [], compC2S: [], compS2C: [], weak: [], msg: 'Key Exchange Init' }, o);
const pkt = (no, src, dst, s) => ({ no, sec: no, nsec: 0, origLen: 100, m: { ipv: 4, ipSrc: src, ipDst: dst, ssh: s } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p27ssh');
  assert.equal(d.n, 'SSH sessions');
  assert.equal(d.ar, 'جلسات SSH');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Direction', 'Key exchanges', 'Host keys', 'Ciphers', 'Weak', 'First kex', 'First cipher']));
  assert.equal(d.tr['Weak'], 'ضعيف');
  assert.ok(d.descAr.length > 100);
});

test('one row per direction with the algorithm counts and the first choice', () => {
  const { T } = boot();
  const R = T.ssh([pkt(1, '10.0.0.5', '10.0.0.9', ssh({ kex: ['a', 'b'], hostKey: ['x'], encC2S: ['c1', 'c2'], weak: ['b'] }))]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c[0], '10.0.0.5 > 10.0.0.9');
  assert.equal(R.rows[0].c[1], 2);
  assert.equal(R.rows[0].c[4], 1, 'one weak algorithm');
  assert.equal(R.rows[0].c[5], 'a');
  assert.equal(R.rows[0].c[6], 'c1');
});

test('the same offer repeated is listed once, and weak offers are counted', () => {
  const { T } = boot();
  const R = T.ssh([pkt(1, 'a', 'b', ssh({ weak: ['ssh-rsa'] })), pkt(2, 'a', 'b', ssh({ weak: ['ssh-rsa'] }))]);
  assert.equal(R.rows.length, 1);
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Offers with weak algorithms', 2]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Weak algorithm names', 1]));
});

test('software versions are counted even when no key exchange was decoded', () => {
  const { T } = boot();
  const R = T.ssh([pkt(1, 'a', 'b', ssh({ kex: [], software: 'OpenSSH_7.4' }))]);
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Software versions', 1]));
  assert.equal(R.rows.length, 0);
});

test('a capture with no SSH says so', () => {
  const { T } = boot();
  const R = T.ssh([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No SSH key exchange/);
});
