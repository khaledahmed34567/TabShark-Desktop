'use strict';
/* Saving the filtered view: the file has to be a real pcap the app can read back, and it has to
   contain exactly the packets the user was looking at. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack58.js', 'pack-save-filtered.js']) w.eval(read(f));
  return w;
}

/* an Ethernet frame with a UDP datagram, enough for the app's reader to decode it */
function frame(i) {
  const f = new Uint8Array(60);
  f.set([2, 0, 0, 0, 0, 0x20, 2, 0, 0, 0, 0, 0x10, 0x08, 0x00], 0);
  f.set([0x45, 0, 0, 0x2e, 0x12, 0x34, 0, 0, 64, 17, 0, 0, 10, 0, 0, 5, 10, 0, 0, 9], 14);
  f.set([0x0f, 0xa0 + i, 0, 53, 0, 0x1a, 0, 0], 34);
  return f;
}
function packets(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ no: i + 1, sec: 1700030000 + i, nsec: 0, capLen: 60, origLen: 60, data: frame(i), link: 1 });
  return out;
}

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'saveview')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Save the packets you filtered');
  const src = read('pack-save-filtered.js');
  for (const ar of ['احفظ الحزم التي صفّيتها', 'اسم الملف', 'احفظ هذه الحزم']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('the file it writes is a pcap the app can read back', () => {
  const w = load();
  const P = w.TabSharkPack58;
  const list = packets(5);
  const bytes = P.buildPcap(list, 1);
  const dv = new DataView(bytes.buffer);
  assert.equal(dv.getUint32(0, false), 0xa1b2c3d4, 'magic');
  assert.equal(dv.getUint16(4, false), 2, 'version major');
  assert.equal(dv.getUint16(6, false), 4, 'version minor');
  assert.equal(dv.getUint32(20, false), 1, 'link type');
  const cap = w.TabSharkInternals.readCapture(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  assert.equal(cap.packets.length, 5, 'five packets come back');
  assert.equal(cap.packets[3].data.length, 60, 'frame bytes survive');
  assert.equal(cap.packets[3].data[34], 0x0f, 'the frame is byte-identical');
  assert.equal(cap.packets[3].data[35], 0xa3, 'and carries this packet\'s own bytes');
  assert.equal(cap.packets[3].sec, 1700030003, 'the timestamp survives');
  assert.equal(cap.packets[3].origLen, 60);
});

test('only the packets in the filtered view are saved', () => {
  const w = load();
  const P = w.TabSharkPack58;
  const list = packets(6);
  const st = { packets: list, view: [0, 2, 4], name: 'lab.pcap' };
  const sel = P.selected(st);
  assert.equal(sel.length, 3);
  assert.equal(JSON.stringify(sel.map((p) => p.no)), '[1,3,5]');
  const bytes = P.buildPcap(sel, 1);
  const cap = w.TabSharkInternals.readCapture(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  assert.equal(cap.packets.length, 3, 'three packets in the file');
  assert.equal(JSON.stringify(P.summary(st)), JSON.stringify({ all: 6, sel: 3, filtered: true, link: 1 }));
  const all = P.selected({ packets: list, view: [0, 1, 2, 3, 4, 5], name: 'lab.pcap' });
  assert.equal(all.length, 6, 'a view that covers everything is not a filter');
});

test('the suggested file name is safe and keeps the capture name', () => {
  const w = load();
  const P = w.TabSharkPack58;
  assert.equal(P.fileName('lab-session.pcap', 12), 'lab-session-filtered-12.pcap');
  assert.equal(P.baseName('lab-session.pcap'), 'lab-session', 'the field shows the capture name, no suffix');
  /* the bug: a name that already carries the suffix must not get a second one */
  assert.equal(P.fileName(P.fileName('walk', 4), 4), 'walk-filtered-4.pcap');
  assert.equal(P.fileName('walk-filtered-4.pcap', 4), 'walk-filtered-4.pcap');
  assert.equal(P.fileName('C:\\Users\\khaled\\Desktop\\trial.pcapng', 0), 'trial-filtered.pcap');
  assert.equal(P.fileName('', 0), 'tabshark-filtered.pcap');
  assert.equal(P.fileName('../../etc/passwd', 0), 'passwd-filtered.pcap');
});

test('the panel says what will be saved and asks for a capture when none is open', () => {
  const w = load();
  const P = w.TabSharkPack58;
  const st = w.TabSharkInternals.state;
  st.packets = packets(4); st.view = [0, 1, 2, 3]; st.name = 'lab.pcap';
  const full = P.panel();
  assert.ok(full.indexOf('No filter is on') >= 0, 'unfiltered wording');
  assert.ok(full.indexOf('value="lab.pcap"') >= 0, 'the field offers the capture name without a suffix');
  st.view = [0, 1];
  const part = P.panel();
  assert.ok(part.indexOf('The filter is on') >= 0, 'filtered wording');
  assert.ok(part.indexOf('value="lab.pcap"') >= 0, 'the field is the same whether the filter is on or not');
  st.packets = []; st.view = [];
  assert.ok(P.panel().indexOf('Open a capture first') >= 0);
});
