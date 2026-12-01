'use strict';
/* Pack 20: IPv6 extension headers.
   Synthetic packet metadata; the decoder itself is covered by ipv6-ext.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack20.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack20, defined };
}

const pkt = (o) => ({ no: o.no, sec: 0, nsec: 0, origLen: 100, m: Object.assign({ ipv: 6, ipSrc: '2001:db8::1', ipDst: '2001:db8::2' }, o.m) });
const hbh = (alert) => ({ type: 0, name: 'Hop-by-Hop', alert: alert === undefined ? null : alert });
const frag = (offset, more) => ({ type: 44, name: 'Fragment', frag: { offset, more, id: 1 } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 1);
  const d = defined[0];
  assert.equal(d.id, 'p20ipv6ext');
  assert.ok(/[\u0600-\u06FF]/.test(d.ar), 'Arabic name');
  assert.ok(/[\u0600-\u06FF]/.test(d.descAr), 'Arabic help');
  assert.equal(JSON.stringify(d.cols), JSON.stringify(['Header', 'Packets', 'Flows', 'Detail']));
});

test('each header type gets one row with its packet and flow counts', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { ext: [hbh(0)] } }),
    pkt({ no: 2, m: { ext: [hbh(0)] } }),
    pkt({ no: 3, m: { ipDst: '2001:db8::3', ext: [frag(0, 1)], frag: { offset: 0, more: 1, id: 1 } } })
  ];
  const r = T.ipv6ext(P);
  assert.equal(r.rows.length, 2);
  const hop = r.rows.find((x) => x.c[0] === 'Hop-by-Hop');
  assert.equal(hop.c[1], 2);
  assert.equal(hop.c[2], 1, 'one flow');
  assert.equal(hop.c[3], 'router alert 0 (multicast listener)');
  const fr = r.rows.find((x) => x.c[0] === 'Fragment');
  assert.equal(fr.c[1], 1);
  assert.equal(fr.c[2], 1);
  assert.match(fr.c[3], /more fragments/);
});

test('a routing header shows the segments left and the addresses it carries', () => {
  const { T } = boot();
  const r = T.ipv6ext([pkt({ no: 1, m: { ext: [{ type: 43, name: 'Routing', segments: 2, routes: 2 }] } })]);
  assert.equal(r.rows[0].c[3], 'segments left 2, 2 addresses');
});

test('the summary counts packets, flows, fragments and later fragments', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { ext: [frag(0, 1)], frag: { offset: 0, more: 1, id: 1 } } }),
    pkt({ no: 2, m: { ext: [frag(1480, 0)], frag: { offset: 1480, more: 0, id: 1 } } }),
    pkt({ no: 3, m: { ipDst: '2001:db8::4', ext: [hbh(null)] } })
  ];
  const r = T.ipv6ext(P);
  const s = {};
  r.sum.forEach((x) => { s[x[0]] = x[1]; });
  assert.equal(s['Packets with extension headers'], 3);
  assert.equal(s['Flows using them'], 2);
  assert.equal(s['Packets that are fragments'], 2);
  assert.equal(s['Later fragments'], 1);
  assert.equal(s['Header types'], 2);
});

test('a packet with no extension headers is ignored, and an empty capture says so', () => {
  const { T } = boot();
  const r = T.ipv6ext([pkt({ no: 1, m: {} }), pkt({ no: 2, m: { ext: [] } })]);
  assert.equal(r.rows.length, 0);
  assert.match(r.emptyNote, /No IPv6 extension headers/);
  assert.equal(T.ipv6ext([]).rows.length, 0);
});
