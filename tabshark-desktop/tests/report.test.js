'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src'); const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = ms => new Promise(r => setTimeout(r, ms));
function boot(lang, net) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const calls = { text: [], dirs: new Set(), images: 0, canvases: 0 };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder;
    w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', lang);
    w.fetch = (...a) => { net.push('fetch ' + a[0]); return Promise.reject(new Error('blocked')); };
    w.XMLHttpRequest = function () { net.push('xhr'); }; w.navigator.sendBeacon = () => { net.push('beacon'); return false; };
    const ctx = new Proxy({}, { get(t, k) { if (k === 'measureText') return s => ({ width: String(s).length * 10 }); if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'fillText') return (s) => { calls.text.push(String(s)); calls.dirs.add(t.direction); }; if (k === 'drawImage') return () => { calls.images++; };
      return k in t ? t[k] : () => {}; }, set(t, k, v) { t[k] = v; return true; } });
    w.HTMLCanvasElement.prototype.getContext = function () { calls.canvases++; return ctx; };
    w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb({ arrayBuffer: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer }); };
    w.Image = class { set src(v) { setTimeout(() => this.onload && this.onload(), 0); } get width() { return 100; } get height() { return 20; } };
  } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  for (const f of ['app.js', 'extras.js', 'findings.js', 'explain.js', 'share.js', 'report.js', 'i18n.js']) w.eval(read(f)); return { w, calls };
}
const asText = u8 => Buffer.from(u8).toString('latin1');

test('PDF writer: valid structure, one A4 page per image, xref offsets are exact, title is stored (also Arabic)', async () => {
  const net = []; const { w } = boot('en', net); const { buildPdf } = w.TabSharkInternals.reportInternals;
  const jpg = { data: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]), w: 10, h: 20 };
  const pdf = await buildPdf([jpg, jpg, jpg], 'Capture report: x.pcap'), txt = asText(pdf);
  assert.ok(txt.startsWith('%PDF-1.4')); assert.ok(txt.trimEnd().endsWith('%%EOF')); assert.match(txt, /\/Count 3 /); assert.equal((txt.match(/\/MediaBox \[0 0 595 842\]/g) || []).length, 3);
  const xr = +txt.match(/startxref\n(\d+)/)[1]; assert.equal(txt.slice(xr, xr + 4), 'xref');
  const entries = [...txt.slice(xr).matchAll(/(\d{10}) 00000 n /g)].map(m => +m[1]);
  entries.forEach((o, i) => assert.ok(new RegExp('^' + (i + 1) + ' 0 obj').test(txt.slice(o, o + 12)), 'object ' + (i + 1)));
  assert.match(await buildPdfTitle(w, 'تقرير الالتقاط: x'), /\/Title <FEFF/);
});
async function buildPdfTitle(w, t) { return asText(await w.TabSharkInternals.reportInternals.buildPdf([{ data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 1, h: 1 }], t)); }

test('PDF writer: the words are stored as text in a real font object, and the offsets still match', async () => {
  const net = []; const { w } = boot('en', net); w.eval(read('pdf-text.js'));
  w.document.getElementById('btn-sample').click(); await tick(300);
  const txt = asText(await w.TabSharkInternals.buildReport('en'));
  assert.match(txt, /\/BaseFont \/TabSharkText/); assert.match(txt, /BT 3 Tr/); assert.match(txt, /beginbfchar/);
  const xr = +txt.match(/startxref\n(\d+)/)[1], entries = [...txt.slice(xr).matchAll(/(\d{10}) 00000 n /g)].map((m) => +m[1]);
  entries.forEach((o, i) => assert.ok(new RegExp('^' + (i + 1) + ' 0 obj').test(txt.slice(o, o + 12)), 'object ' + (i + 1)));
  assert.deepEqual(net, []);
});

for (const lang of ['en', 'ar']) {
  test('report from the sample capture, ' + lang + ': cover + overview + details + packet pages, right language and direction, no network', async () => {
    const net = []; const { w, calls } = boot(lang, net);
    w.document.getElementById('btn-sample').click(); await tick(300);
    const I = w.TabSharkInternals; assert.ok(I.state.packets.length > 5, 'sample loaded');
    const pdf = await I.buildReport(lang); const txt = asText(pdf);
    const pages = +txt.match(/\/Count (\d+)/)[1]; assert.ok(pages >= 4, 'pages ' + pages);
    const all = calls.text.join('\n');
    if (lang === 'ar') { assert.match(all, /تقرير الالتقاط/); assert.match(all, /البروتوكولات/); assert.ok(calls.dirs.has('rtl')); assert.ok(!/Capture report/.test(all)); }
    else { assert.match(all, /Capture report/); assert.match(all, /Packet list/); assert.ok(!/تقرير الالتقاط/.test(all)); }
    assert.match(all, /TabShark|Nothing was uploaded|لم يتم رفع/); assert.ok(calls.images >= 1, 'logo drawn');
    I.state.packets.slice(0, 3).forEach(p => assert.ok(all.includes(String(p.m.src).slice(0, 6)), 'packet rows present'));
    assert.deepEqual(net, [], 'nothing sent anywhere');
  });
}
test('report button: hidden until a capture is open, shown after, translated, and the report code has no network or script loading', async () => {
  const net = []; const { w } = boot('ar', net); const b = w.document.getElementById('btn-report');
  assert.equal(b.hidden, true); w.document.getElementById('btn-sample').click(); await tick(300);
  assert.equal(b.hidden, false); assert.equal(b.textContent.trim(), 'تقرير PDF'); assert.ok(w.document.getElementById('xb-pdf'));
  const src = read('report.js'); assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|importScripts|\.src\s*=\s*['"]http/.test(src));
  assert.ok(/Azal Display/.test(src) && /"Azer"/.test(src), 'uses the app fonts');
});
