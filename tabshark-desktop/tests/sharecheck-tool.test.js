'use strict';
/* The share check: it has to find what is personal or secret in packet text, count it once per
   value, and never print the secret itself in the report. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.TextEncoder = TextEncoder;
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.reject(new Error('blocked'));
      w.XMLHttpRequest = function () {};
    } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack59.js', 'pack-share-check.js']) w.eval(read(f));
  return w;
}
const bytes = (s) => Uint8Array.from(Array.from(s).map((c) => c.charCodeAt(0)));
const pk = (no, text) => ({ no, sec: 1700030000, nsec: 0, capLen: text.length, origLen: text.length, data: bytes(text), link: 1 });

const capture = [
  pk(1, 'GET /login HTTP/1.1\r\nHost: shop.example.com\r\nCookie: session=abc123secret\r\n\r\n'),
  pk(2, 'POST /auth HTTP/1.1\r\nHost: shop.example.com\r\nAuthorization: Basic a2hhbGVkOnBhc3N3b3Jk\r\n\r\nuser=khaled.ahmed@gmail.com&password=hunter2xyz'),
  pk(3, 'user=khaled.ahmed@gmail.com again from 192.168.1.44 to 10.0.0.9'),
  pk(4, '\u0000\u0001\u0002binary with no text at all\u0000')
];

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'sharecheck')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Check a capture before you share it');
  const src = read('pack-share-check.js');
  for (const ar of ['افحص الالتقاط قبل مشاركته', 'عناوين بريد', 'كوكيز', 'لم يُعثر على شيء شخصي أو سرّي في نص الحزم.']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('it finds the kinds that matter and counts each value once', () => {
  const w = load();
  const f = w.TabSharkPack59.scan(capture);
  const by = {};
  f.forEach((x) => { by[x.kind] = x; });
  assert.equal(by['Email addresses'].count, 1, 'the same address twice is one value');
  assert.equal(by['Email addresses'].no, 2, 'first packet it appeared in');
  assert.ok(by['Cookies'].count >= 1, 'cookie header');
  assert.ok(by['Authorisation headers'].count >= 1, 'authorisation header');
  assert.ok(by['Passwords in a form'].count >= 1, 'password field');
  assert.ok(by['Private addresses'].count >= 2, 'both private ranges');
  assert.ok(w.TabSharkPack59.total(f) >= 5);
});

test('the report never prints the secret itself', () => {
  const w = load();
  const P = w.TabSharkPack59;
  const f = P.scan(capture);
  const email = f.filter((x) => x.kind === 'Email addresses')[0];
  assert.ok(email.sample.indexOf('gmail.com') < 0 || email.sample.indexOf('khaled.ahmed') < 0, 'the address is cut');
  assert.ok(email.sample.indexOf('***') >= 0, 'a mask is shown');
  const html = P.render(capture);
  assert.ok(html.indexOf('hunter2xyz') < 0, 'the password is not in the report');
  assert.ok(html.indexOf('abc123secret') < 0, 'the cookie value is not in the report');
  assert.ok(html.indexOf('a2hhbGVkOnBhc3N3b3Jk') < 0, 'the authorisation value is not in the report');
});

test('a private address keeps its network and hides its host', () => {
  const w = load();
  const P = w.TabSharkPack59;
  assert.equal(P.maskIp('10.0.0.20'), '10.0.0.***');
  assert.equal(P.maskIp('192.168.1.44'), '192.168.1.***');
  assert.equal(P.maskIp('172.16.5.9'), '172.16.5.***');
  const f = P.scan([{ no: 1, data: bytes('seen at 10.0.0.20 today') }]);
  const row = f.filter((x) => x.kind === 'Private addresses')[0];
  assert.ok(row, 'found in the payload');
  assert.equal(row.sample, '10.0.0.***', 'the network stays readable');
  const html = P.render([{ no: 1, data: bytes('seen at 10.0.0.20 today') }]);
  assert.ok(html.indexOf('10.0.0.***') >= 0);
});

test('a header keeps its name and hides its value', () => {
  const w = load();
  const m = w.TabSharkPack59.mask('Cookie: session=abc123secret');
  assert.ok(m.indexOf('Cookie: ') === 0, 'the header name stays');
  assert.ok(m.indexOf('abc123secret') < 0, 'the value is gone');
  assert.ok(m.indexOf('***') >= 0, 'a mask is shown');
});

test('private addresses in the packet headers are reported too', () => {
  const w = load();
  const withIp = [
    { no: 1, data: bytes('plain text here'), m: { ipSrc: '192.168.1.44', ipDst: '10.0.0.9' } },
    { no: 2, data: bytes('more plain text'), m: { ipSrc: '10.0.0.9', ipDst: '93.184.216.34' } }
  ];
  const dissect = (p) => ({ m: p.m });
  const f = w.TabSharkPack59.scan(withIp, 400, dissect);
  const priv = f.filter((x) => x.kind === 'Private addresses')[0];
  assert.ok(priv, 'private addresses reported');
  assert.equal(priv.count, 2, 'one per distinct private address');
  assert.equal(priv.no, 1, 'first packet it was seen in');
  const publicOnly = w.TabSharkPack59.scan([{ no: 1, data: bytes('nothing'), m: { ipSrc: '93.184.216.34', ipDst: '8.8.8.8' } }], 400, dissect);
  assert.equal(publicOnly.length, 0, 'public addresses are not personal');
});

test('a clean capture says so instead of inventing findings', () => {
  const w = load();
  const P = w.TabSharkPack59;
  const clean = [pk(1, 'hello there, nothing private in this one')];
  assert.equal(P.scan(clean).length, 0);
  const html = P.render(clean);
  assert.ok(html.indexOf('Nothing personal or secret was found') >= 0);
});

test('binary payloads do not create findings and the panel asks for a capture', () => {
  const w = load();
  const P = w.TabSharkPack59;
  assert.equal(P.text(bytes('\u0000\u0001\u0002\u0003')).length, 0);
  assert.equal(P.scan([pk(1, '\u0000\u0001\u0002\u0003')]).length, 0);
  assert.ok(P.panel().indexOf('Open a capture first') >= 0);
});

test('the report links each finding to the packet it was seen in', () => {
  const w = load();
  const html = w.TabSharkPack59.render(capture);
  assert.ok(html.indexOf('data-no="2"') >= 0, 'a jump button to packet 2');
  assert.ok(html.indexOf('Encrypted traffic cannot be read') >= 0, 'the limit is stated');
});
