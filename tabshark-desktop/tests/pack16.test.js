'use strict';
/* Pack 16: TLS fingerprints, ARP conflicts and the DNS tunnel check, run on synthetic
   packet metadata. The decoders themselves are covered by ja3-arp-dns-decode.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'pack16.js'), 'utf8');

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
  return { T: ctx.window.TabSharkPack16, defined };
}

const pkt = (o) => ({ no: o.no, sec: o.sec || 0, nsec: 0, origLen: o.len || 300, m: Object.assign({ ipSrc: '10.0.0.1', ipDst: '10.0.0.2' }, o.m) });
const ja3 = (hash, sni, extra) => Object.assign({ hash, raw: 'x', ver: 771, ciphers: 3, exts: 5, sni, alpn: 'h2' }, extra || {});

test('all three tools are registered with the kit and carry Arabic text', () => {
  const { defined } = boot();
  assert.equal(defined.length, 3);
  assert.equal(JSON.stringify(defined.map((d) => d.id)), JSON.stringify(['p16ja3', 'p16arp', 'p16dnstunnel']));
  for (const d of defined) {
    assert.ok(d.ar && /[\u0600-\u06FF]/.test(d.ar), d.id + ' has an Arabic name');
    assert.ok(d.descAr && /[\u0600-\u06FF]/.test(d.descAr), d.id + ' has Arabic help');
    assert.ok(d.cols.length >= 5, d.id + ' has its columns');
  }
});

test('JA3: one fingerprint from two hosts is one row and says so; a different server name is its own row', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { ipSrc: '10.0.0.5', ja3: ja3('abcdef0123456789abcdef0123456789', 'example.com') } }),
    pkt({ no: 2, m: { ipSrc: '10.0.0.6', ja3: ja3('abcdef0123456789abcdef0123456789', 'example.com') } }),
    pkt({ no: 3, m: { ipSrc: '10.0.0.5', ja3: ja3('abcdef0123456789abcdef0123456789', 'cdn.example.net') } }),
    pkt({ no: 4, m: { ipSrc: '10.0.0.9', ipDst: '93.184.216.34', ja3s: { hash: 'srv1', raw: 'x', ver: 771, cipher: 4865 } } })
  ];
  const r = T.ja3(P);
  assert.equal(r.rows.length, 3, 'two client rows and one server row');
  const first = r.rows[0];
  assert.equal(first.c[1], 'Client');
  assert.equal(first.c[0], 'abcdef0123456789 abcdef0123456789', 'the hash is shown in two halves');
  assert.equal(first.c[3], 2, 'two connections to example.com');
  assert.match(first.c[4], /same fingerprint from 2 hosts/);
  assert.match(first.c[4], /TLSv1\.2 \u00b7 h2 \u00b7 3 ciphers \u00b7 5 ext/);
  const second = r.rows.find((x) => x.c[2] === 'cdn.example.net');
  assert.equal(second.c[3], 1);
  assert.doesNotMatch(second.c[4], /same fingerprint/);
  const srv = r.rows[2];
  assert.equal(srv.c[1], 'Server');
  assert.equal(srv.c[2], '93.184.216.34');
  assert.equal(JSON.stringify(r.sum.map((s) => s[1])), JSON.stringify([4, 1, 1, 2]));
});

test('JA3: a client with no server name and no ALPN is flagged, not hidden', () => {
  const { T } = boot();
  const r = T.ja3([pkt({ no: 1, m: { ja3: ja3('deadbeef', '', { alpn: '' }) } })]);
  assert.equal(r.rows[0].c[2], '-');
  assert.match(r.rows[0].c[4], /no server name/);
  assert.match(r.rows[0].c[4], /no ALPN/);
});

test('ARP: two MACs on one address is a change, a gratuitous reply is counted, a MAC on two addresses is noted', () => {
  const { T } = boot();
  const P = [
    pkt({ no: 1, m: { arp: { op: 2, sha: 'aa:bb:cc:dd:ee:0b', spa: '192.168.1.50', tha: 'aa:bb:cc:dd:ee:0a', tpa: '192.168.1.10', grat: false } } }),
    pkt({ no: 2, m: { arp: { op: 2, sha: 'aa:bb:cc:dd:ee:0c', spa: '192.168.1.50', tha: 'aa:bb:cc:dd:ee:0a', tpa: '192.168.1.10', grat: false } } }),
    pkt({ no: 3, m: { arp: { op: 2, sha: 'aa:bb:cc:dd:ee:0c', spa: '192.168.1.50', tha: 'ff:ff:ff:ff:ff:ff', tpa: '192.168.1.50', grat: true } } }),
    pkt({ no: 4, m: { arp: { op: 2, sha: 'aa:bb:cc:dd:ee:0c', spa: '192.168.1.99', tha: 'aa:bb:cc:dd:ee:0a', tpa: '192.168.1.10', grat: false } } }),
    pkt({ no: 5, m: { arp: { op: 2, sha: 'aa:bb:cc:dd:ee:0d', spa: '192.168.1.60', tha: 'aa:bb:cc:dd:ee:0a', tpa: '192.168.1.10', grat: false } } })
  ];
  const r = T.arp(P);
  assert.equal(r.rows.length, 3);
  const conflict = r.rows.find((x) => x.c[0] === '192.168.1.50');
  assert.equal(conflict.c[1], 'aa:bb:cc:dd:ee:0b then aa:bb:cc:dd:ee:0c');
  assert.equal(conflict.c[2], 1, 'one change');
  assert.equal(conflict.c[3], 1, 'one gratuitous');
  assert.equal(conflict.c[5], 'MAC changed');
  assert.match(conflict.c[6], /claims 1 other address/, 'the second MAC also holds 192.168.1.99');
  const clean = r.rows.find((x) => x.c[0] === '192.168.1.60');
  assert.equal(clean.c[5], 'One MAC');
  assert.equal(clean.c[2], 0);
  assert.equal(JSON.stringify(r.sum.map((s) => s[1])), JSON.stringify([5, 3, 1, 1]));
});

test('DNS: many long random names under one domain is flagged, a CDN with many short names is not', () => {
  const { T } = boot();
  let seed = 7;
  /* xorshift, not a plain LCG: the low bits of an LCG repeat and would flatten the entropy */
  const rand = (n) => { let s = ''; const A = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (let i = 0; i < n; i++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; s += A[seed % A.length]; } return s; };
  const P = [];
  let no = 1;
  for (let i = 0; i < 30; i++) P.push(pkt({ no: no++, m: { dns: { qr: 0, qtype: 'TXT' }, dnsNames: [rand(30) + '.t.example.org'] } }));
  for (let i = 0; i < 60; i++) P.push(pkt({ no: no++, m: { dns: { qr: 0, qtype: 'A' }, dnsNames: ['n' + i + '.cdn.example.net'] } }));
  for (let i = 0; i < 50; i++) P.push(pkt({ no: no++, m: { dns: { qr: 0, qtype: 'A' }, dnsNames: [rand(14) + '.x.example.io'] } }));
  /* a response repeats the question name; it must not be counted as a query */
  P.push(pkt({ no: no++, m: { dns: { qr: 1, qtype: 'A' }, dnsNames: ['www.example.com'] } }));
  const r = T.dnstunnel(P);
  assert.equal(r.rows.length, 3);
  const tunnel = r.rows[0];
  assert.equal(tunnel.c[0], 'example.org');
  assert.equal(tunnel.c[7], 'Possible tunnel', 'tunnel-like domain sorts first');
  assert.equal(tunnel.c[2], 30);
  assert.ok(Number(tunnel.c[5]) >= 3.5, 'randomness is high: ' + tunnel.c[5]);
  const cdn = r.rows.find((x) => x.c[0] === 'example.net');
  assert.equal(cdn.c[7], 'Normal', 'short labels stay normal even with 60 names');
  const unusual = r.rows.find((x) => x.c[0] === 'example.io');
  assert.equal(unusual.c[7], 'Unusual');
  assert.equal(JSON.stringify(r.sum.map((s) => s[1])), JSON.stringify([3, 140, 140, 1]));
});

test('an empty capture gets an honest note from every tool, not an empty table', () => {
  const { T } = boot();
  for (const fn of ['ja3', 'arp', 'dnstunnel']) {
    const r = T[fn]([]);
    assert.equal(r.rows.length, 0, fn);
    assert.ok(r.emptyNote && r.emptyNote.length > 20, fn + ' explains the empty result');
  }
});
