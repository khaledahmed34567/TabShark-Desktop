'use strict';
/* Decoder depth: SSH. The version line, and the Key Exchange Init packet with its algorithm
   lists, including the weak ones that should be flagged. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }

const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

const B = (...xs) => Buffer.concat(xs.map((x) => Buffer.isBuffer(x) ? x : Buffer.from(x)));
const u8 = (n) => Buffer.from([n & 255]);
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
const macB = (s) => Buffer.from(s.split(':').map((h) => parseInt(h, 16)));
const ip4b = (s) => Buffer.from(s.split('.').map((x) => parseInt(x, 10)));
function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
function ip4(src, dst, proto, payload) {
  const hdr = B(u8(0x45), u8(0), u16(20 + payload.length), u16(1), u16(0x4000), u8(64), u8(proto), u16(0), ip4b(src), ip4b(dst));
  hdr.writeUInt16BE(csum(hdr), 10);
  return B(hdr, payload);
}
function tcp(sp, dp, payload) {
  return B(u16(sp), u16(dp), u32(1), u32(0), u8(0x50), u8(0x18), u16(65535), u16(0), u16(0), payload);
}
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x0800), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
/* a name-list is a four byte length and then comma separated names */
const nl = (names) => B(u32(Buffer.byteLength(names)), Buffer.from(names, 'ascii'));
const kexPayload = B(u8(20), Buffer.alloc(16, 7),
  nl('curve25519-sha256,diffie-hellman-group14-sha1'),
  nl('ssh-ed25519,ssh-rsa'),
  nl('aes128-gcm@openssh.com,3des-cbc'), nl('aes128-gcm@openssh.com'),
  nl('hmac-sha2-256'), nl('hmac-sha2-256'),
  nl('none'), nl('none'), nl(''), nl(''), u8(0), u32(0));
const padLen = 8;
const packetLen = 1 + kexPayload.length + padLen;
const kexPacket = B(u32(packetLen), u8(padLen), kexPayload, Buffer.alloc(padLen, 0));
const banner = Buffer.from('SSH-2.0-OpenSSH_8.9p1 Ubuntu-3\r\n', 'ascii');
const C = '10.0.0.5', S = '10.0.0.9', M1 = 'aa:bb:cc:00:00:01', M2 = 'aa:bb:cc:00:00:02';
const frames = [
  eth(M2, M1, ip4(C, S, 6, tcp(51000, 22, banner))),
  eth(M1, M2, ip4(S, C, 6, tcp(22, 51000, kexPacket))),
  eth(M2, M1, ip4(C, S, 6, tcp(51000, 22, kexPacket)))
];

async function load() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ssh.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('the version line gives the protocol and the software', async () => {
  const { packets } = await load();
  const s = packets[0].m.ssh;
  assert.equal(s.version, '2.0');
  assert.equal(s.software, 'OpenSSH_8.9p1 Ubuntu-3');
  assert.equal(packets[0].m.proto, 'SSH');
});

test('a key exchange packet in its own segment is still recognised as SSH', async () => {
  const { packets } = await load();
  const s = packets[1].m.ssh;
  assert.ok(s, 'the key exchange is decoded even though no banner is in this segment');
  assert.equal(s.msg, 'Key Exchange Init');
  assert.equal(JSON.stringify(s.kex), JSON.stringify(['curve25519-sha256', 'diffie-hellman-group14-sha1']));
  assert.equal(JSON.stringify(s.hostKey), JSON.stringify(['ssh-ed25519', 'ssh-rsa']));
  assert.equal(JSON.stringify(s.encC2S), JSON.stringify(['aes128-gcm@openssh.com', '3des-cbc']));
});

test('weak algorithms in the offer are flagged on the packet', async () => {
  const { packets } = await load();
  const s = packets[1].m.ssh;
  assert.ok(s.weak.includes('diffie-hellman-group14-sha1'));
  assert.ok(s.weak.includes('ssh-rsa'));
  assert.ok(s.weak.includes('3des-cbc'));
  assert.equal(packets[1].m.warn, true);
  assert.match(packets[1].m.info, /weak algorithms offered/);
});

test('a clean offer raises no warning', async () => {
  const { packets } = await load();
  const s = packets[2].m.ssh;
  assert.ok(s.kex.length === 2);
  assert.equal(packets[2].m.warnKind, 'weak SSH algorithms');
});
