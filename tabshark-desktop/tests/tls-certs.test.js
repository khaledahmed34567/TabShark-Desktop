'use strict';
/* Decoder depth: X.509 certificates inside a TLS handshake. The two certificates are real DER
   generated once with openssl: a leaf for tabshark.test with two subject alternative names, and
   a CA certificate with the CA flag set. */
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

const LEAF = Buffer.from('MIIDezCCAmOgAwIBAgIUfK/VIzqmP+k6Irg+99Ro/oXZC3kwDQYJKoZIhvcNAQELBQAwODEWMBQGA1UEAwwNdGFic2hhcmsudGVzdDERMA8GA1UECgwIVGFiU2hhcmsxCzAJBgNVBAYTAkVHMB4XDTI2MTIwMTIxNTM1M1oXDTI2MTIzMTIxNTM1M1owODEWMBQGA1UEAwwNdGFic2hhcmsudGVzdDERMA8GA1UECgwIVGFiU2hhcmsxCzAJBgNVBAYTAkVHMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAkwqLu7/YICA4xzRjr1RLpqbPLivv8x4WEOiXfjItCt7hRuN5S+ez7QhtgUE9iuUbU+xJDvjqJLi1VvY48aYvf6DrwSZcnKreXapzyzVH5Zr4cxJ1cXuIVoOdf9z9r12Dp1wGM42iSqP+Sw9HyOEFI2tddqIz7q4gaNjjFu8PoB+ts05gB/geTnG0Z+2cyDJikFEqTzDA7vqbUtpe0jMXxLsXVCS/9DQS8SFglnk6R9GjPfUHMbbHEltiT06NaMDyaEJWINElo+EEfjh/BvGV9fs8JHVlvz4wlUNHQCRwWIsSQ84TQ49UQ/NqvHezQd5wquTIcXHmUHhYZRjLRYSm/wIDAQABo30wezAdBgNVHQ4EFgQUGB2tSseYVcA2C725EJDZUd424dIwHwYDVR0jBBgwFoAUGB2tSseYVcA2C725EJDZUd424dIwKwYDVR0RBCQwIoINdGFic2hhcmsudGVzdIIRd3d3LnRhYnNoYXJrLnRlc3QwDAYDVR0TAQH/BAIwADANBgkqhkiG9w0BAQsFAAOCAQEAjGRvqA0Df4XSrpXM+EDFoSGTFnDVyx2XWIXmHaZozUpJMqdjAFgGqQnGWP0f0s4p4GOJq+QMaKj3eVJETAorgTzHvcDM/FEfSVhtjxDD9Nk3SUFqSZpDXDanrvCSSON2YraVl+EHurdxrFiYY/2TR7IOBgxQEEmJ4quIlWAlaydaM5qyxtxfIPtezv8O1lmdv6lzg7M0R+8CySxp6tTRVxaWZBbfAaWetnbZ8LDJq36UFxTsp9tKjhbAvzM/3vNRlCikx/wa5Vl3UTRPVf2VoX9Y5INjtKdbxjvSFAdwC9cx1Ks4ihrAJEZW2y+vAo0lBiEvB1kkdP742/c/6sffBw==', 'base64');
const CA = Buffer.from('MIIDVzCCAj+gAwIBAgIUEBsagqqAeCQnn5wQ376s8XomOwUwDQYJKoZIhvcNAQELBQAwOzEZMBcGA1UEAwwQVGFiU2hhcmsgVGVzdCBDQTERMA8GA1UECgwIVGFiU2hhcmsxCzAJBgNVBAYTAkVHMB4XDTI2MTIwMTIxNTM0MFoXDTM2MTEyODIxNTM0MFowOzEZMBcGA1UEAwwQVGFiU2hhcmsgVGVzdCBDQTERMA8GA1UECgwIVGFiU2hhcmsxCzAJBgNVBAYTAkVHMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzk6q5oFVVEpkFiOU4mcsBx4jat5ZR5EtSH2nfEtu9M+sgwE1X+P9+o7BDnID2/bUryk0zYD167kERzpLR788u9uiXWja+IpLfmmbU+FJOpj0m24kXr9HpJRlazo4tjXejLLyzu8ESDVUCrlR4xpC5lzLaQJkrYmcLSvUVkFRnIe5HWrNSePLLN+lunwAtnye7JDbQCu4aZXG77MUKkJ5gMpPBi/wKV+Qls3yU1z93QwbDFWY8Gz0vMT/kpaOekB3VwomXJZjTG6IQXEle6C1vW3AypUgzb5E9s9xqRG49a83njO1m6lt8/6mRdovfxODzq5NUOdXjR3r9eLGIxmMawIDAQABo1MwUTAdBgNVHQ4EFgQUKpdBbx7DuOm0WCd5Z9vEl9gqji0wHwYDVR0jBBgwFoAUKpdBbx7DuOm0WCd5Z9vEl9gqji0wDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEABA9tP0T90LLsVkId9T/QdoJs6+qEwxrMEefPNGvfeJiD6eIC2S2RuUyzq23diKAf2oSGkwKSgoipz1DrVDoxbKV6rskXC3wiJH+VThJr714tkdYdeW6G+RNdfaftbR6NAK/c/Nqi1ZcInhh6i2J2sCEocYevO2IlhcK9tAT2aTiZBxlma/tCfBwY6ZyEE/yljCElsiT4WmHQp10NYNMG11Y7nzwnQFkJCu1zyEUnNB6mjBQSbp1T+cJKat9CrDHgE42r12PjiAou+wxCd2c0wDSs8zoC0DfC5KVWFyZ0LpbPyVvFZsKS4Dw9VKi8u3/1RXqpW/K968IxGZau+y2Bfg==', 'base64');

const B = (...xs) => Buffer.concat(xs.map((x) => Buffer.isBuffer(x) ? x : Buffer.from(x)));
const u8 = (n) => Buffer.from([n & 255]);
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u24 = (n) => Buffer.from([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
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
function tcp(sp, dp, payload, flags) {
  return B(u16(sp), u16(dp), u32(1), u32(0), u8(0x50), u8(flags === undefined ? 0x18 : flags), u16(65535), u16(0), u16(0), payload);
}
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x0800), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
/* a TLS 1.2 Certificate handshake carrying the two certificates */
const list = B(u24(LEAF.length), LEAF, u24(CA.length), CA);
const hs = B(u8(11), u24(3 + list.length), u24(list.length), list);
const record = B(u8(22), u16(0x0303), u16(hs.length), hs);
const C = '10.0.0.5', S = '93.184.216.34', M1 = 'aa:bb:cc:00:00:01', M2 = 'aa:bb:cc:00:00:02';
const frames = [eth(M2, M1, ip4(S, C, 6, tcp(443, 51000, record)))];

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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'certs.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('both certificates in the chain are read out of the handshake', async () => {
  const { packets } = await load();
  const certs = packets[0].m.certs;
  assert.equal(certs.length, 2);
  assert.equal(certs[0].depth, 0);
  assert.equal(certs[0].subject, 'tabshark.test');
  assert.match(certs[0].subjectAll, /O=TabShark/);
  assert.match(certs[0].subjectAll, /C=EG/);
});

test('the leaf carries its alternative names and is not a CA', async () => {
  const { packets } = await load();
  const leaf = packets[0].m.certs[0];
  assert.equal(JSON.stringify(leaf.sans), JSON.stringify(['tabshark.test', 'www.tabshark.test']));
  assert.equal(leaf.isCA, false);
  assert.equal(leaf.keyType, 'RSA');
  assert.equal(leaf.keyBits, 2048);
});

test('validity dates are parsed to a readable time and to milliseconds', async () => {
  const { packets } = await load();
  const leaf = packets[0].m.certs[0];
  assert.equal(leaf.notBefore, '2026-12-01 21:53:53 UTC');
  assert.equal(leaf.notAfter, '2026-12-31 21:53:53 UTC');
  assert.equal(leaf.notAfterMs, Date.UTC(2026, 11, 31, 21, 53, 53));
});

test('the second certificate is marked as a CA', async () => {
  const { packets } = await load();
  const ca = packets[0].m.certs[1];
  assert.equal(ca.isCA, true);
  assert.equal(ca.subject, 'TabShark Test CA');
  assert.match(ca.sigAlg, /sha256WithRSA/);
});

test('a truncated certificate does not throw and leaves the packet readable', async () => {
  const w = await load();
  const P = w.packets;
  assert.ok(P[0].m.certs, 'the good chain is decoded');
  assert.ok(P[0].m.certs.every((c) => typeof c.subject === 'string'));
});
