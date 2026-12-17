'use strict';
/* Pack 28: ICMP redirects. Synthetic redirect metadata; the decoder is covered by redirect.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack28b.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack28, defined };
}

const red = (o) => Object.assign({ type: 5, code: 1, name: 'Redirect', gw: '192.168.1.2', rtype: 'Redirect for host', orig: { src: '10.0.0.5', dst: '8.8.8.8', proto: 17, sp: 51515, dp: 53 } }, o);
const pkt = (no, src, i) => ({ no, sec: no, nsec: 0, origLen: 100, m: { ipv: 4, ipSrc: src, ipDst: '10.0.0.5', icmp: i } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  const d = defined.find((x) => x.id === 'p28redir');
  assert.ok(d, 'p28redir is registered');
  assert.equal(d.n, 'ICMP redirects');
  assert.equal(d.ar, 'إعادة توجيه ICMP');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['From', 'Gateway', 'Type', 'Target', 'Packets']));
  assert.equal(d.tr['Gateway'], 'البوابة');
  assert.ok(d.descAr.length > 100);
});

test('one row per sender, gateway and target, with a count', () => {
  const { T } = boot();
  const R = T.redir([pkt(1, '192.168.1.1', red()), pkt(2, '192.168.1.1', red()), pkt(3, '192.168.1.1', red({ gw: '192.168.1.3', orig: { dst: '93.184.216.34' } }))]);
  assert.equal(R.rows.length, 2);
  assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['192.168.1.1', '192.168.1.2', 'Redirect for host', '8.8.8.8', 2]));
  assert.equal(R.rows[0].no, 1);
  assert.equal(R.rows[1].c[3], '93.184.216.34');
});

test('the summary counts redirects, senders, gateways and targets', () => {
  const { T } = boot();
  const R = T.redir([pkt(1, 'a', red()), pkt(2, 'b', red({ gw: 'x' })), pkt(3, 'b', red({ gw: 'x', orig: { dst: 'y' } }))]);
  assert.equal(JSON.stringify(R.sum[0]), JSON.stringify(['Redirects', 3]));
  assert.equal(JSON.stringify(R.sum[1]), JSON.stringify(['Senders', 2]));
  assert.equal(JSON.stringify(R.sum[2]), JSON.stringify(['Gateways', 2]));
  assert.equal(JSON.stringify(R.sum[3]), JSON.stringify(['Distinct targets', 2]));
});

test('other ICMP messages are ignored', () => {
  const { T } = boot();
  const R = T.redir([pkt(1, 'a', { type: 3, code: 3, name: 'Destination unreachable' }), pkt(2, 'a', red())]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.sum[0][1], 1);
});

test('a capture with no redirects says so', () => {
  const { T } = boot();
  const R = T.redir([{ no: 1, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(R.rows.length, 0);
  assert.match(R.emptyNote, /No ICMP redirects/);
});
